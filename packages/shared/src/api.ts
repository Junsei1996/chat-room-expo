/** Request and response shapes of the REST api (apps/api). Dates arrive as ISO strings. */
import type { LanguageCode, RoomLevel } from "./languages";
import type { AccountStatus, BlockCategory, ReviewStatus, Role } from "./moderation";

export type User = {
  id: string;
  name: string;
  email: string;
  role?: Role;
  /** Missing on mobile sessions saved before languages existed; refreshed from /me on launch. */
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
};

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
  /** Set by the mobile app, not the server. */
  isCurrentUser?: boolean;
};

export type BlockedUser = { id: string; name: string; blockedAt: string };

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

export type AdPlacement = "rooms-banner" | "launch-dialog";

/** A directly sold ad from /api/meta. */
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

/** The admin-editable part of /api/meta (stored as JSON in the AppConfig row). */
export type AppSettings = {
  /** Older app versions are asked to update before continuing. */
  minSupportedVersion: string;
  updateUrl: { ios: string | null; android: string | null };
  maintenance: { enabled: boolean; message: string | null };
  features: { imageMessages: boolean; aiTranslate: boolean; aiCorrect: boolean; aiExplain: boolean };
  /** Master switch: when false, no ads show even if `ads` has entries. */
  showAds: boolean;
};

/** GET /api/meta: app config, feature flags and ads. */
export type AppMetadata = AppSettings & {
  moderation: { strikeLimit: number; strikeExpiryDays: number };
  ads: Ad[];
};
