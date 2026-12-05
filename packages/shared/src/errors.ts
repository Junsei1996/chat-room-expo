/**
 * Every `code` the api returns in `{ error, code }` responses and socket rejections.
 * The apps translate these (`errors.<CODE>` in the mobile locale files).
 */
export const ERROR_CODES = [
  "SERVER_ERROR",
  "AUTH_REQUIRED",
  "INVALID_TOKEN",
  "ACCOUNT_NOT_FOUND",
  "ACCOUNT_SUSPENDED",
  "ACCOUNT_BANNED",
  "ACCOUNT_MUTED",
  "MISSING_FIELDS",
  "AGE_REQUIRED",
  "NAME_TOO_LONG",
  "INVALID_EMAIL",
  "PASSWORD_TOO_SHORT",
  "EMAIL_EXISTS",
  "INVALID_CREDENTIALS",
  "INVALID_LANGUAGES",
  "LANGUAGES_REQUIRED",
  "LANGUAGE_OVERLAP",
  "ROOM_CODE_REQUIRED",
  "ROOM_CODE_NOT_FOUND",
  "TOO_MANY_ATTEMPTS",
  "ROOM_NOT_FOUND",
  "INVALID_PRIVACY",
  "INVALID_ROOM_LANGUAGES",
  "SAME_ROOM_LANGUAGES",
  "INVALID_LEVEL",
  "ROOM_FIELDS_TOO_LONG",
  "UPLOAD_FAILED",
  "INVALID_IMAGE_TYPE",
  "FILE_TOO_LARGE",
  "NOT_IN_ROOM",
  "MESSAGE_TOO_LONG",
  "INVALID_MESSAGE",
  "RATE_LIMITED",
  "MESSAGE_NOT_FOUND",
  "NOT_BLOCKED",
  "REVIEW_EXISTS",
  "FLAG_EXISTS",
  "CANNOT_FLAG_OWN",
  "INVALID_REASON",
  "CANNOT_BLOCK_SELF",
  "USER_NOT_FOUND",
  "AD_NOT_FOUND",
] as const;

export type ErrorCode = (typeof ERROR_CODES)[number];

/** Body of every api error response. */
export type ApiError = { error: string; code: ErrorCode };
