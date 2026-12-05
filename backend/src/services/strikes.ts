import type { UserStatus } from "@prisma/client";
import { MODERATION } from "../config";
import { prisma } from "../prisma";
import { effectiveStatus } from "./access";

const DAY_MS = 24 * 60 * 60 * 1000;

const STATUS_RANK: Record<UserStatus, number> = { ACTIVE: 0, MUTED: 1, SUSPENDED: 2, BANNED: 3 };

export type Standing = {
  status: UserStatus;
  until: Date | null;
  activeStrikes: number;
  strikeLimit: number;
};

/** Total weight of strikes that haven't expired or been revoked. */
export async function activeStrikeWeight(userId: string) {
  const result = await prisma.strike.aggregate({
    where: { userId, revokedAt: null, expiresAt: { gt: new Date() } },
    _sum: { weight: true },
  });
  return result._sum.weight ?? 0;
}

export async function getStanding(userId: string): Promise<Standing> {
  const [user, activeStrikes] = await Promise.all([
    prisma.user.findUniqueOrThrow({ where: { id: userId }, select: { status: true, statusUntil: true } }),
    activeStrikeWeight(userId),
  ]);
  const status = effectiveStatus(user);
  return {
    status,
    until: status === "MUTED" || status === "SUSPENDED" ? user.statusUntil : null,
    activeStrikes,
    strikeLimit: MODERATION.strikeLimit,
  };
}

/** The penalty for a strike total: warning, mute, temporary suspension, or suspension pending review. */
function penaltyFor(activeStrikes: number, severe: boolean): { status: UserStatus; until: Date | null } | null {
  if (severe || activeStrikes >= MODERATION.strikeLimit) return { status: "SUSPENDED", until: null };
  if (activeStrikes >= MODERATION.suspendAt) {
    return { status: "SUSPENDED", until: new Date(Date.now() + MODERATION.suspendDays * DAY_MS) };
  }
  if (activeStrikes >= MODERATION.muteAt) {
    return { status: "MUTED", until: new Date(Date.now() + MODERATION.muteHours * 60 * 60 * 1000) };
  }
  return null;
}

/**
 * Records a strike for a blocked message and escalates the account if needed.
 * Never lowers a status (a ban stays a ban). Returns the new standing and whether it changed.
 */
export async function recordStrike(params: {
  userId: string;
  messageId: string;
  category: string;
  weight: number;
  severe: boolean;
}): Promise<{ standing: Standing; statusChanged: boolean }> {
  const { userId, messageId, category, weight, severe } = params;

  if (weight > 0) {
    await prisma.strike.create({
      data: {
        userId,
        messageId,
        category,
        weight,
        expiresAt: new Date(Date.now() + MODERATION.strikeExpiryDays * DAY_MS),
      },
    });
  }

  const before = await getStanding(userId);
  const penalty = weight > 0 ? penaltyFor(before.activeStrikes, severe) : null;
  if (!penalty) return { standing: before, statusChanged: false };

  const higher = STATUS_RANK[penalty.status] > STATUS_RANK[before.status];
  // Same status: keep whichever lasts longer (null means indefinite).
  const longer =
    penalty.status === before.status &&
    before.until !== null &&
    (penalty.until === null || penalty.until > before.until);
  if (!higher && !longer) return { standing: before, statusChanged: false };

  await prisma.user.update({
    where: { id: userId },
    data: { status: penalty.status, statusUntil: penalty.until },
  });
  return {
    standing: { ...before, status: penalty.status, until: penalty.until },
    statusChanged: true,
  };
}
