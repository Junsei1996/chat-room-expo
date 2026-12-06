import type { AdminReport, AdminReview, BlockCategory, FlagReason, ReportDecision } from "@chatflow/shared";
import type { ReviewStatus } from "@prisma/client";
import { Request, Response } from "express";
import { prisma } from "../../prisma";
import { logAdminAction } from "../../services/audit";
import { REPLY_TO_INCLUDE, serializeMessage } from "../../services/messages";
import { cursorArgs, pageParams, toPage } from "../../services/paging";
import { recordStrike } from "../../services/strikes";
import { getIo, notifyAccountStatus } from "../../socket";

const REVIEW_STATUSES: ReviewStatus[] = ["PENDING", "APPROVED", "REJECTED"];
const DECISIONS: ReportDecision[] = ["dismiss", "remove", "remove-and-strike"];

/** Strike category for a report reason (reports use "SPAM"; strikes file it under "SCAM"). */
const CATEGORY_FOR_REASON: Record<FlagReason, BlockCategory> = {
  SPAM: "SCAM",
  SCAM: "SCAM",
  HARASSMENT: "HARASSMENT",
  SEXUAL: "SEXUAL",
  HATE: "HATE",
  CONTACT_INFO: "CONTACT_INFO",
  OTHER: "OTHER",
};

/** Shows a restored message in rooms that are open right now (it also appears on the next load). */
async function broadcastRestored(messageId: string) {
  const message = await prisma.message.findUnique({
    where: { id: messageId },
    include: { sender: { select: { id: true, name: true, isBot: true } }, replyTo: REPLY_TO_INCLUDE },
  });
  if (!message || message.status !== "SENT") return;
  getIo().to(message.roomId).emit("message-restored", serializeMessage(message, message.sender));
}

/** Active strike weight for several users at once. */
async function activeStrikesFor(userIds: string[]) {
  const rows = await prisma.strike.groupBy({
    by: ["userId"],
    where: { userId: { in: userIds }, revokedAt: null, expiresAt: { gt: new Date() } },
    _sum: { weight: true },
  });
  return new Map(rows.map((row) => [row.userId, row._sum.weight ?? 0]));
}

/** GET /api/admin/reviews?status=PENDING: review requests, oldest first so nobody waits longest. */
export async function listReviews(req: Request, res: Response) {
  const status = REVIEW_STATUSES.includes(req.query.status as ReviewStatus)
    ? (req.query.status as ReviewStatus)
    : "PENDING";

  const page = pageParams(req);
  const direction = status === "PENDING" ? "asc" : "desc";
  const reviews = await prisma.reviewRequest.findMany({
    where: { status },
    orderBy: [{ createdAt: direction }, { id: direction }],
    ...cursorArgs(page),
    include: {
      message: { include: { room: { select: { id: true, name: true } } } },
      user: { select: { id: true, name: true, email: true, status: true } },
    },
  });
  const strikes = await activeStrikesFor([...new Set(reviews.map((review) => review.userId))]);

  const body = toPage(reviews, page.limit, (review): AdminReview => ({
    id: review.id,
    status: review.status,
    adminNote: review.adminNote,
    createdAt: review.createdAt.toISOString(),
    resolvedAt: review.resolvedAt?.toISOString() ?? null,
    message: {
      id: review.message.id,
      content: review.message.text,
      imageUrl: review.message.image,
      category: (review.message.moderationCategory ?? "OTHER") as BlockCategory,
      reason: review.message.moderationReason,
      createdAt: review.message.createdAt.toISOString(),
      room: review.message.room,
    },
    user: { ...review.user, activeStrikes: strikes.get(review.userId) ?? 0 },
  }));
  return res.json(body);
}

/**
 * POST /api/admin/reviews/:id/approve | reject  { note? }
 * Approve: the block was a mistake, so the message is restored and its strike revoked.
 * Reject: the block stands.
 */
export function decideReview(decision: "approve" | "reject") {
  return async (req: Request, res: Response) => {
    const note = typeof req.body?.note === "string" ? req.body.note.trim().slice(0, 500) || null : null;
    const review = await prisma.reviewRequest.findUnique({
      where: { id: String(req.params.id) },
      select: { id: true, status: true, messageId: true, userId: true },
    });
    if (!review) return res.status(404).json({ error: "Review not found", code: "REVIEW_NOT_FOUND" });
    if (review.status !== "PENDING") {
      return res.status(409).json({ error: "Already resolved", code: "ALREADY_RESOLVED" });
    }

    const now = new Date();
    await prisma.$transaction([
      prisma.reviewRequest.update({
        where: { id: review.id },
        data: { status: decision === "approve" ? "APPROVED" : "REJECTED", adminNote: note, resolvedAt: now },
      }),
      ...(decision === "approve"
        ? [
            prisma.message.update({ where: { id: review.messageId }, data: { status: "SENT" } }),
            prisma.strike.updateMany({
              where: { messageId: review.messageId, revokedAt: null },
              data: { revokedAt: now },
            }),
          ]
        : []),
    ]);

    if (decision === "approve") await broadcastRestored(review.messageId);

    await logAdminAction({
      adminId: req.user!.id,
      action: `review.${decision}`,
      targetType: "review",
      targetId: review.id,
      details: { messageId: review.messageId, userId: review.userId, note },
    });
    return res.status(204).end();
  };
}

/**
 * GET /api/admin/reports?cursor=: messages with open reports, most-reported first.
 * Paged by position (the cursor is the next offset), since the order is by report count.
 */
export async function listReports(req: Request, res: Response) {
  const { limit, cursor } = pageParams(req, 25);
  const offset = Math.max(Number(cursor) || 0, 0);

  const groups = await prisma.flag.groupBy({
    by: ["messageId"],
    where: { status: "OPEN" },
    _count: { messageId: true },
    orderBy: [{ _count: { messageId: "desc" } }, { messageId: "asc" }],
    skip: offset,
    take: limit + 1,
  });
  const pageGroups = groups.slice(0, limit);
  const messageIds = pageGroups.map((group) => group.messageId);

  const flags = await prisma.flag.findMany({
    where: { status: "OPEN", messageId: { in: messageIds } },
    orderBy: { createdAt: "asc" },
    include: {
      reporter: { select: { id: true, name: true } },
      message: {
        include: {
          room: { select: { id: true, name: true } },
          sender: { select: { id: true, name: true, email: true, status: true } },
        },
      },
    },
  });

  const byMessage = new Map<string, AdminReport>();
  for (const flag of flags) {
    let report = byMessage.get(flag.messageId);
    if (!report) {
      report = {
        message: {
          id: flag.message.id,
          content: flag.message.text,
          imageUrl: flag.message.image,
          status: flag.message.status,
          createdAt: flag.message.createdAt.toISOString(),
          room: flag.message.room,
          sender: flag.message.sender,
        },
        flags: [],
      };
      byMessage.set(flag.messageId, report);
    }
    report.flags.push({
      id: flag.id,
      reason: flag.reason,
      note: flag.note,
      createdAt: flag.createdAt.toISOString(),
      reporter: flag.reporter,
    });
  }

  const items = messageIds.map((id) => byMessage.get(id)).filter((report): report is AdminReport => !!report);
  return res.json({ items, nextCursor: groups.length > limit ? String(offset + limit) : null });
}

/**
 * POST /api/admin/reports/:messageId  { decision }
 * dismiss: nothing wrong, so the message is shown again.
 * remove: the message stays hidden for everyone.
 * remove-and-strike: hide it and give the sender a strike for the most common reason.
 */
export async function decideReport(req: Request, res: Response) {
  const decision = req.body?.decision as ReportDecision;
  if (!DECISIONS.includes(decision)) {
    return res.status(400).json({ error: "Choose dismiss, remove or remove-and-strike", code: "INVALID_INPUT" });
  }

  const message = await prisma.message.findUnique({
    where: { id: String(req.params.messageId) },
    select: {
      id: true,
      status: true,
      roomId: true,
      senderId: true,
      sender: { select: { isBot: true } },
      strike: { select: { id: true } },
      flags: { where: { status: "OPEN" }, select: { reason: true } },
    },
  });
  if (!message) return res.status(404).json({ error: "Message not found", code: "MESSAGE_NOT_FOUND" });
  if (message.flags.length === 0) {
    return res.status(409).json({ error: "No open reports", code: "ALREADY_RESOLVED" });
  }

  if (decision === "dismiss") {
    await prisma.$transaction([
      prisma.flag.updateMany({ where: { messageId: message.id, status: "OPEN" }, data: { status: "DISMISSED" } }),
      // Reports hid it, and they were wrong: show it again.
      ...(message.status === "HIDDEN"
        ? [prisma.message.update({ where: { id: message.id }, data: { status: "SENT" } })]
        : []),
    ]);
    if (message.status === "HIDDEN") await broadcastRestored(message.id);
  } else {
    await prisma.$transaction([
      prisma.flag.updateMany({ where: { messageId: message.id, status: "OPEN" }, data: { status: "UPHELD" } }),
      ...(message.status === "SENT"
        ? [prisma.message.update({ where: { id: message.id }, data: { status: "HIDDEN" } })]
        : []),
    ]);
    if (message.status === "SENT") {
      getIo().to(message.roomId).emit("message-hidden", { roomId: message.roomId, messageId: message.id });
    }

    // The AI host can't get strikes: removing its message is the whole decision.
    if (decision === "remove-and-strike" && !message.strike && !message.sender.isBot) {
      const counts = new Map<FlagReason, number>();
      for (const flag of message.flags) counts.set(flag.reason, (counts.get(flag.reason) ?? 0) + 1);
      const topReason = [...counts.entries()].sort((a, b) => b[1] - a[1])[0][0];
      const { standing, statusChanged } = await recordStrike({
        userId: message.senderId,
        messageId: message.id,
        category: CATEGORY_FOR_REASON[topReason],
        weight: 1,
        severe: false,
      });
      if (statusChanged) notifyAccountStatus(message.senderId, standing);
    }
  }

  await logAdminAction({
    adminId: req.user!.id,
    action: `report.${decision}`,
    targetType: "report",
    targetId: message.id,
    details: { senderId: message.senderId, reports: message.flags.length },
  });
  return res.status(204).end();
}
