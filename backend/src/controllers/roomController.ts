import type { Prisma, RoomLevel } from "@prisma/client";
import { randomInt } from "crypto";
import { Request, Response } from "express";
import { isLanguageCode, languagesMatching } from "../languages";
import { prisma } from "../prisma";
import { canAccessRoom, canPost, ensureMembership } from "../services/access";
import { REPLY_TO_INCLUDE, serializeMessage } from "../services/messages";

const PRIVACY_VALUES = ["Public", "Private"] as const;
const LEVELS: RoomLevel[] = ["BEGINNER", "INTERMEDIATE", "ADVANCED", "MIXED"];

function isLevel(value: unknown): value is RoomLevel {
  return typeof value === "string" && (LEVELS as string[]).includes(value);
}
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

  const and: Prisma.RoomWhereInput[] = [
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
      select: { nativeLanguages: true, learningLanguages: true },
    });
    // Without a language profile there is nothing to match on, so show everything.
    if (user && user.nativeLanguages.length > 0 && user.learningLanguages.length > 0) {
      and.push({
        baseLanguage: { in: user.nativeLanguages },
        targetLanguage: { in: user.learningLanguages },
      });
    }
  }

  if (isLanguageCode(base)) and.push({ baseLanguage: base });
  if (isLanguageCode(target)) and.push({ targetLanguage: target });
  if (isLevel(level)) and.push({ level });

  const rooms = await prisma.room.findMany({
    where: { AND: and },
    orderBy: { createdAt: "desc" },
    take: 200,
  });

  return res.json(rooms);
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

  await ensureMembership(userId, room.id);
  // Reload so the response includes the updated member count.
  return res.json(await prisma.room.findUnique({ where: { id: room.id } }));
}

export async function getRoomById(req: Request, res: Response) {
  const room = await prisma.room.findUnique({ where: { id: String(req.params.id) } });

  // Private rooms the user can't access look the same as missing ones.
  if (!room || !(await canAccessRoom(req.user!.id, room))) {
    return res.status(404).json({ error: "Room not found", code: "ROOM_NOT_FOUND" });
  }

  return res.json(room);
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
  const messages = await prisma.message.findMany({
    where: {
      roomId,
      senderId: { notIn: blocked.map((block) => block.blockedId) },
      OR: [{ status: "SENT" }, { status: { in: ["BLOCKED", "HIDDEN"] }, senderId: userId }],
    },
    orderBy: { createdAt: "asc" },
    include: {
      sender: { select: { id: true, name: true } },
      review: { select: { status: true } },
      replyTo: REPLY_TO_INCLUDE,
    },
  });

  return res.json(messages.map((message) => serializeMessage(message, message.sender)));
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
  if (!isLevel(level)) {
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
        lastMessage: "Room created and ready to join.",
        lastActive: "Just now",
        members: 1,
        online: 0,
        membersList: { create: { userId } },
      },
    });
    return res.status(201).json(room);
  }

  return res.status(500).json({ error: "Could not create a room code. Please try again.", code: "SERVER_ERROR" });
}
