import { Ionicons } from "@expo/vector-icons";
import { Platform, Pressable, StyleSheet, Switch, Text, View } from "react-native";

import { triggerHaptic } from "@/components/ui/PressableScale";
import { directionalIcon } from "@/i18n/helpers";
import { Radius, Spacing, Type } from "@/constants/theme";
import { useTheme } from "@/context/theme-context";

type SettingsRowProps = {
  title: string;
  description?: string;
  icon?: keyof typeof Ionicons.glyphMap;
  iconColor?: string;
  onPress?: () => void;
  /** Renders a native switch instead of a chevron. */
  toggleValue?: boolean;
  onToggle?: (value: boolean) => void;
  /** Renders a check mark on the right when true. */
  checked?: boolean;
  destructive?: boolean;
  last?: boolean;
};

export function SettingsRow({
  title,
  description,
  icon,
  iconColor,
  onPress,
  toggleValue,
  onToggle,
  checked,
  destructive,
  last,
}: SettingsRowProps) {
  const { colors } = useTheme();
  const isToggle = typeof toggleValue === "boolean";
  const tint = destructive ? colors.danger : (iconColor ?? colors.accent);

  const handlePress = () => {
    if (isToggle) {
      onToggle?.(!toggleValue);
      triggerHaptic("selection");
    } else {
      onPress?.();
    }
  };

  return (
    <Pressable
      onPress={handlePress}
      accessibilityRole={isToggle ? "switch" : "button"}
      accessibilityState={isToggle ? { checked: toggleValue } : checked ? { selected: true } : undefined}
      android_ripple={{ color: colors.border }}
      style={({ pressed }) => [
        styles.row,
        pressed && Platform.OS === "ios" ? { backgroundColor: colors.surfaceMuted } : null,
      ]}
    >
      {icon ? (
        <View style={[styles.icon, { backgroundColor: `${tint}1F` }]}>
          <Ionicons name={icon} size={18} color={tint} />
        </View>
      ) : null}
      <View
        style={[
          styles.body,
          !last && { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.borderStrong },
        ]}
      >
        <View style={styles.text}>
          <Text style={[styles.title, { color: destructive ? colors.danger : colors.text }]}>
            {title}
          </Text>
          {description ? (
            <Text style={[styles.description, { color: colors.textSecondary }]}>{description}</Text>
          ) : null}
        </View>
        {isToggle ? (
          <Switch
            value={toggleValue}
            onValueChange={(value) => {
              triggerHaptic("selection");
              onToggle?.(value);
            }}
            trackColor={{ false: colors.surfaceMuted, true: colors.accent }}
            thumbColor={Platform.OS === "android" ? "#FFFFFF" : undefined}
            ios_backgroundColor={colors.surfaceMuted}
          />
        ) : checked !== undefined ? (
          checked ? (
            <Ionicons name="checkmark-circle" size={24} color={colors.accent} />
          ) : (
            <View style={[styles.radio, { borderColor: colors.borderStrong }]} />
          )
        ) : destructive ? null : (
          <Ionicons name={directionalIcon("chevron-forward")} size={18} color={colors.textTertiary} />
        )}
      </View>
    </Pressable>
  );
}

/** Rounded group that holds SettingsRows. */
export function SettingsGroup({ title, children }: { title?: string; children: React.ReactNode }) {
  const { colors } = useTheme();
  return (
    <View style={styles.group}>
      {title ? (
        <Text style={[styles.groupTitle, { color: colors.textTertiary }]}>{title}</Text>
      ) : null}
      <View style={[styles.groupCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
        {children}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "center",
    paddingLeft: Spacing.md,
    gap: Spacing.sm,
  },
  icon: {
    width: 32,
    height: 32,
    borderRadius: Radius.sm,
    alignItems: "center",
    justifyContent: "center",
  },
  body: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.sm,
    minHeight: 56,
    paddingVertical: Spacing.sm,
    paddingRight: Spacing.md,
  },
  text: {
    flex: 1,
    gap: 2,
  },
  title: {
    ...Type.body,
    fontWeight: "700",
  },
  description: {
    ...Type.caption,
  },
  radio: {
    width: 22,
    height: 22,
    borderRadius: Radius.pill,
    borderWidth: 2,
  },
  group: {
    gap: Spacing.xs,
  },
  groupTitle: {
    ...Type.caption,
    fontWeight: "700",
    textTransform: "uppercase",
    letterSpacing: 0.6,
    paddingHorizontal: Spacing.xxs,
  },
  groupCard: {
    borderRadius: Radius.lg,
    borderWidth: 1,
    overflow: "hidden",
  },
});
