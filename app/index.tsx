import { Ionicons } from "@expo/vector-icons";
import { Redirect } from "expo-router";
import { ActivityIndicator, StyleSheet, View } from "react-native";

import { Radius } from "@/constants/theme";
import { useAuth } from "@/context/auth-context";
import { useTheme } from "@/context/theme-context";

/** Entry point: restores the session, then routes to sign-in, language onboarding or the app. */
export default function IndexScreen() {
  const { user, loading } = useAuth();
  const { colors } = useTheme();

  if (loading) {
    return (
      <View style={[styles.page, { backgroundColor: colors.background }]}>
        <View style={[styles.mark, { backgroundColor: colors.accent }]}>
          <Ionicons name="chatbubbles" size={36} color={colors.onAccent} />
        </View>
        <ActivityIndicator color={colors.accent} />
      </View>
    );
  }

  if (!user) return <Redirect href="/login" />;
  // New accounts pick their languages before seeing rooms.
  return <Redirect href={user.nativeLanguages?.length ? "/rooms" : "/languages"} />;
}

const styles = StyleSheet.create({
  page: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: 24,
  },
  mark: {
    width: 80,
    height: 80,
    borderRadius: Radius.xl,
    alignItems: "center",
    justifyContent: "center",
  },
});
