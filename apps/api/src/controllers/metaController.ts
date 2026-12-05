import type { AdEventType } from "@prisma/client";
import { Request, Response } from "express";
import { prisma } from "../prisma";
import { verifyToken } from "../services/access";
import { buildMetadata } from "../services/meta";

/** Public: app config, feature flags and live ads. Called at launch and when the app returns to the foreground. */
export async function getMetadata(_req: Request, res: Response) {
  res.set("Cache-Control", "no-store");
  return res.json(await buildMetadata());
}

// Ignore repeat events from the same viewer within these windows, so counts stay honest.
const DEDUPE_MS: Record<AdEventType, number> = { IMPRESSION: 30 * 60 * 1000, CLICK: 5000 };
const recentEvents = new Map<string, number>();

function isDuplicate(key: string, type: AdEventType) {
  const now = Date.now();
  const last = recentEvents.get(key);
  if (last && now - last < DEDUPE_MS[type]) return true;
  recentEvents.set(key, now);
  // Keep the map from growing without bound.
  if (recentEvents.size > 50_000) {
    for (const [entry, time] of recentEvents) {
      if (now - time > DEDUPE_MS.IMPRESSION) recentEvents.delete(entry);
    }
  }
  return false;
}

/** The signed-in user's id if a valid token was sent; tracking works signed out too. */
function optionalUserId(req: Request) {
  const header = req.headers.authorization;
  if (!header?.startsWith("Bearer ")) return null;
  try {
    return verifyToken(header.slice(7)).id;
  } catch {
    return null;
  }
}

function trackAdEvent(type: AdEventType) {
  return async (req: Request, res: Response) => {
    const adId = String(req.params.id);
    const ad = await prisma.ad.findUnique({ where: { id: adId }, select: { id: true } });
    if (!ad) return res.status(404).json({ error: "Ad not found", code: "AD_NOT_FOUND" });

    const userId = optionalUserId(req);
    if (!isDuplicate(`${adId}:${type}:${userId ?? req.ip}`, type)) {
      await prisma.adEvent.create({ data: { adId, type, userId } });
    }
    return res.status(204).end();
  };
}

export const recordImpression = trackAdEvent("IMPRESSION");
export const recordClick = trackAdEvent("CLICK");
