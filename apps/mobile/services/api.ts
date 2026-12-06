import type {
  AiTextResult,
  CorrectionResult,
  AppMetadata,
  BlockedUser,
  FlagReason,
  LanguageCode,
  LearningLevels,
  Message,
  ReviewStatus,
  Room,
  RoomCreateInput,
  RoomFilters,
  StandingDetails,
  User,
} from "@chatflow/shared";
import axios from "axios";

import { getDeviceIdentity } from "@/services/device";

// Shapes are defined once in @chatflow/shared (packages/shared) and re-exported for the app.
export type {
  AccountStatus,
  Ad,
  AiTextResult,
  CorrectionResult,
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
  RoomSponsor,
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

// Every request carries the install's device id, so the server can enforce device bans.
api.interceptors.request.use(async (config) => {
  const { deviceId, platform } = await getDeviceIdentity();
  config.headers.set("X-Device-Id", deviceId);
  config.headers.set("X-Device-Platform", platform);
  return config;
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
  learningLevels: LearningLevels,
) {
  const response = await api.put("/me/languages", { nativeLanguages, learningLanguages, learningLevels });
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

/** How many messages one history request returns. */
export const MESSAGE_PAGE_SIZE = 50;

/** The newest messages, or the page just before `before` (a message id). Oldest first. */
export async function getRoomMessages(roomId: string, before?: string) {
  const params = new URLSearchParams({ limit: String(MESSAGE_PAGE_SIZE) });
  if (before) params.set("before", before);
  const response = await api.get(`/rooms/${roomId}/messages?${params.toString()}`);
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

/** A 10-minute link that downloads everything stored about the user (opened in the browser). */
export async function createExportLink() {
  const response = await api.post("/me/export");
  return response.data as { url: string };
}

/** Permanently deletes the signed-in account. Needs the password again. */
export async function deleteAccount(password: string) {
  await api.delete("/me", { data: { password } });
}

/** Public pages served by the api: privacy policy, terms and support. */
export function legalUrl(page: "privacy" | "terms" | "support") {
  return `${API_BASE_URL}/legal/${page}`;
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

/** Records a tap on a sponsored room's partner link. Fire-and-forget, like ad tracking. */
export function trackSponsorClick(roomId: string) {
  api.post(`/rooms/${roomId}/sponsor-click`).catch(() => {});
}

/** The message in the viewer's native language (cached on the server per language). */
export async function translateMessage(messageId: string) {
  const response = await api.post(`/messages/${messageId}/translate`, {}, { timeout: 20000 });
  return response.data as AiTextResult;
}

/** Grammar, vocabulary and idioms in a message, explained in the viewer's native language. */
export async function explainMessage(messageId: string) {
  const response = await api.post(`/messages/${messageId}/explain`, {}, { timeout: 20000 });
  return response.data as AiTextResult;
}

/** Checks a draft in the room's language before it's sent. Nothing is stored. */
export async function correctDraft(roomId: string, text: string) {
  const response = await api.post("/ai/correct", { roomId, text }, { timeout: 20000 });
  return response.data as CorrectionResult;
}
