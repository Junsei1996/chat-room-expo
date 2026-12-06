import { FLAG_REASONS } from "@chatflow/shared";
import { Ionicons } from "@expo/vector-icons";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Modal, Platform, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Button } from "@/components/ui/Button";
import { IconButton } from "@/components/ui/IconButton";
import {
  messageActions,
  type MessageAction,
  type MessageActionOptions,
} from "@/components/ui/MessageContextMenu";
import { triggerHaptic } from "@/components/ui/PressableScale";
import { SettingsGroup, SettingsRow } from "@/components/ui/SettingsRow";
import { TextField } from "@/components/ui/TextField";
import { textScriptStyle } from "@/constants/languages";
import { Radius, Spacing, Type } from "@/constants/theme";
import { useTheme } from "@/context/theme-context";
import { apiErrorMessage } from "@/i18n/helpers";
import type { FlagReason, Message } from "@/services/api";

const REASONS = FLAG_REASONS;

type MessageActionSheetProps = {
  /** The message; the sheet is open while this is set. */
  message: Message | null;
  /** "report" opens straight on the report form (chosen from the native menu). */
  startAt?: "actions" | "report";
  onClose: () => void;
  onReply: (message: Message) => void;
  onCopy: (message: Message) => void;
  /** Translate, hide the translation, or explain (Phase 6). */
  aiOptions?: MessageActionOptions;
  onAiAction?: (message: Message, action: MessageAction) => void;
  /** Sends the report; throws on failure so the sheet can show the error. */
  onReport: (message: Message, reason: FlagReason, note: string) => Promise<void>;
  onBlock: (message: Message) => void;
};

/**
 * Actions for a chat message as a sheet: reply, copy, report (with a reason form) and block.
 * The long-press menu is native (MessageContextMenu); this sheet holds the report form and is
 * the screen-reader route to the same actions.
 */
export function MessageActionSheet({
  message,
  startAt = "actions",
  onClose,
  onReply,
  onCopy,
  aiOptions,
  onAiAction,
  onReport,
  onBlock,
}: MessageActionSheetProps) {
  const { colors } = useTheme();
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const [step, setStep] = useState<"actions" | "report">("actions");
  const [reason, setReason] = useState<FlagReason | null>(null);
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  // Each time the sheet opens for a message, start on the requested step.
  const [openedFor, setOpenedFor] = useState<Message | null>(null);
  if (message !== openedFor) {
    setOpenedFor(message);
    if (message) setStep(startAt);
  }

  const close = () => {
    setStep("actions");
    setReason(null);
    setNote("");
    setError("");
    onClose();
  };

  const mine = message?.isCurrentUser ?? false;
  const actions = messageActions(message, aiOptions);
  const aiActions = actions.filter(
    (action): action is "translate" | "hideTranslation" | "explain" =>
      action === "translate" || action === "hideTranslation" || action === "explain",
  );
  const canReply = actions.includes("reply");
  const canCopy = actions.includes("copy");
  const canReport = actions.includes("report");
  const canBlock = actions.includes("block");

  const submitReport = async () => {
    if (!message) return;
    if (!reason) {
      setError(t("report.chooseReason"));
      triggerHaptic("error");
      return;
    }
    setSubmitting(true);
    setError("");
    try {
      await onReport(message, reason, note.trim());
      close();
    } catch (err) {
      triggerHaptic("error");
      setError(apiErrorMessage(t, err, "report.error"));
    } finally {
      setSubmitting(false);
    }
  };

  const preview = message
    ? message.type === "image"
      ? t("reply.photo")
      : (message.content ?? "")
    : "";

  return (
    <Modal
      visible={!!message}
      animationType="slide"
      presentationStyle={Platform.OS === "ios" ? "formSheet" : undefined}
      onRequestClose={step === "report" && startAt !== "report" ? () => setStep("actions") : close}
    >
      <View style={[styles.sheet, { backgroundColor: colors.background }]}>
        <View style={styles.toolbar}>
          {step === "report" && startAt !== "report" ? (
            <IconButton icon="chevron-back" accessibilityLabel={t("common.goBack")} onPress={() => setStep("actions")} />
          ) : null}
          <Text style={[styles.title, { color: colors.text }]} accessibilityRole="header">
            {step === "report" ? t("report.title") : t("actions.title")}
          </Text>
          <IconButton icon="close" accessibilityLabel={t("common.close")} onPress={close} />
        </View>

        <ScrollView
          contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + Spacing.lg }]}
          keyboardShouldPersistTaps="handled"
        >
          {message ? (
            <View style={[styles.preview, { backgroundColor: colors.surface, borderColor: colors.border }]}>
              <Text style={[styles.previewName, { color: colors.textSecondary }]}>
                {mine ? t("reply.you") : message.user.isBot ? t("aiHost.name") : message.user.name}
              </Text>
              <Text style={[styles.previewText, textScriptStyle(preview, Type.body), { color: colors.text }]} numberOfLines={3}>
                {preview}
              </Text>
            </View>
          ) : null}

          {step === "actions" ? (
            actions.length > 0 ? (
              <SettingsGroup>
                {canReply ? (
                  <SettingsRow
                    title={t("actions.reply")}
                    icon="arrow-undo-outline"
                    iconColor="#3B82F6"
                    onPress={() => {
                      if (message) onReply(message);
                      close();
                    }}
                    last={!canCopy && !canReport && !canBlock}
                  />
                ) : null}
                {canCopy ? (
                  <SettingsRow
                    title={t("actions.copy")}
                    icon="copy-outline"
                    iconColor="#8B5CF6"
                    onPress={() => {
                      if (message) onCopy(message);
                      close();
                    }}
                    last={aiActions.length === 0 && !canReport && !canBlock}
                  />
                ) : null}
                {aiActions.map((action, index) => (
                  <SettingsRow
                    key={action}
                    title={t(`actions.${action}`)}
                    icon={action === "explain" ? "bulb-outline" : "language-outline"}
                    iconColor="#10B981"
                    onPress={() => {
                      if (message) {
                        const target = message;
                        close();
                        // Explain opens its own sheet once this one has closed.
                        setTimeout(() => onAiAction?.(target, action), action === "explain" ? 350 : 0);
                      }
                    }}
                    last={index === aiActions.length - 1 && !canReport && !canBlock}
                  />
                ))}
                {canReport ? (
                  <SettingsRow
                    title={t("actions.report")}
                    icon="flag-outline"
                    iconColor="#F59E0B"
                    onPress={() => setStep("report")}
                    last={!canBlock}
                  />
                ) : null}
                {canBlock && message ? (
                  <SettingsRow
                    title={t("actions.block", { name: message.user.name })}
                    icon="hand-left-outline"
                    destructive
                    onPress={() => {
                      onBlock(message);
                      close();
                    }}
                    last
                  />
                ) : null}
              </SettingsGroup>
            ) : (
              <Text style={[styles.body, { color: colors.textSecondary }]}>{t("actions.unavailable")}</Text>
            )
          ) : (
            <View style={styles.form}>
              <Text style={[styles.body, { color: colors.textSecondary }]}>{t("report.subtitle")}</Text>
              <SettingsGroup title={t("report.reasonLabel")}>
                {REASONS.map((item, index) => (
                  <SettingsRow
                    key={item}
                    title={t(`report.reasons.${item}`)}
                    checked={reason === item}
                    onPress={() => {
                      triggerHaptic("selection");
                      setReason(item);
                      setError("");
                    }}
                    last={index === REASONS.length - 1}
                  />
                ))}
              </SettingsGroup>
              <TextField
                placeholder={t("report.notePlaceholder")}
                value={note}
                onChangeText={(value) => setNote(value.slice(0, 300))}
                hint={`${note.length}/300`}
                multiline
              />
              {error ? (
                <View style={[styles.errorBox, { backgroundColor: colors.dangerSoft }]} accessibilityLiveRegion="polite">
                  <Ionicons name="alert-circle" size={16} color={colors.danger} />
                  <Text style={[styles.errorText, { color: colors.danger }]}>{error}</Text>
                </View>
              ) : null}
              <Button
                label={t("report.submit")}
                icon="flag"
                onPress={submitReport}
                loading={submitting}
                disabled={!reason}
              />
            </View>
          )}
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
    gap: Spacing.xs,
    paddingHorizontal: Spacing.md,
    marginBottom: Spacing.sm,
  },
  title: {
    ...Type.title,
    flex: 1,
    paddingHorizontal: Spacing.xs,
  },
  content: {
    paddingHorizontal: Spacing.lg,
    gap: Spacing.lg,
  },
  preview: {
    padding: Spacing.md,
    borderRadius: Radius.lg,
    borderWidth: 1,
    gap: 4,
  },
  previewName: {
    ...Type.caption,
    fontWeight: "700",
  },
  previewText: {
    ...Type.body,
  },
  form: {
    gap: Spacing.lg,
  },
  body: {
    ...Type.body,
    fontSize: 15,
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
});
