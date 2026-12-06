import {
  AI_HOST_QUIET_HOURS_RANGE,
  AI_QUOTA_RANGE,
  MODERATION_POLICY_RANGES,
  type AiHostSettings,
  type AiQuotas,
  type AppSettings,
  type ModerationPolicy,
} from "@chatflow/shared";
import type { Ad } from "@prisma/client";
import { DEFAULT_MODERATION_POLICY } from "../config";
import { prisma } from "../prisma";

export type { AppSettings };

export const DEFAULT_SETTINGS: AppSettings = {
  minSupportedVersion: "1.0.0",
  updateUrl: { ios: null, android: null },
  maintenance: { enabled: false, message: null },
  features: { imageMessages: true, aiTranslate: false, aiCorrect: false, aiExplain: false },
  showAds: false,
  moderationPolicy: DEFAULT_MODERATION_POLICY,
  aiQuotas: { translate: 30, correct: 20, explain: 20 },
  aiHost: { enabled: false, quietHours: 6 },
};

const inRange = (value: unknown, [min, max]: readonly [number, number]) =>
  Number.isInteger(value) && (value as number) >= min && (value as number) <= max;

function parseQuotas(raw: unknown): AiQuotas {
  const data = isRecord(raw) ? raw : {};
  const d = DEFAULT_SETTINGS.aiQuotas;
  const pick = (key: keyof AiQuotas) => (inRange(data[key], AI_QUOTA_RANGE) ? (data[key] as number) : d[key]);
  return { translate: pick("translate"), correct: pick("correct"), explain: pick("explain") };
}

function parseHost(raw: unknown): AiHostSettings {
  const data = isRecord(raw) ? raw : {};
  const d = DEFAULT_SETTINGS.aiHost;
  return {
    enabled: bool(data.enabled, d.enabled),
    quietHours: inRange(data.quietHours, AI_HOST_QUIET_HOURS_RANGE) ? (data.quietHours as number) : d.quietHours,
  };
}

/** Checks a policy: every number in range and the steps in order (mute < suspend < limit). Returns problems. */
export function policyProblems(policy: Record<string, unknown>) {
  const problems: string[] = [];
  for (const [key, [min, max]] of Object.entries(MODERATION_POLICY_RANGES)) {
    const value = policy[key];
    if (!Number.isInteger(value) || (value as number) < min || (value as number) > max) {
      problems.push(`${key} must be a whole number from ${min} to ${max}`);
    }
  }
  if (problems.length === 0) {
    const { muteAt, suspendAt, strikeLimit } = policy as ModerationPolicy;
    if (!(muteAt < suspendAt && suspendAt < strikeLimit)) {
      problems.push("Strike steps must go up: mute < suspend < suspend until reviewed");
    }
  }
  return problems;
}

const PLACEMENTS = { ROOMS_BANNER: "rooms-banner", LAUNCH_DIALOG: "launch-dialog" } as const;
const SETTINGS_CACHE_MS = 30_000;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function bool(value: unknown, fallback: boolean) {
  return typeof value === "boolean" ? value : fallback;
}

function text(value: unknown, fallback: string | null) {
  return typeof value === "string" && value.trim() ? value.trim() : fallback;
}

function isHttpsUrl(value: string | null) {
  if (!value) return false;
  try {
    return new URL(value).protocol === "https:";
  } catch {
    return false;
  }
}

/** Reads stored settings over the defaults, ignoring keys with the wrong type. */
export function parseSettings(raw: unknown): AppSettings {
  const data = isRecord(raw) ? raw : {};
  const updateUrl = isRecord(data.updateUrl) ? data.updateUrl : {};
  const maintenance = isRecord(data.maintenance) ? data.maintenance : {};
  const features = isRecord(data.features) ? data.features : {};
  const version = text(data.minSupportedVersion, null);
  const d = DEFAULT_SETTINGS;

  return {
    minSupportedVersion: version && /^\d+(\.\d+){0,2}$/.test(version) ? version : d.minSupportedVersion,
    updateUrl: {
      ios: isHttpsUrl(text(updateUrl.ios, null)) ? text(updateUrl.ios, null) : null,
      android: isHttpsUrl(text(updateUrl.android, null)) ? text(updateUrl.android, null) : null,
    },
    maintenance: {
      enabled: bool(maintenance.enabled, d.maintenance.enabled),
      message: text(maintenance.message, null),
    },
    features: {
      imageMessages: bool(features.imageMessages, d.features.imageMessages),
      aiTranslate: bool(features.aiTranslate, d.features.aiTranslate),
      aiCorrect: bool(features.aiCorrect, d.features.aiCorrect),
      aiExplain: bool(features.aiExplain, d.features.aiExplain),
    },
    showAds: bool(data.showAds, d.showAds),
    moderationPolicy: parsePolicy(data.moderationPolicy),
    aiQuotas: parseQuotas(data.aiQuotas),
    aiHost: parseHost(data.aiHost),
  };
}

/** Stored policy over the defaults; an invalid stored policy falls back to the defaults as a whole. */
function parsePolicy(raw: unknown): ModerationPolicy {
  const merged = { ...DEFAULT_MODERATION_POLICY, ...(isRecord(raw) ? raw : {}) };
  return policyProblems(merged).length === 0 ? (merged as ModerationPolicy) : DEFAULT_MODERATION_POLICY;
}

/**
 * Strict check for settings an admin submits: returns the settings to store, or the
 * problems to show. (parseSettings is the lenient version used when reading.)
 */
export function validateSettings(raw: unknown): { settings: AppSettings } | { problems: string[] } {
  const data = isRecord(raw) ? raw : {};
  const policy = { ...DEFAULT_MODERATION_POLICY, ...(isRecord(data.moderationPolicy) ? data.moderationPolicy : {}) };
  const problems = policyProblems(policy);
  const version = typeof data.minSupportedVersion === "string" ? data.minSupportedVersion.trim() : "";
  if (version && !/^\d+(\.\d+){0,2}$/.test(version)) problems.push("Minimum version must look like 1.2.3");
  const urls = isRecord(data.updateUrl) ? data.updateUrl : {};
  for (const store of ["ios", "android"] as const) {
    const url = urls[store];
    if (url && !(typeof url === "string" && isHttpsUrl(url))) problems.push(`The ${store} store link must be an https URL`);
  }
  const quotas = isRecord(data.aiQuotas) ? data.aiQuotas : {};
  for (const key of ["translate", "correct", "explain"] as const) {
    if (quotas[key] !== undefined && !inRange(quotas[key], AI_QUOTA_RANGE)) {
      problems.push(`The daily ${key} limit must be a whole number from ${AI_QUOTA_RANGE[0]} to ${AI_QUOTA_RANGE[1]}`);
    }
  }
  const host = isRecord(data.aiHost) ? data.aiHost : {};
  if (host.quietHours !== undefined && !inRange(host.quietHours, AI_HOST_QUIET_HOURS_RANGE)) {
    problems.push(`AI host quiet hours must be a whole number from ${AI_HOST_QUIET_HOURS_RANGE[0]} to ${AI_HOST_QUIET_HOURS_RANGE[1]}`);
  }
  if (problems.length) return { problems };
  return { settings: { ...parseSettings(data), moderationPolicy: policy as ModerationPolicy } };
}

let cached: { settings: AppSettings; at: number } | null = null;

export async function getSettings(): Promise<AppSettings> {
  if (cached && Date.now() - cached.at < SETTINGS_CACHE_MS) return cached.settings;
  const row = await prisma.appConfig.findUnique({ where: { id: 1 } });
  const settings = parseSettings(row?.data);
  cached = { settings, at: Date.now() };
  return settings;
}

/** The live strike and spam limits. */
export async function getModerationPolicy() {
  return (await getSettings()).moderationPolicy;
}

/** Forget the cached settings (after an admin edits them). */
export function invalidateSettings() {
  cached = null;
}

/** The ad shape the app receives (mirrors `Ad` in services/api.ts). */
function serializeAd(ad: Ad) {
  return {
    id: ad.id,
    placement: PLACEMENTS[ad.placement],
    advertiser: ad.advertiser,
    title: ad.title,
    body: ad.body,
    imageUrl: ad.imageUrl,
    ctaText: ad.ctaText,
    clickUrl: ad.clickUrl,
    targetLanguages: ad.targetLanguages,
    startsAt: ad.startsAt,
    endsAt: ad.endsAt,
    priority: ad.priority,
    maxImpressionsPerDayPerUser: ad.maxImpressionsPerDayPerUser,
  };
}

/** Ads that are switched on and inside their dates, highest priority first. */
export async function getLiveAds() {
  const now = new Date();
  const ads = await prisma.ad.findMany({
    where: { active: true, startsAt: { lte: now }, endsAt: { gte: now } },
    orderBy: [{ priority: "desc" }, { createdAt: "desc" }],
    take: 50,
  });
  // Only https images and links reach the app.
  return ads.filter((ad) => isHttpsUrl(ad.imageUrl) && isHttpsUrl(ad.clickUrl));
}

/** Everything the app reads at launch: config, feature flags and ads. */
export async function buildMetadata() {
  const { moderationPolicy: policy, ...settings } = await getSettings();
  const ads = settings.showAds ? await getLiveAds() : [];
  return {
    ...settings,
    moderation: {
      strikeLimit: policy.strikeLimit,
      strikeExpiryDays: policy.strikeExpiryDays,
      muteAt: policy.muteAt,
      muteHours: policy.muteHours,
      suspendAt: policy.suspendAt,
      suspendDays: policy.suspendDays,
      newAccountDays: policy.newAccountDays,
    },
    ads: ads.map(serializeAd),
  };
}
