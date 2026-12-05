import { Ionicons } from "@expo/vector-icons";
import { ActivityIndicator, StyleSheet, Text, type StyleProp, type ViewStyle } from "react-native";

import { PressableScale } from "@/components/ui/PressableScale";
import { Radius, Spacing, shadow } from "@/constants/theme";
import { useTheme } from "@/context/theme-context";
import { directionalIcon } from "@/i18n/helpers";

type ButtonProps = {
  label: string;
  onPress: () => void;
  variant?: "primary" | "secondary" | "ghost" | "danger";
  icon?: keyof typeof Ionicons.glyphMap;
  iconPosition?: "left" | "right";
  loading?: boolean;
  disabled?: boolean;
  compact?: boolean;
  style?: StyleProp<ViewStyle>;
};

export function Button({
  label,
  onPress,
  variant = "primary",
  icon,
  iconPosition = "right",
  loading = false,
  disabled = false,
  compact = false,
  style,
}: ButtonProps) {
  const { colors } = useTheme();

  const background = {
    primary: colors.accent,
    secondary: colors.accentSoft,
    ghost: "transparent",
    danger: colors.dangerSoft,
  }[variant];

  const foreground = {
    primary: colors.onAccent,
    secondary: colors.accent,
    ghost: colors.text,
    danger: colors.danger,
  }[variant];

  const iconNode = icon ? <Ionicons name={directionalIcon(icon)} size={18} color={foreground} /> : null;

  return (
    <PressableScale
      onPress={onPress}
      disabled={disabled || loading}
      haptic={variant === "primary" ? "medium" : "light"}
      accessibilityLabel={label}
      accessibilityState={{ disabled: disabled || loading, busy: loading }}
      style={[
        styles.base,
        compact ? styles.compact : styles.regular,
        { backgroundColor: background },
        variant === "primary" ? shadow(colors, 1) : null,
        variant === "ghost" ? { borderWidth: 1, borderColor: colors.borderStrong } : null,
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator color={foreground} />
      ) : (
        <>
          {iconPosition === "left" ? iconNode : null}
          <Text style={[styles.label, { color: foreground }]}>{label}</Text>
          {iconPosition === "right" ? iconNode : null}
        </>
      )}
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  base: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: Spacing.xs,
    borderRadius: Radius.md,
  },
  regular: {
    minHeight: 56,
    paddingHorizontal: Spacing.lg,
  },
  compact: {
    minHeight: 44,
    paddingHorizontal: Spacing.md,
  },
  label: {
    fontSize: 16,
    fontWeight: "700",
  },
});
