import AsyncStorage from "@react-native-async-storage/async-storage";
import { Image } from "expo-image";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Modal, StyleSheet, Text, View } from "react-native";
import Animated, { ZoomIn } from "react-native-reanimated";

import { SponsoredLabel, openAd, recordImpressionOnce } from "@/components/ui/AdBanner";
import { Button } from "@/components/ui/Button";
import { Radius, Spacing, Type, shadow } from "@/constants/theme";
import { useAds } from "@/context/meta-context";
import { useTheme } from "@/context/theme-context";
import type { Ad } from "@/services/api";

const VIEWS_KEY = "chatroom_ad_dialog_views";

/** Dialog views per ad for one calendar day on this device. */
type DailyViews = { day: string; counts: Record<string, number> };

function today() {
  return new Date().toISOString().slice(0, 10);
}

async function readViews(): Promise<DailyViews> {
  try {
    const raw = await AsyncStorage.getItem(VIEWS_KEY);
    const parsed = raw ? (JSON.parse(raw) as DailyViews) : null;
    if (parsed?.day === today()) return parsed;
  } catch {
    // Treat unreadable data as no views.
  }
  return { day: today(), counts: {} };
}

/** At most one launch dialog per app launch, even if the tabs remount. */
let shownThisLaunch = false;

/**
 * Shows the top eligible "launch-dialog" ad once per launch, respecting each ad's
 * daily cap (ads without a cap show at most once per launch). Never mid-conversation:
 * it only mounts with the tabs.
 */
export function LaunchAdDialog({ userLanguages }: { userLanguages: string[] }) {
  const { colors } = useTheme();
  const { t } = useTranslation();
  const ads = useAds("launch-dialog", userLanguages);
  const [ad, setAd] = useState<Ad | null>(null);

  useEffect(() => {
    if (shownThisLaunch || ads.length === 0) return;
    let active = true;
    readViews().then(async (views) => {
      if (!active || shownThisLaunch) return;
      const next = ads.find(
        (candidate) =>
          candidate.maxImpressionsPerDayPerUser === null ||
          (views.counts[candidate.id] ?? 0) < candidate.maxImpressionsPerDayPerUser,
      );
      if (!next) return;
      shownThisLaunch = true;
      views.counts[next.id] = (views.counts[next.id] ?? 0) + 1;
      await AsyncStorage.setItem(VIEWS_KEY, JSON.stringify(views)).catch(() => {});
      recordImpressionOnce(next.id);
      setAd(next);
    });
    return () => {
      active = false;
    };
  }, [ads]);

  const close = () => setAd(null);

  return (
    <Modal visible={!!ad} transparent animationType="fade" onRequestClose={close} statusBarTranslucent>
      <View style={[styles.overlay, { backgroundColor: colors.overlay }]}>
        {ad ? (
          <Animated.View
            entering={ZoomIn.springify().damping(16)}
            style={[styles.card, { backgroundColor: colors.surface }, shadow(colors, 2)]}
            accessibilityViewIsModal
          >
            <Image source={{ uri: ad.imageUrl }} style={styles.image} contentFit="cover" transition={200} />
            <View style={styles.content}>
              <SponsoredLabel advertiser={ad.advertiser} />
              <Text style={[styles.title, { color: colors.text }]} accessibilityRole="header">
                {ad.title}
              </Text>
              {ad.body ? <Text style={[styles.body, { color: colors.textSecondary }]}>{ad.body}</Text> : null}
              <View style={styles.actions}>
                <Button
                  label={ad.ctaText}
                  icon="open-outline"
                  onPress={() => {
                    openAd(ad);
                    close();
                  }}
                />
                <Button label={t("ads.dismiss")} variant="ghost" onPress={close} />
              </View>
            </View>
          </Animated.View>
        ) : null}
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: Spacing.lg,
  },
  card: {
    width: "100%",
    maxWidth: 400,
    borderRadius: Radius.xl,
    overflow: "hidden",
  },
  image: {
    width: "100%",
    aspectRatio: 16 / 9,
  },
  content: {
    padding: Spacing.lg,
    gap: Spacing.xs,
  },
  title: {
    ...Type.title,
  },
  body: {
    ...Type.body,
    fontSize: 15,
  },
  actions: {
    gap: Spacing.xs,
    marginTop: Spacing.sm,
  },
});
