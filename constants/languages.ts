import { I18nManager, type TextStyle } from "react-native";

/**
 * Supported languages. Keep codes and English names in sync with backend/src/languages.ts.
 */

export type LanguageCode =
  | "en" | "es" | "fr" | "de" | "it" | "pt" | "nl" | "ru" | "uk" | "pl" | "tr" | "el" | "sv"
  | "ar" | "fa" | "ur" | "hi" | "bn" | "pa" | "ta" | "he"
  | "zh" | "yue" | "ja" | "ko" | "vi" | "th" | "id" | "ms" | "fil"
  | "sw" | "am" | "ha";

export type Language = {
  code: LanguageCode;
  /** English name; matches backend/src/languages.ts and is always searchable. */
  name: string;
  /** Name in the language itself. */
  nativeName: string;
  /** Written right to left. */
  rtl?: boolean;
};

export const LANGUAGES: Language[] = [
  { code: "en", name: "English", nativeName: "English" },
  { code: "es", name: "Spanish", nativeName: "Español" },
  { code: "fr", name: "French", nativeName: "Français" },
  { code: "de", name: "German", nativeName: "Deutsch" },
  { code: "it", name: "Italian", nativeName: "Italiano" },
  { code: "pt", name: "Portuguese", nativeName: "Português" },
  { code: "nl", name: "Dutch", nativeName: "Nederlands" },
  { code: "ru", name: "Russian", nativeName: "Русский" },
  { code: "uk", name: "Ukrainian", nativeName: "Українська" },
  { code: "pl", name: "Polish", nativeName: "Polski" },
  { code: "tr", name: "Turkish", nativeName: "Türkçe" },
  { code: "el", name: "Greek", nativeName: "Ελληνικά" },
  { code: "sv", name: "Swedish", nativeName: "Svenska" },
  { code: "ar", name: "Arabic", nativeName: "العربية", rtl: true },
  { code: "fa", name: "Farsi", nativeName: "فارسی", rtl: true },
  { code: "ur", name: "Urdu", nativeName: "اردو", rtl: true },
  { code: "hi", name: "Hindi", nativeName: "हिन्दी" },
  { code: "bn", name: "Bengali", nativeName: "বাংলা" },
  { code: "pa", name: "Punjabi", nativeName: "ਪੰਜਾਬੀ · پنجابی" },
  { code: "ta", name: "Tamil", nativeName: "தமிழ்" },
  { code: "he", name: "Hebrew", nativeName: "עברית", rtl: true },
  { code: "zh", name: "Chinese (Mandarin)", nativeName: "中文 · 普通话" },
  { code: "yue", name: "Cantonese", nativeName: "粵語" },
  { code: "ja", name: "Japanese", nativeName: "日本語" },
  { code: "ko", name: "Korean", nativeName: "한국어" },
  { code: "vi", name: "Vietnamese", nativeName: "Tiếng Việt" },
  { code: "th", name: "Thai", nativeName: "ไทย" },
  { code: "id", name: "Indonesian", nativeName: "Bahasa Indonesia" },
  { code: "ms", name: "Malay", nativeName: "Bahasa Melayu" },
  { code: "fil", name: "Filipino", nativeName: "Filipino" },
  { code: "sw", name: "Swahili", nativeName: "Kiswahili" },
  { code: "am", name: "Amharic", nativeName: "አማርኛ" },
  { code: "ha", name: "Hausa", nativeName: "Hausa" },
];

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

export type RoomLevel = "BEGINNER" | "INTERMEDIATE" | "ADVANCED" | "MIXED";

/** Room levels in display order. Labels come from the `levels.*` translations. */
export const ROOM_LEVELS: { value: RoomLevel }[] = [
  { value: "BEGINNER" },
  { value: "INTERMEDIATE" },
  { value: "ADVANCED" },
  { value: "MIXED" },
];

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
