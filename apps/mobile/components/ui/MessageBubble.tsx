import { Ionicons } from "@expo/vector-icons";
import { Image } from "expo-image";
import { memo } from "react";
import { useTranslation } from "react-i18next";
import { Pressable, StyleSheet, Text, View } from "react-native";
import Animated, { FadeInDown } from "react-native-reanimated";

import { Avatar } from "@/components/ui/Avatar";
import {
  MessageContextMenu,
  type MessageAction,
  type MessageActionOptions,
} from "@/components/ui/MessageContextMenu";
import { triggerHaptic } from "@/components/ui/PressableScale";
import { textScriptStyle } from "@/constants/languages";
import { Radius, Spacing, Type, colorForSeed, withAlpha } from "@/constants/theme";
import { useTheme } from "@/context/theme-context";
import { formatTime } from "@/i18n/helpers";
import type { Message, MessageStatus } from "@/services/api";

type MessageBubbleProps = {
  message: Message;
  /** First message in a run from the same sender (shows name). */
  isFirstInGroup: boolean;
  /** Last message in a run from the same sender (shows avatar, time and tail). */
  isLastInGroup: boolean;
  /** Animate in (only for messages that arrive live). */
  animate?: boolean;
  onImagePress?: (uri: string) => void;
  /** Tapping the status icon (or a failed/blocked/hidden bubble) of your own message. */
  onStatusPress?: (message: Message) => void;
  /** A choice from the native long-press menu (reply, copy, translate, explain, report, block). */
  onAction?: (message: Message, action: MessageAction) => void;
  /** Which AI features the menu offers (keep this object stable: the bubble is memoized). */
  aiFeatures?: Pick<MessageActionOptions, "canTranslate" | "canExplain">;
  /** A translation to show under the text (Phase 6). */
  translation?: string | null;
  /** Opens the actions sheet: the screen-reader route to the same actions. */
  onLongPress?: (message: Message) => void;
  /** Tapping the quoted message above a reply. */
  onReplyPress?: (messageId: string) => void;
  /** Briefly marks the message (after jumping to it from a reply). */
  highlighted?: boolean;
  /** Id of the signed-in user, to label quotes of your own messages "You". */
  currentUserId?: string;
};

const AVATAR_SIZE = 28;

const STATUS_ICONS: Record<MessageStatus, keyof typeof Ionicons.glyphMap> = {
  sending: "time-outline",
  sent: "checkmark",
  failed: "alert-circle",
  blocked: "ban",
  hidden: "eye-off",
};

export const MessageBubble = memo(function MessageBubble({
  message,
  isFirstInGroup,
  isLastInGroup,
  animate = false,
  onImagePress,
  onStatusPress,
  onAction,
  aiFeatures,
  translation,
  onLongPress,
  onReplyPress,
  highlighted = false,
  currentUserId,
}: MessageBubbleProps) {
  const { colors } = useTheme();
  const { t } = useTranslation();
  const mine = message.isCurrentUser ?? false;
  const bot = message.user.isBot ?? false;
  // The AI host's name is translated; everyone else's is their own.
  const senderName = bot ? t("aiHost.name") : message.user.name;
  const isImage = message.type === "image" && !!message.imageUrl;
  const status = message.status ?? "sent";
  const problem = mine && (status === "failed" || status === "blocked" || status === "hidden");

  const bubbleColor = problem ? colors.surfaceMuted : mine ? colors.accent : colors.bubbleOther;
  const textColor = problem ? colors.textSecondary : mine ? colors.onAccent : colors.bubbleOtherText;
  const time = formatTime(message.createdAt);
  // Your own messages always show their status while it isn't a plain "sent".
  const showFooter = isLastInGroup || (mine && status !== "sent");

  // Start/end (not left/right) so the tail side flips in right-to-left layouts.
  const corners = mine
    ? {
        borderTopEndRadius: isFirstInGroup ? Radius.lg : 6,
        borderBottomEndRadius: 6,
      }
    : {
        borderTopStartRadius: isFirstInGroup ? Radius.lg : 6,
        borderBottomStartRadius: 6,
      };
  const problemBorder = problem
    ? { borderWidth: 1, borderColor: colors.danger, borderStyle: "dashed" as const }
    : null;

  const pressStatus = () => onStatusPress?.(message);
  const longPress = () => {
    if (!onLongPress) return;
    triggerHaptic("medium");
    onLongPress(message);
  };

  const reply = message.replyTo;
  const replyName = reply && !reply.unavailable
    ? reply.userId === currentUserId
      ? t("reply.you")
      : reply.userIsBot
        ? t("aiHost.name")
        : reply.userName
    : "";
  const replyText = reply && !reply.unavailable
    ? reply.type === "image"
      ? t("reply.photo")
      : (reply.content ?? "")
    : t("reply.unavailable");

  return (
    <Animated.View
      entering={animate ? FadeInDown.springify().damping(18) : undefined}
      style={[
        styles.row,
        mine ? styles.rowMine : styles.rowOther,
        { marginTop: isFirstInGroup ? Spacing.sm : 2, opacity: status === "sending" ? 0.7 : 1 },
        highlighted && { backgroundColor: withAlpha(colors.accent, 0.12), borderRadius: Radius.md },
      ]}
    >
      {!mine ? (
        <View style={styles.avatarSlot}>
          {isLastInGroup ? (
            bot ? (
              <View style={[styles.botAvatar, { backgroundColor: colors.accentSoft }]}>
                <Ionicons name="sparkles" size={15} color={colors.accent} />
              </View>
            ) : (
              <Avatar name={message.user.name} seed={message.userId} size={AVATAR_SIZE} />
            )
          ) : null}
        </View>
      ) : null}

      <View style={[styles.column, mine ? styles.columnMine : styles.columnOther]}>
        {!mine && isFirstInGroup ? (
          <View style={styles.senderRow}>
            <Text style={[styles.sender, { color: bot ? colors.accent : colorForSeed(message.userId) }]}>
              {senderName}
            </Text>
            {bot ? (
              <View style={[styles.botBadge, { backgroundColor: colors.accentSoft }]}>
                <Text style={[styles.botBadgeText, { color: colors.accent }]}>{t("aiHost.badge")}</Text>
              </View>
            ) : null}
          </View>
        ) : null}

        {reply ? (
          <Pressable
            onPress={() => !reply.unavailable && onReplyPress?.(reply.id)}
            disabled={reply.unavailable}
            accessibilityRole="button"
            accessibilityLabel={reply.unavailable ? replyText : `${replyName}: ${replyText}`}
            accessibilityHint={reply.unavailable ? undefined : t("reply.jumpHint")}
            style={[
              styles.quote,
              {
                backgroundColor: colors.surfaceMuted,
                borderStartColor: reply.unavailable ? colors.borderStrong : colorForSeed(reply.userId),
              },
            ]}
          >
            {!reply.unavailable ? (
              <Text style={[styles.quoteName, { color: colorForSeed(reply.userId) }]} numberOfLines={1}>
                {replyName}
              </Text>
            ) : null}
            <Text
              style={[
                styles.quoteText,
                textScriptStyle(replyText, Type.caption),
                { color: colors.textSecondary, fontStyle: reply.unavailable ? "italic" : "normal" },
              ]}
              numberOfLines={2}
            >
              {replyText}
            </Text>
          </Pressable>
        ) : null}

        <MessageContextMenu message={message} options={{ ...aiFeatures, translated: !!translation }} onAction={onAction}>
          {isImage ? (
            <Pressable
              onPress={() => (problem ? pressStatus() : onImagePress?.(message.imageUrl!))}
              onLongPress={onAction ? undefined : longPress}
              accessibilityActions={onLongPress ? [{ name: "longpress", label: t("actions.title") }] : undefined}
              onAccessibilityAction={longPress}
              accessibilityRole="imagebutton"
              accessibilityLabel={t("chat.photoFrom", { name: mine ? t("chat.you") : message.user.name })}
              style={[styles.imageBubble, corners, { borderColor: colors.border }, problemBorder]}
            >
              <Image
                source={{ uri: message.imageUrl! }}
                style={[styles.image, problem && styles.imageProblem]}
                contentFit="cover"
                transition={200}
              />
            </Pressable>
          ) : (
            <Pressable
              onPress={problem ? pressStatus : undefined}
              onLongPress={onAction ? undefined : longPress}
              accessibilityActions={onLongPress ? [{ name: "longpress", label: t("actions.title") }] : undefined}
              onAccessibilityAction={longPress}
              accessibilityRole={problem ? "button" : undefined}
              accessibilityHint={problem ? t(`status.${status}`) : undefined}
              style={[styles.bubble, corners, { backgroundColor: bubbleColor }, problemBorder]}
            >
              <Text style={[styles.text, textScriptStyle(message.content, Type.body), { color: textColor }]}>
                {message.content}
              </Text>
              {translation ? (
                <View
                  style={[styles.translation, { borderTopColor: colors.borderStrong }]}
                  accessibilityLabel={`${t("translation.label")}: ${translation}`}
                >
                  <Text style={[styles.translationLabel, { color: textColor }]}>
                    {t("translation.label")}
                  </Text>
                  <Text style={[styles.text, textScriptStyle(translation, Type.body), { color: textColor }]}>
                    {translation}
                  </Text>
                </View>
              ) : null}
            </Pressable>
          )}
        </MessageContextMenu>

        {showFooter ? (
          <View style={styles.footer}>
            {time && isLastInGroup ? (
              <Text style={[styles.time, { color: colors.textTertiary }]}>{time}</Text>
            ) : null}
            {mine ? (
              <Pressable
                onPress={pressStatus}
                hitSlop={12}
                accessibilityRole="button"
                accessibilityLabel={t(`status.${status}`)}
              >
                <Ionicons
                  name={STATUS_ICONS[status]}
                  size={status === "sent" || status === "sending" ? 13 : 15}
                  color={problem ? colors.danger : colors.textTertiary}
                />
              </Pressable>
            ) : null}
          </View>
        ) : null}
      </View>
    </Animated.View>
  );
});

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "flex-end",
    gap: Spacing.xs,
  },
  rowMine: {
    justifyContent: "flex-end",
    paddingLeft: 56,
  },
  rowOther: {
    justifyContent: "flex-start",
    paddingRight: 56,
  },
  avatarSlot: {
    width: AVATAR_SIZE,
    marginBottom: 22,
  },
  column: {
    flexShrink: 1,
    gap: 4,
  },
  columnMine: {
    alignItems: "flex-end",
  },
  columnOther: {
    alignItems: "flex-start",
  },
  senderRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    marginStart: Spacing.sm,
  },
  sender: {
    ...Type.caption,
    fontWeight: "700",
  },
  botBadge: {
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: Radius.pill,
  },
  botBadgeText: {
    fontSize: 10,
    fontWeight: "800",
    letterSpacing: 0.4,
    textTransform: "uppercase",
  },
  botAvatar: {
    width: AVATAR_SIZE,
    height: AVATAR_SIZE,
    borderRadius: AVATAR_SIZE / 2,
    alignItems: "center",
    justifyContent: "center",
  },
  translation: {
    marginTop: 6,
    paddingTop: 6,
    borderTopWidth: StyleSheet.hairlineWidth,
    gap: 2,
  },
  translationLabel: {
    ...Type.caption,
    opacity: 0.7,
    fontSize: 11,
    fontWeight: "700",
    letterSpacing: 0.4,
    textTransform: "uppercase",
  },
  bubble: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: Radius.lg,
  },
  text: {
    ...Type.body,
  },
  imageBubble: {
    borderRadius: Radius.lg,
    overflow: "hidden",
    borderWidth: 1,
  },
  image: {
    width: 220,
    height: 260,
  },
  quote: {
    maxWidth: 260,
    paddingVertical: 6,
    paddingHorizontal: Spacing.sm,
    borderRadius: Radius.sm,
    borderStartWidth: 3,
    gap: 2,
  },
  quoteName: {
    ...Type.caption,
    fontSize: 12,
    fontWeight: "700",
  },
  quoteText: {
    ...Type.caption,
  },
  imageProblem: {
    opacity: 0.45,
  },
  footer: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    marginHorizontal: Spacing.xs,
  },
  time: {
    fontSize: 11,
    fontVariant: ["tabular-nums"],
  },
});
