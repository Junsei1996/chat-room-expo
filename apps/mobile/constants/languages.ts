import { LANGUAGES, type Language } from "@chatflow/shared";
import Constants, { ExecutionEnvironment } from "expo-constants";
import { I18nManager, Platform, type TextStyle } from "react-native";

// The language list and room levels live in @chatflow/shared; this file adds app-side helpers.
export { LANGUAGES, ROOM_LEVELS } from "@chatflow/shared";
export type { Language, LanguageCode, RoomLevel } from "@chatflow/shared";

const byCode = new Map<string, Language>(LANGUAGES.map((language) => [language.code, language]));

export function getLanguage(code: string | null | undefined) {
  return code ? byCode.get(code) : undefined;
}

/** Matches on English name, native name or code. */
export function matchesLanguage(language: Language, query: string) {
  const needle = query.trim().toLowerCase();
  if (!needle) return true;
  return (
    language.name.toLowerCase().includes(needle) ||
    language.nativeName.toLowerCase().includes(needle) ||
    language.code === needle
  );
}


const RTL_CHAR = /[֐-ࣿיִ-﷿ﹰ-﻿]/;

/**
 * Direction of a piece of text, decided by its first strongly-directional character
 * (the same rule Unicode's bidi algorithm uses for a paragraph). Digits, spaces,
 * punctuation and emoji are skipped.
 */
export function textDirection(text: string | null | undefined): "ltr" | "rtl" {
  if (!text) return "ltr";
  for (const char of text) {
    if (RTL_CHAR.test(char)) return "rtl";
    const code = char.codePointAt(0) ?? 0;
    const isCasedLetter = char.toLowerCase() !== char.toUpperCase();
    // Scripts without case (Indic, Thai, CJK, Hangul, Ethiopic...) up to the emoji/surrogate ranges.
    const isUncasedLetter = (code >= 0x0900 && code < 0x2000) || (code >= 0x3000 && code < 0xd800);
    if (isCasedLetter || isUncasedLetter) return "ltr";
  }
  return "ltr";
}

/**
 * Alignment for user-written text whose direction differs from the app layout
 * (an Urdu message in the English UI, or an English one in the Urdu UI).
 * React Native treats textAlign "left"/"right" as start/end in right-to-left layouts,
 * so the far side is "right" in both mismatched cases. Matching text needs nothing.
 */
export function textDirectionStyle(text: string | null | undefined): TextStyle | null {
  const direction = textDirection(text);
  if ((direction === "rtl") === I18nManager.isRTL) return null;
  return { writingDirection: direction, textAlign: "right" };
}

/**
 * Letters used in Urdu but not in Arabic or Farsi (ٹ ڈ ڑ ں ھ ہ ۂ ۃ ے ۓ), so Arabic and
 * Farsi keep the system Naskh font and only Urdu gets Nastaliq.
 */
const URDU_ONLY = /[\u0679\u0688\u0691\u06BA\u06BE\u06C1-\u06C3\u06D2\u06D3]/;

/** Noto Nastaliq Urdu, embedded by the expo-font config plugin (app.json). */
export const NASTALIQ_FAMILY = Platform.select({
  web: "'Noto Nastaliq Urdu', 'Jameel Noori Nastaleeq', serif",
  default: "Noto Nastaliq Urdu",
});

// Expo Go can't embed fonts at build time; it keeps the system font there.
const NASTALIQ_AVAILABLE = Platform.OS === "web" || Constants.executionEnvironment !== ExecutionEnvironment.StoreClient;

/** Nastaliq's tall, sloping lines need about twice the font size in line height. */
const NASTALIQ_LINE_HEIGHT = 1.9;

export function isUrduText(text: string | null | undefined) {
  return !!text && URDU_ONLY.test(text);
}

/**
 * Style for user-written text: direction (as textDirectionStyle) plus, for Urdu, the
 * Nastaliq font with room for its line height. `base` is the text's Type token.
 */
export function textScriptStyle(
  text: string | null | undefined,
  base: { fontSize: number },
): TextStyle | null {
  const direction = textDirectionStyle(text);
  if (!NASTALIQ_AVAILABLE || !isUrduText(text)) return direction;
  return {
    ...direction,
    fontFamily: NASTALIQ_FAMILY,
    lineHeight: Math.round(base.fontSize * NASTALIQ_LINE_HEIGHT),
  };
}
