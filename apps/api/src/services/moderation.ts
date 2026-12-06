import type { BlockCategory } from "@chatflow/shared";
import { getAiProvider, type ModerationContext } from "./ai";
import { getModerationPolicy } from "./meta";

export type { BlockCategory };

export type ModerationResult =
  | { allowed: true }
  | {
      allowed: false;
      category: BlockCategory;
      /** Explanation for moderators (English). Users see a translated text for the category. */
      reason: string;
      /** Strike weight to add; 0 for blocks that aren't the user's fault (new-account limits). */
      strikeWeight: number;
      /** Suspend immediately pending review. */
      severe: boolean;
    };

type MessageInput = {
  text: string | null;
  image: { data: Buffer; mimeType: string } | null;
  accountCreatedAt: Date;
  context: ModerationContext;
};

// Arabic-Indic (٠-٩) and Extended Arabic-Indic / Urdu (۰-۹) digits, mapped to ASCII.
function normalizeDigits(text: string) {
  return text
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0));
}

const EMAIL = /[^\s@]+@[^\s@]+\.[a-z]{2,}/i;
// 9+ digits, allowing spaces, dashes, dots and brackets between them.
const PHONE = /(?:\+?\d[\s\-.()]*){9,}/;
const CONTACT_LINK = /\b(?:wa\.me|t\.me|telegram\.me|instagram\.com|instagr\.am|facebook\.com|fb\.me|m\.me|snapchat\.com|tiktok\.com|discord\.gg|discord\.com\/invite|line\.me|signal\.me)\b/i;
// Only unambiguous names: "imo", "wa" (a Swahili word), "line" and "signal" are everyday words.
const PLATFORM = /\b(?:insta(?:gram)?|ig|snap(?:chat)?|whats\s?app|telegram|facebook|fb|messenger|tiktok|discord|wechat|kik|viber)\b/i;
const HANDLE = /(?:^|\s)@[a-z0-9_.]{3,}/i;
const MOVE_ASK = /\b(?:add|dm|text|message|msg|call|contact|follow|ping|find)\s+me\b/i;
const URL = /(?:https?:\/\/|www\.)\S+|\b[a-z0-9-]+\.(?:com|net|org|io|me|ly|co|gg|info|xyz|app|link)\b/i;

/** Cheap pattern checks that run before (and without) the AI. */
function checkRules(text: string): ModerationResult | null {
  const normalized = normalizeDigits(text);

  if (EMAIL.test(normalized) || PHONE.test(normalized) || CONTACT_LINK.test(normalized)) {
    return contactInfo("Matched an email, phone number or messaging link.");
  }
  if (PLATFORM.test(normalized) && (HANDLE.test(normalized) || MOVE_ASK.test(normalized))) {
    return contactInfo("Mentioned a messaging platform with a handle or a request to connect.");
  }
  return null;
}

function contactInfo(reason: string): ModerationResult {
  return { allowed: false, category: "CONTACT_INFO", reason, strikeWeight: 1, severe: false };
}

function isNewAccount(createdAt: Date, newAccountDays: number) {
  return Date.now() - createdAt.getTime() < newAccountDays * 24 * 60 * 60 * 1000;
}

/** Decides whether a message may be delivered. */
export async function moderateMessage({
  text,
  image,
  accountCreatedAt,
  context,
}: MessageInput): Promise<ModerationResult> {
  if (text) {
    const ruleResult = checkRules(text);
    if (ruleResult) return ruleResult;
  }

  const { newAccountDays } = await getModerationPolicy();
  if (isNewAccount(accountCreatedAt, newAccountDays)) {
    if (image) {
      return { allowed: false, category: "NEW_ACCOUNT_IMAGE", reason: "New-account limit.", strikeWeight: 0, severe: false };
    }
    if (text && URL.test(text)) {
      return { allowed: false, category: "NEW_ACCOUNT_LINK", reason: "New-account limit.", strikeWeight: 0, severe: false };
    }
  }

  const ai = getAiProvider();
  if (!ai) return { allowed: true };

  try {
    const verdicts = await Promise.all([
      text ? ai.moderateText(text, context) : null,
      image ? ai.moderateImage(image.data, image.mimeType, context) : null,
    ]);
    const blocked = verdicts.find((verdict) => verdict && !verdict.allowed);
    if (!blocked || !blocked.category) return { allowed: true };
    // Borderline calls are let through; they can still be flagged by people (Phase 3).
    if (blocked.severity === "low") return { allowed: true };

    const severe = blocked.severity === "severe" || blocked.category === "CHILD_SAFETY";
    return {
      allowed: false,
      category: blocked.category,
      reason: blocked.reason,
      strikeWeight: severe ? 2 : 1,
      severe,
    };
  } catch (error) {
    // If the AI is down, don't stop the whole chat: the rules above still ran.
    console.error("AI moderation unavailable, allowing message:", (error as Error).message);
    return { allowed: true };
  }
}
