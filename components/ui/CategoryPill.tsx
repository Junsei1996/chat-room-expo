import { Ionicons } from "@expo/vector-icons";
import { StyleSheet, Text } from "react-native";

import { PressableScale } from "@/components/ui/PressableScale";
import { CategoryStyles, Radius, Spacing, withAlpha } from "@/constants/theme";
import { useTheme } from "@/context/theme-context";
import type { RoomCategory } from "@/data/mock-chat";

type CategoryPillProps = {
  label: string;
  selected: boolean;
  onPress: () => void;
};

export function CategoryPill({ label, selected, onPress }: CategoryPillProps) {
  const { colors } = useTheme();
  const category = CategoryStyles[label as RoomCategory];
  const tint = category?.color ?? colors.accent;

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
      {category ? (
        <Ionicons
          name={category.icon}
          size={14}
          color={selected ? colors.background : withAlpha(tint, 0.9)}
        />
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
