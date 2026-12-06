import { Ionicons } from "@expo/vector-icons";
import * as WebBrowser from "expo-web-browser";
import { useTranslation } from "react-i18next";
import { StyleSheet, Text } from "react-native";

import { PressableScale } from "@/components/ui/PressableScale";
import { Spacing, Type } from "@/constants/theme";
import { useTheme } from "@/context/theme-context";
import { trackSponsorClick, type RoomSponsor } from "@/services/api";

/**
 * A slim, clearly labeled line under the chat header for rooms run by a paying partner.
 * Tapping opens the partner's link in an in-app browser and counts the tap.
 */
export function RoomSponsorStrip({ roomId, sponsor }: { roomId: string; sponsor: RoomSponsor }) {
  const { colors } = useTheme();
  const { t } = useTranslation();

  const open = () => {
    trackSponsorClick(roomId);
    WebBrowser.openBrowserAsync(sponsor.url).catch(() => {});
  };

  return (
    <PressableScale
      onPress={open}
      scaleTo={0.99}
      accessibilityRole="link"
      accessibilityLabel={t("ads.roomA11y", { name: sponsor.name })}
      style={[styles.strip, { backgroundColor: colors.surfaceMuted, borderBottomColor: colors.border }]}
    >
      <Text style={[styles.line, styles.text, { color: colors.textSecondary }]} numberOfLines={1}>
        <Text style={[styles.label, { color: colors.textTertiary }]}>{t("ads.sponsored")}</Text> ·{" "}
        {t("ads.roomHost", { name: sponsor.name })}
      </Text>
      <Ionicons name="open-outline" size={14} color={colors.textTertiary} />
    </PressableScale>
  );
}

/** "Sponsored · Name" for room cards (not tappable: the card opens the room). */
export function RoomSponsorLine({ sponsor }: { sponsor: RoomSponsor }) {
  const { colors } = useTheme();
  const { t } = useTranslation();
  return (
    <Text style={[styles.line, { color: colors.textTertiary }]} numberOfLines={1}>
      <Text style={styles.label}>{t("ads.sponsored")}</Text> · {sponsor.name}
    </Text>
  );
}

const styles = StyleSheet.create({
  strip: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.xs,
    paddingHorizontal: Spacing.md,
    paddingVertical: 6,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  text: {
    flex: 1,
  },
  line: {
    ...Type.caption,
  },
  label: {
    fontWeight: "700",
    fontSize: 11,
    letterSpacing: 0.4,
    textTransform: "uppercase",
  },
});
