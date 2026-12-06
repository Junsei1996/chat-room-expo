import fs from "fs";
import path from "path";
import { UPLOADS_DIR } from "../config";
import { prisma } from "../prisma";
import { usageForExport } from "./aiLearning";

/** Everything stored about a user, as a JSON download (GDPR access and portability). */
export async function buildAccountExport(userId: string) {
  const user = await prisma.user.findUniqueOrThrow({ where: { id: userId } });
  const [memberships, messages, reports, blocks, strikes, reviews, devices, aiUsage] = await Promise.all([
    prisma.roomMember.findMany({ where: { userId }, include: { room: { select: { id: true, name: true } } } }),
    prisma.message.findMany({
      where: { senderId: userId },
      orderBy: { createdAt: "asc" },
      include: { room: { select: { name: true } } },
    }),
    prisma.flag.findMany({ where: { reporterId: userId }, orderBy: { createdAt: "asc" } }),
    prisma.userBlock.findMany({ where: { blockerId: userId }, include: { blocked: { select: { name: true } } } }),
    prisma.strike.findMany({ where: { userId }, orderBy: { createdAt: "asc" } }),
    prisma.reviewRequest.findMany({ where: { userId }, orderBy: { createdAt: "asc" } }),
    prisma.userDevice.findMany({ where: { userId }, include: { device: { select: { platform: true } } } }),
    usageForExport(userId),
  ]);

  return {
    exportedAt: new Date().toISOString(),
    account: {
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
      status: user.status,
      statusUntil: user.statusUntil,
      createdAt: user.createdAt,
      ageConfirmedAt: user.ageConfirmedAt,
      nativeLanguages: user.nativeLanguages,
      learningLanguages: user.learningLanguages,
      learningLevels: user.learningLevels,
    },
    rooms: memberships.map((member) => ({ id: member.room.id, name: member.room.name, joinedAt: member.joinedAt })),
    messages: messages.map((message) => ({
      id: message.id,
      room: message.room.name,
      text: message.text,
      imageUrl: message.image,
      status: message.status,
      blockedFor: message.moderationCategory,
      replyToId: message.replyToId,
      createdAt: message.createdAt,
    })),
    reportsMade: reports.map((flag) => ({
      messageId: flag.messageId,
      reason: flag.reason,
      note: flag.note,
      status: flag.status,
      createdAt: flag.createdAt,
    })),
    blockedPeople: blocks.map((block) => ({ name: block.blocked.name, blockedAt: block.createdAt })),
    strikes: strikes.map((strike) => ({
      category: strike.category,
      weight: strike.weight,
      createdAt: strike.createdAt,
      expiresAt: strike.expiresAt,
      revokedAt: strike.revokedAt,
    })),
    reviewRequests: reviews.map((review) => ({
      messageId: review.messageId,
      status: review.status,
      createdAt: review.createdAt,
      resolvedAt: review.resolvedAt,
    })),
    // Stored as a one-way hash of the app install's id, used to enforce device bans.
    devices: devices.map((link) => ({
      deviceHash: link.deviceId,
      platform: link.device.platform,
      firstSeen: link.firstSeen,
      lastSeen: link.lastSeen,
    })),
    // How many translate, explain and check-before-sending requests were made per day (for the daily limits).
    aiUsage,
  };
}

/**
 * Permanently deletes a user and everything they created: messages (and their images),
 * reports, blocks, strikes, review requests, room memberships, device links and AI usage counts
 * (cascade). AI translations and explanations of their messages go with the messages (cascade). Ad views and
 * taps are kept as anonymous counts. Replies to their messages lose the quote. A banned
 * device stays banned (it's a hash, no longer tied to any account); other devices nobody
 * else uses are deleted.
 */
export async function deleteAccount(userId: string) {
  const [messages, memberships, devices] = await Promise.all([
    prisma.message.findMany({ where: { senderId: userId }, select: { id: true, image: true, roomId: true } }),
    prisma.roomMember.findMany({ where: { userId }, select: { roomId: true } }),
    prisma.userDevice.findMany({ where: { userId }, select: { deviceId: true } }),
  ]);
  const deviceIds = devices.map((link) => link.deviceId);
  const messageIds = messages.map((message) => message.id);

  await prisma.$transaction([
    prisma.message.updateMany({ where: { replyToId: { in: messageIds } }, data: { replyToId: null } }),
    prisma.flag.deleteMany({ where: { OR: [{ reporterId: userId }, { messageId: { in: messageIds } }] } }),
    prisma.reviewRequest.deleteMany({ where: { OR: [{ userId }, { messageId: { in: messageIds } }] } }),
    prisma.strike.deleteMany({ where: { userId } }),
    prisma.userBlock.deleteMany({ where: { OR: [{ blockerId: userId }, { blockedId: userId }] } }),
    prisma.adEvent.updateMany({ where: { userId }, data: { userId: null } }),
    prisma.message.deleteMany({ where: { senderId: userId } }),
    ...memberships.map((member) =>
      prisma.room.update({ where: { id: member.roomId }, data: { members: { decrement: 1 } } }),
    ),
    prisma.roomMember.deleteMany({ where: { userId } }),
    prisma.userDevice.deleteMany({ where: { userId } }),
    prisma.device.deleteMany({ where: { id: { in: deviceIds }, bannedAt: null, users: { none: {} } } }),
    prisma.user.delete({ where: { id: userId } }),
  ]);

  // Room previews may still quote a deleted message: point them at the latest remaining one.
  const roomIds = [...new Set(messages.map((message) => message.roomId))];
  for (const roomId of roomIds) {
    const latest = await prisma.message.findFirst({
      where: { roomId, status: "SENT" },
      orderBy: { createdAt: "desc" },
      select: { text: true, createdAt: true },
    });
    await prisma.room.update({
      where: { id: roomId },
      data: {
        lastMessage: latest?.text?.slice(0, 200) ?? null,
        lastMessageAt: latest?.createdAt ?? null,
      },
    });
  }

  // Uploaded photos go too (best effort: a missing file isn't an error).
  for (const message of messages) {
    const filename = message.image ? path.basename(new URL(message.image, "http://x").pathname) : null;
    if (filename) await fs.promises.unlink(path.join(UPLOADS_DIR, filename)).catch(() => {});
  }
}
