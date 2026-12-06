/** Socket.IO event types, shared by the mobile client and the api server. */
import type { Message, Standing } from "./api";
import type { ErrorCode } from "./errors";

export type SendMessagePayload = {
  roomId: string;
  /** Temporary id the server echoes back, to match the optimistic message. */
  clientId: string;
  /** Id of the message being replied to (same room). */
  replyToId?: string;
  content?: string;
  imageUrl?: string;
};

/** The server's answer to send-message. */
export type SendMessageResult =
  | { status: "sent"; message: Message }
  | { status: "blocked"; message: Message; standing: Standing; strikeAdded: boolean }
  | { status: "rejected"; code: ErrorCode; until?: string | null };

export type ClientToServerEvents = {
  "join-room": (payload: { roomId: string }) => void;
  "leave-room": (payload: { roomId: string }) => void;
  "send-message": (payload: SendMessagePayload, ack: (result: SendMessageResult) => void) => void;
};

export type ServerToClientEvents = {
  "new-message": (message: Message) => void;
  "room-presence": (payload: { roomId: string; onlineCount: number }) => void;
  /** The signed-in account was muted, suspended or banned (sent to all of the user's sockets). */
  "account-status": (payload: Standing) => void;
  /** A message was hidden after reports; remove it (its sender keeps it, marked hidden). */
  "message-hidden": (payload: { roomId: string; messageId: string }) => void;
  /** A moderator restored a blocked or hidden message; insert it at its original time. */
  "message-restored": (message: Message) => void;
};
