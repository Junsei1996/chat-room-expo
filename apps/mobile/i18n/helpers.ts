import type { TFunction } from "i18next";
import { I18nManager } from "react-native";

import type { RoomLevel } from "@/constants/languages";
import i18n from "@/i18n";

/** A language's name in the interface language ("Spanish", "Español", "ہسپانوی"). */
export function languageLabel(t: TFunction, code: string | null | undefined) {
  if (!code) return "";
  return t(`languageNames.${code}`, { defaultValue: code.toUpperCase() });
}

export function levelText(t: TFunction, level: RoomLevel | null | undefined) {
  return t(`levels.${level ?? "MIXED"}`);
}

/** "Urdu → Spanish" (arrow flipped for right-to-left interfaces). */
export function pairText(t: TFunction, base: string, target: string) {
  return t("pair.short", { base: languageLabel(t, base), target: languageLabel(t, target) });
}

/** "Urdu speakers learning Spanish, beginner", for screen readers. */
export function pairA11y(t: TFunction, base: string, target: string, level?: RoomLevel) {
  const values = { base: languageLabel(t, base), target: languageLabel(t, target) };
  return level && level !== "MIXED"
    ? t("pair.a11yLevel", { ...values, level: levelText(t, level) })
    : t("pair.a11y", values);
}

/** "24 hours", "1 day": a pluralized duration for policy text. */
export function durationText(t: TFunction, unit: "hours" | "days", count: number) {
  return t(`durations.${unit}`, { count });
}

/**
 * Why a message was blocked, filled in from the live moderation policy (new-account limits
 * come from the server, so the day count matches what the admin set).
 */
export function blockReasonText(t: TFunction, category: string, newAccountDays: number) {
  return t(`moderation.reasons.${category}`, {
    defaultValue: t("moderation.reasons.OTHER"),
    duration: durationText(t, "days", newAccountDays),
  });
}

/**
 * A user-facing message for a failed API call: the translated error code when the
 * server sent one, otherwise the fallback key.
 */
export function apiErrorMessage(t: TFunction, error: unknown, fallbackKey: string) {
  const code = (error as any)?.response?.data?.code;
  if (typeof code === "string" && i18n.exists(`errors.${code}`)) return t(`errors.${code}`);
  return t(fallbackKey);
}

/** The error code from a failed API call, if the server sent one. */
export function apiErrorCode(error: unknown): string | undefined {
  const code = (error as any)?.response?.data?.code;
  return typeof code === "string" ? code : undefined;
}

export function formatTime(value: string | Date) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleTimeString(i18n.language, { hour: "numeric", minute: "2-digit" });
}

export function formatDate(value: string | Date, options: Intl.DateTimeFormatOptions) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleDateString(i18n.language, options);
}

export function formatDateTime(value: string | Date) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleString(i18n.language, {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

const MIRRORED_ICONS: Record<string, string> = {
  "chevron-back": "chevron-forward",
  "chevron-forward": "chevron-back",
  "arrow-back": "arrow-forward",
  "arrow-forward": "arrow-back",
};

/** Swaps left/right-pointing icons when the layout is right to left. */
export function directionalIcon<T extends string>(name: T): T {
  return (I18nManager.isRTL ? (MIRRORED_ICONS[name] ?? name) : name) as T;
}
