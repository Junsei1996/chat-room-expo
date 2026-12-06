import type { ClientToServerEvents, ServerToClientEvents } from "@chatflow/shared";
import { io, type Socket } from "socket.io-client";

import { API_BASE_URL } from "@/services/api";
import { getDeviceIdentity } from "@/services/device";

export type { SendMessagePayload, SendMessageResult } from "@chatflow/shared";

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
    // A function, so the device id (read asynchronously) is included on every (re)connect.
    auth: (send) => {
      getDeviceIdentity().then(
        ({ deviceId, platform }) => send({ token, deviceId, platform }),
        () => send({ token }),
      );
    },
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
