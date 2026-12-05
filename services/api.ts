import type { LanguageCode, RoomLevel } from "@/constants/languages";
import axios from "axios";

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

export type User = {
  id: string;
  name: string;
  email: string;
  role?: "USER" | "ADMIN";
  /** Missing on sessions saved before languages existed; refreshed from /me on launch. */
  nativeLanguages?: LanguageCode[];
  learningLanguages?: LanguageCode[];
};

export type RoomPrivacy = "Public" | "Private";

export type Room = {
  id: string;
  name: string;
  description: string;
  /** Language members already speak. */
  baseLanguage: LanguageCode;
  /** Language the room is learning. */
  targetLanguage: LanguageCode;
  level: RoomLevel;
  members: number;
  online: number;
  lastMessage: string;
  lastActive: string;
  code: string;
  privacy: RoomPrivacy;
};

export type RoomCreateInput = {
  name: string;
  description: string;
  baseLanguage: LanguageCode;
  targetLanguage: LanguageCode;
  level: RoomLevel;
  privacy: RoomPrivacy;
};

export type RoomFilters = {
  search?: string;
  /** "for-you": rooms whose languages match the user's profile. */
  scope?: "for-you";
  base?: LanguageCode;
  target?: LanguageCode;
  level?: RoomLevel;
};

export type MessageUser = {
  id: string;
  name: string;
  username?: string;
};

/** Why moderation blocked a message (backend/src/services/moderation.ts). */
export type BlockCategory =
  | "CONTACT_INFO"
  | "HARASSMENT"
  | "HATE"
  | "SEXUAL"
  | "VIOLENCE"
  | "SCAM"
  | "CHILD_SAFETY"
  | "OTHER"
  | "NEW_ACCOUNT_LINK"
  | "NEW_ACCOUNT_IMAGE";

export type ReviewStatus = "NONE" | "PENDING" | "APPROVED" | "REJECTED";

/**
 * Delivery state. The server sends "sent", "blocked" or "hidden" (reported by several
 * members; only its sender still sees it). "sending" and "failed" only exist on the
 * device for messages that haven't been confirmed.
 */
export type MessageStatus = "sending" | "sent" | "failed" | "blocked" | "hidden";

/** Preview of the message being replied to, or a stub if it was since blocked or hidden. */
export type ReplyPreview =
  | { id: string; userId: string; userName: string; content: string | null; type: "text" | "image"; unavailable?: false }
  | { id: string; unavailable: true };

export type FlagReason = "SPAM" | "HARASSMENT" | "SEXUAL" | "HATE" | "CONTACT_INFO" | "SCAM" | "OTHER";

export type BlockedUser = { id: string; name: string; blockedAt: string };

export type Message = {
  id: string;
  /** The sender's temporary id, used to match an optimistic message with the server's copy. */
  clientId?: string | null;
  roomId: string;
  userId: string;
  content?: string | null;
  imageUrl?: string | null;
  type: "text" | "image";
  createdAt: string;
  status: MessageStatus;
  /** Only on the sender's own blocked messages. */
  moderation?: { category: BlockCategory; reviewStatus: ReviewStatus };
  replyTo?: ReplyPreview;
  user: MessageUser;
  isCurrentUser?: boolean;
};

export type AccountStatus = "ACTIVE" | "MUTED" | "SUSPENDED" | "BANNED";

export type Standing = {
  status: AccountStatus;
  until: string | null;
  activeStrikes: number;
  strikeLimit: number;
};

export type StandingDetails = Standing & {
  strikeExpiryDays: number;
  strikes: { id: string; category: BlockCategory; weight: number; createdAt: string; expiresAt: string }[];
};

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

export type AdPlacement = "rooms-banner" | "launch-dialog";

/** A directly sold ad from /api/meta (backend/src/services/meta.ts). */
export type Ad = {
  id: string;
  placement: AdPlacement;
  advertiser: string;
  title: string;
  body: string | null;
  imageUrl: string;
  ctaText: string;
  clickUrl: string;
  /** Language codes the ad targets; empty means everyone. */
  targetLanguages: string[];
  startsAt: string;
  endsAt: string;
  priority: number;
  /** Frequency cap for dialogs; null means once per launch. */
  maxImpressionsPerDayPerUser: number | null;
};

/** App config, feature flags and ads, controlled from the admin panel. */
export type AppMetadata = {
  minSupportedVersion: string;
  updateUrl: { ios: string | null; android: string | null };
  maintenance: { enabled: boolean; message: string | null };
  features: { imageMessages: boolean; aiTranslate: boolean; aiCorrect: boolean; aiExplain: boolean };
  moderation: { strikeLimit: number; strikeExpiryDays: number };
  /** Master switch: when false, no ads show even if `ads` has entries. */
  showAds: boolean;
  ads: Ad[];
};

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
