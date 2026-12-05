import { useEffect } from "react";
import { StyleSheet, View, type DimensionValue } from "react-native";
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from "react-native-reanimated";

import { Radius, Spacing } from "@/constants/theme";
import { useTheme } from "@/context/theme-context";

type SkeletonProps = {
  width?: DimensionValue;
  height?: number;
  radius?: number;
};

export function Skeleton({ width = "100%", height = 16, radius = Radius.sm }: SkeletonProps) {
  const { colors } = useTheme();
  const opacity = useSharedValue(0.5);

  useEffect(() => {
    opacity.set(withRepeat(withTiming(1, { duration: 700 }), -1, true));
  }, [opacity]);

  const animatedStyle = useAnimatedStyle(() => ({ opacity: opacity.value }));

  return (
    <Animated.View
      style={[
        { width, height, borderRadius: radius, backgroundColor: colors.surfaceMuted },
        animatedStyle,
      ]}
    />
  );
}

/** Placeholder matching RoomCard's layout while rooms load. */
export function RoomCardSkeleton() {
  const { colors } = useTheme();
  return (
    <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
      <View style={styles.row}>
        <Skeleton width={48} height={48} radius={Radius.md} />
        <View style={styles.lines}>
          <Skeleton width="60%" height={18} />
          <Skeleton width="35%" height={12} />
        </View>
      </View>
      <Skeleton width="90%" height={14} />
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    padding: Spacing.md,
    borderRadius: Radius.lg,
    borderWidth: 1,
    gap: Spacing.md,
  },
  row: {
    flexDirection: "row",
    gap: Spacing.sm,
    alignItems: "center",
  },
  lines: {
    flex: 1,
    gap: Spacing.xs,
  },
});
