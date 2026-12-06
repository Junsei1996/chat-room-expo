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

/**
 * Encrypts admins' two-factor secrets. Set it separately so rotating JWT_SECRET doesn't
 * lock admins out; without it the key is derived from JWT_SECRET.
 */
export const TWO_FACTOR_KEY = process.env.TWO_FACTOR_KEY?.trim() || jwtSecret;

/** Resolves to backend/uploads from both src/ (dev) and dist/ (build). */
export const UPLOADS_DIR = path.resolve(__dirname, "..", "uploads");

export const MESSAGE_MAX_LENGTH = 2000;

/**
 * Default moderation policy. The live values are edited in the admin panel (Settings) and
 * read with getModerationPolicy() in services/meta.ts; these apply until then.
 */
export const DEFAULT_MODERATION_POLICY = {
  muteAt: 3,
  muteHours: 24,
  suspendAt: 4,
  suspendDays: 7,
  strikeLimit: 5,
  strikeExpiryDays: 90,
  newAccountDays: 3,
  messagesPerWindow: 10,
  rateWindowSeconds: 10,
  hideAtReports: 3,
  reportsPerHour: 10,
};

/** Optional: without a key, moderation runs on the built-in rules only. */
export const GEMINI_API_KEY = process.env.GEMINI_API_KEY?.trim() || null;
export const GEMINI_MODEL = process.env.GEMINI_MODEL?.trim() || "gemini-3.5-flash-lite";
export const AI_TIMEOUT_MS = 5000;
/** Learning features (translate, explain, correct, AI host). Defaults to the moderation model. */
export const GEMINI_TUTOR_MODEL = process.env.GEMINI_TUTOR_MODEL?.trim() || GEMINI_MODEL;
/** Learning features wait longer than moderation: the member asked and is watching a spinner. */
export const AI_TUTOR_TIMEOUT_MS = 15000;

/** Shown in the legal pages (/legal/*). Set these before launch; placeholders appear until then. */
export const LEGAL = {
  appName: "ChatFlow",
  companyName: process.env.COMPANY_NAME?.trim() || "[Company name]",
  contactEmail: process.env.CONTACT_EMAIL?.trim() || "[contact email]",
  /** Date the current policy took effect (YYYY-MM-DD). */
  effectiveDate: process.env.LEGAL_EFFECTIVE_DATE?.trim() || "2026-12-06",
};
