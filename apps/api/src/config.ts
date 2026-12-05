import dotenv from "dotenv";
import path from "path";

dotenv.config();

function requireEnv(name: string) {
  const value = process.env[name]?.trim();
  if (!value) {
    throw new Error(`Missing required environment variable ${name}. See backend/.env.example.`);
  }
  return value;
}

const jwtSecret = requireEnv("JWT_SECRET");
if (jwtSecret === "replace-with-a-secure-secret" || jwtSecret.length < 32) {
  throw new Error(
    "JWT_SECRET is too weak. Use a random value of at least 32 characters, e.g. `openssl rand -hex 32`.",
  );
}

export const JWT_SECRET = jwtSecret;

/** Resolves to backend/uploads from both src/ (dev) and dist/ (build). */
export const UPLOADS_DIR = path.resolve(__dirname, "..", "uploads");

export const MESSAGE_MAX_LENGTH = 2000;

/** Moderation and strike policy. Thresholds count active (unexpired, unrevoked) strike weight. */
export const MODERATION = {
  strikeLimit: 5,
  muteAt: 3,
  suspendAt: 4,
  muteHours: 24,
  suspendDays: 7,
  strikeExpiryDays: 90,
  /** New accounts can't post links or photos for this many days. */
  newAccountDays: 3,
  /** At most this many messages per user in the window. */
  rateLimitCount: 10,
  rateLimitWindowMs: 10_000,
  /** Distinct reports that hide a message until a moderator reviews it. */
  hideAtFlags: 3,
  /** At most this many reports per user per hour. */
  flagsPerHour: 10,
} as const;

/** Optional: without a key, moderation runs on the built-in rules only. */
export const GEMINI_API_KEY = process.env.GEMINI_API_KEY?.trim() || null;
export const GEMINI_MODEL = process.env.GEMINI_MODEL?.trim() || "gemini-3.5-flash-lite";
export const AI_TIMEOUT_MS = 5000;
