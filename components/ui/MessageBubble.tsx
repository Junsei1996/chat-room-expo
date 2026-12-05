import { Image } from "expo-image";
import { memo } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import Animated, { FadeInDown } from "react-native-reanimated";

import { Avatar } from "@/components/ui/Avatar";
import { Radius, Spacing, Type, colorForSeed } from "@/constants/theme";
import { useTheme } from "@/context/theme-context";
import type { Message } from "@/services/api";

type MessageBubbleProps = {
  message: Message;
  /** First message in a run from the same sender (shows name). */
  isFirstInGroup: boolean;
  /** Last message in a run from the same sender (shows avatar, time and tail). */
  isLastInGroup: boolean;
  /** Animate in (only for messages that arrive live). */
  animate?: boolean;
  onImagePress?: (uri: string) => void;
};

export function formatTime(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
}

const AVATAR_SIZE = 28;

export const MessageBubble = memo(function MessageBubble({
  message,
  isFirstInGroup,
  isLastInGroup,
  animate = false,
  onImagePress,
}: MessageBubbleProps) {
  const { colors } = useTheme();
  const mine = message.isCurrentUser ?? false;
  const isImage = message.type === "image" && !!message.imageUrl;

  const bubbleColor = mine ? colors.accent : colors.bubbleOther;
  const textColor = mine ? colors.onAccent : colors.bubbleOtherText;
  const time = formatTime(message.createdAt);

  const corners = mine
    ? {
        borderTopRightRadius: isFirstInGroup ? Radius.lg : 6,
        borderBottomRightRadius: 6,
      }
    : {
        borderTopLeftRadius: isFirstInGroup ? Radius.lg : 6,
        borderBottomLeftRadius: 6,
      };

  return (
    <Animated.View
      entering={animate ? FadeInDown.springify().damping(18) : undefined}
      style={[
        styles.row,
        mine ? styles.rowMine : styles.rowOther,
        { marginTop: isFirstInGroup ? Spacing.sm : 2 },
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

        {isImage ? (
          <Pressable
            onPress={() => onImagePress?.(message.imageUrl!)}
            accessibilityRole="imagebutton"
            accessibilityLabel={`Photo from ${mine ? "you" : message.user.name}. Tap to view.`}
            style={[styles.imageBubble, corners, { borderColor: colors.border }]}
          >
            <Image
              source={{ uri: message.imageUrl! }}
              style={styles.image}
              contentFit="cover"
              transition={200}
            />
          </Pressable>
        ) : (
          <View style={[styles.bubble, corners, { backgroundColor: bubbleColor }]}>
            <Text style={[styles.text, { color: textColor }]} selectable>
              {message.content}
            </Text>
          </View>
        )}

        {isLastInGroup && time ? (
          <Text style={[styles.time, { color: colors.textTertiary }]}>{time}</Text>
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
  time: {
    fontSize: 11,
    marginHorizontal: Spacing.xs,
    fontVariant: ["tabular-nums"],
  },
});
