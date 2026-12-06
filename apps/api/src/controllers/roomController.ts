import { isRoomLevel, type Room as RoomPayload } from "@chatflow/shared";
import type { Prisma, Room } from "@prisma/client";
import { randomInt } from "crypto";
import { Request, Response } from "express";
import { isLanguageCode, languagesMatching, parseLearningLevels } from "../languages";
import { prisma } from "../prisma";
import { canAccessRoom, canPost, ensureMembership } from "../services/access";
import { REPLY_TO_INCLUDE, serializeMessage } from "../services/messages";
import { onlineCount } from "../services/presence";

const PRIVACY_VALUES = ["Public", "Private"] as const;

// No 0/O or 1/I/L, so codes are easy to read out and type.
const CODE_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
const CODE_LENGTH = 8;

// In-memory limit on join-by-code attempts so codes can't be brute-forced.
const JOIN_ATTEMPTS_PER_WINDOW = 10;
const JOIN_WINDOW_MS = 60_000;
const joinAttempts = new Map<string, { count: number; resetAt: number }>();

function tooManyJoinAttempts(userId: string) {
  const now = Date.now();
  const entry = joinAttempts.get(userId);
  if (!entry || entry.resetAt <= now) {
    joinAttempts.set(userId, { count: 1, resetAt: now + JOIN_WINDOW_MS });
    return false;
  }
  entry.count += 1;
  return entry.count > JOIN_ATTEMPTS_PER_WINDOW;
}

/** The room as the app sees it: sponsor fields grouped, click counts left out. */
export function serializeRoom({ sponsorName, sponsorUrl, sponsorClicks: _clicks, ...room }: Room): RoomPayload {
  return {
    ...room,
    baseLanguage: room.baseLanguage as RoomPayload["baseLanguage"],
    targetLanguage: room.targetLanguage as RoomPayload["targetLanguage"],
    privacy: room.privacy as RoomPayload["privacy"],
    online: onlineCount(room.id),
    lastMessage: room.lastMessage ?? "",
    lastMessageAt: room.lastMessageAt?.toISOString() ?? null,
    closedAt: room.closedAt?.toISOString() ?? null,
    sponsor: sponsorName && sponsorUrl ? { name: sponsorName, url: sponsorUrl } : null,
  };
}

// Sponsor taps count once per member, room and hour, so repeat taps don't inflate them.
const SPONSOR_CLICK_WINDOW_MS = 60 * 60 * 1000;
const sponsorClicks = new Map<string, number>();

function generateRoomCode() {
  let code = "";
  for (let i = 0; i < CODE_LENGTH; i++) {
    code += CODE_ALPHABET[randomInt(CODE_ALPHABET.length)];
  }
  return code;
}

/**
 * Lists rooms the user can see: public rooms plus private rooms they belong to.
 * Query: search, scope=for-you (rooms matching the user's languages), base, target, level.
 */
export async function getRooms(req: Request, res: Response) {
  const userId = req.user!.id;
  const search = String(req.query.search || "").trim().slice(0, 100);
  const { scope, base, target, level } = req.query;

  // Open public rooms, plus open private rooms the user belongs to.
  const and: Prisma.RoomWhereInput[] = [
    { closedAt: null },
    { OR: [{ privacy: "Public" }, { membersList: { some: { userId } } }] },
  ];

  if (search) {
    const languageCodes = languagesMatching(search);
    and.push({
      OR: [
        { name: { contains: search, mode: "insensitive" } },
        { description: { contains: search, mode: "insensitive" } },
        ...(languageCodes.length > 0
          ? [{ baseLanguage: { in: languageCodes } }, { targetLanguage: { in: languageCodes } }]
          : []),
      ],
    });
  }

  if (scope === "for-you") {
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { nativeLanguages: true, learningLanguages: true, learningLevels: true },
    });
    // Without a language profile there is nothing to match on, so show everything.
    if (user && user.nativeLanguages.length > 0 && user.learningLanguages.length > 0) {
      // Each learning language at the user's level there (or all-levels rooms); any level if unset.
      const levels = parseLearningLevels(user.learningLevels, user.learningLanguages);
      and.push({
        baseLanguage: { in: user.nativeLanguages },
        OR: user.learningLanguages.map((code) => {
          const levelThere = levels[code as keyof typeof levels];
          return levelThere
            ? { targetLanguage: code, level: { in: [levelThere, "MIXED" as const] } }
            : { targetLanguage: code };
        }),
      });
    }
  }

  if (isLanguageCode(base)) and.push({ baseLanguage: base });
  if (isLanguageCode(target)) and.push({ targetLanguage: target });
  // A learner level includes all-levels rooms too.
  if (isRoomLevel(level)) and.push({ level: level === "MIXED" ? "MIXED" : { in: [level, "MIXED"] } });

  const rooms = await prisma.room.findMany({
    where: { AND: and },
    // Most recently active first (§3.4); rooms without messages yet by newest.
    orderBy: [{ lastMessageAt: { sort: "desc", nulls: "last" } }, { createdAt: "desc" }],
    take: 200,
  });

  return res.json(rooms.map(serializeRoom));
}

/** Looks up a room by its invite code and adds the user as a member. */
export async function joinRoomByCode(req: Request, res: Response) {
  const userId = req.user!.id;
  const code = String(req.body?.code || "")
    .trim()
    .toUpperCase();

  if (!code) {
    return res.status(400).json({ error: "Room code is required", code: "ROOM_CODE_REQUIRED" });
  }
  if (tooManyJoinAttempts(userId)) {
    return res.status(429).json({ error: "Too many attempts. Wait a minute and try again.", code: "TOO_MANY_ATTEMPTS" });
  }

  const room = await prisma.room.findUnique({ where: { code } });
  if (!room) {
    return res.status(404).json({ error: "Room code not found", code: "ROOM_CODE_NOT_FOUND" });
  }
  if (room.closedAt) {
    return res.status(403).json({ error: "This room is closed", code: "ROOM_CLOSED" });
  }

  await ensureMembership(userId, room.id);
  // Reload so the response includes the updated member count.
  return res.json(serializeRoom(await prisma.room.findUniqueOrThrow({ where: { id: room.id } })));
}

export async function getRoomById(req: Request, res: Response) {
  const room = await prisma.room.findUnique({ where: { id: String(req.params.id) } });

  // Private rooms the user can't access look the same as missing ones.
  if (!room || !(await canAccessRoom(req.user!.id, room))) {
    return res.status(404).json({ error: "Room not found", code: "ROOM_NOT_FOUND" });
  }

  return res.json(serializeRoom(room));
}

/** POST /api/rooms/:id/sponsor-click: a member tapped the sponsor link (counted, no per-member record kept). */
export async function recordSponsorClick(req: Request, res: Response) {
  const room = await prisma.room.findUnique({ where: { id: String(req.params.id) } });
  if (!room || !room.sponsorName || !(await canAccessRoom(req.user!.id, room))) {
    return res.status(404).json({ error: "Room not found", code: "ROOM_NOT_FOUND" });
  }
  const key = `${req.user!.id}:${room.id}`;
  const now = Date.now();
  if ((sponsorClicks.get(key) ?? 0) > now) return res.status(204).end();
  sponsorClicks.set(key, now + SPONSOR_CLICK_WINDOW_MS);
  if (sponsorClicks.size > 50_000) {
    for (const [entry, until] of sponsorClicks) if (until <= now) sponsorClicks.delete(entry);
  }
  await prisma.room.update({ where: { id: room.id }, data: { sponsorClicks: { increment: 1 } } });
  return res.status(204).end();
}

export async function getRoomMessages(req: Request, res: Response) {
  const roomId = String(req.params.id);
  const room = await prisma.room.findUnique({ where: { id: roomId } });

  if (!room || !(await canAccessRoom(req.user!.id, room))) {
    return res.status(404).json({ error: "Room not found", code: "ROOM_NOT_FOUND" });
  }

  const userId = req.user!.id;
  const blocked = await prisma.userBlock.findMany({
    where: { blockerId: userId },
    select: { blockedId: true },
  });

  // Everyone sees delivered messages; senders also see their own blocked or hidden ones.
  // Messages from people this user blocked are left out.
  // Paging: the newest `limit` messages, or the ones just before `?before=<messageId>`.
  const limit = Math.min(Math.max(Number(req.query.limit) || 50, 1), 100);
  const beforeId = typeof req.query.before === "string" ? req.query.before : null;
  const before = beforeId
    ? await prisma.message.findFirst({ where: { id: beforeId, roomId }, select: { id: true, createdAt: true } })
    : null;

  const newestFirst = await prisma.message.findMany({
    where: {
      roomId,
      senderId: { notIn: blocked.map((block) => block.blockedId) },
      AND: [
        { OR: [{ status: "SENT" }, { status: { in: ["BLOCKED", "HIDDEN"] }, senderId: userId }] },
        ...(before
          ? [{ OR: [{ createdAt: { lt: before.createdAt } }, { createdAt: before.createdAt, id: { lt: before.id } }] }]
          : []),
      ],
    },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: limit,
    include: {
      sender: { select: { id: true, name: true, isBot: true } },
      review: { select: { status: true } },
      replyTo: REPLY_TO_INCLUDE,
    },
  });

  // Oldest first, as the app displays them.
  return res.json(newestFirst.reverse().map((message) => serializeMessage(message, message.sender)));
}

export async function createRoom(req: Request, res: Response) {
  const userId = req.user!.id;
  if (!canPost(req.user!.status)) {
    return res.status(403).json({ error: "Your account is muted and can't create rooms right now.", code: "ACCOUNT_MUTED" });
  }

  const name = typeof req.body?.name === "string" ? req.body.name.trim() : "";
  const description = typeof req.body?.description === "string" ? req.body.description.trim() : "";
  const { baseLanguage, targetLanguage, level, privacy } = req.body ?? {};

  if (!name || !description || !privacy) {
    return res.status(400).json({ error: "Missing required fields", code: "MISSING_FIELDS" });
  }
  if (!PRIVACY_VALUES.includes(privacy)) {
    return res.status(400).json({ error: "Privacy must be Public or Private", code: "INVALID_PRIVACY" });
  }
  if (!isLanguageCode(baseLanguage) || !isLanguageCode(targetLanguage)) {
    return res.status(400).json({ error: "Choose supported languages for the room", code: "INVALID_ROOM_LANGUAGES" });
  }
  if (baseLanguage === targetLanguage) {
    return res.status(400).json({ error: "The room's two languages must be different", code: "SAME_ROOM_LANGUAGES" });
  }
  if (!isRoomLevel(level)) {
    return res.status(400).json({ error: "Choose a level for the room", code: "INVALID_LEVEL" });
  }
  if (name.length > 60 || description.length > 300) {
    return res.status(400).json({ error: "Name or description is too long", code: "ROOM_FIELDS_TOO_LONG" });
  }

  // Retry on the rare chance a random code is already taken.
  for (let attempt = 0; attempt < 5; attempt++) {
    const code = generateRoomCode();
    if (await prisma.room.findUnique({ where: { code }, select: { id: true } })) continue;

    const room = await prisma.room.create({
      data: {
        name,
        description,
        baseLanguage,
        targetLanguage,
        level,
        privacy,
        code,
        members: 1,
        membersList: { create: { userId } },
      },
    });
    return res.status(201).json(serializeRoom(room));
  }

  return res.status(500).json({ error: "Could not create a room code. Please try again.", code: "SERVER_ERROR" });
}
