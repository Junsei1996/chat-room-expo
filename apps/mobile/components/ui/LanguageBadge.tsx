import { StyleSheet, Text, View } from "react-native";

import { Radius, colorForSeed, withAlpha } from "@/constants/theme";

type LanguageBadgeProps = {
  /** Language code shown on the tile (a room's target language). */
  code: string;
  size?: number;
  /** Solid white tile, for use on colored backgrounds. */
  inverted?: boolean;
};

/** Square tile with a language code, tinted per language. Stands in for flags, which name countries, not languages. */
export function LanguageBadge({ code, size = 48, inverted = false }: LanguageBadgeProps) {
  const color = colorForSeed(code);
  const label = code.toUpperCase();

  return (
    <View
      accessible={false}
      style={[
        styles.tile,
        {
          width: size,
          height: size,
          borderRadius: size >= 44 ? Radius.md : Radius.sm,
          backgroundColor: inverted ? "#FFFFFF" : withAlpha(color, 0.14),
        },
      ]}
    >
      <Text
        style={[
          styles.code,
          { color, fontSize: label.length > 2 ? size * 0.28 : size * 0.34 },
        ]}
      >
        {label}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  tile: {
    alignItems: "center",
    justifyContent: "center",
  },
  code: {
    fontWeight: "800",
    letterSpacing: 0.5,
  },
});
