import { createHash } from "crypto";
import type { Request } from "express";
import { prisma } from "../prisma";

/**
 * Device bans. The app sends its install's OS id (Android ID, iOS identifierForVendor, or a
 * generated id on web) in `X-Device-Id` / `X-Device-Platform` headers and the socket handshake.
 * Only a hash is stored. A banned device can't register, sign in, call the api or connect.
 *
 * The id is optional: the admin panel and older app builds don't send one.
 */

export type DeviceInfo = { id: string; platform: string | null };

const PLATFORMS = new Set(["ios", "android", "web"]);

export function readDevice(rawId: unknown, rawPlatform: unknown): DeviceInfo | null {
  if (typeof rawId !== "string") return null;
  const id = rawId.trim();
  if (id.length < 8 || id.length > 200) return null;
  const platform = typeof rawPlatform === "string" && PLATFORMS.has(rawPlatform) ? rawPlatform : null;
  // Stable across server secrets (bans must survive a JWT_SECRET rotation), and never the raw OS id.
  const hash = createHash("sha256").update(`chatflow-device:${platform ?? "unknown"}:${id}`).digest("hex");
  return { id: hash, platform };
}

export function deviceFromRequest(req: Request) {
  return readDevice(req.get("x-device-id"), req.get("x-device-platform"));
}

// Ban state, cached briefly so authenticated requests don't all hit the database. Ban and
// unban update the cache directly, so they apply at once (single api process).
const BAN_CACHE_MS = 60_000;
const banCache = new Map<string, { banned: boolean; at: number }>();

export async function isDeviceBanned(device: DeviceInfo | null) {
  if (!device) return false;
  const cached = banCache.get(device.id);
  if (cached && Date.now() - cached.at < BAN_CACHE_MS) return cached.banned;
  const row = await prisma.device.findUnique({ where: { id: device.id }, select: { bannedAt: true } });
  const banned = !!row?.bannedAt;
  banCache.set(device.id, { banned, at: Date.now() });
  if (banCache.size > 50_000) banCache.clear();
  return banned;
}

export function setCachedBan(deviceId: string, banned: boolean) {
  banCache.set(deviceId, { banned, at: Date.now() });
}

// Last-seen updates are throttled to one write per account and device per hour.
const SEEN_THROTTLE_MS = 60 * 60 * 1000;
const lastRecorded = new Map<string, number>();

/** Links a device to an account (or refreshes last seen). Best effort: never fails a request. */
export async function recordDevice(userId: string, device: DeviceInfo | null) {
  if (!device) return;
  const key = `${userId}:${device.id}`;
  const now = Date.now();
  if ((lastRecorded.get(key) ?? 0) > now - SEEN_THROTTLE_MS) return;
  lastRecorded.set(key, now);
  if (lastRecorded.size > 50_000) lastRecorded.clear();

  const seen = new Date(now);
  try {
    await prisma.device.upsert({
      where: { id: device.id },
      create: { id: device.id, platform: device.platform },
      update: { lastSeen: seen, ...(device.platform ? { platform: device.platform } : {}) },
    });
    await prisma.userDevice.upsert({
      where: { userId_deviceId: { userId, deviceId: device.id } },
      create: { userId, deviceId: device.id },
      update: { lastSeen: seen },
    });
  } catch (error) {
    lastRecorded.delete(key);
    console.error("Couldn't record device", error);
  }
}

export const deviceBannedResponse = { error: "This device is banned", code: "DEVICE_BANNED" } as const;
