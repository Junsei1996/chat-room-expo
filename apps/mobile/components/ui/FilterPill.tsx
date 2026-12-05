import { Ionicons } from "@expo/vector-icons";
import { StyleSheet, Text } from "react-native";

import { PressableScale } from "@/components/ui/PressableScale";
import { Radius, Spacing } from "@/constants/theme";
import { useTheme } from "@/context/theme-context";

type FilterPillProps = {
  label: string;
  selected: boolean;
  onPress: () => void;
  icon?: keyof typeof Ionicons.glyphMap;
};

/** Horizontal filter chip used above lists. */
export function FilterPill({ label, selected, onPress, icon }: FilterPillProps) {
  const { colors } = useTheme();

  return (
    <PressableScale
      onPress={onPress}
      haptic="selection"
      accessibilityRole="tab"
      accessibilityState={{ selected }}
      style={[
        styles.pill,
        selected
          ? { backgroundColor: colors.text, borderColor: colors.text }
          : { backgroundColor: colors.surface, borderColor: colors.border },
      ]}
    >
      {icon ? (
        <Ionicons name={icon} size={14} color={selected ? colors.background : colors.accent} />
      ) : null}
      <Text style={[styles.label, { color: selected ? colors.background : colors.text }]}>
        {label}
      </Text>
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  pill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    height: 40,
    paddingHorizontal: Spacing.md,
    borderRadius: Radius.pill,
    borderWidth: 1,
  },
  label: {
    fontSize: 14,
    fontWeight: "700",
  },
});
