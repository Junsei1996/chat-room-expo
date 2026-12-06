/** Languages rooms can use. Add new ones here; the app, admin panel and api all read this list. */
export const LANGUAGES = [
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
] as const satisfies readonly LanguageInfo[];

type LanguageInfo = {
  code: string;
  /** English name: searchable in every interface language. */
  name: string;
  /** Name in the language itself. */
  nativeName: string;
  /** Written right to left. */
  rtl?: boolean;
};

export type LanguageCode = (typeof LANGUAGES)[number]["code"];

export type Language = LanguageInfo & { code: LanguageCode };

/** Most languages a user can list as spoken, and as learning. */
export const MAX_PROFILE_LANGUAGES = 5;

const CODES = new Set<string>(LANGUAGES.map((language) => language.code));

export function isLanguageCode(value: unknown): value is LanguageCode {
  return typeof value === "string" && CODES.has(value);
}

/** English name for a code, or the code itself for unknown values. */
export function englishLanguageName(code: string) {
  return LANGUAGES.find((language) => language.code === code)?.name ?? code;
}

export const ROOM_LEVELS = ["BEGINNER", "INTERMEDIATE", "ADVANCED", "MIXED"] as const;

export type RoomLevel = (typeof ROOM_LEVELS)[number];

export function isRoomLevel(value: unknown): value is RoomLevel {
  return typeof value === "string" && (ROOM_LEVELS as readonly string[]).includes(value);
}

/** A learner's level in one language (rooms add MIXED for "all levels"). */
export const LEARNER_LEVELS = ["BEGINNER", "INTERMEDIATE", "ADVANCED"] as const;

export type LearnerLevel = (typeof LEARNER_LEVELS)[number];

export function isLearnerLevel(value: unknown): value is LearnerLevel {
  return typeof value === "string" && (LEARNER_LEVELS as readonly string[]).includes(value);
}

/** The user's level in each language they're learning. Languages without one match any level. */
export type LearningLevels = Partial<Record<LanguageCode, LearnerLevel>>;
