import { FLAG_REASONS } from "@chatflow/shared";
import { Prisma } from "@prisma/client";
import { Request, Response } from "express";
import { prisma } from "../prisma";
import { canAccessRoom } from "../services/access";
import { getModerationPolicy } from "../services/meta";
import { weightedOpenReports } from "../services/reports";
import { getIo } from "../socket";

const HOUR_MS = 60 * 60 * 1000;

// Recent report times per user, for the report rate limit.
const recentFlags = new Map<string, number[]>();

function tooManyFlags(userId: string, perHour: number) {
  const now = Date.now();
  const recent = (recentFlags.get(userId) ?? []).filter((time) => now - time < HOUR_MS);
  recentFlags.set(userId, recent);
  if (recent.length >= perHour) return true;
  recent.push(now);
  return false;
}

/** Asks a moderator to look at one of your blocked messages. */
export async function requestReview(req: Request, res: Response) {
  const message = await prisma.message.findUnique({
    where: { id: String(req.params.id) },
    select: { id: true, senderId: true, status: true },
  });

  // Other people's messages look the same as missing ones.
  if (!message || message.senderId !== req.user!.id) {
    return res.status(404).json({ error: "Message not found", code: "MESSAGE_NOT_FOUND" });
  }
  if (message.status !== "BLOCKED") {
    return res.status(400).json({ error: "Only blocked messages can be reviewed", code: "NOT_BLOCKED" });
  }

  try {
    const review = await prisma.reviewRequest.create({
      data: { messageId: message.id, userId: req.user!.id },
    });
    return res.status(201).json({ reviewStatus: review.status });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      return res.status(409).json({ error: "Review already requested", code: "REVIEW_EXISTS" });
    }
    throw error;
  }
}

/**
 * Reports someone else's message. Enough distinct reports hide it for everyone
 * (except its sender) until a moderator reviews it.
 */
export async function flagMessage(req: Request, res: Response) {
  const userId = req.user!.id;
  const reason = req.body?.reason;
  const note = typeof req.body?.note === "string" ? req.body.note.trim().slice(0, 300) || null : null;

  if (!(FLAG_REASONS as readonly string[]).includes(reason)) {
    return res.status(400).json({ error: "Choose a reason", code: "INVALID_REASON" });
  }

  const message = await prisma.message.findUnique({
    where: { id: String(req.params.id) },
    select: {
      id: true,
      senderId: true,
      status: true,
      room: { select: { id: true, privacy: true } },
    },
  });
  // Messages the reporter can't see look the same as missing ones.
  if (!message || message.status !== "SENT" || !(await canAccessRoom(userId, message.room))) {
    return res.status(404).json({ error: "Message not found", code: "MESSAGE_NOT_FOUND" });
  }
  if (message.senderId === userId) {
    return res.status(400).json({ error: "You can't report your own message", code: "CANNOT_FLAG_OWN" });
  }
  const policy = await getModerationPolicy();
  if (tooManyFlags(userId, policy.reportsPerHour)) {
    return res.status(429).json({ error: "Too many reports", code: "RATE_LIMITED" });
  }

  try {
    await prisma.flag.create({ data: { messageId: message.id, reporterId: userId, reason, note } });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      return res.status(409).json({ error: "Already reported", code: "FLAG_EXISTS" });
    }
    throw error;
  }

  // Reports from members whose reports are often dismissed count for less (services/reports.ts).
  let hidden = false;
  if ((await weightedOpenReports(message.id)) >= policy.hideAtReports) {
    const updated = await prisma.message.updateMany({
      where: { id: message.id, status: "SENT" },
      data: { status: "HIDDEN" },
    });
    hidden = updated.count > 0;
    if (hidden) {
      getIo().to(message.room.id).emit("message-hidden", { roomId: message.room.id, messageId: message.id });
    }
  }

  return res.status(201).json({ hidden });
}
