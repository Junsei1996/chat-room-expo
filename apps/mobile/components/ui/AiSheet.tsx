import { Ionicons } from "@expo/vector-icons";
import { useTranslation } from "react-i18next";
import { ActivityIndicator, Modal, Platform, ScrollView, StyleSheet, Text, View } from "react-native";
import Animated, { FadeIn } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Button } from "@/components/ui/Button";
import { IconButton } from "@/components/ui/IconButton";
import { textScriptStyle } from "@/constants/languages";
import { Radius, Spacing, Type } from "@/constants/theme";
import { useTheme } from "@/context/theme-context";

export type AiSheetState =
  | { status: "loading" }
  | { status: "error"; message: string }
  | { status: "done"; body: string; remaining: number | null; highlight?: string };

type AiSheetProps = {
  visible: boolean;
  title: string;
  /** What the AI looked at: the message, or the member's draft. */
  source: { label: string; text: string } | null;
  state: AiSheetState;
  onClose: () => void;
  /** Main action once done (e.g. "Use this"); the sheet stays open until the caller closes it. */
  primary?: { label: string; onPress: () => void } | null;
  secondary?: { label: string; onPress: () => void } | null;
};

/**
 * Sheet for AI answers about a message or draft (explain, check before sending). Shows the
 * source text, the answer (or a spinner or error), and how many requests are left today.
 */
export function AiSheet({ visible, title, source, state, onClose, primary, secondary }: AiSheetProps) {
  const { colors } = useTheme();
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();

  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle={Platform.OS === "ios" ? "formSheet" : undefined}
      onRequestClose={onClose}
    >
      <View style={[styles.sheet, { backgroundColor: colors.background }]}>
        <View style={styles.toolbar}>
          <View style={[styles.badge, { backgroundColor: colors.accentSoft }]}>
            <Ionicons name="sparkles" size={16} color={colors.accent} />
          </View>
          <Text style={[styles.title, { color: colors.text }]} accessibilityRole="header">
            {title}
          </Text>
          <IconButton icon="close" accessibilityLabel={t("common.close")} onPress={onClose} />
        </View>

        <ScrollView contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + Spacing.lg }]}>
          {source ? (
            <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
              <Text style={[styles.label, { color: colors.textTertiary }]}>{source.label}</Text>
              <Text style={[styles.body, { color: colors.text }, textScriptStyle(source.text, Type.body)]}>
                {source.text}
              </Text>
            </View>
          ) : null}

          {state.status === "loading" ? (
            <View style={styles.loading} accessibilityLiveRegion="polite">
              <ActivityIndicator color={colors.accent} />
              <Text style={[styles.caption, { color: colors.textSecondary }]}>{t("ai.thinking")}</Text>
            </View>
          ) : state.status === "error" ? (
            <View style={[styles.errorBox, { backgroundColor: colors.dangerSoft }]} accessibilityLiveRegion="polite">
              <Ionicons name="alert-circle" size={16} color={colors.danger} />
              <Text style={[styles.errorText, { color: colors.danger }]}>{state.message}</Text>
            </View>
          ) : (
            <Animated.View entering={FadeIn.duration(250)} style={styles.result}>
              {state.highlight ? (
                <View style={[styles.card, { backgroundColor: colors.accentSoft, borderColor: colors.accentSoft }]}>
                  <Text style={[styles.label, { color: colors.accent }]}>{t("check.suggestion")}</Text>
                  <Text
                    style={[styles.body, { color: colors.text }, textScriptStyle(state.highlight, Type.body)]}
                    selectable
                  >
                    {state.highlight}
                  </Text>
                </View>
              ) : null}
              {state.body ? (
                <Text style={[styles.body, { color: colors.text }, textScriptStyle(state.body, Type.body)]} selectable>
                  {state.body}
                </Text>
              ) : null}
              <Text style={[styles.caption, { color: colors.textTertiary }]}>
                {t("ai.disclaimer")}
                {state.remaining !== null ? ` ${t("ai.remaining", { count: state.remaining })}` : ""}
              </Text>
            </Animated.View>
          )}

          {state.status === "done" && (primary || secondary) ? (
            <View style={styles.actions}>
              {primary ? <Button label={primary.label} icon="checkmark" onPress={primary.onPress} /> : null}
              {secondary ? <Button label={secondary.label} variant="ghost" onPress={secondary.onPress} /> : null}
            </View>
          ) : null}
        </ScrollView>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  sheet: {
    flex: 1,
    paddingTop: Spacing.md,
  },
  toolbar: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.sm,
    paddingHorizontal: Spacing.md,
    marginBottom: Spacing.sm,
  },
  badge: {
    width: 32,
    height: 32,
    borderRadius: Radius.pill,
    alignItems: "center",
    justifyContent: "center",
    marginStart: Spacing.xs,
  },
  title: {
    ...Type.title,
    flex: 1,
  },
  content: {
    paddingHorizontal: Spacing.lg,
    gap: Spacing.lg,
  },
  card: {
    padding: Spacing.md,
    borderRadius: Radius.lg,
    borderWidth: 1,
    gap: 4,
  },
  label: {
    ...Type.caption,
    fontWeight: "700",
    letterSpacing: 0.4,
    textTransform: "uppercase",
  },
  body: {
    ...Type.body,
  },
  caption: {
    ...Type.caption,
  },
  loading: {
    alignItems: "center",
    gap: Spacing.sm,
    paddingVertical: Spacing.xl,
  },
  result: {
    gap: Spacing.md,
  },
  errorBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.xs,
    padding: Spacing.sm,
    borderRadius: Radius.sm,
  },
  errorText: {
    ...Type.caption,
    fontWeight: "700",
    flex: 1,
  },
  actions: {
    gap: Spacing.xs,
  },
});
