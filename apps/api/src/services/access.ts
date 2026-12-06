import { Prisma, type Room, type UserStatus } from "@prisma/client";
import jwt from "jsonwebtoken";
import { JWT_SECRET } from "../config";
import { prisma } from "../prisma";

export type TokenPayload = { id: string; name: string; email: string; mfa?: boolean };

/**
 * A sign-in token. `mfa` marks tokens issued after an admin's two-factor check; those
 * expire after 12 hours instead of 7 days.
 */
export function signToken(user: { id: string; name: string; email: string }, options: { mfa?: boolean } = {}) {
  return jwt.sign(
    { id: user.id, name: user.name, email: user.email, ...(options.mfa ? { mfa: true } : {}) },
    JWT_SECRET,
    { expiresIn: options.mfa ? "12h" : "7d" },
  );
}

/** Verifies a sign-in token. Single-purpose tokens (like export links) are refused here. */
export function verifyToken(token: string) {
  const payload = jwt.verify(token, JWT_SECRET) as TokenPayload & { purpose?: string };
  if (payload.purpose) throw new Error("Not a sign-in token");
  return payload as TokenPayload;
}

/** A short-lived token for one download of the user's data. Can't be used to sign in. */
export function signExportToken(userId: string) {
  return jwt.sign({ id: userId, purpose: "export" }, JWT_SECRET, { expiresIn: "10m" });
}

export function verifyExportToken(token: string) {
  const payload = jwt.verify(token, JWT_SECRET) as { id?: string; purpose?: string };
  if (payload.purpose !== "export" || !payload.id) throw new Error("Not an export token");
  return payload.id;
}

/** The status in force right now: a MUTED/SUSPENDED status whose end date has passed counts as ACTIVE. */
export function effectiveStatus(user: { status: UserStatus; statusUntil: Date | null }): UserStatus {
  if (
    (user.status === "MUTED" || user.status === "SUSPENDED") &&
    user.statusUntil &&
    user.statusUntil.getTime() <= Date.now()
  ) {
    return "ACTIVE";
  }
  return user.status;
}

/** Suspended and banned accounts may not use the app at all. */
export function isLockedOut(status: UserStatus) {
  return status === "SUSPENDED" || status === "BANNED";
}

/** Muted accounts can read but not post (messages, images, new rooms). */
export function canPost(status: UserStatus) {
  return status === "ACTIVE";
}

export function lockedOutResponse(user: { status: UserStatus; statusUntil: Date | null }) {
  const status = effectiveStatus(user);
  return {
    error:
      status === "BANNED"
        ? "This account has been banned."
        : "This account is suspended" +
          (user.statusUntil ? ` until ${user.statusUntil.toISOString()}.` : "."),
    code: status === "BANNED" ? "ACCOUNT_BANNED" : "ACCOUNT_SUSPENDED",
    status,
    until: status === "SUSPENDED" ? user.statusUntil : null,
  };
}

/** Loads the account behind a token, for the per-request status check. */
export function findAccount(id: string) {
  return prisma.user.findUnique({
    where: { id },
    select: { id: true, name: true, email: true, role: true, status: true, statusUntil: true },
  });
}

export function isMember(userId: string, roomId: string) {
  return prisma.roomMember
    .findUnique({ where: { userId_roomId: { userId, roomId } }, select: { id: true } })
    .then(Boolean);
}

/** Public rooms are open to everyone; private rooms only to their members. */
export async function canAccessRoom(userId: string, room: Pick<Room, "id" | "privacy">) {
  return room.privacy === "Public" || isMember(userId, room.id);
}

/** Adds the user to the room once, keeping the room's member count in step. */
export async function ensureMembership(userId: string, roomId: string) {
  if (await isMember(userId, roomId)) return;
  try {
    await prisma.$transaction([
      prisma.roomMember.create({ data: { userId, roomId } }),
      prisma.room.update({ where: { id: roomId }, data: { members: { increment: 1 } } }),
    ]);
  } catch (error) {
    // Another request added the same membership first.
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") return;
    throw error;
  }
}
