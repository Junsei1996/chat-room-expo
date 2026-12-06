import { Ionicons } from "@expo/vector-icons";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { ActivityIndicator, Keyboard, Platform, StyleSheet, Text, TextInput, View } from "react-native";
import Animated, { FadeInDown, FadeOutDown, useAnimatedStyle, withSpring } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { IconButton } from "@/components/ui/IconButton";
import { PressableScale } from "@/components/ui/PressableScale";
import { textScriptStyle } from "@/constants/languages";
import { Radius, Spacing, Type, colorForSeed } from "@/constants/theme";
import { useTheme } from "@/context/theme-context";

type ChatInputProps = {
  value: string;
  onChangeText: (value: string) => void;
  onSend: () => void;
  onAttach?: () => void;
  uploading?: boolean;
  disabled?: boolean;
  /** Replaces the placeholder while disabled (e.g. when muted). */
  disabledPlaceholder?: string;
  /** The message being replied to, shown above the field. */
  replyingTo?: { userId: string; name: string; preview: string } | null;
  onCancelReply?: () => void;
  /** Check before sending (AI): shown inside the field once there's text. */
  onCheck?: () => void;
  checking?: boolean;
};

export function ChatInput({
  value,
  onChangeText,
  onSend,
  onAttach,
  uploading = false,
  disabled = false,
  disabledPlaceholder,
  replyingTo,
  onCancelReply,
  onCheck,
  checking = false,
}: ChatInputProps) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const canSend = value.trim().length > 0 && !disabled;

  const [keyboardOpen, setKeyboardOpen] = useState(false);

  useEffect(() => {
    const showEvent = Platform.OS === "ios" ? "keyboardWillShow" : "keyboardDidShow";
    const hideEvent = Platform.OS === "ios" ? "keyboardWillHide" : "keyboardDidHide";
    const show = Keyboard.addListener(showEvent, () => setKeyboardOpen(true));
    const hide = Keyboard.addListener(hideEvent, () => setKeyboardOpen(false));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);

  const sendStyle = useAnimatedStyle(() => ({
    transform: [
      { scale: withSpring(canSend ? 1 : 0.85, { damping: 14, stiffness: 260 }) },
      { rotate: withSpring(canSend ? "0deg" : "-30deg", { damping: 14 }) },
    ],
  }));

  return (
    <View
      style={[
        styles.wrapper,
        {
          paddingBottom: (keyboardOpen ? Spacing.xs : Math.max(insets.bottom, Spacing.xs)) + Spacing.xs,
          backgroundColor: colors.background,
          borderTopColor: colors.border,
        },
      ]}
    >
      {replyingTo ? (
        <Animated.View
          entering={FadeInDown.duration(180)}
          exiting={FadeOutDown.duration(150)}
          style={[
            styles.replyBar,
            {
              backgroundColor: colors.surface,
              borderStartColor: colorForSeed(replyingTo.userId),
            },
          ]}
          accessibilityLiveRegion="polite"
        >
          <View style={styles.replyText}>
            <Text style={[styles.replyTitle, { color: colorForSeed(replyingTo.userId) }]} numberOfLines={1}>
              {t("reply.replyingTo", { name: replyingTo.name })}
            </Text>
            <Text style={[styles.replyPreview, { color: colors.textSecondary }]} numberOfLines={1}>
              {replyingTo.preview}
            </Text>
          </View>
          <IconButton
            icon="close"
            variant="plain"
            size={32}
            accessibilityLabel={t("reply.cancel")}
            onPress={() => onCancelReply?.()}
          />
        </Animated.View>
      ) : null}
      <View style={styles.container}>
        {onAttach ? (
          uploading ? (
            <View style={[styles.uploading, { backgroundColor: colors.surface }]}>
              <ActivityIndicator size="small" color={colors.accent} />
            </View>
          ) : (
            <IconButton
              icon="image-outline"
              accessibilityLabel={t("chat.attach")}
              onPress={onAttach}
              disabled={disabled}
            />
          )
        ) : null}

        <View style={[styles.field, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <TextInput
            placeholder={disabled && disabledPlaceholder ? disabledPlaceholder : t("chat.inputPlaceholder")}
            placeholderTextColor={colors.textTertiary}
            selectionColor={colors.accent}
            style={[styles.input, textScriptStyle(value, Type.body), { color: colors.text }]}
            value={value}
            onChangeText={onChangeText}
            multiline
            maxLength={2000}
            editable={!disabled}
            accessibilityLabel={t("chat.inputPlaceholder")}
          />
          {onCheck && canSend ? (
            <Animated.View entering={FadeInDown.duration(150)} style={styles.check}>
              {checking ? (
                <ActivityIndicator size="small" color={colors.accent} style={styles.checkSpinner} />
              ) : (
                <IconButton
                  icon="sparkles-outline"
                  variant="plain"
                  size={36}
                  accessibilityLabel={t("check.button")}
                  onPress={onCheck}
                />
              )}
            </Animated.View>
          ) : null}
        </View>

        <Animated.View style={sendStyle}>
          <PressableScale
            onPress={onSend}
            disabled={!canSend}
            haptic="medium"
            scaleTo={0.88}
            accessibilityLabel={t("chat.send")}
            style={[styles.send, { backgroundColor: colors.accent }]}
          >
            <Ionicons name="arrow-up" size={22} color={colors.onAccent} />
          </PressableScale>
        </Animated.View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    paddingTop: Spacing.xs,
    gap: Spacing.xs,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  container: {
    flexDirection: "row",
    alignItems: "flex-end",
    gap: Spacing.xs,
    paddingHorizontal: Spacing.sm,
  },
  replyBar: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.xs,
    marginHorizontal: Spacing.sm,
    paddingStart: Spacing.sm,
    paddingVertical: 4,
    borderRadius: Radius.md,
    borderStartWidth: 3,
  },
  replyText: {
    flex: 1,
    gap: 2,
  },
  replyTitle: {
    ...Type.caption,
    fontWeight: "700",
  },
  replyPreview: {
    ...Type.caption,
  },
  uploading: {
    width: 44,
    height: 44,
    borderRadius: Radius.pill,
    alignItems: "center",
    justifyContent: "center",
  },
  field: {
    flex: 1,
    minHeight: 44,
    maxHeight: 132,
    borderRadius: 22,
    borderWidth: 1,
    paddingHorizontal: Spacing.md,
    flexDirection: "row",
    alignItems: "flex-end",
  },
  input: {
    ...Type.body,
    flex: 1,
    maxHeight: 130,
    paddingTop: 11,
    paddingBottom: 11,
  },
  check: {
    marginEnd: -Spacing.xs,
    marginBottom: 3,
  },
  checkSpinner: {
    width: 36,
    height: 36,
  },
  send: {
    width: 44,
    height: 44,
    borderRadius: Radius.pill,
    alignItems: "center",
    justifyContent: "center",
  },
});
