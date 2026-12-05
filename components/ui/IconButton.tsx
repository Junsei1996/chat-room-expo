import { Ionicons } from "@expo/vector-icons";
import { StyleSheet, type StyleProp, type ViewStyle } from "react-native";

import { PressableScale } from "@/components/ui/PressableScale";
import { Radius } from "@/constants/theme";
import { useTheme } from "@/context/theme-context";
import { directionalIcon } from "@/i18n/helpers";

type IconButtonProps = {
  icon: keyof typeof Ionicons.glyphMap;
  onPress: () => void;
  accessibilityLabel: string;
  variant?: "surface" | "plain" | "accent";
  size?: number;
  style?: StyleProp<ViewStyle>;
  disabled?: boolean;
};

export function IconButton({
  icon,
  onPress,
  accessibilityLabel,
  variant = "surface",
  size = 44,
  style,
  disabled,
}: IconButtonProps) {
  const { colors } = useTheme();
  const background =
    variant === "accent" ? colors.accent : variant === "surface" ? colors.surface : "transparent";
  const color = variant === "accent" ? colors.onAccent : colors.text;

  return (
    <PressableScale
      onPress={onPress}
      disabled={disabled}
      accessibilityLabel={accessibilityLabel}
      hitSlop={6}
      scaleTo={0.9}
      style={[
        styles.button,
        {
          width: size,
          height: size,
          backgroundColor: background,
          borderColor: variant === "surface" ? colors.border : "transparent",
        },
        style,
      ]}
    >
      <Ionicons name={directionalIcon(icon)} size={Math.round(size * 0.47)} color={color} />
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  button: {
    alignItems: "center",
    justifyContent: "center",
    borderRadius: Radius.pill,
    borderWidth: 1,
  },
});
