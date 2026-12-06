/**
 * Who has each room open right now, kept in the socket server's memory (single api process).
 * Counts distinct people, so someone with the room open on two devices counts once.
 */
const presence = new Map<string, Map<string, string>>(); // roomId -> socketId -> userId

export function enterRoom(roomId: string, socketId: string, userId: string) {
  let sockets = presence.get(roomId);
  if (!sockets) presence.set(roomId, (sockets = new Map()));
  sockets.set(socketId, userId);
}

/** Returns whether the socket was in the room. */
export function leaveRoom(roomId: string, socketId: string) {
  const sockets = presence.get(roomId);
  if (!sockets?.delete(socketId)) return false;
  if (sockets.size === 0) presence.delete(roomId);
  return true;
}

/** Removes a disconnected socket everywhere; returns the rooms it was in. */
export function leaveAllRooms(socketId: string) {
  const left: string[] = [];
  for (const roomId of [...presence.keys()]) {
    if (leaveRoom(roomId, socketId)) left.push(roomId);
  }
  return left;
}

export function onlineCount(roomId: string) {
  const sockets = presence.get(roomId);
  return sockets ? new Set(sockets.values()).size : 0;
}
