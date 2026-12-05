import { Ionicons } from "@expo/vector-icons";
import { Image } from "expo-image";
import { memo } from "react";
import { useTranslation } from "react-i18next";
import { Pressable, StyleSheet, Text, View } from "react-native";
import Animated, { FadeInDown } from "react-native-reanimated";

import { Avatar } from "@/components/ui/Avatar";
import { triggerHaptic } from "@/components/ui/PressableScale";
import { textDirectionStyle } from "@/constants/languages";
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
  /** Long press: reply, report or block. */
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
  onLongPress,
  onReplyPress,
  highlighted = false,
  currentUserId,
}: MessageBubbleProps) {
  const { colors } = useTheme();
  const { t } = useTranslation();
  const mine = message.isCurrentUser ?? false;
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
            <Avatar name={message.user.name} seed={message.userId} size={AVATAR_SIZE} />
          ) : null}
        </View>
      ) : null}

      <View style={[styles.column, mine ? styles.columnMine : styles.columnOther]}>
        {!mine && isFirstInGroup ? (
          <Text style={[styles.sender, { color: colorForSeed(message.userId) }]}>
            {message.user.name}
          </Text>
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
                textDirectionStyle(replyText),
                { color: colors.textSecondary, fontStyle: reply.unavailable ? "italic" : "normal" },
              ]}
              numberOfLines={2}
            >
              {replyText}
            </Text>
          </Pressable>
        ) : null}

        {isImage ? (
          <Pressable
            onPress={() => (problem ? pressStatus() : onImagePress?.(message.imageUrl!))}
            onLongPress={longPress}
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
            onLongPress={longPress}
            accessibilityActions={onLongPress ? [{ name: "longpress", label: t("actions.title") }] : undefined}
            onAccessibilityAction={longPress}
            accessibilityRole={problem ? "button" : undefined}
            accessibilityHint={problem ? t(`status.${status}`) : undefined}
            style={[styles.bubble, corners, { backgroundColor: bubbleColor }, problemBorder]}
          >
            <Text style={[styles.text, textDirectionStyle(message.content), { color: textColor }]} selectable>
              {message.content}
            </Text>
          </Pressable>
        )}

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
  sender: {
    ...Type.caption,
    fontWeight: "700",
    marginLeft: Spacing.sm,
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
