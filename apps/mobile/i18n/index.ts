import AsyncStorage from "@react-native-async-storage/async-storage";
import { getLocales } from "expo-localization";
import i18n from "i18next";
import { initReactI18next } from "react-i18next";
import { I18nManager } from "react-native";

import { installPluralRulesFallback } from "./plurals";

import ar from "./locales/ar.json";
import en from "./locales/en.json";
import es from "./locales/es.json";
import fa from "./locales/fa.json";
import fr from "./locales/fr.json";
import hi from "./locales/hi.json";
import tr from "./locales/tr.json";
import ur from "./locales/ur.json";

/** Languages the app's interface is translated into. Add a locale file and an entry here to add one. */
export const UI_LANGUAGES = [
  { code: "en", nativeName: "English", rtl: false },
  { code: "es", nativeName: "Español", rtl: false },
  { code: "ar", nativeName: "العربية", rtl: true },
  { code: "ur", nativeName: "اردو", rtl: true },
  { code: "fr", nativeName: "Français", rtl: false },
  { code: "hi", nativeName: "हिन्दी", rtl: false },
  { code: "fa", nativeName: "فارسی", rtl: true },
  { code: "tr", nativeName: "Türkçe", rtl: false },
] as const;

export type UiLanguage = (typeof UI_LANGUAGES)[number]["code"];
export type UiLanguagePreference = "system" | UiLanguage;

const STORAGE_KEY = "chatroom_ui_language";

function isUiLanguage(value: unknown): value is UiLanguage {
  return UI_LANGUAGES.some((language) => language.code === value);
}

/** First of the device's preferred languages that the app is translated into, else English. */
export function deviceUiLanguage(): UiLanguage {
  try {
    for (const locale of getLocales()) {
      if (isUiLanguage(locale.languageCode)) return locale.languageCode;
    }
  } catch {
    // Fall through to English.
  }
  return "en";
}

function resolve(preference: UiLanguagePreference): UiLanguage {
  return preference === "system" ? deviceUiLanguage() : preference;
}

export function isRtlLanguage(code: string) {
  return UI_LANGUAGES.some((language) => language.code === code && language.rtl);
}

/**
 * Points the native layout direction at the language. React Native only applies a
 * direction change after the app restarts, so this returns whether one is needed.
 */
function syncLayoutDirection(language: UiLanguage) {
  const rtl = isRtlLanguage(language);
  if (I18nManager.isRTL === rtl) return false;
  I18nManager.allowRTL(rtl);
  I18nManager.forceRTL(rtl);
  return true;
}

// Before init: i18next reads Intl.PluralRules to choose `_one` / `_few` / ... keys.
installPluralRulesFallback();

i18n.use(initReactI18next).init({
  resources: {
    en: { translation: en },
    es: { translation: es },
    ar: { translation: ar },
    ur: { translation: ur },
    fr: { translation: fr },
    hi: { translation: hi },
    fa: { translation: fa },
    tr: { translation: tr },
  },
  lng: deviceUiLanguage(),
  fallbackLng: "en",
  interpolation: { escapeValue: false },
  returnNull: false,
});

let currentPreference: UiLanguagePreference = "system";

export function getLanguagePreference() {
  return currentPreference;
}

/** Applies the saved preference. Call once at startup before rendering screens. */
export async function loadLanguagePreference() {
  try {
    const stored = await AsyncStorage.getItem(STORAGE_KEY);
    if (stored === "system" || isUiLanguage(stored)) currentPreference = stored;
  } catch {
    // Keep the device language.
  }
  const language = resolve(currentPreference);
  await i18n.changeLanguage(language);
  // Mismatches (e.g. the device language changed) take effect on the next launch.
  syncLayoutDirection(language);
}

/** Saves and applies a new interface language. Returns whether a restart is needed to flip the layout. */
export async function setLanguagePreference(preference: UiLanguagePreference) {
  currentPreference = preference;
  try {
    await AsyncStorage.setItem(STORAGE_KEY, preference);
  } catch {
    // Still apply it for this session.
  }
  const language = resolve(preference);
  await i18n.changeLanguage(language);
  return { restartNeeded: syncLayoutDirection(language) };
}

export default i18n;
