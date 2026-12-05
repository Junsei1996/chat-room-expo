/** Categories the AI moderator (and the contact-info rules) can block a message for. */
export const AI_CATEGORIES = [
  "CONTACT_INFO",
  "HARASSMENT",
  "HATE",
  "SEXUAL",
  "VIOLENCE",
  "SCAM",
  "CHILD_SAFETY",
  "OTHER",
] as const;

export type AiCategory = (typeof AI_CATEGORIES)[number];

/** Why a message was blocked: AI categories plus new-account limits (which add no strike). */
export type BlockCategory = AiCategory | "NEW_ACCOUNT_LINK" | "NEW_ACCOUNT_IMAGE";

/** Reasons a member can pick when reporting a message. */
export const FLAG_REASONS = ["SPAM", "HARASSMENT", "SEXUAL", "HATE", "CONTACT_INFO", "SCAM", "OTHER"] as const;

export type FlagReason = (typeof FLAG_REASONS)[number];

export type FlagStatus = "OPEN" | "UPHELD" | "DISMISSED";

/** A blocked message's review request. "NONE" means none was asked for. */
export type ReviewStatus = "NONE" | "PENDING" | "APPROVED" | "REJECTED";

export const ACCOUNT_STATUSES = ["ACTIVE", "MUTED", "SUSPENDED", "BANNED"] as const;

export type AccountStatus = (typeof ACCOUNT_STATUSES)[number];

export type Role = "USER" | "ADMIN";
