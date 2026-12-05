/**
 * Supported languages. Keep in sync with constants/languages.ts in the app:
 * same codes and English names (the app also has native names and RTL flags).
 */
export const LANGUAGES = {
  en: "English",
  es: "Spanish",
  fr: "French",
  de: "German",
  it: "Italian",
  pt: "Portuguese",
  nl: "Dutch",
  ru: "Russian",
  uk: "Ukrainian",
  pl: "Polish",
  tr: "Turkish",
  el: "Greek",
  sv: "Swedish",
  ar: "Arabic",
  fa: "Farsi",
  ur: "Urdu",
  hi: "Hindi",
  bn: "Bengali",
  pa: "Punjabi",
  ta: "Tamil",
  he: "Hebrew",
  zh: "Chinese (Mandarin)",
  yue: "Cantonese",
  ja: "Japanese",
  ko: "Korean",
  vi: "Vietnamese",
  th: "Thai",
  id: "Indonesian",
  ms: "Malay",
  fil: "Filipino",
  sw: "Swahili",
  am: "Amharic",
  ha: "Hausa",
} as const;

export type LanguageCode = keyof typeof LANGUAGES;

export const MAX_PROFILE_LANGUAGES = 5;

export function isLanguageCode(value: unknown): value is LanguageCode {
  return typeof value === "string" && Object.prototype.hasOwnProperty.call(LANGUAGES, value);
}

/** Codes of languages whose English name contains the search text, so "span" finds Spanish rooms. */
export function languagesMatching(search: string): LanguageCode[] {
  const needle = search.trim().toLowerCase();
  if (needle.length < 2) return [];
  return (Object.keys(LANGUAGES) as LanguageCode[]).filter((code) =>
    LANGUAGES[code].toLowerCase().includes(needle),
  );
}

/** Accepts a list of language codes from a request body: unique, valid, at most `max`. */
export function parseLanguageList(value: unknown, max = MAX_PROFILE_LANGUAGES): LanguageCode[] | null {
  if (!Array.isArray(value)) return null;
  const unique = [...new Set(value)];
  if (unique.length > max || !unique.every(isLanguageCode)) return null;
  return unique as LanguageCode[];
}
