import { reloadAppAsync } from "expo";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Alert, StyleSheet, View } from "react-native";

import { Header } from "@/components/ui/Header";
import { Screen } from "@/components/ui/Screen";
import { SettingsGroup, SettingsRow } from "@/components/ui/SettingsRow";
import { Spacing } from "@/constants/theme";
import {
  UI_LANGUAGES,
  deviceUiLanguage,
  getLanguagePreference,
  setLanguagePreference,
  type UiLanguagePreference,
} from "@/i18n";
import { languageLabel } from "@/i18n/helpers";

/** Chooses the language of the app's interface (not the rooms). */
export default function AppLanguageScreen() {
  const { t } = useTranslation();
  const [preference, setPreference] = useState<UiLanguagePreference>(getLanguagePreference);

  const choose = async (next: UiLanguagePreference) => {
    if (next === preference) return;
    setPreference(next);
    const { restartNeeded } = await setLanguagePreference(next);
    // Flipping between left-to-right and right-to-left layouts needs a reload of the app.
    if (restartNeeded) {
      Alert.alert(t("appLanguage.restartTitle"), t("appLanguage.restartBody"), [
        { text: t("appLanguage.restartLater"), style: "cancel" },
        {
          text: t("appLanguage.restartNow"),
          onPress: () => {
            reloadAppAsync("Interface language changed layout direction").catch(() => {
              Alert.alert(t("appLanguage.restartTitle"), t("appLanguage.restartManual"));
            });
          },
        },
      ]);
    }
  };

  const deviceLanguage = UI_LANGUAGES.find((language) => language.code === deviceUiLanguage());

  return (
    <Screen>
      <Header
        title={t("appLanguage.title")}
        subtitle={t("appLanguage.subtitle")}
        fallbackHref="/profile"
      />

      <View style={styles.groups}>
        <SettingsGroup>
          <SettingsRow
            title={t("appLanguage.system")}
            description={t("appLanguage.systemHint", { language: deviceLanguage?.nativeName ?? "English" })}
            icon="phone-portrait-outline"
            iconColor="#06B6D4"
            checked={preference === "system"}
            onPress={() => choose("system")}
            last
          />
        </SettingsGroup>

        <SettingsGroup>
          {UI_LANGUAGES.map((language, index) => (
            <SettingsRow
              key={language.code}
              title={language.nativeName}
              description={languageLabel(t, language.code)}
              checked={preference === language.code}
              onPress={() => choose(language.code)}
              last={index === UI_LANGUAGES.length - 1}
            />
          ))}
        </SettingsGroup>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  groups: {
    gap: Spacing.lg,
  },
});
