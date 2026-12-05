import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  FlatList,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import Animated, { FadeInDown, LinearTransition } from "react-native-reanimated";
import { SafeAreaView } from "react-native-safe-area-context";

import { Avatar } from "@/components/ui/Avatar";
import { CategoryPill } from "@/components/ui/CategoryPill";
import { EmptyState } from "@/components/ui/EmptyState";
import { IconButton } from "@/components/ui/IconButton";
import { LiveDot } from "@/components/ui/LiveDot";
import { PressableScale } from "@/components/ui/PressableScale";
import { RoomCard } from "@/components/ui/RoomCard";
import { RoomCardSkeleton } from "@/components/ui/Skeleton";
import { CategoryStyles, Radius, Spacing, Type, withAlpha } from "@/constants/theme";
import { useAuth } from "@/context/auth-context";
import { useChatData } from "@/context/chat-context";
import { useTheme } from "@/context/theme-context";
import { categories } from "@/data/mock-chat";
import type { Room } from "@/services/api";

function greeting() {
  const hour = new Date().getHours();
  if (hour < 12) return "Good morning";
  if (hour < 18) return "Good afternoon";
  return "Good evening";
}

export default function RoomsScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const { user } = useAuth();
  const { rooms, loading, refreshRooms } = useChatData();
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState<string>("All");
  const [refreshing, setRefreshing] = useState(false);
  const [hasLoaded, setHasLoaded] = useState(false);

  useEffect(() => {
    const handle = setTimeout(() => {
      refreshRooms(search, category).finally(() => setHasLoaded(true));
    }, 300);
    return () => clearTimeout(handle);
  }, [search, category, refreshRooms]);

  const handleRefresh = useCallback(async () => {
    setRefreshing(true);
    await refreshRooms(search, category);
    setRefreshing(false);
  }, [refreshRooms, search, category]);

  const openRoom = useCallback((room: Room) => router.push(`/room/${room.id}`), [router]);

  const isFiltering = search.trim().length > 0 || category !== "All";
  const liveRooms = useMemo(
    () =>
      isFiltering
        ? []
        : [...rooms]
            .filter((room) => room.online > 0)
            .sort((a, b) => b.online - a.online)
            .slice(0, 6),
    [rooms, isFiltering],
  );

  const firstName = user?.name.split(" ")[0] ?? "there";
  const showSkeleton = !hasLoaded || (loading && rooms.length === 0 && !refreshing);

  const header = (
    <View style={styles.header}>
      <View style={styles.topRow}>
        <View style={styles.greeting}>
          <Text style={[styles.hello, { color: colors.textSecondary }]}>{greeting()},</Text>
          <Text style={[styles.name, { color: colors.text }]} numberOfLines={1}>
            {firstName}
          </Text>
        </View>
        <IconButton
          icon="keypad-outline"
          accessibilityLabel="Join a room with a code"
          onPress={() => router.push("/join")}
        />
        <PressableScale
          onPress={() => router.push("/profile")}
          accessibilityLabel="Open profile"
          scaleTo={0.9}
        >
          <Avatar name={user?.name ?? "?"} seed={user?.id} size={44} tone="solid" />
        </PressableScale>
      </View>

      <View style={[styles.search, { backgroundColor: colors.surface, borderColor: colors.border }]}>
        <Ionicons name="search" size={18} color={colors.textTertiary} />
        <TextInput
          style={[styles.searchInput, { color: colors.text }]}
          value={search}
          onChangeText={setSearch}
          placeholder="Search rooms"
          placeholderTextColor={colors.textTertiary}
          selectionColor={colors.accent}
          returnKeyType="search"
          autoCorrect={false}
          accessibilityLabel="Search rooms"
        />
        {search ? (
          <IconButton
            icon="close"
            variant="plain"
            size={32}
            accessibilityLabel="Clear search"
            onPress={() => setSearch("")}
          />
        ) : null}
      </View>

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.filters}
        style={styles.filtersScroll}
      >
        <CategoryPill label="All" selected={category === "All"} onPress={() => setCategory("All")} />
        {categories.map((item) => (
          <CategoryPill
            key={item}
            label={item}
            selected={category === item}
            onPress={() => setCategory(item)}
          />
        ))}
      </ScrollView>

      {liveRooms.length > 0 ? (
        <Animated.View entering={FadeInDown.duration(400)} style={styles.section}>
          <View style={styles.sectionHeader}>
            <LiveDot color={colors.success} />
            <Text style={[styles.sectionTitle, { color: colors.text }]}>Live now</Text>
          </View>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.liveRow}
            style={styles.liveScroll}
            decelerationRate="fast"
            snapToInterval={172}
          >
            {liveRooms.map((room) => {
              const meta = CategoryStyles[room.category] ?? CategoryStyles.Random;
              return (
                <PressableScale
                  key={room.id}
                  onPress={() => openRoom(room)}
                  accessibilityLabel={`${room.name}, ${room.online} online now`}
                  style={[styles.liveCard, { backgroundColor: meta.color }]}
                >
                  <View style={styles.liveIcon}>
                    <Ionicons name={meta.icon} size={18} color={meta.color} />
                  </View>
                  <Text style={styles.liveName} numberOfLines={1}>
                    {room.name}
                  </Text>
                  <View style={styles.liveMeta}>
                    <LiveDot color="#FFFFFF" size={6} />
                    <Text style={styles.liveCount}>{room.online} here now</Text>
                  </View>
                </PressableScale>
              );
            })}
          </ScrollView>
        </Animated.View>
      ) : null}

      <View style={styles.sectionHeader}>
        <Text style={[styles.sectionTitle, { color: colors.text }]}>
          {isFiltering ? "Results" : "All rooms"}
        </Text>
        {!showSkeleton ? (
          <Text style={[styles.count, { color: colors.textTertiary }]}>{rooms.length}</Text>
        ) : null}
      </View>
    </View>
  );

  return (
    <SafeAreaView edges={["top"]} style={[styles.page, { backgroundColor: colors.background }]}>
      <FlatList
        data={showSkeleton ? [] : rooms}
        keyExtractor={(item) => item.id}
        renderItem={({ item, index }) => (
          <Animated.View
            entering={FadeInDown.delay(Math.min(index, 8) * 40).duration(350)}
            layout={LinearTransition.springify().damping(18)}
          >
            <RoomCard room={item} onPress={openRoom} />
          </Animated.View>
        )}
        ListHeaderComponent={header}
        ListEmptyComponent={
          showSkeleton ? (
            <View style={styles.list}>
              <RoomCardSkeleton />
              <RoomCardSkeleton />
              <RoomCardSkeleton />
            </View>
          ) : (
            <EmptyState
              icon={isFiltering ? "search-outline" : "chatbubbles-outline"}
              title={isFiltering ? "No rooms match" : "No rooms yet"}
              subtitle={
                isFiltering
                  ? "Try another search or pick a different category."
                  : "Be the first to start a conversation."
              }
              actionLabel={isFiltering ? "Clear filters" : "Create a room"}
              onAction={() => {
                if (isFiltering) {
                  setSearch("");
                  setCategory("All");
                } else {
                  router.push("/create");
                }
              }}
            />
          )
        }
        ItemSeparatorComponent={() => <View style={styles.separator} />}
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={handleRefresh}
            tintColor={colors.accent}
            colors={[colors.accent]}
            progressBackgroundColor={colors.surface}
          />
        }
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  page: {
    flex: 1,
  },
  content: {
    paddingHorizontal: Spacing.lg,
    paddingBottom: Spacing.xl,
  },
  header: {
    paddingTop: Spacing.md,
    gap: Spacing.md,
    marginBottom: Spacing.sm,
  },
  topRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.sm,
  },
  greeting: {
    flex: 1,
  },
  hello: {
    ...Type.body,
  },
  name: {
    ...Type.display,
  },
  search: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.xs,
    height: 52,
    paddingLeft: Spacing.md,
    paddingRight: Spacing.xs,
    borderRadius: Radius.md,
    borderWidth: 1,
  },
  searchInput: {
    flex: 1,
    ...Type.body,
    height: "100%",
  },
  filtersScroll: {
    marginHorizontal: -Spacing.lg,
  },
  filters: {
    gap: Spacing.xs,
    paddingHorizontal: Spacing.lg,
  },
  section: {
    gap: Spacing.sm,
    marginTop: Spacing.xs,
  },
  sectionHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.xs,
    marginTop: Spacing.xs,
  },
  sectionTitle: {
    ...Type.title,
  },
  count: {
    ...Type.title,
    fontWeight: "400",
    fontVariant: ["tabular-nums"],
  },
  liveScroll: {
    marginHorizontal: -Spacing.lg,
  },
  liveRow: {
    gap: Spacing.sm,
    paddingHorizontal: Spacing.lg,
  },
  liveCard: {
    width: 160,
    padding: Spacing.md,
    borderRadius: Radius.lg,
    gap: Spacing.xs,
  },
  liveIcon: {
    width: 36,
    height: 36,
    borderRadius: Radius.sm,
    backgroundColor: "#FFFFFF",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: Spacing.xs,
  },
  liveName: {
    ...Type.body,
    fontWeight: "700",
    color: "#FFFFFF",
  },
  liveMeta: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  liveCount: {
    ...Type.caption,
    color: withAlpha("#FFFFFF", 0.88),
    fontWeight: "700",
  },
  list: {
    gap: Spacing.sm,
  },
  separator: {
    height: Spacing.sm,
  },
});
