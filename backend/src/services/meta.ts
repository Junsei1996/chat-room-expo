import type { Ad } from "@prisma/client";
import { MODERATION } from "../config";
import { prisma } from "../prisma";

/** Settings stored in the AppConfig row. Every key is optional there; these are the defaults. */
export type AppSettings = {
  /** Older app versions are asked to update before continuing. */
  minSupportedVersion: string;
  /** Store links for the update screen. */
  updateUrl: { ios: string | null; android: string | null };
  maintenance: { enabled: boolean; message: string | null };
  features: {
    imageMessages: boolean;
    aiTranslate: boolean;
    aiCorrect: boolean;
    aiExplain: boolean;
  };
  /** Master switch: no ads anywhere while false, even if ads exist. */
  showAds: boolean;
};

export const DEFAULT_SETTINGS: AppSettings = {
  minSupportedVersion: "1.0.0",
  updateUrl: { ios: null, android: null },
  maintenance: { enabled: false, message: null },
  features: { imageMessages: true, aiTranslate: false, aiCorrect: false, aiExplain: false },
  showAds: false,
};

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
  };
}

let cached: { settings: AppSettings; at: number } | null = null;

export async function getSettings(): Promise<AppSettings> {
  if (cached && Date.now() - cached.at < SETTINGS_CACHE_MS) return cached.settings;
  const row = await prisma.appConfig.findUnique({ where: { id: 1 } });
  const settings = parseSettings(row?.data);
  cached = { settings, at: Date.now() };
  return settings;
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
  const settings = await getSettings();
  const ads = settings.showAds ? await getLiveAds() : [];
  return {
    ...settings,
    moderation: {
      strikeLimit: MODERATION.strikeLimit,
      strikeExpiryDays: MODERATION.strikeExpiryDays,
    },
    ads: ads.map(serializeAd),
  };
}
