import { useState } from "react";
import { StyleSheet, Text, View } from "react-native";

import { Header } from "@/components/ui/Header";
import { Screen } from "@/components/ui/Screen";
import { SettingsGroup, SettingsRow } from "@/components/ui/SettingsRow";
import { Spacing, Type } from "@/constants/theme";
import { useTheme } from "@/context/theme-context";

type SettingKey = "previews" | "mentions" | "invites" | "sounds";

export default function NotificationsScreen() {
  const { colors } = useTheme();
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
        title="Notifications"
        subtitle="Choose what ChatFlow alerts you about."
        fallbackHref="/profile"
      />

      <View style={styles.groups}>
        <SettingsGroup title="Messages">
          <SettingsRow
            title="Message previews"
            description="Show snippets in notifications"
            icon="chatbubble-ellipses-outline"
            iconColor="#3B82F6"
            toggleValue={settings.previews}
            onToggle={set("previews")}
          />
          <SettingsRow
            title="Mentions"
            description="When someone mentions you"
            icon="at-outline"
            iconColor="#8B5CF6"
            toggleValue={settings.mentions}
            onToggle={set("mentions")}
            last
          />
        </SettingsGroup>

        <SettingsGroup title="Rooms">
          <SettingsRow
            title="Room invites"
            description="When you're invited to a room"
            icon="mail-unread-outline"
            iconColor="#10B981"
            toggleValue={settings.invites}
            onToggle={set("invites")}
          />
          <SettingsRow
            title="Sounds"
            description="Play a sound for new messages"
            icon="volume-high-outline"
            iconColor="#F59E0B"
            toggleValue={settings.sounds}
            onToggle={set("sounds")}
            last
          />
        </SettingsGroup>

        <Text style={[styles.note, { color: colors.textTertiary }]}>
          These preferences are saved on this screen only for now. Push notifications aren&apos;t
          connected yet.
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
