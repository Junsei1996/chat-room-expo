import { Ionicons } from "@expo/vector-icons";
import * as WebBrowser from "expo-web-browser";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Platform, StyleSheet, Text, View } from "react-native";
import Animated, { FadeIn } from "react-native-reanimated";
import { SafeAreaView } from "react-native-safe-area-context";

import { Button } from "@/components/ui/Button";
import { Radius, Spacing, Type } from "@/constants/theme";
import { useAppMeta } from "@/context/meta-context";
import { useTheme } from "@/context/theme-context";

/**
 * Shows a maintenance or "update required" screen instead of the app when the
 * server's metadata asks for it; otherwise renders the app.
 */
export function MetaGate({ children }: { children: React.ReactNode }) {
  const { meta, updateRequired, refresh } = useAppMeta();
  const { t } = useTranslation();
  const [checking, setChecking] = useState(false);

  if (meta.maintenance.enabled) {
    return (
      <GateScreen
        icon="construct-outline"
        title={t("maintenance.title")}
        body={meta.maintenance.message ?? t("maintenance.body")}
        actionLabel={t("maintenance.retry")}
        loading={checking}
        onAction={async () => {
          setChecking(true);
          await refresh();
          setChecking(false);
        }}
      />
    );
  }

  if (updateRequired) {
    const url = Platform.OS === "ios" ? meta.updateUrl.ios : meta.updateUrl.android;
    return (
      <GateScreen
        icon="arrow-up-circle-outline"
        title={t("update.title")}
        body={url ? t("update.body") : `${t("update.body")} ${t("update.noLink")}`}
        actionLabel={url ? t("update.button") : undefined}
        onAction={url ? () => WebBrowser.openBrowserAsync(url).catch(() => {}) : undefined}
      />
    );
  }

  return <>{children}</>;
}

function GateScreen({
  icon,
  title,
  body,
  actionLabel,
  onAction,
  loading = false,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  title: string;
  body: string;
  actionLabel?: string;
  onAction?: () => void;
  loading?: boolean;
}) {
  const { colors } = useTheme();

  return (
    <SafeAreaView style={[styles.page, { backgroundColor: colors.background }]}>
      <Animated.View entering={FadeIn.duration(300)} style={styles.content}>
        <View style={[styles.icon, { backgroundColor: colors.accentSoft }]}>
          <Ionicons name={icon} size={36} color={colors.accent} />
        </View>
        <Text style={[styles.title, { color: colors.text }]} accessibilityRole="header">
          {title}
        </Text>
        <Text style={[styles.body, { color: colors.textSecondary }]}>{body}</Text>
        {actionLabel && onAction ? (
          <Button label={actionLabel} onPress={onAction} loading={loading} style={styles.button} />
        ) : null}
      </Animated.View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  page: {
    flex: 1,
    justifyContent: "center",
  },
  content: {
    alignItems: "center",
    gap: Spacing.sm,
    paddingHorizontal: Spacing.xl,
  },
  icon: {
    width: 80,
    height: 80,
    borderRadius: Radius.xl,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: Spacing.sm,
  },
  title: {
    ...Type.display,
    textAlign: "center",
  },
  body: {
    ...Type.body,
    textAlign: "center",
    maxWidth: 340,
  },
  button: {
    alignSelf: "stretch",
    marginTop: Spacing.md,
  },
});
