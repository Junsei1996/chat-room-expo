import type {
  AppMetadata,
  BlockedUser,
  FlagReason,
  LanguageCode,
  Message,
  ReviewStatus,
  Room,
  RoomCreateInput,
  RoomFilters,
  StandingDetails,
  User,
} from "@chatflow/shared";
import axios from "axios";

// Shapes are defined once in @chatflow/shared (packages/shared) and re-exported for the app.
export type {
  AccountStatus,
  Ad,
  AdPlacement,
  AppMetadata,
  BlockCategory,
  BlockedUser,
  FlagReason,
  Message,
  MessageStatus,
  MessageUser,
  ReplyPreview,
  ReviewStatus,
  Room,
  RoomCreateInput,
  RoomFilters,
  RoomPrivacy,
  Standing,
  StandingDetails,
  User,
} from "@chatflow/shared";

// Local LAN address used during development (simulator / device on same network).
// Change this to your machine's IP when testing on a physical device.
const DEV_API_URL = "http://192.168.100.128:4000";

// In production builds set EXPO_PUBLIC_API_URL to your deployed backend URL
// (e.g. https://api.yourdomain.com). It is inlined by Expo at build time.
export const API_BASE_URL = process.env.EXPO_PUBLIC_API_URL ?? DEV_API_URL;

export const api = axios.create({
  baseURL: `${API_BASE_URL}/api`,
  timeout: 10000,
  headers: {
    "Content-Type": "application/json",
  },
});

export function setAuthToken(token: string | null) {
  if (token) {
    api.defaults.headers.common.Authorization = `Bearer ${token}`;
  } else {
    delete api.defaults.headers.common.Authorization;
  }
}

export async function loginRequest(email: string, password: string) {
  const response = await api.post("/auth/login", { email, password });
  return response.data as { user: User; token: string };
}

export async function registerRequest(
  name: string,
  email: string,
  password: string,
  ageConfirmed: boolean,
) {
  const response = await api.post("/auth/register", {
    name,
    email,
    password,
    ageConfirmed,
  });
  return response.data as { user: User; token: string };
}

export async function getMe() {
  const response = await api.get("/me");
  return response.data as User;
}

export async function updateMyLanguages(
  nativeLanguages: LanguageCode[],
  learningLanguages: LanguageCode[],
) {
  const response = await api.put("/me/languages", { nativeLanguages, learningLanguages });
  return response.data as User;
}

export async function getRooms(filters: RoomFilters = {}) {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(filters)) {
    if (value) params.set(key, value);
  }
  const response = await api.get(`/rooms?${params.toString()}`);
  return response.data as Room[];
}

export async function getRoomById(roomId: string) {
  const response = await api.get(`/rooms/${roomId}`);
  return response.data as Room;
}

/** Joins the room with this invite code (needed for private rooms) and returns it. */
export async function joinRoomByCode(code: string) {
  const response = await api.post("/rooms/join", { code });
  return response.data as Room;
}

export async function createRoom(data: RoomCreateInput) {
  const response = await api.post("/rooms", data);
  return response.data as Room;
}

export async function getRoomMessages(roomId: string) {
  const response = await api.get(`/rooms/${roomId}/messages`);
  return response.data as Message[];
}

export async function getStanding() {
  const response = await api.get("/me/standing");
  return response.data as StandingDetails;
}

/** Asks a moderator to review one of your blocked messages. */
export async function requestReview(messageId: string) {
  const response = await api.post(`/messages/${messageId}/review`);
  return response.data as { reviewStatus: ReviewStatus };
}

/** Reports someone else's message. `hidden` is true when this report hid it for everyone. */
export async function flagMessage(messageId: string, reason: FlagReason, note?: string) {
  const response = await api.post(`/messages/${messageId}/flag`, { reason, note });
  return response.data as { hidden: boolean };
}

export async function blockUser(userId: string) {
  await api.post(`/users/${userId}/block`);
}

export async function unblockUser(userId: string) {
  await api.delete(`/users/${userId}/block`);
}

export async function getBlockedUsers() {
  const response = await api.get("/me/blocks");
  return response.data as BlockedUser[];
}

export async function getMetadata() {
  const response = await api.get("/meta");
  return response.data as AppMetadata;
}

/** Records an ad impression or click. Fire-and-forget: tracking never blocks the UI. */
export function trackAdEvent(adId: string, type: "impression" | "click") {
  api.post(`/ads/${adId}/${type}`).catch(() => {});
}

export async function uploadImage(uri: string) {
  const formData = new FormData();
  const fileName = uri.split("/").pop() || "image.jpg";
  const fileType = `image/${fileName.split(".").pop() ?? "jpg"}`;

  formData.append("image", {
    uri,
    name: fileName,
    type: fileType,
  } as any);

  const response = await api.post("/upload", formData, {
    headers: {
      "Content-Type": "multipart/form-data",
    },
  });

  return response.data.url as string;
}
