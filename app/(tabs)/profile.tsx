import { useRouter } from "expo-router";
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

export default function ProfileScreen() {
  const router = useRouter();
  const { colors, preference, setPreference } = useTheme();
  const { user, logout } = useAuth();
  const { rooms } = useChatData();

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
    Alert.alert("Sign out?", "You'll need to sign in again to see your rooms.", [
      { text: "Cancel", style: "cancel" },
      { text: "Sign out", style: "destructive", onPress: () => logout() },
    ]);
  };

  return (
    <Screen>
      <Text style={[styles.title, { color: colors.text }]} accessibilityRole="header">
        Profile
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
          { value: rooms.length, label: "Rooms" },
          { value: liveCount, label: "Live now" },
          { value: peopleOnline, label: "People online" },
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
          <Text style={[styles.groupTitle, { color: colors.textTertiary }]}>APPEARANCE</Text>
          <SegmentedControl<ThemePreference>
            value={preference}
            onChange={setPreference}
            options={[
              { value: "system", label: "Auto", icon: "phone-portrait-outline" },
              { value: "light", label: "Light", icon: "sunny-outline" },
              { value: "dark", label: "Dark", icon: "moon-outline" },
            ]}
          />
        </View>

        <SettingsGroup title="Settings">
          <SettingsRow
            title="Notifications"
            icon="notifications-outline"
            iconColor="#F59E0B"
            onPress={() => router.push("/notifications")}
          />
          <SettingsRow
            title="Theme"
            icon="color-palette-outline"
            iconColor="#8B5CF6"
            onPress={() => router.push("/theme")}
          />
          <SettingsRow
            title="Privacy"
            icon="shield-checkmark-outline"
            iconColor="#10B981"
            onPress={() => router.push("/privacy")}
          />
          <SettingsRow
            title="Help"
            icon="help-buoy-outline"
            iconColor="#3B82F6"
            onPress={() => router.push("/help")}
            last
          />
        </SettingsGroup>

        <SettingsGroup>
          <SettingsRow title="Sign out" icon="log-out-outline" destructive onPress={confirmLogout} last />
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
    paddingHorizontal: Spacing.xxs,
  },
});
