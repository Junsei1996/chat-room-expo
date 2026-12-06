import type { ClientToServerEvents, SendMessageResult, ServerToClientEvents } from "@chatflow/shared";
import fs from "fs";
import type http from "http";
import path from "path";
import { Server } from "socket.io";
import { MESSAGE_MAX_LENGTH, UPLOADS_DIR } from "./config";
import { UPLOAD_FILENAME_PATTERN } from "./middleware/uploadMiddleware";
import { prisma } from "./prisma";
import {
  canAccessRoom,
  canPost,
  effectiveStatus,
  ensureMembership,
  findAccount,
  isLockedOut,
  isMember,
  verifyToken,
} from "./services/access";
import { isDeviceBanned, readDevice, recordDevice } from "./services/devices";
import { REPLY_TO_INCLUDE, serializeMessage } from "./services/messages";
import { enterRoom, leaveAllRooms, leaveRoom, onlineCount } from "./services/presence";
import { getModerationPolicy } from "./services/meta";
import { moderateMessage } from "./services/moderation";
import { recordStrike, standingPayload, type Standing } from "./services/strikes";

type SocketData = {
  user: { id: string; name: string };
  /** Hash of the app install's device id, when the app sent one (services/devices.ts). */
  deviceId: string | null;
};

const MIME_BY_EXTENSION: Record<string, string> = {
  jpg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
  gif: "image/gif",
  heic: "image/heic",
  heif: "image/heif",
};

// Recent send times per user, for the message rate limit.
const recentSends = new Map<string, number[]>();

function rateLimited(userId: string, limit: { messagesPerWindow: number; rateWindowSeconds: number }) {
  const now = Date.now();
  const recent = (recentSends.get(userId) ?? []).filter((time) => now - time < limit.rateWindowSeconds * 1000);
  if (recent.length >= limit.messagesPerWindow) {
    recentSends.set(userId, recent);
    return true;
  }
  recent.push(now);
  recentSends.set(userId, recent);
  return false;
}

/** Tells all of a user's open sockets about a status change, and disconnects them if locked out. */
export function notifyAccountStatus(userId: string, standing: Standing) {
  io.to(`user:${userId}`).emit("account-status", standingPayload(standing));
  if (isLockedOut(standing.status)) {
    io.in(`user:${userId}`).disconnectSockets(true);
  }
}

/** Disconnects every open socket on a device that was just banned. */
export function disconnectDevice(deviceId: string) {
  io.in(`device:${deviceId}`).disconnectSockets(true);
}

let io: Server<ClientToServerEvents, ServerToClientEvents, Record<string, never>, SocketData>;
function emitRoomPresence(roomId: string) {
  io.to(roomId).emit("room-presence", { roomId, onlineCount: onlineCount(roomId) });
}

/**
 * The stored file behind an image URL, if it's one this server uploaded.
 * Messages can't point at images anywhere else.
 */
function ownUploadPath(imageUrl: string) {
  let pathname: string;
  try {
    pathname = new URL(imageUrl).pathname;
  } catch {
    return null;
  }
  const match = /^\/uploads\/([^/]+)$/.exec(pathname);
  if (!match || !UPLOAD_FILENAME_PATTERN.test(match[1])) return null;
  const filePath = path.join(UPLOADS_DIR, match[1]);
  return fs.existsSync(filePath) ? filePath : null;
}

export function initSocket(server: http.Server) {
  io = new Server<ClientToServerEvents, ServerToClientEvents, Record<string, never>, SocketData>(server, {
    cors: {
      origin: true,
      credentials: true,
    },
    maxHttpBufferSize: 64 * 1024,
  });

  io.use(async (socket, next) => {
    const token = socket.handshake.auth?.token as string | undefined;
    if (!token) {
      return next(new Error("Authentication required"));
    }

    try {
      const { id } = verifyToken(token);
      const account = await findAccount(id);
      if (!account) {
        return next(new Error("Account not found"));
      }
      if (isLockedOut(effectiveStatus(account))) {
        return next(new Error("Account suspended"));
      }
      const device = readDevice(socket.handshake.auth?.deviceId, socket.handshake.auth?.platform);
      if (await isDeviceBanned(device)) {
        return next(new Error("Device banned"));
      }
      void recordDevice(account.id, device);
      socket.data.user = { id: account.id, name: account.name };
      socket.data.deviceId = device?.id ?? null;
      next();
    } catch {
      next(new Error("Invalid token"));
    }
  });

  io.on("connection", (socket) => {
    // A per-user channel, so status changes reach every device the user is on.
    socket.join(`user:${socket.data.user.id}`);
    // A per-device channel, so a device ban disconnects it at once.
    if (socket.data.deviceId) socket.join(`device:${socket.data.deviceId}`);

    socket.on("join-room", async (payload: { roomId?: unknown }) => {
      const roomId = typeof payload?.roomId === "string" ? payload.roomId : "";
      if (!roomId) return;

      try {
        const userId = socket.data.user.id as string;
        const room = await prisma.room.findUnique({
          where: { id: roomId },
          select: { id: true, privacy: true, closedAt: true },
        });
        // Private rooms need a membership, which joining by code creates.
        if (!room || !(await canAccessRoom(userId, room))) return;

        // Closed rooms stay readable for their members but take no new ones.
        if (room.closedAt) {
          if (!(await isMember(userId, roomId))) return;
        } else {
          await ensureMembership(userId, roomId);
        }
        socket.join(roomId);
        enterRoom(roomId, socket.id, userId);
        emitRoomPresence(roomId);
      } catch (error) {
        console.error("join-room failed", error);
      }
    });

    socket.on("leave-room", (payload: { roomId?: unknown }) => {
      const roomId = typeof payload?.roomId === "string" ? payload.roomId : "";
      if (!roomId) return;
      socket.leave(roomId);
      if (leaveRoom(roomId, socket.id)) emitRoomPresence(roomId);
    });

    socket.on(
      "send-message",
      async (
        payload: {
          roomId?: unknown;
          clientId?: unknown;
          replyToId?: unknown;
          content?: unknown;
          imageUrl?: unknown;
        },
        ack?: (result: SendMessageResult) => void,
      ) => {
        const reply = typeof ack === "function" ? ack : () => {};
        const roomId = typeof payload?.roomId === "string" ? payload.roomId : "";
        const clientId =
          typeof payload?.clientId === "string" ? payload.clientId.slice(0, 64) : null;
        const content = typeof payload?.content === "string" ? payload.content.trim() : "";
        const imageUrl = typeof payload?.imageUrl === "string" ? payload.imageUrl : "";
        const requestedReplyTo = typeof payload?.replyToId === "string" ? payload.replyToId : null;

        // join-room only succeeds for rooms the user can access.
        if (!roomId || !socket.rooms.has(roomId)) return reply({ status: "rejected", code: "NOT_IN_ROOM" });
        if (!content && !imageUrl) return reply({ status: "rejected", code: "INVALID_MESSAGE" });
        if (content.length > MESSAGE_MAX_LENGTH) return reply({ status: "rejected", code: "MESSAGE_TOO_LONG" });
        const imagePath = imageUrl ? ownUploadPath(imageUrl) : null;
        if (imageUrl && !imagePath) return reply({ status: "rejected", code: "INVALID_IMAGE_TYPE" });

        try {
          // Re-check on every send so a mute or ban applies mid-session.
          const account = await prisma.user.findUnique({ where: { id: socket.data.user.id } });
          if (!account) return reply({ status: "rejected", code: "ACCOUNT_NOT_FOUND" });
          const status = effectiveStatus(account);
          if (isLockedOut(status)) {
            reply({ status: "rejected", code: status === "BANNED" ? "ACCOUNT_BANNED" : "ACCOUNT_SUSPENDED" });
            socket.disconnect(true);
            return;
          }
          if (!canPost(status)) {
            return reply({ status: "rejected", code: "ACCOUNT_MUTED", until: account.statusUntil?.toISOString() ?? null });
          }
          if (rateLimited(account.id, await getModerationPolicy())) return reply({ status: "rejected", code: "RATE_LIMITED" });

          const room = await prisma.room.findUnique({
            where: { id: roomId },
            select: { baseLanguage: true, targetLanguage: true, closedAt: true },
          });
          if (!room) return reply({ status: "rejected", code: "ROOM_NOT_FOUND" });
          if (room.closedAt) return reply({ status: "rejected", code: "ROOM_CLOSED" });

          // Replies must point at a delivered message in the same room; otherwise send without the quote.
          const replyToId = requestedReplyTo
            ? ((
                await prisma.message.findFirst({
                  where: { id: requestedReplyTo, roomId, status: "SENT" },
                  select: { id: true },
                })
              )?.id ?? null)
            : null;

          const extension = imagePath ? path.extname(imagePath).slice(1) : "";
          const verdict = await moderateMessage({
            text: content || null,
            image: imagePath
              ? { data: await fs.promises.readFile(imagePath), mimeType: MIME_BY_EXTENSION[extension] ?? "image/jpeg" }
              : null,
            accountCreatedAt: account.createdAt,
            context: room,
          });

          const sender = { id: account.id, name: account.name };

          if (!verdict.allowed) {
            // Stored so the sender can see why and ask for a review; never broadcast.
            const blocked = await prisma.message.create({
              data: {
                roomId,
                senderId: account.id,
                clientId,
                text: content || null,
                image: imageUrl || null,
                replyToId,
                status: "BLOCKED",
                moderationCategory: verdict.category,
                moderationReason: verdict.reason,
              },
              include: { replyTo: REPLY_TO_INCLUDE },
            });
            const { standing, statusChanged } = await recordStrike({
              userId: account.id,
              messageId: blocked.id,
              category: verdict.category,
              weight: verdict.strikeWeight,
              severe: verdict.severe,
            });
            reply({
              status: "blocked",
              message: serializeMessage(blocked, sender),
              standing: standingPayload(standing),
              strikeAdded: verdict.strikeWeight > 0,
            });
            if (statusChanged) notifyAccountStatus(account.id, standing);
            return;
          }

          const message = await prisma.message.create({
            data: {
              roomId,
              senderId: account.id,
              clientId,
              text: content || null,
              image: imageUrl || null,
              replyToId,
            },
            include: { replyTo: REPLY_TO_INCLUDE },
          });

          await prisma.room.update({
            where: { id: roomId },
            data: {
              // No text for photo-only messages: the app shows a translated "Photo" label.
              lastMessage: content ? content.slice(0, 200) : null,
              lastMessageAt: message.createdAt,
            },
          });

          const serialized = serializeMessage(message, sender);
          reply({ status: "sent", message: serialized });
          io.to(roomId).emit("new-message", serialized);
        } catch (error) {
          console.error("send-message failed", error);
          reply({ status: "rejected", code: "SERVER_ERROR" });
        }
      },
    );

    socket.on("disconnect", () => {
      for (const roomId of leaveAllRooms(socket.id)) emitRoomPresence(roomId);
    });
  });
}

export function getIo() {
  if (!io) {
    throw new Error("Socket.io is not initialized");
  }
  return io;
}
