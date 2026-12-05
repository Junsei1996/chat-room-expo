import { Ionicons } from "@expo/vector-icons";
import { Image } from "expo-image";
import * as WebBrowser from "expo-web-browser";
import { useEffect } from "react";
import { useTranslation } from "react-i18next";
import { StyleSheet, Text, View } from "react-native";
import Animated, { FadeIn } from "react-native-reanimated";

import { PressableScale } from "@/components/ui/PressableScale";
import { Radius, Spacing, Type, shadow } from "@/constants/theme";
import { useTheme } from "@/context/theme-context";
import { directionalIcon } from "@/i18n/helpers";
import { trackAdEvent, type Ad } from "@/services/api";

/** Ads already counted this session, so re-renders and revisits don't inflate impressions. */
const seenThisSession = new Set<string>();

export function recordImpressionOnce(adId: string) {
  if (seenThisSession.has(adId)) return;
  seenThisSession.add(adId);
  trackAdEvent(adId, "impression");
}

export function openAd(ad: Ad) {
  trackAdEvent(ad.id, "click");
  WebBrowser.openBrowserAsync(ad.clickUrl).catch(() => {});
}

/** "Sponsored" label shared by the banner and the launch dialog. */
export function SponsoredLabel({ advertiser }: { advertiser: string }) {
  const { colors } = useTheme();
  const { t } = useTranslation();
  return (
    <Text style={[styles.sponsored, { color: colors.textTertiary }]} numberOfLines={1}>
      {t("ads.sponsored")} · {advertiser}
    </Text>
  );
}

/** A clearly labeled sponsored card. Opens the advertiser's link in an in-app browser. */
export function AdBanner({ ad }: { ad: Ad }) {
  const { colors } = useTheme();
  const { t } = useTranslation();

  useEffect(() => {
    recordImpressionOnce(ad.id);
  }, [ad.id]);

  return (
    <Animated.View entering={FadeIn.duration(300)}>
      <PressableScale
        onPress={() => openAd(ad)}
        scaleTo={0.98}
        accessibilityRole="link"
        accessibilityLabel={t("ads.a11y", { advertiser: ad.advertiser, title: ad.title })}
        style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }, shadow(colors, 1)]}
      >
        <Image source={{ uri: ad.imageUrl }} style={styles.image} contentFit="cover" transition={200} />
        <View style={styles.text}>
          <SponsoredLabel advertiser={ad.advertiser} />
          <Text style={[styles.title, { color: colors.text }]} numberOfLines={1}>
            {ad.title}
          </Text>
          {ad.body ? (
            <Text style={[styles.body, { color: colors.textSecondary }]} numberOfLines={2}>
              {ad.body}
            </Text>
          ) : null}
        </View>
        <View style={[styles.cta, { backgroundColor: colors.accentSoft }]}>
          <Text style={[styles.ctaText, { color: colors.accent }]} numberOfLines={1}>
            {ad.ctaText}
          </Text>
          <Ionicons name={directionalIcon("chevron-forward")} size={14} color={colors.accent} />
        </View>
      </PressableScale>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.sm,
    padding: Spacing.sm,
    borderRadius: Radius.lg,
    borderWidth: 1,
  },
  image: {
    width: 64,
    height: 64,
    borderRadius: Radius.md,
  },
  text: {
    flex: 1,
    gap: 2,
  },
  sponsored: {
    ...Type.caption,
    fontSize: 11,
    fontWeight: "700",
    letterSpacing: 0.4,
    textTransform: "uppercase",
  },
  title: {
    ...Type.body,
    fontWeight: "700",
  },
  body: {
    ...Type.caption,
  },
  cta: {
    flexDirection: "row",
    alignItems: "center",
    gap: 2,
    maxWidth: 110,
    height: 32,
    paddingHorizontal: Spacing.sm,
    borderRadius: Radius.pill,
  },
  ctaText: {
    fontSize: 13,
    fontWeight: "700",
    flexShrink: 1,
  },
});
