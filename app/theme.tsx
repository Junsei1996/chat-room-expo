import { Ionicons } from "@expo/vector-icons";
import { useTranslation } from "react-i18next";
import { StyleSheet, Text, View } from "react-native";

import { Header } from "@/components/ui/Header";
import { PressableScale } from "@/components/ui/PressableScale";
import { Screen } from "@/components/ui/Screen";
import { Colors, Radius, Spacing, Type } from "@/constants/theme";
import { useTheme, type ThemePreference } from "@/context/theme-context";

const options: {
  value: ThemePreference;
  icon: keyof typeof Ionicons.glyphMap;
}[] = [
  { value: "system", icon: "phone-portrait-outline" },
  { value: "light", icon: "sunny-outline" },
  { value: "dark", icon: "moon-outline" },
];

/** Miniature chat preview drawn in a given palette. */
function Preview({ scheme }: { scheme: "light" | "dark" | "split" }) {
  const left = scheme === "dark" ? Colors.dark : Colors.light;
  const right = scheme === "light" ? Colors.light : Colors.dark;

  return (
    <View style={styles.preview}>
      {[left, right].map((palette, index) => (
        <View key={index} style={[styles.previewHalf, { backgroundColor: palette.background }]}>
          <View style={[styles.previewBubble, { backgroundColor: palette.bubbleOther, width: "70%" }]} />
          <View
            style={[styles.previewBubble, { backgroundColor: palette.accent, width: "55%", alignSelf: "flex-end" }]}
          />
          <View style={[styles.previewBubble, { backgroundColor: palette.bubbleOther, width: "45%" }]} />
        </View>
      ))}
    </View>
  );
}

export default function ThemeScreen() {
  const { colors, preference, setPreference } = useTheme();
  const { t } = useTranslation();

  return (
    <Screen>
      <Header
        title={t("themeScreen.title")}
        subtitle={t("themeScreen.subtitle")}
        fallbackHref="/profile"
      />

      <View style={styles.list}>
        {options.map((option) => {
          const selected = option.value === preference;
          const label = t(`themeScreen.${option.value}`);
          const description = t(`themeScreen.${option.value}Hint`);
          return (
            <PressableScale
              key={option.value}
              onPress={() => setPreference(option.value)}
              haptic="selection"
              scaleTo={0.98}
              accessibilityRole="radio"
              accessibilityState={{ selected }}
              accessibilityLabel={`${label}. ${description}`}
              style={[
                styles.card,
                {
                  backgroundColor: colors.surface,
                  borderColor: selected ? colors.accent : colors.border,
                },
              ]}
            >
              <Preview scheme={option.value === "system" ? "split" : option.value} />
              <View style={styles.cardFooter}>
                <Ionicons name={option.icon} size={20} color={selected ? colors.accent : colors.textSecondary} />
                <View style={styles.cardText}>
                  <Text style={[styles.label, { color: colors.text }]}>{label}</Text>
                  <Text style={[styles.description, { color: colors.textSecondary }]}>
                    {description}
                  </Text>
                </View>
                {selected ? (
                  <Ionicons name="checkmark-circle" size={24} color={colors.accent} />
                ) : (
                  <View style={[styles.radio, { borderColor: colors.borderStrong }]} />
                )}
              </View>
            </PressableScale>
          );
        })}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  list: {
    gap: Spacing.sm,
  },
  card: {
    borderRadius: Radius.lg,
    borderWidth: 2,
    overflow: "hidden",
  },
  preview: {
    flexDirection: "row",
    height: 96,
  },
  previewHalf: {
    flex: 1,
    padding: Spacing.sm,
    gap: 6,
  },
  previewBubble: {
    height: 14,
    borderRadius: Radius.pill,
  },
  cardFooter: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.sm,
    padding: Spacing.md,
  },
  cardText: {
    flex: 1,
  },
  label: {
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
});
