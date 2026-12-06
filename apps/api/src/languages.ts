import {
  LANGUAGES,
  MAX_PROFILE_LANGUAGES,
  isLanguageCode,
  isLearnerLevel,
  type LanguageCode,
  type LearningLevels,
} from "@chatflow/shared";

// The language list itself lives in @chatflow/shared (packages/shared/src/languages.ts).
export { MAX_PROFILE_LANGUAGES, isLanguageCode, type LanguageCode };

/** Codes of languages whose English name contains the search text, so "span" finds Spanish rooms. */
export function languagesMatching(search: string): LanguageCode[] {
  const needle = search.trim().toLowerCase();
  if (needle.length < 2) return [];
  return LANGUAGES.filter((language) => language.name.toLowerCase().includes(needle)).map(
    (language) => language.code,
  );
}

/** Accepts a list of language codes from a request body: unique, valid, at most `max`. */
export function parseLanguageList(value: unknown, max = MAX_PROFILE_LANGUAGES): LanguageCode[] | null {
  if (!Array.isArray(value)) return null;
  const unique = [...new Set(value)];
  if (unique.length > max || !unique.every(isLanguageCode)) return null;
  return unique as LanguageCode[];
}

/**
 * Levels for the given learning languages, from a request body or the stored JSON. Keeps
 * only valid levels for languages in `learning`; anything else is dropped, never an error.
 */
export function parseLearningLevels(value: unknown, learning: readonly string[]): LearningLevels {
  const levels: LearningLevels = {};
  if (typeof value !== "object" || value === null || Array.isArray(value)) return levels;
  for (const [code, level] of Object.entries(value)) {
    if (isLanguageCode(code) && learning.includes(code) && isLearnerLevel(level)) levels[code] = level;
  }
  return levels;
}
