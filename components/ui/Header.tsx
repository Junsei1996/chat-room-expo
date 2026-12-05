import { Ionicons } from "@expo/vector-icons";
import { useRouter, type Href } from "expo-router";
import { useTranslation } from "react-i18next";
import { StyleSheet, Text, View } from "react-native";

import { IconButton } from "@/components/ui/IconButton";
import { Spacing, Type } from "@/constants/theme";
import { useTheme } from "@/context/theme-context";

type HeaderProps = {
  title: string;
  subtitle?: string;
  /** Route used when there is no screen to go back to. */
  fallbackHref?: Href;
  showBack?: boolean;
  rightIcon?: keyof typeof Ionicons.glyphMap;
  rightLabel?: string;
  onRightPress?: () => void;
};

/** Large-title header used by secondary screens. */
export function Header({
  title,
  subtitle,
  fallbackHref = "/rooms",
  showBack = true,
  rightIcon,
  rightLabel,
  onRightPress,
}: HeaderProps) {
  const router = useRouter();
  const { colors } = useTheme();
  const { t } = useTranslation();

  const handleBack = () => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace(fallbackHref);
    }
  };

  return (
    <View style={styles.wrapper}>
      {showBack || rightIcon ? (
        <View style={styles.toolbar}>
          {showBack ? (
            <IconButton icon="chevron-back" accessibilityLabel={t("common.goBack")} onPress={handleBack} />
          ) : (
            <View />
          )}
          {rightIcon && onRightPress ? (
            <IconButton
              icon={rightIcon}
              accessibilityLabel={rightLabel ?? ""}
              onPress={onRightPress}
            />
          ) : null}
        </View>
      ) : null}
      <Text style={[styles.title, { color: colors.text }]} accessibilityRole="header">
        {title}
      </Text>
      {subtitle ? (
        <Text style={[styles.subtitle, { color: colors.textSecondary }]}>{subtitle}</Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    gap: Spacing.xs,
    marginBottom: Spacing.lg,
  },
  toolbar: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: Spacing.md,
  },
  title: {
    ...Type.display,
  },
  subtitle: {
    ...Type.body,
  },
});
