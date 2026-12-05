import { io, type Socket } from "socket.io-client";
import { API_BASE_URL, type Message, type Standing } from "@/services/api";

export type SendMessagePayload = {
  roomId: string;
  /** Temporary id the server echoes back, to match the optimistic message. */
  clientId: string;
  /** Id of the message being replied to (same room). */
  replyToId?: string;
  content?: string;
  imageUrl?: string;
};

/** The server's answer to send-message (backend/src/socket.ts `SendResult`). */
export type SendMessageResult =
  | { status: "sent"; message: Message }
  | { status: "blocked"; message: Message; standing: Standing; strikeAdded: boolean }
  | { status: "rejected"; code: string; until?: string | null };

type ClientToServerEvents = {
  "join-room": (payload: { roomId: string }) => void;
  "leave-room": (payload: { roomId: string }) => void;
  "send-message": (payload: SendMessagePayload, ack: (result: SendMessageResult) => void) => void;
};

type ServerToClientEvents = {
  "new-message": (message: Message) => void;
  "room-presence": (payload: { roomId: string; onlineCount: number }) => void;
  /** The signed-in account was muted, suspended or banned (sent to all of the user's sockets). */
  "account-status": (payload: Standing) => void;
  /** A message was hidden after reports; remove it (its sender keeps it, marked hidden). */
  "message-hidden": (payload: { roomId: string; messageId: string }) => void;
};

let socket: Socket<ServerToClientEvents, ClientToServerEvents> | null = null;
let currentToken: string | null = null;

export function getSocket(token: string) {
  if (socket && currentToken === token) {
    return socket;
  }

  disconnectSocket();
  currentToken = token;
  socket = io(API_BASE_URL, {
    transports: ["websocket"],
    auth: { token },
  });

  return socket;
}

export function disconnectSocket() {
  if (socket) {
    socket.disconnect();
    socket = null;
    currentToken = null;
  }
}
