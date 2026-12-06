/** Request and response shapes of the REST api (apps/api). Dates arrive as ISO strings. */
import type { LanguageCode, LearningLevels, RoomLevel } from "./languages";
import type { AccountStatus, BlockCategory, ReviewStatus, Role } from "./moderation";

export type User = {
  id: string;
  name: string;
  email: string;
  role?: Role;
  /** Missing on mobile sessions saved before languages existed; refreshed from /me on launch. */
  nativeLanguages?: LanguageCode[];
  learningLanguages?: LanguageCode[];
  /** Level in each learning language; "For you" suggests rooms at that level (or all levels). */
  learningLevels?: LearningLevels;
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
  /** People with the room open right now (live socket presence, not stored). */
  online: number;
  /** Preview of the newest message; empty for a room with no messages yet. */
  lastMessage: string;
  /** When the newest message was sent (ISO); null for a room with no messages yet. */
  lastMessageAt: string | null;
  /** The AI host may post conversation starters here (when it's switched on in Settings). */
  aiHostEnabled?: boolean;
  code: string;
  privacy: RoomPrivacy;
  /** Set when an admin closed the room: read-only, hidden from lists. */
  closedAt?: string | null;
  /** Set for rooms run by a paying partner (admin Rooms page). Shown with a "Sponsored" label. */
  sponsor?: RoomSponsor | null;
};

export type RoomSponsor = { name: string; url: string };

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
  /** A learner level also matches MIXED ("all levels") rooms. */
  level?: RoomLevel;
};

export type MessageUser = {
  id: string;
  name: string;
  /** The AI room host (a bot account): shown with an "AI host" label, can't be reported or blocked. */
  isBot?: boolean;
};

/**
 * Delivery state. The server sends "sent", "blocked" or "hidden" (reported by several
 * members; only its sender still sees it). "sending" and "failed" only exist on the
 * device for messages that haven't been confirmed.
 */
export type MessageStatus = "sending" | "sent" | "failed" | "blocked" | "hidden";

/** Preview of the message being replied to, or a stub if it was since blocked or hidden. */
export type ReplyPreview =
  | {
      id: string;
      userId: string;
      userName: string;
      /** Quoting the AI host: the app shows its translated name. */
      userIsBot?: boolean;
      content: string | null;
      type: "text" | "image";
      unavailable?: false;
    }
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

/** Strike and spam limits, editable in the admin panel. Penalties apply when active strikes reach each step. */
export type ModerationPolicy = {
  /** Mute at this many active strikes... */
  muteAt: number;
  muteHours: number;
  /** ...suspend for a while at this many... */
  suspendAt: number;
  suspendDays: number;
  /** ...and suspend until reviewed at this many. */
  strikeLimit: number;
  strikeExpiryDays: number;
  /** New accounts can't post links or photos for this many days. */
  newAccountDays: number;
  /** At most this many messages per member in `rateWindowSeconds`. */
  messagesPerWindow: number;
  rateWindowSeconds: number;
  /** Reports from this many members hide a message until reviewed. */
  hideAtReports: number;
  /** Reports one member can make per hour. */
  reportsPerHour: number;
};

/**
 * Allowed range for each policy number (inclusive). The api enforces these, plus
 * muteAt < suspendAt < strikeLimit; the admin Settings form uses them as input limits.
 */
export const MODERATION_POLICY_RANGES: Record<keyof ModerationPolicy, readonly [min: number, max: number]> = {
  muteAt: [1, 20],
  muteHours: [1, 720],
  suspendAt: [2, 20],
  suspendDays: [1, 365],
  strikeLimit: [3, 20],
  strikeExpiryDays: [7, 365],
  newAccountDays: [0, 30],
  messagesPerWindow: [1, 100],
  rateWindowSeconds: [1, 300],
  hideAtReports: [1, 20],
  reportsPerHour: [1, 100],
};

/** AI learning features (Phase 6), each limited per member per day. */
export type AiFeature = "translate" | "correct" | "explain";

/** Daily AI requests per member. Cached answers (a translation someone already asked for) don't count. */
export type AiQuotas = Record<AiFeature, number>;

export const AI_QUOTA_RANGE = [0, 500] as const;

/** The AI room host: posts a conversation starter in rooms that have gone quiet. */
export type AiHostSettings = {
  enabled: boolean;
  /** Post when the room has had no message for this many hours (and someone was there in the last 14 days). */
  quietHours: number;
};

export const AI_HOST_QUIET_HOURS_RANGE = [1, 72] as const;

/** POST /api/messages/:id/translate and /explain */
export type AiTextResult = {
  text: string;
  /** The language the answer is in (the viewer's first native language unless one was requested). */
  language: LanguageCode;
  /** Requests left today for this feature; null when the answer came from the cache and didn't count. */
  remaining: number | null;
};

/** POST /api/ai/correct { roomId, text } */
export type CorrectionResult = {
  /** The corrected message; equal to the input when nothing needed fixing. */
  corrected: string;
  /** Short explanation in the member's native language; empty when nothing changed. */
  explanation: string;
  changed: boolean;
  remaining: number;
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
  moderationPolicy: ModerationPolicy;
  aiQuotas: AiQuotas;
  aiHost: AiHostSettings;
};

/** GET /api/meta: app config, feature flags and ads. The app sees only the policy numbers it explains to members. */
export type AppMetadata = Omit<AppSettings, "moderationPolicy"> & {
  moderation: Pick<
    ModerationPolicy,
    "strikeLimit" | "strikeExpiryDays" | "muteAt" | "muteHours" | "suspendAt" | "suspendDays" | "newAccountDays"
  >;
  ads: Ad[];
};
