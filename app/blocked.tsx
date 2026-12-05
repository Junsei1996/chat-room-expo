import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { ActivityIndicator, StyleSheet, Text, View } from "react-native";
import Animated, { FadeOut, LinearTransition } from "react-native-reanimated";

import { Avatar } from "@/components/ui/Avatar";
import { Button } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/EmptyState";
import { Header } from "@/components/ui/Header";
import { triggerHaptic } from "@/components/ui/PressableScale";
import { Screen } from "@/components/ui/Screen";
import { Radius, Spacing, Type } from "@/constants/theme";
import { useTheme } from "@/context/theme-context";
import { apiErrorMessage, formatDate } from "@/i18n/helpers";
import { getBlockedUsers, unblockUser, type BlockedUser } from "@/services/api";

/** People the user has blocked, with a way to unblock them. */
export default function BlockedScreen() {
  const { colors } = useTheme();
  const { t } = useTranslation();
  const [people, setPeople] = useState<BlockedUser[] | null>(null);
  const [error, setError] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    getBlockedUsers()
      .then((data) => active && setPeople(data))
      .catch(() => active && setError(t("blockedScreen.loadError")));
    return () => {
      active = false;
    };
  }, [t]);

  const unblock = async (person: BlockedUser) => {
    setBusyId(person.id);
    setError("");
    try {
      await unblockUser(person.id);
      triggerHaptic("success");
      setPeople((current) => current?.filter((item) => item.id !== person.id) ?? null);
    } catch (err) {
      triggerHaptic("error");
      setError(apiErrorMessage(t, err, "blockedScreen.unblockError"));
    } finally {
      setBusyId(null);
    }
  };

  return (
    <Screen>
      <Header title={t("blockedScreen.title")} subtitle={t("blockedScreen.subtitle")} fallbackHref="/profile" />

      {error ? (
        <Text style={[styles.error, { color: colors.danger }]} accessibilityLiveRegion="polite">
          {error}
        </Text>
      ) : null}

      {people === null ? (
        error ? null : (
          <View style={styles.loading}>
            <ActivityIndicator color={colors.accent} />
          </View>
        )
      ) : people.length === 0 ? (
        <EmptyState icon="hand-left-outline" title={t("blockedScreen.empty")} subtitle="" />
      ) : (
        <View style={styles.list}>
          {people.map((person) => (
            <Animated.View
              key={person.id}
              exiting={FadeOut}
              layout={LinearTransition}
              style={[styles.row, { backgroundColor: colors.surface, borderColor: colors.border }]}
            >
              <Avatar name={person.name} seed={person.id} size={44} />
              <View style={styles.text}>
                <Text style={[styles.name, { color: colors.text }]} numberOfLines={1}>
                  {person.name}
                </Text>
                <Text style={[styles.meta, { color: colors.textTertiary }]}>
                  {t("blockedScreen.since", {
                    date: formatDate(person.blockedAt, { month: "short", day: "numeric", year: "numeric" }),
                  })}
                </Text>
              </View>
              <Button
                label={t("blockedScreen.unblock")}
                variant="secondary"
                compact
                loading={busyId === person.id}
                onPress={() => unblock(person)}
              />
            </Animated.View>
          ))}
        </View>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  loading: {
    paddingVertical: Spacing.xxl,
    alignItems: "center",
  },
  error: {
    ...Type.caption,
    fontWeight: "700",
    marginBottom: Spacing.sm,
  },
  list: {
    gap: Spacing.sm,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.sm,
    padding: Spacing.sm,
    borderRadius: Radius.lg,
    borderWidth: 1,
  },
  text: {
    flex: 1,
    gap: 2,
  },
  name: {
    ...Type.body,
    fontWeight: "700",
  },
  meta: {
    ...Type.caption,
  },
});
