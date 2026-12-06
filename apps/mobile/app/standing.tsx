import { Ionicons } from "@expo/vector-icons";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { ActivityIndicator, StyleSheet, Text, View } from "react-native";
import Animated, { FadeInDown } from "react-native-reanimated";

import { Header } from "@/components/ui/Header";
import { Screen } from "@/components/ui/Screen";
import { Radius, Spacing, Type, withAlpha } from "@/constants/theme";
import { useAppMeta } from "@/context/meta-context";
import { useTheme } from "@/context/theme-context";
import { durationText, formatDate, formatDateTime } from "@/i18n/helpers";
import { getStanding, type AccountStatus, type StandingDetails } from "@/services/api";

const STATUS_ICONS: Record<AccountStatus, keyof typeof Ionicons.glyphMap> = {
  ACTIVE: "shield-checkmark",
  MUTED: "volume-mute",
  SUSPENDED: "pause-circle",
  BANNED: "close-circle",
};

/** The user's moderation status, active strikes, and how strikes work. */
export default function StandingScreen() {
  const { colors } = useTheme();
  const { t } = useTranslation();
  const [standing, setStanding] = useState<StandingDetails | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let active = true;
    getStanding()
      .then((data) => active && setStanding(data))
      .catch(() => active && setFailed(true));
    return () => {
      active = false;
    };
  }, []);

  // The strike ladder as the server enforces it (admins can change it in Settings).
  const { meta } = useAppMeta();
  const policy = meta.moderation;
  const rules = [
    policy.muteAt > 1 ? t("standing.ruleWarning", { count: policy.muteAt - 1 }) : null,
    t("standing.ruleMute", { count: policy.muteAt, duration: durationText(t, "hours", policy.muteHours) }),
    t("standing.ruleSuspend", { count: policy.suspendAt, duration: durationText(t, "days", policy.suspendDays) }),
    t("standing.ruleReview", { count: policy.strikeLimit }),
    t("standing.ruleMistake"),
  ].filter((rule): rule is string => !!rule);

  const good = standing?.status === "ACTIVE";
  const tint = good ? colors.success : colors.danger;
  const fill = standing ? Math.min(standing.activeStrikes / standing.strikeLimit, 1) : 0;

  return (
    <Screen>
      <Header
        title={t("standing.title")}
        subtitle={t("standing.subtitle", { count: standing?.strikeExpiryDays ?? 90 })}
        fallbackHref="/profile"
      />

      {!standing ? (
        <View style={styles.loading}>
          {failed ? (
            <Text style={[styles.body, { color: colors.textSecondary }]}>{t("standing.loadError")}</Text>
          ) : (
            <ActivityIndicator color={colors.accent} />
          )}
        </View>
      ) : (
        <View style={styles.sections}>
          <Animated.View
            entering={FadeInDown.duration(350)}
            style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}
          >
            <View style={styles.statusRow}>
              <View style={[styles.statusIcon, { backgroundColor: withAlpha(tint, 0.14) }]}>
                <Ionicons name={STATUS_ICONS[standing.status]} size={24} color={tint} />
              </View>
              <View style={styles.statusText}>
                <Text style={[styles.label, { color: colors.textTertiary }]}>{t("standing.statusTitle")}</Text>
                <Text style={[styles.statusValue, { color: colors.text }]}>{t(`standing.${standing.status}`)}</Text>
                {standing.until ? (
                  <Text style={[styles.body, { color: colors.textSecondary }]}>
                    {t("standing.until", { time: formatDateTime(standing.until) })}
                  </Text>
                ) : null}
              </View>
            </View>

            <View style={styles.meterBlock}>
              <View style={styles.meterHeader}>
                <Text style={[styles.label, { color: colors.textTertiary }]}>{t("standing.activeStrikes")}</Text>
                <Text style={[styles.count, { color: colors.text }]}>
                  {t("standing.strikeCount", { count: standing.activeStrikes, limit: standing.strikeLimit })}
                </Text>
              </View>
              <View
                style={[styles.track, { backgroundColor: colors.surfaceMuted }]}
                accessibilityRole="progressbar"
                accessibilityValue={{ min: 0, max: standing.strikeLimit, now: standing.activeStrikes }}
              >
                <View
                  style={[
                    styles.fill,
                    {
                      width: `${fill * 100}%`,
                      backgroundColor: standing.activeStrikes >= 3 ? colors.danger : colors.accent,
                    },
                  ]}
                />
              </View>
            </View>
          </Animated.View>

          <Animated.View entering={FadeInDown.delay(80).duration(350)} style={styles.section}>
            <Text style={[styles.label, { color: colors.textTertiary }]}>{t("standing.history")}</Text>
            {standing.strikes.length === 0 ? (
              <Text style={[styles.body, { color: colors.textSecondary }]}>{t("standing.noStrikes")}</Text>
            ) : (
              standing.strikes.map((strike) => (
                <View
                  key={strike.id}
                  style={[styles.strike, { backgroundColor: colors.surface, borderColor: colors.border }]}
                >
                  <Ionicons name="ban" size={18} color={colors.danger} />
                  <View style={styles.strikeText}>
                    <Text style={[styles.body, { color: colors.text }]}>
                      {t(`moderation.reasons.${strike.category}`, {
                        defaultValue: t("moderation.reasons.OTHER"),
                        duration: durationText(t, "days", policy.newAccountDays),
                      })}
                    </Text>
                    <Text style={[styles.meta, { color: colors.textTertiary }]}>
                      {formatDate(strike.createdAt, { month: "short", day: "numeric" })} ·{" "}
                      {t("standing.expires", {
                        date: formatDate(strike.expiresAt, { month: "short", day: "numeric", year: "numeric" }),
                      })}
                    </Text>
                  </View>
                </View>
              ))
            )}
          </Animated.View>

          <Animated.View entering={FadeInDown.delay(160).duration(350)} style={styles.section}>
            <Text style={[styles.label, { color: colors.textTertiary }]}>{t("standing.rulesTitle")}</Text>
            <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
              {rules.map((rule) => (
                <View key={rule} style={styles.rule}>
                  <View style={[styles.bullet, { backgroundColor: colors.textTertiary }]} />
                  <Text style={[styles.body, styles.ruleText, { color: colors.textSecondary }]}>{rule}</Text>
                </View>
              ))}
            </View>
          </Animated.View>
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
  sections: {
    gap: Spacing.lg,
  },
  section: {
    gap: Spacing.xs,
  },
  card: {
    padding: Spacing.md,
    borderRadius: Radius.lg,
    borderWidth: 1,
    gap: Spacing.md,
  },
  statusRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.md,
  },
  statusIcon: {
    width: 48,
    height: 48,
    borderRadius: Radius.md,
    alignItems: "center",
    justifyContent: "center",
  },
  statusText: {
    flex: 1,
    gap: 2,
  },
  statusValue: {
    ...Type.title,
  },
  label: {
    ...Type.caption,
    fontWeight: "700",
    letterSpacing: 0.6,
    textTransform: "uppercase",
  },
  meterBlock: {
    gap: Spacing.xs,
  },
  meterHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  count: {
    ...Type.body,
    fontWeight: "700",
    fontVariant: ["tabular-nums"],
  },
  track: {
    height: 8,
    borderRadius: Radius.pill,
    overflow: "hidden",
  },
  fill: {
    height: "100%",
    borderRadius: Radius.pill,
  },
  body: {
    ...Type.body,
    fontSize: 15,
  },
  meta: {
    ...Type.caption,
  },
  strike: {
    flexDirection: "row",
    gap: Spacing.sm,
    padding: Spacing.md,
    borderRadius: Radius.md,
    borderWidth: 1,
  },
  strikeText: {
    flex: 1,
    gap: 2,
  },
  rule: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: Spacing.sm,
  },
  bullet: {
    width: 6,
    height: 6,
    borderRadius: 3,
    marginTop: 9,
  },
  ruleText: {
    flex: 1,
  },
});
