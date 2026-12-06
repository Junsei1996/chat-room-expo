import {
  ACCOUNT_STATUSES,
  type AccountStatus,
  type AdminDevice,
  type AdminUser,
  type AdminUserDetail,
  type LanguageCode,
} from "@chatflow/shared";
import type { Prisma, User } from "@prisma/client";
import { Request, Response } from "express";
import { prisma } from "../../prisma";
import { logAdminAction } from "../../services/audit";
import { getStanding } from "../../services/strikes";
import { cursorArgs, pageParams, toPage } from "../../services/paging";
import { setCachedBan } from "../../services/devices";
import { disconnectDevice, notifyAccountStatus } from "../../socket";
import { reporterRecords, reporterWeight } from "../../services/reports";

const MAX_HOURS = 24 * 365;

async function activeStrikesFor(userIds: string[]) {
  const rows = await prisma.strike.groupBy({
    by: ["userId"],
    where: { userId: { in: userIds }, revokedAt: null, expiresAt: { gt: new Date() } },
    _sum: { weight: true },
  });
  return new Map(rows.map((row) => [row.userId, row._sum.weight ?? 0]));
}

function toAdminUser(user: User, activeStrikes: number): AdminUser {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    status: user.status,
    statusUntil: user.statusUntil?.toISOString() ?? null,
    createdAt: user.createdAt.toISOString(),
    activeStrikes,
    nativeLanguages: user.nativeLanguages as LanguageCode[],
    learningLanguages: user.learningLanguages as LanguageCode[],
  };
}

/** GET /api/admin/users?search=&status=&cursor=: a page of members, newest first. */
export async function listUsers(req: Request, res: Response) {
  const search = String(req.query.search ?? "").trim().slice(0, 100);
  const status = req.query.status as AccountStatus;
  // The AI host account isn't a member: it's managed in Settings.
  const where: Prisma.UserWhereInput = {
    isBot: false,
    ...(search
      ? {
          OR: [
            { name: { contains: search, mode: "insensitive" } },
            { email: { contains: search, mode: "insensitive" } },
          ],
        }
      : {}),
    ...(ACCOUNT_STATUSES.includes(status) ? { status } : {}),
  };

  const page = pageParams(req);
  const users = await prisma.user.findMany({ where, orderBy: [{ createdAt: "desc" }, { id: "desc" }], ...cursorArgs(page) });
  const strikes = await activeStrikesFor(users.map((user) => user.id));
  return res.json(toPage(users, page.limit, (user) => toAdminUser(user, strikes.get(user.id) ?? 0)));
}

/** GET /api/admin/users/:id: profile, full strike history (including revoked) and activity counts. */
export async function getUser(req: Request, res: Response) {
  const id = String(req.params.id);
  const user = await prisma.user.findUnique({ where: { id } });
  if (!user) return res.status(404).json({ error: "User not found", code: "USER_NOT_FOUND" });

  const [strikes, active, messages, blockedMessages, reportsAgainst, reportsMade, records, links] = await Promise.all([
    prisma.strike.findMany({
      where: { userId: id },
      orderBy: { createdAt: "desc" },
      include: { message: { select: { id: true, text: true } } },
    }),
    activeStrikesFor([id]),
    prisma.message.count({ where: { senderId: id } }),
    prisma.message.count({ where: { senderId: id, status: "BLOCKED" } }),
    prisma.flag.count({ where: { message: { senderId: id } } }),
    prisma.flag.count({ where: { reporterId: id } }),
    reporterRecords([id]),
    prisma.userDevice.findMany({
      where: { userId: id },
      orderBy: { lastSeen: "desc" },
      include: {
        device: {
          include: {
            users: {
              where: { userId: { not: id } },
              orderBy: { lastSeen: "desc" },
              take: 10,
              include: { user: { select: { id: true, name: true, status: true } } },
            },
          },
        },
      },
    }),
  ]);
  const record = records.get(id)!;

  const body: AdminUserDetail = {
    ...toAdminUser(user, active.get(id) ?? 0),
    strikes: strikes.map((strike) => ({
      id: strike.id,
      category: strike.category,
      weight: strike.weight,
      createdAt: strike.createdAt.toISOString(),
      expiresAt: strike.expiresAt.toISOString(),
      revokedAt: strike.revokedAt?.toISOString() ?? null,
      message: strike.message ? { id: strike.message.id, content: strike.message.text } : null,
    })),
    stats: {
      messages,
      blockedMessages,
      reportsAgainst,
      reportsMade,
      reportsDismissed: record.dismissed,
      reportsUpheld: record.upheld,
      reportWeight: reporterWeight(record),
    },
    devices: links.map(({ device, firstSeen, lastSeen }) => ({
      id: device.id,
      platform: device.platform as AdminDevice["platform"],
      firstSeen: firstSeen.toISOString(),
      lastSeen: lastSeen.toISOString(),
      bannedAt: device.bannedAt?.toISOString() ?? null,
      banReason: device.banReason,
      otherAccounts: device.users.map(({ user }) => user),
    })),
  };
  return res.json(body);
}

/**
 * POST /api/admin/users/:id/status  { status, hours, note? }
 * Mutes, suspends, bans or restores an account. `hours: null` lasts until changed.
 * Open sessions hear about it right away (and are disconnected if locked out).
 */
export async function setUserStatus(req: Request, res: Response) {
  const id = String(req.params.id);
  const status = req.body?.status as AccountStatus;
  const hours = req.body?.hours;
  const note = typeof req.body?.note === "string" ? req.body.note.trim().slice(0, 500) || null : null;

  if (!ACCOUNT_STATUSES.includes(status)) {
    return res.status(400).json({ error: "Unknown status", code: "INVALID_INPUT" });
  }
  if (hours !== null && hours !== undefined && !(Number.isFinite(hours) && hours > 0 && hours <= MAX_HOURS)) {
    return res.status(400).json({ error: "Hours must be between 1 and 8760, or empty", code: "INVALID_INPUT" });
  }
  if (id === req.user!.id) {
    return res.status(400).json({ error: "You can't change your own status", code: "CANNOT_MODERATE_SELF" });
  }

  const target = await prisma.user.findUnique({ where: { id }, select: { role: true, status: true, isBot: true } });
  if (!target) return res.status(404).json({ error: "User not found", code: "USER_NOT_FOUND" });
  if (target.isBot) {
    return res.status(400).json({ error: "Switch the AI host off in Settings instead", code: "CANNOT_ACT_ON_BOT" });
  }
  if (target.role === "ADMIN") {
    return res.status(403).json({ error: "Remove the admin role before restricting this account", code: "FORBIDDEN" });
  }

  const statusUntil = status === "ACTIVE" || status === "BANNED" || !hours ? null : new Date(Date.now() + hours * 3600_000);
  await prisma.user.update({ where: { id }, data: { status, statusUntil } });
  notifyAccountStatus(id, await getStanding(id));

  await logAdminAction({
    adminId: req.user!.id,
    action: "user.status",
    targetType: "user",
    targetId: id,
    details: { from: target.status, to: status, until: statusUntil?.toISOString() ?? null, note },
  });
  return res.status(204).end();
}

/** POST /api/admin/strikes/:id/revoke: removes a strike (it no longer counts toward penalties). */
export async function revokeStrike(req: Request, res: Response) {
  const strike = await prisma.strike.findUnique({
    where: { id: String(req.params.id) },
    select: { id: true, userId: true, revokedAt: true },
  });
  if (!strike) return res.status(404).json({ error: "Strike not found", code: "INVALID_INPUT" });
  if (strike.revokedAt) return res.status(409).json({ error: "Already revoked", code: "ALREADY_RESOLVED" });

  await prisma.strike.update({ where: { id: strike.id }, data: { revokedAt: new Date() } });
  await logAdminAction({
    adminId: req.user!.id,
    action: "strike.revoke",
    targetType: "strike",
    targetId: strike.id,
    details: { userId: strike.userId },
  });
  return res.status(204).end();
}

/**
 * POST /api/admin/devices/:id/ban { reason? } | unban. A banned device can't register, sign in,
 * use the api or connect, whichever account it uses. Devices used by an admin can't be banned.
 */
export function setDeviceBanned(banned: boolean) {
  return async (req: Request, res: Response) => {
    const id = String(req.params.id);
    const device = await prisma.device.findUnique({
      where: { id },
      include: { users: { select: { userId: true, user: { select: { role: true } } } } },
    });
    if (!device) return res.status(404).json({ error: "Device not found", code: "INVALID_INPUT" });
    if (banned && device.users.some((link) => link.user.role === "ADMIN")) {
      return res.status(403).json({ error: "An admin uses this device", code: "ADMIN_ACCOUNT" });
    }
    if (!!device.bannedAt === banned) return res.status(409).json({ error: "Already done", code: "ALREADY_RESOLVED" });

    const reason = banned && typeof req.body?.reason === "string" ? req.body.reason.trim().slice(0, 500) || null : null;
    await prisma.device.update({
      where: { id },
      data: banned ? { bannedAt: new Date(), banReason: reason } : { bannedAt: null, banReason: null },
    });
    setCachedBan(id, banned);
    if (banned) disconnectDevice(id);
    await logAdminAction({
      adminId: req.user!.id,
      action: banned ? "device.ban" : "device.unban",
      targetType: "device",
      targetId: id,
      details: { reason, userIds: device.users.map((link) => link.userId) },
    });
    return res.status(204).end();
  };
}
