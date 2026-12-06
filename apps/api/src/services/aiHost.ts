import bcrypt from "bcryptjs";
import type { RoomLevel } from "@chatflow/shared";
import { randomBytes } from "crypto";
import { prisma } from "../prisma";
import { getIo } from "../socket";
import { AiUnavailableError, getAiProvider } from "./ai";
import { REPLY_TO_INCLUDE, serializeMessage } from "./messages";
import { getSettings } from "./meta";

/**
 * The AI room host (Phase 6): a clearly labeled bot account that posts a conversation starter
 * when a room has gone quiet. Rules:
 * - only when switched on in Settings (aiHost.enabled) and for the room (Room.aiHostEnabled);
 * - only in open rooms where someone posted in the last 14 days, and nobody for `quietHours`;
 * - at most one host message per room per 24 hours.
 * Host messages don't change the room's preview or activity time, so lists still reflect people.
 */

const HOST_NAME = "ChatFlow host";
const HOST_EMAIL = "ai-host@chatflow.invalid";
const TICK_MS = 15 * 60 * 1000;
const ACTIVE_WITHIN_MS = 14 * 24 * 60 * 60 * 1000;
const ONE_PER_MS = 24 * 60 * 60 * 1000;
/** Rooms handled per tick, so one tick stays short and cheap. */
const MAX_ROOMS_PER_TICK = 20;

let hostId: string | null = null;

/** The host's account, created on first use. Its password is random and never stored anywhere else. */
export async function getHostUser() {
  if (hostId) return hostId;
  const existing = await prisma.user.findFirst({ where: { isBot: true }, select: { id: true } });
  if (existing) return (hostId = existing.id);
  const created = await prisma.user.create({
    data: {
      name: HOST_NAME,
      email: HOST_EMAIL,
      password: await bcrypt.hash(randomBytes(32).toString("hex"), 10),
      isBot: true,
      ageConfirmedAt: new Date(),
    },
    select: { id: true },
  });
  return (hostId = created.id);
}

export async function runHostTick(now = Date.now()) {
  const settings = await getSettings();
  const ai = getAiProvider();
  if (!settings.aiHost.enabled || !ai) return 0;

  const botId = await getHostUser();
  const quietSince = new Date(now - settings.aiHost.quietHours * 60 * 60 * 1000);
  const rooms = await prisma.room.findMany({
    where: {
      closedAt: null,
      aiHostEnabled: true,
      lastMessageAt: { gte: new Date(now - ACTIVE_WITHIN_MS), lte: quietSince },
      // Nothing from the host in the last day.
      messages: { none: { senderId: botId, createdAt: { gte: new Date(now - ONE_PER_MS) } } },
    },
    orderBy: { lastMessageAt: "desc" },
    take: MAX_ROOMS_PER_TICK,
    select: { id: true, name: true, baseLanguage: true, targetLanguage: true, level: true },
  });

  let posted = 0;
  for (const room of rooms) {
    let text: string;
    try {
      text = await ai.hostPrompt({
        baseLanguage: room.baseLanguage,
        targetLanguage: room.targetLanguage,
        level: room.level as RoomLevel,
        roomName: room.name,
      });
    } catch (error) {
      if (error instanceof AiUnavailableError) {
        console.warn("AI host skipped a room:", error.message);
        continue;
      }
      throw error;
    }
    const message = await prisma.message.create({
      data: { roomId: room.id, senderId: botId, text },
      include: { replyTo: REPLY_TO_INCLUDE },
    });
    getIo().to(room.id).emit("new-message", serializeMessage(message, { id: botId, name: HOST_NAME, isBot: true }));
    posted++;
  }
  return posted;
}

/** Checks every 15 minutes (the first check a few minutes after startup). */
export function scheduleAiHost() {
  const run = () =>
    runHostTick()
      .then((count) => {
        if (count > 0) console.log(`AI host posted in ${count} room${count === 1 ? "" : "s"}`);
      })
      .catch((error) => console.error("AI host tick failed", error));
  setTimeout(run, 3 * 60 * 1000).unref();
  setInterval(run, TICK_MS).unref();
}
