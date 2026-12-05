import { StyleSheet, Text, View, type StyleProp, type ViewStyle } from "react-native";

import { colorForSeed, withAlpha } from "@/constants/theme";

export function getInitials(name: string) {
  return (
    name
      .split(" ")
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase() ?? "")
      .join("") || "?"
  );
}

type AvatarProps = {
  name: string;
  seed?: string;
  size?: number;
  /** "soft" = tinted background with colored initials, "solid" = filled. */
  tone?: "soft" | "solid";
  style?: StyleProp<ViewStyle>;
};

export function Avatar({ name, seed, size = 40, tone = "soft", style }: AvatarProps) {
  const color = colorForSeed(seed ?? name);

  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[
        styles.avatar,
        {
          width: size,
          height: size,
          borderRadius: size / 2,
          backgroundColor: tone === "solid" ? color : withAlpha(color, 0.16),
        },
        style,
      ]}
    >
      <Text
        style={[
          styles.initials,
          { fontSize: Math.round(size * 0.38), color: tone === "solid" ? "#FFFFFF" : color },
        ]}
      >
        {getInitials(name)}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  avatar: {
    alignItems: "center",
    justifyContent: "center",
  },
  initials: {
    fontWeight: "700",
  },
});
