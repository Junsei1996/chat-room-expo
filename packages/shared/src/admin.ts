/** Shapes of the admin api (/api/admin/*), used by apps/admin and apps/api. Dates are ISO strings. */
import type { Ad, AdPlacement, Room, RoomSponsor } from "./api";
import type { LanguageCode } from "./languages";
import type { AccountStatus, BlockCategory, FlagReason, Role } from "./moderation";

/** One page of a long list. Pass `nextCursor` back as `cursor` for the next page; null means the end. */
export type Page<T> = { items: T[]; nextCursor: string | null };

export type AdminOverview = {
  pendingReviews: number;
  openReports: number;
  users: number;
  /** Users currently muted or suspended. */
  restrictedUsers: number;
  rooms: number;
  liveAds: number;
};

type PersonSummary = { id: string; name: string; email: string; status: AccountStatus };

/** A blocked message whose sender asked for a review. */
export type AdminReview = {
  id: string;
  status: "PENDING" | "APPROVED" | "REJECTED";
  adminNote: string | null;
  createdAt: string;
  resolvedAt: string | null;
  message: {
    id: string;
    content: string | null;
    imageUrl: string | null;
    category: BlockCategory;
    /** The moderator model's or rule's explanation. */
    reason: string | null;
    createdAt: string;
    room: { id: string; name: string };
  };
  user: PersonSummary & { activeStrikes: number };
};

/** One reported message with all its open reports. */
export type AdminReport = {
  message: {
    id: string;
    content: string | null;
    imageUrl: string | null;
    /** "SENT" (still visible) or "HIDDEN" (hidden by reports or a moderator). */
    status: "SENT" | "HIDDEN" | "BLOCKED";
    createdAt: string;
    room: { id: string; name: string };
    sender: PersonSummary;
  };
  flags: {
    id: string;
    reason: FlagReason;
    note: string | null;
    createdAt: string;
    reporter: { id: string; name: string };
  }[];
};

/** What a moderator decides about a reported message. */
export type ReportDecision = "dismiss" | "remove" | "remove-and-strike";

export type AdminUser = {
  id: string;
  name: string;
  email: string;
  role: Role;
  status: AccountStatus;
  statusUntil: string | null;
  createdAt: string;
  activeStrikes: number;
  nativeLanguages: LanguageCode[];
  learningLanguages: LanguageCode[];
};

export type AdminUserDetail = AdminUser & {
  strikes: {
    id: string;
    category: string;
    weight: number;
    createdAt: string;
    expiresAt: string;
    revokedAt: string | null;
    message: { id: string; content: string | null } | null;
  }[];
  stats: {
    messages: number;
    blockedMessages: number;
    reportsAgainst: number;
    reportsMade: number;
    /** Reports this member made that moderators dismissed or upheld. */
    reportsDismissed: number;
    reportsUpheld: number;
    /** How much their report counts toward auto-hiding: 1, 0.5 or 0 (many dismissed). */
    reportWeight: number;
  };
  devices: AdminDevice[];
};

/** A device (app install) a member has used. `id` is a hash; the raw OS id is never stored. */
export type AdminDevice = {
  id: string;
  platform: "ios" | "android" | "web" | null;
  firstSeen: string;
  lastSeen: string;
  bannedAt: string | null;
  banReason: string | null;
  /** Other accounts seen on the same device (up to 10). */
  otherAccounts: { id: string; name: string; status: AccountStatus }[];
};

/** Setting a user's status. `hours: null` means until changed again. */
export type StatusChangeInput = { status: AccountStatus; hours: number | null; note?: string };

export type AdminRoom = Room & {
  closedAt: string | null;
  createdAt: string;
  messageCount: number;
  /** Taps on the sponsor link. */
  sponsorClicks: number;
};

/** `sponsor: null` removes the sponsor. */
export type RoomUpdateInput = Partial<Pick<Room, "name" | "description" | "privacy">> & {
  sponsor?: RoomSponsor | null;
  aiHostEnabled?: boolean;
};

export type AdminAd = Ad & {
  active: boolean;
  createdAt: string;
  stats: { impressions: number; clicks: number };
};

export type AdInput = {
  placement: AdPlacement;
  advertiser: string;
  title: string;
  body: string | null;
  imageUrl: string;
  ctaText: string;
  clickUrl: string;
  targetLanguages: LanguageCode[];
  startsAt: string;
  endsAt: string;
  priority: number;
  maxImpressionsPerDayPerUser: number | null;
  active: boolean;
};

export type AdminAuditEntry = {
  id: string;
  action: string;
  targetType: string;
  targetId: string;
  details: unknown;
  createdAt: string;
  admin: { id: string; name: string };
};

/** GET /api/admin/2fa */
export type TwoFactorStatus = { enabled: boolean; recoveryCodesLeft: number };

/** POST /api/admin/2fa/setup: the secret to add to an authenticator app. */
export type TwoFactorSetup = { secret: string; otpauthUrl: string };

/** POST /api/admin/2fa/enable: recovery codes are shown once; `token` is the verified admin token. */
export type TwoFactorEnabled = { recoveryCodes: string[]; token: string };

/** POST /api/admin/2fa/verify */
export type TwoFactorVerified = { token: string; recoveryCodesLeft: number };
