import type { BlockCategory, Message as MessagePayload } from "@chatflow/shared";
import type { Message, Prisma, ReviewRequest } from "@prisma/client";

/** Prisma `include` that loads what serializeMessage needs for a reply preview. */
export const REPLY_TO_INCLUDE = {
  select: {
    id: true,
    text: true,
    image: true,
    status: true,
    senderId: true,
    sender: { select: { id: true, name: true, isBot: true } },
  },
} satisfies Prisma.Message$replyToArgs;

type ReplyTarget = Pick<Message, "id" | "text" | "image" | "status" | "senderId"> & {
  sender: { id: string; name: string; isBot: boolean };
};

const STATUS_BY_DB = { SENT: "sent", BLOCKED: "blocked", HIDDEN: "hidden" } as const;

/**
 * The message shape the app receives (mirrors `Message` in services/api.ts).
 * Moderation details are only included for the sender's own blocked messages.
 */
export function serializeMessage(
  message: Message & {
    review?: Pick<ReviewRequest, "status"> | null;
    replyTo?: ReplyTarget | null;
  },
  sender: { id: string; name: string; isBot?: boolean },
): MessagePayload {
  const blocked = message.status === "BLOCKED";
  const replyTo = message.replyTo;
  return {
    id: message.id,
    clientId: message.clientId,
    roomId: message.roomId,
    userId: message.senderId,
    content: message.text,
    imageUrl: message.image,
    type: message.image ? "image" : "text",
    createdAt: message.createdAt.toISOString(),
    status: STATUS_BY_DB[message.status],
    moderation: blocked
      ? {
          category: (message.moderationCategory ?? "OTHER") as BlockCategory,
          reviewStatus: message.review?.status ?? "NONE",
        }
      : undefined,
    // A preview of the quoted message, unless it has since been blocked or hidden.
    replyTo: message.replyToId
      ? replyTo && replyTo.status === "SENT"
        ? {
            id: replyTo.id,
            userId: replyTo.senderId,
            userName: replyTo.sender.name,
            ...(replyTo.sender.isBot ? { userIsBot: true } : {}),
            content: replyTo.text ? replyTo.text.slice(0, 160) : null,
            type: replyTo.image ? "image" : "text",
          }
        : { id: message.replyToId, unavailable: true }
      : undefined,
    user: { id: sender.id, name: sender.name, ...(sender.isBot ? { isBot: true } : {}) },
  };
}
