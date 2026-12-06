import {
  isLanguageCode,
  type AiFeature,
  type AiTextResult,
  type CorrectionResult,
  type ErrorCode,
  type LanguageCode,
} from "@chatflow/shared";
import type { AiTextKind } from "@prisma/client";
import { MESSAGE_MAX_LENGTH } from "../config";
import { parseLearningLevels } from "../languages";
import { prisma } from "../prisma";
import { canAccessRoom } from "./access";
import { AiUnavailableError, getAiProvider } from "./ai";
import { getSettings } from "./meta";

/**
 * Translate, explain and check-before-sending (Phase 6). Each is behind a feature flag and a
 * daily per-member quota (AppSettings.aiQuotas). Translations and explanations are cached per
 * message and language, and a cached answer doesn't use the quota.
 */

/** A request the api refuses, with the error code and HTTP status to send. */
export class AiRequestError extends Error {
  constructor(
    readonly code: ErrorCode,
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

const FLAG_FOR: Record<AiFeature, "aiTranslate" | "aiCorrect" | "aiExplain"> = {
  translate: "aiTranslate",
  correct: "aiCorrect",
  explain: "aiExplain",
};

/** UTC day, the quota period. */
const today = () => new Date().toISOString().slice(0, 10);

/** Checks the flag, the provider and the quota; returns the quota for the remaining count. */
async function assertAvailable(userId: string, feature: AiFeature) {
  const settings = await getSettings();
  if (!settings.features[FLAG_FOR[feature]]) {
    throw new AiRequestError("AI_DISABLED", 403, "This feature is switched off");
  }
  if (!getAiProvider()) throw new AiRequestError("AI_UNAVAILABLE", 503, "AI isn't configured");
  const limit = settings.aiQuotas[feature];
  const usage = await prisma.aiUsage.findUnique({
    where: { userId_day_feature: { userId, day: today(), feature } },
    select: { count: true },
  });
  const used = usage?.count ?? 0;
  if (used >= limit) throw new AiRequestError("AI_QUOTA_REACHED", 429, "Daily limit reached");
  return limit;
}

/** Counts a completed AI call (failures aren't charged) and returns what's left today. */
async function recordUse(userId: string, feature: AiFeature, limit: number) {
  const row = await prisma.aiUsage.upsert({
    where: { userId_day_feature: { userId, day: today(), feature } },
    create: { userId, day: today(), feature, count: 1 },
    update: { count: { increment: 1 } },
    select: { count: true },
  });
  return Math.max(limit - row.count, 0);
}

async function callAi<T>(run: () => Promise<T>) {
  try {
    return await run();
  } catch (error) {
    if (error instanceof AiUnavailableError) {
      console.warn("AI request failed:", error.message);
      throw new AiRequestError("AI_UNAVAILABLE", 503, "The AI service didn't answer");
    }
    throw error;
  }
}

async function loadMember(userId: string) {
  return prisma.user.findUniqueOrThrow({
    where: { id: userId },
    select: { nativeLanguages: true, learningLanguages: true, learningLevels: true },
  });
}

/** The language answers are written in: the requested one, else the member's first native language. */
function answerLanguage(requested: unknown, nativeLanguages: string[]): LanguageCode {
  if (isLanguageCode(requested)) return requested;
  const native = nativeLanguages.find(isLanguageCode);
  return native ?? "en";
}

/** A delivered text message the member can see, or a 404 that looks like a missing one. */
async function loadVisibleMessage(userId: string, messageId: string) {
  const message = await prisma.message.findUnique({
    where: { id: messageId },
    select: {
      id: true,
      text: true,
      status: true,
      room: { select: { id: true, privacy: true, targetLanguage: true } },
    },
  });
  if (!message || message.status !== "SENT" || !(await canAccessRoom(userId, message.room))) {
    throw new AiRequestError("MESSAGE_NOT_FOUND", 404, "Message not found");
  }
  if (!message.text?.trim()) throw new AiRequestError("INVALID_MESSAGE", 400, "Only text messages can be used");
  return { ...message, text: message.text };
}

async function cachedOrGenerated(
  userId: string,
  messageId: string,
  kind: AiTextKind,
  feature: AiFeature,
  language: LanguageCode,
  generate: () => Promise<string>,
): Promise<AiTextResult> {
  const cached = await prisma.messageAiText.findUnique({
    where: { messageId_kind_language: { messageId, kind, language } },
    select: { text: true },
  });
  // The cache is shared, but the feature must still be on for this member to use it.
  if (cached) {
    const settings = await getSettings();
    if (!settings.features[FLAG_FOR[feature]]) throw new AiRequestError("AI_DISABLED", 403, "This feature is switched off");
    return { text: cached.text, language, remaining: null };
  }
  const limit = await assertAvailable(userId, feature);
  const text = await callAi(generate);
  await prisma.messageAiText
    .create({ data: { messageId, kind, language, text } })
    .catch(() => {}); // Someone else cached it first: fine.
  return { text, language, remaining: await recordUse(userId, feature, limit) };
}

/** Translates a message into the member's native language (or `requestedLanguage`). */
export async function translateMessage(userId: string, messageId: string, requestedLanguage?: unknown) {
  const [message, member] = await Promise.all([loadVisibleMessage(userId, messageId), loadMember(userId)]);
  const language = answerLanguage(requestedLanguage, member.nativeLanguages);
  return cachedOrGenerated(userId, message.id, "TRANSLATION", "translate", language, () =>
    getAiProvider()!.translate(message.text, language),
  );
}

/**
 * Explains a message for a learner of the room's language, in the member's native language.
 * Cached per language, so it isn't tailored to the member's level.
 */
export async function explainMessage(userId: string, messageId: string, requestedLanguage?: unknown) {
  const [message, member] = await Promise.all([loadVisibleMessage(userId, messageId), loadMember(userId)]);
  const language = answerLanguage(requestedLanguage, member.nativeLanguages);
  return cachedOrGenerated(userId, message.id, "EXPLANATION", "explain", language, () =>
    getAiProvider()!.explain(message.text, { learning: message.room.targetLanguage, language }),
  );
}

/** Checks a draft before it's sent: grammar in the room's language, explained in the member's own. Nothing is stored. */
export async function correctDraft(userId: string, roomId: unknown, text: unknown): Promise<CorrectionResult> {
  const draft = typeof text === "string" ? text.trim() : "";
  if (!draft) throw new AiRequestError("INVALID_MESSAGE", 400, "Write a message first");
  if (draft.length > MESSAGE_MAX_LENGTH) throw new AiRequestError("MESSAGE_TOO_LONG", 400, "Message is too long");
  const room =
    typeof roomId === "string"
      ? await prisma.room.findUnique({ where: { id: roomId }, select: { id: true, privacy: true, targetLanguage: true } })
      : null;
  if (!room || !(await canAccessRoom(userId, room))) throw new AiRequestError("ROOM_NOT_FOUND", 404, "Room not found");

  const member = await loadMember(userId);
  const limit = await assertAvailable(userId, "correct");
  const levels = parseLearningLevels(member.learningLevels, member.learningLanguages);
  const result = await callAi(() =>
    getAiProvider()!.correct(draft, {
      learning: room.targetLanguage,
      language: answerLanguage(undefined, member.nativeLanguages),
      level: levels[room.targetLanguage as LanguageCode],
    }),
  );
  return { ...result, remaining: await recordUse(userId, "correct", limit) };
}

/** Requests used today per feature, for the data export. */
export function usageForExport(userId: string) {
  return prisma.aiUsage.findMany({
    where: { userId },
    orderBy: { day: "asc" },
    select: { day: true, feature: true, count: true },
  });
}
