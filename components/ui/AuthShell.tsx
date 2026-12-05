import { Ionicons } from "@expo/vector-icons";
import { StyleSheet, Text, View } from "react-native";
import Animated, { FadeInDown } from "react-native-reanimated";

import { Screen } from "@/components/ui/Screen";
import { Radius, Spacing, Type, shadow } from "@/constants/theme";
import { useTheme } from "@/context/theme-context";

type AuthShellProps = {
  eyebrow: string;
  title: string;
  subtitle: string;
  children: React.ReactNode;
  footer: React.ReactNode;
};

/** Shared layout for sign-in and registration. */
export function AuthShell({ eyebrow, title, subtitle, children, footer }: AuthShellProps) {
  const { colors } = useTheme();

  return (
    <Screen keyboard edges={["top", "bottom"]} contentStyle={styles.content}>
      <Animated.View entering={FadeInDown.duration(500)} style={styles.hero}>
        <View style={[styles.mark, { backgroundColor: colors.accent }, shadow(colors, 2)]}>
          <Ionicons name="chatbubbles" size={28} color={colors.onAccent} />
        </View>
        <Text style={[styles.eyebrow, { color: colors.accent }]}>{eyebrow}</Text>
        <Text style={[styles.title, { color: colors.text }]} accessibilityRole="header">
          {title}
        </Text>
        <Text style={[styles.subtitle, { color: colors.textSecondary }]}>{subtitle}</Text>
      </Animated.View>

      <Animated.View entering={FadeInDown.delay(120).duration(500)} style={styles.form}>
        {children}
      </Animated.View>

      <Animated.View entering={FadeInDown.delay(220).duration(500)} style={styles.footer}>
        {footer}
      </Animated.View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: {
    justifyContent: "center",
    paddingTop: Spacing.xl,
  },
  hero: {
    gap: Spacing.xs,
    marginBottom: Spacing.xl,
  },
  mark: {
    width: 56,
    height: 56,
    borderRadius: Radius.lg,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: Spacing.md,
  },
  eyebrow: {
    ...Type.caption,
    fontWeight: "700",
    textTransform: "uppercase",
    letterSpacing: 1.2,
  },
  title: {
    ...Type.display,
  },
  subtitle: {
    ...Type.body,
  },
  form: {
    gap: Spacing.md,
  },
  footer: {
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    gap: 6,
    marginTop: Spacing.xl,
  },
});
