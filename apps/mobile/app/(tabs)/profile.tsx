import { useRouter } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import { useTranslation } from "react-i18next";
import { Alert, Platform, StyleSheet, Text, View } from "react-native";
import Animated, { FadeInDown } from "react-native-reanimated";

import { Avatar } from "@/components/ui/Avatar";
import { Screen } from "@/components/ui/Screen";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { SettingsGroup, SettingsRow } from "@/components/ui/SettingsRow";
import { Radius, Spacing, Type, shadow } from "@/constants/theme";
import { useAuth } from "@/context/auth-context";
import { useChatData } from "@/context/chat-context";
import { useTheme, type ThemePreference } from "@/context/theme-context";
import { getLanguagePreference, UI_LANGUAGES } from "@/i18n";
import { apiErrorMessage, languageLabel } from "@/i18n/helpers";
import { createExportLink } from "@/services/api";

export default function ProfileScreen() {
  const router = useRouter();
  const { colors, preference, setPreference } = useTheme();
  const { user, logout } = useAuth();
  const { rooms } = useChatData();
  const { t, i18n } = useTranslation();

  if (!user) {
    return null;
  }

  const liveCount = rooms.filter((room) => room.online > 0).length;
  const peopleOnline = rooms.reduce((total, room) => total + room.online, 0);

  const confirmLogout = () => {
    if (Platform.OS === "web") {
      logout();
      return;
    }
    Alert.alert(t("profile.signOutTitle"), t("profile.signOutBody"), [
      { text: t("common.cancel"), style: "cancel" },
      { text: t("profile.signOut"), style: "destructive", onPress: () => logout() },
    ]);
  };

  const downloadData = async () => {
    try {
      const { url } = await createExportLink();
      await WebBrowser.openBrowserAsync(url);
    } catch (err) {
      Alert.alert(t("profile.download"), apiErrorMessage(t, err, "profile.downloadError"));
    }
  };

  const languagesSummary =
    user.nativeLanguages?.length && user.learningLanguages?.length
      ? t("pair.short", {
          base: user.nativeLanguages.map((code) => languageLabel(t, code)).join(", "),
          target: user.learningLanguages.map((code) => languageLabel(t, code)).join(", "),
        })
      : t("profile.notSet");
  const appLanguageSummary =
    getLanguagePreference() === "system"
      ? t("appLanguage.system")
      : UI_LANGUAGES.find((language) => language.code === i18n.language)?.nativeName;

  return (
    <Screen>
      <Text style={[styles.title, { color: colors.text }]} accessibilityRole="header">
        {t("profile.title")}
      </Text>

      <Animated.View
        entering={FadeInDown.duration(400)}
        style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }, shadow(colors, 1)]}
      >
        <Avatar name={user.name} seed={user.id} size={72} tone="solid" />
        <View style={styles.identity}>
          <Text style={[styles.name, { color: colors.text }]} numberOfLines={1}>
            {user.name}
          </Text>
          <Text style={[styles.email, { color: colors.textSecondary }]} numberOfLines={1}>
            {user.email}
          </Text>
        </View>
      </Animated.View>

      <Animated.View entering={FadeInDown.delay(80).duration(400)} style={styles.stats}>
        {[
          { value: rooms.length, label: t("profile.rooms") },
          { value: liveCount, label: t("profile.liveNow") },
          { value: peopleOnline, label: t("profile.peopleOnline") },
        ].map((stat) => (
          <View
            key={stat.label}
            style={[styles.stat, { backgroundColor: colors.surface, borderColor: colors.border }]}
            accessible
            accessibilityLabel={`${stat.value} ${stat.label}`}
          >
            <Text style={[styles.statValue, { color: colors.text }]}>{stat.value}</Text>
            <Text style={[styles.statLabel, { color: colors.textTertiary }]}>{stat.label}</Text>
          </View>
        ))}
      </Animated.View>

      <Animated.View entering={FadeInDown.delay(160).duration(400)} style={styles.groups}>
        <View style={styles.appearance}>
          <Text style={[styles.groupTitle, { color: colors.textTertiary }]}>{t("profile.appearance")}</Text>
          <SegmentedControl<ThemePreference>
            value={preference}
            onChange={setPreference}
            options={[
              { value: "system", label: t("profile.auto"), icon: "phone-portrait-outline" },
              { value: "light", label: t("profile.light"), icon: "sunny-outline" },
              { value: "dark", label: t("profile.dark"), icon: "moon-outline" },
            ]}
          />
        </View>

        <SettingsGroup title={t("profile.learning")}>
          <SettingsRow
            title={t("profile.yourLanguages")}
            description={languagesSummary}
            icon="language-outline"
            iconColor="#3B82F6"
            onPress={() => router.push("/languages")}
            last
          />
        </SettingsGroup>

        <SettingsGroup title={t("profile.account")}>
          <SettingsRow
            title={t("profile.standing")}
            icon="shield-half-outline"
            iconColor="#EC4899"
            onPress={() => router.push("/standing")}
          />
          <SettingsRow
            title={t("profile.blocked")}
            icon="hand-left-outline"
            iconColor="#6B7280"
            onPress={() => router.push("/blocked")}
          />
          <SettingsRow
            title={t("profile.download")}
            description={t("profile.downloadHint")}
            icon="download-outline"
            iconColor="#3B82F6"
            onPress={downloadData}
          />
          <SettingsRow
            title={t("profile.deleteAccount")}
            icon="trash-outline"
            destructive
            onPress={() => router.push("/delete-account")}
            last
          />
        </SettingsGroup>

        <SettingsGroup title={t("profile.settings")}>
          <SettingsRow
            title={t("profile.appLanguage")}
            description={appLanguageSummary}
            icon="globe-outline"
            iconColor="#06B6D4"
            onPress={() => router.push("/app-language")}
          />
          <SettingsRow
            title={t("profile.notifications")}
            icon="notifications-outline"
            iconColor="#F59E0B"
            onPress={() => router.push("/notifications")}
          />
          <SettingsRow
            title={t("profile.theme")}
            icon="color-palette-outline"
            iconColor="#8B5CF6"
            onPress={() => router.push("/theme")}
          />
          <SettingsRow
            title={t("profile.privacy")}
            icon="shield-checkmark-outline"
            iconColor="#10B981"
            onPress={() => router.push("/privacy")}
          />
          <SettingsRow
            title={t("profile.help")}
            icon="help-buoy-outline"
            iconColor="#3B82F6"
            onPress={() => router.push("/help")}
            last
          />
        </SettingsGroup>

        <SettingsGroup>
          <SettingsRow title={t("profile.signOut")} icon="log-out-outline" destructive onPress={confirmLogout} last />
        </SettingsGroup>
      </Animated.View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  title: {
    ...Type.display,
    marginBottom: Spacing.lg,
  },
  card: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.md,
    padding: Spacing.lg,
    borderRadius: Radius.xl,
    borderWidth: 1,
  },
  identity: {
    flex: 1,
    gap: 2,
  },
  name: {
    ...Type.title,
  },
  email: {
    ...Type.caption,
    fontSize: 14,
  },
  stats: {
    flexDirection: "row",
    gap: Spacing.xs,
    marginTop: Spacing.sm,
  },
  stat: {
    flex: 1,
    padding: Spacing.md,
    borderRadius: Radius.lg,
    borderWidth: 1,
    gap: 2,
  },
  statValue: {
    ...Type.title,
    fontVariant: ["tabular-nums"],
  },
  statLabel: {
    ...Type.caption,
  },
  groups: {
    gap: Spacing.lg,
    marginTop: Spacing.xl,
  },
  appearance: {
    gap: Spacing.xs,
  },
  groupTitle: {
    ...Type.caption,
    fontWeight: "700",
    letterSpacing: 0.6,
    textTransform: "uppercase",
    paddingHorizontal: Spacing.xxs,
  },
});
