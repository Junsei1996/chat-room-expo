import { Ionicons } from "@expo/vector-icons";
import { memo } from "react";
import { StyleSheet, Text, View } from "react-native";

import { LiveDot } from "@/components/ui/LiveDot";
import { PressableScale } from "@/components/ui/PressableScale";
import { CategoryStyles, Radius, Spacing, Type, shadow, withAlpha } from "@/constants/theme";
import { useTheme } from "@/context/theme-context";
import type { Room } from "@/services/api";

type RoomCardProps = {
  room: Room;
  onPress: (room: Room) => void;
};

export const RoomCard = memo(function RoomCard({ room, onPress }: RoomCardProps) {
  const { colors } = useTheme();
  const category = CategoryStyles[room.category] ?? CategoryStyles.Random;

  return (
    <PressableScale
      onPress={() => onPress(room)}
      scaleTo={0.98}
      accessibilityLabel={`${room.name}, ${room.category} room, ${room.online} online`}
      accessibilityHint="Opens the chat room"
      style={[
        styles.card,
        { backgroundColor: colors.surface, borderColor: colors.border },
        shadow(colors, 1),
      ]}
    >
      <View style={styles.header}>
        <View style={[styles.tile, { backgroundColor: withAlpha(category.color, 0.14) }]}>
          <Ionicons name={category.icon} size={22} color={category.color} />
        </View>
        <View style={styles.titleBlock}>
          <View style={styles.titleRow}>
            <Text style={[styles.title, { color: colors.text }]} numberOfLines={1}>
              {room.name}
            </Text>
            {room.privacy === "Private" ? (
              <Ionicons name="lock-closed" size={14} color={colors.textTertiary} />
            ) : null}
          </View>
          <Text style={[styles.meta, { color: colors.textTertiary }]} numberOfLines={1}>
            {room.category} · {room.lastActive || "Quiet"}
          </Text>
        </View>
        <Ionicons name="chevron-forward" size={18} color={colors.textTertiary} />
      </View>

      {room.lastMessage ? (
        <Text style={[styles.preview, { color: colors.textSecondary }]} numberOfLines={2}>
          {room.lastMessage}
        </Text>
      ) : null}

      <View style={styles.footer}>
        <View style={[styles.chip, { backgroundColor: colors.successSoft }]}>
          {room.online > 0 ? <LiveDot color={colors.success} /> : null}
          <Text style={[styles.chipText, { color: colors.success }]}>{room.online} online</Text>
        </View>
        <View style={[styles.chip, { backgroundColor: colors.surfaceMuted }]}>
          <Ionicons name="people" size={13} color={colors.textSecondary} />
          <Text style={[styles.chipText, { color: colors.textSecondary }]}>{room.members}</Text>
        </View>
      </View>
    </PressableScale>
  );
});

const styles = StyleSheet.create({
  card: {
    padding: Spacing.md,
    borderRadius: Radius.lg,
    borderWidth: 1,
    gap: Spacing.sm,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.sm,
  },
  tile: {
    width: 48,
    height: 48,
    borderRadius: Radius.md,
    alignItems: "center",
    justifyContent: "center",
  },
  titleBlock: {
    flex: 1,
    gap: 2,
  },
  titleRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  title: {
    ...Type.body,
    fontWeight: "700",
    flexShrink: 1,
  },
  meta: {
    ...Type.caption,
  },
  preview: {
    ...Type.caption,
    fontSize: 14,
    lineHeight: 20,
  },
  footer: {
    flexDirection: "row",
    gap: Spacing.xs,
  },
  chip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    height: 28,
    paddingHorizontal: 10,
    borderRadius: Radius.pill,
  },
  chipText: {
    fontSize: 12,
    fontWeight: "700",
    fontVariant: ["tabular-nums"],
  },
});
