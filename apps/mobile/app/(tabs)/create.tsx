import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Share, StyleSheet, Text, View } from "react-native";
import Animated, { FadeIn, FadeInDown, ZoomIn } from "react-native-reanimated";

import { Button } from "@/components/ui/Button";
import { FilterPill } from "@/components/ui/FilterPill";
import { IconButton } from "@/components/ui/IconButton";
import { LanguageField, LanguagePicker } from "@/components/ui/LanguagePicker";
import { PressableScale, triggerHaptic } from "@/components/ui/PressableScale";
import { RoomCard } from "@/components/ui/RoomCard";
import { Screen } from "@/components/ui/Screen";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { TextField } from "@/components/ui/TextField";
import { ROOM_LEVELS, type LanguageCode, type RoomLevel } from "@/constants/languages";
import { Fonts, Radius, Spacing, Type } from "@/constants/theme";
import { useAuth } from "@/context/auth-context";
import { useChatData } from "@/context/chat-context";
import { useTheme } from "@/context/theme-context";
import { apiErrorMessage, languageLabel, levelText } from "@/i18n/helpers";
import { getRooms, type Room, type RoomPrivacy } from "@/services/api";

const NAME_LIMIT = 40;
const DESCRIPTION_LIMIT = 160;

export default function CreateRoomScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const { addRoom } = useChatData();
  const { user } = useAuth();
  const { t } = useTranslation();
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  // Default to the user's first native and learning languages.
  const [baseLanguage, setBaseLanguage] = useState<LanguageCode | null>(
    user?.nativeLanguages?.[0] ?? null,
  );
  const [targetLanguage, setTargetLanguage] = useState<LanguageCode | null>(
    user?.learningLanguages?.[0] ?? null,
  );
  const [level, setLevel] = useState<RoomLevel>("MIXED");
  const [picking, setPicking] = useState<"base" | "target" | null>(null);
  const [similar, setSimilar] = useState<{ pair: string; rooms: Room[] }>({ pair: "", rooms: [] });
  const [privacy, setPrivacy] = useState<RoomPrivacy>("Public");
  const [error, setError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [created, setCreated] = useState<Room | null>(null);

  const languagesValid = !!baseLanguage && !!targetLanguage && baseLanguage !== targetLanguage;
  const canSubmit = name.trim().length > 0 && description.trim().length > 0 && languagesValid;

  // Existing rooms for the same pair, so people can join one instead of splitting the audience.
  const pair = languagesValid ? `${baseLanguage}>${targetLanguage}` : "";
  const similarRooms = similar.pair === pair ? similar.rooms : [];

  useEffect(() => {
    if (!pair || !baseLanguage || !targetLanguage) return;
    let active = true;
    getRooms({ base: baseLanguage, target: targetLanguage })
      .then((rooms) => active && setSimilar({ pair, rooms: rooms.slice(0, 3) }))
      .catch(() => active && setSimilar({ pair, rooms: [] }));
    return () => {
      active = false;
    };
  }, [pair, baseLanguage, targetLanguage]);

  const swapLanguages = () => {
    setBaseLanguage(targetLanguage);
    setTargetLanguage(baseLanguage);
  };

  const handleSubmit = async () => {
    if (!canSubmit || !baseLanguage || !targetLanguage) {
      setError(languagesValid ? t("create.needDetails") : t("create.needLanguages"));
      triggerHaptic("error");
      return;
    }
    setError("");
    setIsSubmitting(true);
    try {
      const room = await addRoom({
        name: name.trim(),
        description: description.trim(),
        baseLanguage,
        targetLanguage,
        level,
        privacy,
      });
      triggerHaptic("success");
      setCreated(room);
      setName("");
      setDescription("");
    } catch (err) {
      console.warn(err);
      triggerHaptic("error");
      setError(apiErrorMessage(t, err, "create.error"));
    } finally {
      setIsSubmitting(false);
    }
  };

  if (created) {
    return (
      <Screen contentStyle={styles.successContent}>
        <Animated.View
          entering={ZoomIn.springify().damping(12)}
          style={[styles.successHalo, { backgroundColor: colors.successSoft }]}
        >
          <View style={[styles.successIcon, { backgroundColor: colors.success }]}>
            <Ionicons name="checkmark" size={40} color="#FFFFFF" />
          </View>
        </Animated.View>
        <Animated.View entering={FadeInDown.delay(150)} style={styles.successText}>
          <Text style={[styles.title, { color: colors.text, textAlign: "center" }]}>
            {t("create.isLive", { name: created.name })}
          </Text>
          <Text style={[styles.subtitle, { color: colors.textSecondary, textAlign: "center" }]}>
            {t("create.shareHint")}
          </Text>
        </Animated.View>

        <Animated.View entering={FadeInDown.delay(250)} style={styles.codeWrap}>
          <PressableScale
            onPress={() =>
              Share.share({ message: t("create.shareMessage", { name: created.name, code: created.code }) })
            }
            accessibilityLabel={t("create.codeA11y", { code: created.code })}
            style={[styles.codeCard, { backgroundColor: colors.surface, borderColor: colors.accent }]}
          >
            <Text style={[styles.codeLabel, { color: colors.textTertiary }]}>{t("create.roomCode")}</Text>
            <Text style={[styles.code, { color: colors.text }]}>{created.code}</Text>
            <View style={styles.shareHint}>
              <Ionicons name="share-outline" size={14} color={colors.accent} />
              <Text style={[styles.shareText, { color: colors.accent }]}>{t("create.tapToShare")}</Text>
            </View>
          </PressableScale>
        </Animated.View>

        <Animated.View entering={FadeInDown.delay(350)} style={styles.successActions}>
          <Button
            label={t("create.openRoom")}
            icon="arrow-forward"
            onPress={() => {
              const id = created.id;
              setCreated(null);
              router.push(`/room/${id}`);
            }}
          />
          <Button label={t("create.createAnother")} variant="ghost" onPress={() => setCreated(null)} />
        </Animated.View>
      </Screen>
    );
  }

  const previewRoom: Room = {
    id: "preview",
    name: name.trim() || t("create.previewName"),
    description,
    baseLanguage: baseLanguage ?? "en",
    targetLanguage: targetLanguage ?? "es",
    level,
    privacy,
    members: 1,
    online: 1,
    lastMessage: description.trim() || t("create.previewDescription"),
    lastActive: "Just now",
    code: "",
  };

  return (
    <Screen keyboard>
      <Animated.View entering={FadeIn} style={styles.header}>
        <Text style={[styles.title, { color: colors.text }]} accessibilityRole="header">
          {t("create.title")}
        </Text>
        <Text style={[styles.subtitle, { color: colors.textSecondary }]}>
          {t("create.subtitle")}
        </Text>
      </Animated.View>

      <View style={styles.section}>
        <Text style={[styles.sectionLabel, { color: colors.textTertiary }]}>{t("create.preview")}</Text>
        <View pointerEvents="none">
          <RoomCard room={previewRoom} onPress={() => {}} />
        </View>
      </View>

      <View style={styles.form}>
        <TextField
          label={t("create.name")}
          icon="text-outline"
          placeholder={t("create.namePlaceholder")}
          value={name}
          onChangeText={(value) => setName(value.slice(0, NAME_LIMIT))}
          hint={`${name.length}/${NAME_LIMIT}`}
          returnKeyType="next"
        />
        <TextField
          label={t("create.description")}
          placeholder={t("create.descriptionPlaceholder")}
          value={description}
          onChangeText={(value) => setDescription(value.slice(0, DESCRIPTION_LIMIT))}
          hint={`${description.length}/${DESCRIPTION_LIMIT}`}
          multiline
        />

        <View style={styles.section}>
          <Text style={[styles.sectionLabel, { color: colors.textTertiary }]}>{t("create.languages")}</Text>
          <View style={styles.languages}>
            <LanguageField
              label={t("create.membersSpeak")}
              value={baseLanguage}
              onPress={() => setPicking("base")}
            />
            <View style={styles.swapRow}>
              <IconButton
                icon="swap-vertical"
                size={36}
                accessibilityLabel={t("create.swap")}
                onPress={swapLanguages}
                disabled={!baseLanguage || !targetLanguage}
              />
            </View>
            <LanguageField
              label={t("create.learning")}
              value={targetLanguage}
              onPress={() => setPicking("target")}
            />
          </View>
          {baseLanguage && targetLanguage ? (
            <Text style={[styles.helper, { color: colors.textTertiary }]}>
              {baseLanguage === targetLanguage
                ? t("create.chooseDifferent")
                : t("create.forSpeakers", {
                    base: languageLabel(t, baseLanguage),
                    target: languageLabel(t, targetLanguage),
                  })}
            </Text>
          ) : null}
        </View>

        {similarRooms.length > 0 ? (
          <Animated.View entering={FadeInDown} style={styles.section}>
            <Text style={[styles.sectionLabel, { color: colors.textTertiary }]}>
              {t("create.similarTitle")}
            </Text>
            <Text style={[styles.helper, { color: colors.textSecondary }]}>
              {t("create.similarHint")}
            </Text>
            <View style={styles.similarList}>
              {similarRooms.map((room) => (
                <RoomCard key={room.id} room={room} onPress={(item) => router.push(`/room/${item.id}`)} />
              ))}
            </View>
          </Animated.View>
        ) : null}

        <View style={styles.section}>
          <Text style={[styles.sectionLabel, { color: colors.textTertiary }]}>{t("create.level")}</Text>
          <View style={styles.levels}>
            {ROOM_LEVELS.map((item) => (
              <FilterPill
                key={item.value}
                label={levelText(t, item.value)}
                selected={level === item.value}
                onPress={() => setLevel(item.value)}
              />
            ))}
          </View>
        </View>

        <View style={styles.section}>
          <Text style={[styles.sectionLabel, { color: colors.textTertiary }]}>{t("create.whoCanJoin")}</Text>
          <SegmentedControl<RoomPrivacy>
            value={privacy}
            onChange={setPrivacy}
            options={[
              { value: "Public", label: t("create.public"), icon: "globe-outline" },
              { value: "Private", label: t("create.private"), icon: "lock-closed-outline" },
            ]}
          />
          <Text style={[styles.helper, { color: colors.textTertiary }]}>
            {privacy === "Public"
              ? t("create.publicHint")
              : t("create.privateHint")}
          </Text>
        </View>

        {error ? (
          <Animated.View
            entering={FadeIn}
            style={[styles.errorBox, { backgroundColor: colors.dangerSoft }]}
            accessibilityLiveRegion="polite"
          >
            <Text style={[styles.errorText, { color: colors.danger }]}>{error}</Text>
          </Animated.View>
        ) : null}

        <Button
          label={t("create.submit")}
          icon="sparkles"
          onPress={handleSubmit}
          loading={isSubmitting}
          disabled={!canSubmit}
        />
      </View>

      <LanguagePicker
        visible={picking !== null}
        title={picking === "base" ? t("create.membersSpeak") : t("create.membersLearning")}
        selected={
          picking === "base"
            ? baseLanguage
              ? [baseLanguage]
              : []
            : targetLanguage
              ? [targetLanguage]
              : []
        }
        disabled={
          picking === "base"
            ? targetLanguage
              ? [targetLanguage]
              : []
            : baseLanguage
              ? [baseLanguage]
              : []
        }
        onChange={([code]) => (picking === "base" ? setBaseLanguage(code) : setTargetLanguage(code))}
        onClose={() => setPicking(null)}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: {
    gap: Spacing.xs,
    marginBottom: Spacing.lg,
  },
  title: {
    ...Type.display,
  },
  subtitle: {
    ...Type.body,
  },
  form: {
    gap: Spacing.lg,
    marginTop: Spacing.lg,
  },
  section: {
    gap: Spacing.xs,
  },
  sectionLabel: {
    ...Type.caption,
    fontWeight: "700",
    letterSpacing: 0.6,
    textTransform: "uppercase",
  },
  languages: {
    gap: Spacing.xxs,
  },
  swapRow: {
    alignItems: "center",
    marginVertical: -Spacing.xs,
    zIndex: 1,
  },
  similarList: {
    gap: Spacing.sm,
    marginTop: Spacing.xxs,
  },
  levels: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: Spacing.xs,
  },
  helper: {
    ...Type.caption,
  },
  errorBox: {
    padding: Spacing.sm,
    borderRadius: Radius.sm,
  },
  errorText: {
    ...Type.caption,
    fontWeight: "700",
  },
  successContent: {
    alignItems: "center",
    justifyContent: "center",
    gap: Spacing.lg,
  },
  successHalo: {
    width: 128,
    height: 128,
    borderRadius: Radius.pill,
    alignItems: "center",
    justifyContent: "center",
  },
  successIcon: {
    width: 80,
    height: 80,
    borderRadius: Radius.pill,
    alignItems: "center",
    justifyContent: "center",
  },
  successText: {
    gap: Spacing.xs,
    alignItems: "center",
  },
  codeWrap: {
    alignSelf: "stretch",
  },
  codeCard: {
    alignItems: "center",
    gap: Spacing.xs,
    padding: Spacing.lg,
    borderRadius: Radius.lg,
    borderWidth: 1.5,
    borderStyle: "dashed",
  },
  codeLabel: {
    ...Type.caption,
    fontWeight: "700",
    letterSpacing: 1.2,
    textTransform: "uppercase",
  },
  code: {
    fontFamily: Fonts?.mono,
    fontSize: 32,
    fontWeight: "700",
    letterSpacing: 4,
  },
  shareHint: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  shareText: {
    ...Type.caption,
    fontWeight: "700",
  },
  successActions: {
    alignSelf: "stretch",
    gap: Spacing.sm,
  },
});
