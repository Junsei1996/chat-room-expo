import { useState } from "react";
import { useTranslation } from "react-i18next";
import { StyleSheet, Text, View } from "react-native";

import { Header } from "@/components/ui/Header";
import { Screen } from "@/components/ui/Screen";
import { SettingsGroup, SettingsRow } from "@/components/ui/SettingsRow";
import { Spacing, Type } from "@/constants/theme";
import { useTheme } from "@/context/theme-context";

type SettingKey = "previews" | "mentions" | "invites" | "sounds";

export default function NotificationsScreen() {
  const { colors } = useTheme();
  const { t } = useTranslation();
  const [settings, setSettings] = useState<Record<SettingKey, boolean>>({
    previews: true,
    mentions: true,
    invites: false,
    sounds: true,
  });

  const set = (key: SettingKey) => (value: boolean) =>
    setSettings((current) => ({ ...current, [key]: value }));

  return (
    <Screen>
      <Header
        title={t("notifications.title")}
        subtitle={t("notifications.subtitle")}
        fallbackHref="/profile"
      />

      <View style={styles.groups}>
        <SettingsGroup title={t("notifications.messages")}>
          <SettingsRow
            title={t("notifications.previews")}
            description={t("notifications.previewsHint")}
            icon="chatbubble-ellipses-outline"
            iconColor="#3B82F6"
            toggleValue={settings.previews}
            onToggle={set("previews")}
          />
          <SettingsRow
            title={t("notifications.mentions")}
            description={t("notifications.mentionsHint")}
            icon="at-outline"
            iconColor="#8B5CF6"
            toggleValue={settings.mentions}
            onToggle={set("mentions")}
            last
          />
        </SettingsGroup>

        <SettingsGroup title={t("notifications.rooms")}>
          <SettingsRow
            title={t("notifications.invites")}
            description={t("notifications.invitesHint")}
            icon="mail-unread-outline"
            iconColor="#10B981"
            toggleValue={settings.invites}
            onToggle={set("invites")}
          />
          <SettingsRow
            title={t("notifications.sounds")}
            description={t("notifications.soundsHint")}
            icon="volume-high-outline"
            iconColor="#F59E0B"
            toggleValue={settings.sounds}
            onToggle={set("sounds")}
            last
          />
        </SettingsGroup>

        <Text style={[styles.note, { color: colors.textTertiary }]}>
          {t("notifications.note")}
        </Text>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  groups: {
    gap: Spacing.lg,
  },
  note: {
    ...Type.caption,
    paddingHorizontal: Spacing.xxs,
  },
});
