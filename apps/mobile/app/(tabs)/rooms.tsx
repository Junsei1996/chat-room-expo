import { Ionicons } from "@expo/vector-icons";
import { useFocusEffect, useRouter } from "expo-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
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
import { useTranslation } from "react-i18next";
import { SafeAreaView } from "react-native-safe-area-context";

import { AdBanner } from "@/components/ui/AdBanner";
import { Avatar } from "@/components/ui/Avatar";
import { EmptyState } from "@/components/ui/EmptyState";
import { FilterPill } from "@/components/ui/FilterPill";
import { IconButton } from "@/components/ui/IconButton";
import { LanguageBadge } from "@/components/ui/LanguageBadge";
import { LiveDot } from "@/components/ui/LiveDot";
import { PressableScale } from "@/components/ui/PressableScale";
import { RoomCard } from "@/components/ui/RoomCard";
import { RoomCardSkeleton } from "@/components/ui/Skeleton";
import type { LanguageCode } from "@/constants/languages";
import { LEARNER_LEVELS, type LearnerLevel } from "@chatflow/shared";
import { Radius, Spacing, Type, colorForSeed, withAlpha } from "@/constants/theme";
import { useAuth } from "@/context/auth-context";
import { useChatData } from "@/context/chat-context";
import { useAds } from "@/context/meta-context";
import { useTheme } from "@/context/theme-context";
import { languageLabel, pairText } from "@/i18n/helpers";
import type { Room, RoomFilters } from "@/services/api";

/** "for-you", "all", or a learning language to show rooms for. */
type Filter = "for-you" | "all" | LanguageCode;

function toRoomFilters(filter: Filter, search: string, level: LearnerLevel | null): RoomFilters {
  const base: RoomFilters = { search: search.trim() || undefined, level: level ?? undefined };
  if (filter === "for-you") return { ...base, scope: "for-you" };
  if (filter === "all") return base;
  return { ...base, target: filter };
}

function greetingKey() {
  const hour = new Date().getHours();
  if (hour < 12) return "rooms.morning";
  if (hour < 18) return "rooms.afternoon";
  return "rooms.evening";
}

export default function RoomsScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const { user } = useAuth();
  const { t } = useTranslation();
  const { rooms, loading, refreshRooms } = useChatData();
  const [search, setSearch] = useState("");
  const learningLanguages = user?.learningLanguages ?? [];
  // The top sponsored banner for this user's languages, if ads are on.
  const [bannerAd] = useAds("rooms-banner", [...(user?.nativeLanguages ?? []), ...learningLanguages]);
  const hasProfile = !!user?.nativeLanguages?.length && learningLanguages.length > 0;
  const [selectedFilter, setFilter] = useState<Filter>(hasProfile ? "for-you" : "all");
  // Fall back to "all" if the chosen filter's language was removed from the profile.
  const filter: Filter =
    selectedFilter === "all" ||
    (selectedFilter === "for-you" ? hasProfile : learningLanguages.includes(selectedFilter))
      ? selectedFilter
      : "all";
  // Optional level filter; a level also shows all-levels rooms.
  const [level, setLevel] = useState<LearnerLevel | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [hasLoaded, setHasLoaded] = useState(false);

  useEffect(() => {
    const handle = setTimeout(() => {
      refreshRooms(toRoomFilters(filter, search, level)).finally(() => setHasLoaded(true));
    }, 300);
    return () => clearTimeout(handle);
  }, [search, filter, level, refreshRooms]);

  // Coming back to the tab (from a room, say) refreshes who's online. Skips the first focus,
  // which the effect above already loads.
  const focusedBefore = useRef(false);
  const latestFilters = useRef(toRoomFilters(filter, search, level));
  useEffect(() => {
    latestFilters.current = toRoomFilters(filter, search, level);
  }, [filter, search, level]);
  useFocusEffect(
    useCallback(() => {
      if (focusedBefore.current) refreshRooms(latestFilters.current);
      focusedBefore.current = true;
    }, [refreshRooms]),
  );

  const handleRefresh = useCallback(async () => {
    setRefreshing(true);
    await refreshRooms(toRoomFilters(filter, search, level));
    setRefreshing(false);
  }, [refreshRooms, search, filter, level]);

  const openRoom = useCallback((room: Room) => router.push(`/room/${room.id}`), [router]);

  const isSearching = search.trim().length > 0;
  const isFiltering = isSearching || filter !== "all" || level !== null;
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

  const firstName = user?.name.split(" ")[0] ?? "";
  const showSkeleton = !hasLoaded || (loading && rooms.length === 0 && !refreshing);

  const header = (
    <View style={styles.header}>
      <View style={styles.topRow}>
        <View style={styles.greeting}>
          <Text style={[styles.hello, { color: colors.textSecondary }]}>{t(greetingKey())},</Text>
          <Text style={[styles.name, { color: colors.text }]} numberOfLines={1}>
            {firstName}
          </Text>
        </View>
        <IconButton
          icon="keypad-outline"
          accessibilityLabel={t("rooms.joinWithCode")}
          onPress={() => router.push("/join")}
        />
        <PressableScale
          onPress={() => router.push("/profile")}
          accessibilityLabel={t("rooms.openProfile")}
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
          placeholder={t("rooms.search")}
          placeholderTextColor={colors.textTertiary}
          selectionColor={colors.accent}
          returnKeyType="search"
          autoCorrect={false}
          accessibilityLabel={t("rooms.search")}
        />
        {search ? (
          <IconButton
            icon="close"
            variant="plain"
            size={32}
            accessibilityLabel={t("rooms.clearSearch")}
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
        {hasProfile ? (
          <FilterPill
            label={t("rooms.forYou")}
            icon="sparkles"
            selected={filter === "for-you"}
            onPress={() => setFilter("for-you")}
          />
        ) : null}
        <FilterPill label={t("rooms.all")} selected={filter === "all"} onPress={() => setFilter("all")} />
        {learningLanguages.map((code) => (
          <FilterPill
            key={code}
            label={languageLabel(t, code)}
            selected={filter === code}
            onPress={() => setFilter(code)}
          />
        ))}
      </ScrollView>

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.filters}
        style={styles.filtersScroll}
        accessibilityLabel={t("rooms.levelFilter")}
      >
        {LEARNER_LEVELS.map((item) => (
          <FilterPill
            key={item}
            label={t(`levels.${item}`)}
            selected={level === item}
            onPress={() => setLevel(level === item ? null : item)}
          />
        ))}
      </ScrollView>

      {bannerAd && !isSearching ? <AdBanner ad={bannerAd} /> : null}

      {liveRooms.length > 0 ? (
        <Animated.View entering={FadeInDown.duration(400)} style={styles.section}>
          <View style={styles.sectionHeader}>
            <LiveDot color={colors.success} />
            <Text style={[styles.sectionTitle, { color: colors.text }]}>{t("rooms.liveNow")}</Text>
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
              return (
                <PressableScale
                  key={room.id}
                  onPress={() => openRoom(room)}
                  accessibilityLabel={t("rooms.liveA11y", { name: room.name, count: room.online })}
                  style={[styles.liveCard, { backgroundColor: colorForSeed(room.targetLanguage) }]}
                >
                  <View style={styles.liveIcon}>
                    <LanguageBadge code={room.targetLanguage} size={36} inverted />
                  </View>
                  <Text style={styles.liveName} numberOfLines={1}>
                    {room.name}
                  </Text>
                  <Text style={styles.livePair} numberOfLines={1}>
                    {pairText(t, room.baseLanguage, room.targetLanguage)}
                  </Text>
                  <View style={styles.liveMeta}>
                    <LiveDot color="#FFFFFF" size={6} />
                    <Text style={styles.liveCount}>{t("rooms.hereNow", { count: room.online })}</Text>
                  </View>
                </PressableScale>
              );
            })}
          </ScrollView>
        </Animated.View>
      ) : null}

      <View style={styles.sectionHeader}>
        <Text style={[styles.sectionTitle, { color: colors.text }]}>
          {isSearching
            ? t("rooms.results")
            : filter === "for-you"
              ? t("rooms.forYouTitle")
              : filter === "all"
                ? t("rooms.allTitle")
                : t("rooms.learningTitle", { language: languageLabel(t, filter) })}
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
              icon={isSearching || level ? "search-outline" : "chatbubbles-outline"}
              title={
                isSearching || level
                  ? t("rooms.noMatch")
                  : filter === "all"
                    ? t("rooms.noRooms")
                    : t("rooms.noRoomsForYou")
              }
              subtitle={isSearching ? t("rooms.noMatchHint") : level ? t("rooms.noLevelHint") : t("rooms.startHint")}
              actionLabel={
                isSearching ? t("rooms.clearSearch") : level ? t("rooms.clearFilters") : t("rooms.createRoom")
              }
              onAction={() => {
                if (isSearching || level) {
                  setSearch("");
                  setFilter("all");
                  setLevel(null);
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
    marginBottom: Spacing.xs,
  },
  liveName: {
    ...Type.body,
    fontWeight: "700",
    color: "#FFFFFF",
  },
  livePair: {
    ...Type.caption,
    color: withAlpha("#FFFFFF", 0.88),
    marginTop: -Spacing.xxs,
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
