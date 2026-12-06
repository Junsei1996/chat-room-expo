import { Ionicons } from "@expo/vector-icons";
import { Redirect, useRouter } from "expo-router";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { StyleSheet, Text, View } from "react-native";
import Animated, { FadeIn, FadeInDown, LinearTransition, ZoomIn } from "react-native-reanimated";

import { Button } from "@/components/ui/Button";
import { Header } from "@/components/ui/Header";
import { LanguageBadge } from "@/components/ui/LanguageBadge";
import { LanguagePicker } from "@/components/ui/LanguagePicker";
import { PressableScale, triggerHaptic } from "@/components/ui/PressableScale";
import { Screen } from "@/components/ui/Screen";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { getLanguage, type LanguageCode } from "@/constants/languages";
import { LEARNER_LEVELS, type LearnerLevel, type LearningLevels } from "@chatflow/shared";
import { Radius, Spacing, Type } from "@/constants/theme";
import { useAuth } from "@/context/auth-context";
import { useTheme } from "@/context/theme-context";
import { apiErrorMessage, languageLabel } from "@/i18n/helpers";
import { updateMyLanguages } from "@/services/api";

const MAX_LANGUAGES = 5;

/** The device's language, if we support it, as a starting suggestion. */
function deviceLanguage(): LanguageCode | null {
  try {
    const locale = Intl.DateTimeFormat().resolvedOptions().locale;
    const code = locale.split("-")[0]?.toLowerCase();
    return getLanguage(code)?.code ?? null;
  } catch {
    return null;
  }
}

type Picking = "native" | "learning" | null;

/** Onboarding step after sign-up, and the "edit languages" screen from Profile. */
export default function LanguagesScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const { user, loading, updateUser } = useAuth();
  const { t } = useTranslation();
  const onboarding = !user?.nativeLanguages?.length;

  const [native, setNative] = useState<LanguageCode[]>(() => {
    if (user?.nativeLanguages?.length) return user.nativeLanguages;
    const suggested = deviceLanguage();
    return suggested ? [suggested] : [];
  });
  const [learning, setLearning] = useState<LanguageCode[]>(user?.learningLanguages ?? []);
  const [levels, setLevels] = useState<LearningLevels>(user?.learningLevels ?? {});
  const [picking, setPicking] = useState<Picking>(null);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  if (!loading && !user) {
    return <Redirect href="/login" />;
  }

  const canSave = native.length > 0 && learning.length > 0;

  const handleSave = async () => {
    if (!canSave) {
      setError(t("languagesScreen.needBoth"));
      triggerHaptic("error");
      return;
    }
    setError("");
    setSaving(true);
    try {
      // Every learning language gets a level; new ones start at beginner, as the picker shows.
      const learningLevels = Object.fromEntries(
        learning.map((code) => [code, levels[code] ?? "BEGINNER"]),
      ) as LearningLevels;
      const updated = await updateMyLanguages(native, learning, learningLevels);
      await updateUser(updated);
      triggerHaptic("success");
      if (onboarding) router.replace("/rooms");
      else if (router.canGoBack()) router.back();
      else router.replace("/profile");
    } catch (err) {
      triggerHaptic("error");
      setError(apiErrorMessage(t, err, "languagesScreen.saveError"));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Screen>
      {onboarding ? (
        <Animated.View entering={FadeIn} style={styles.intro}>
          <View style={[styles.introIcon, { backgroundColor: colors.accentSoft }]}>
            <Ionicons name="language" size={28} color={colors.accent} />
          </View>
          <Text style={[styles.title, { color: colors.text }]} accessibilityRole="header">
            {t("languagesScreen.title")}
          </Text>
          <Text style={[styles.subtitle, { color: colors.textSecondary }]}>
            {t("languagesScreen.introSubtitle")}
          </Text>
        </Animated.View>
      ) : (
        <Header
          title={t("languagesScreen.title")}
          subtitle={t("languagesScreen.editSubtitle")}
          fallbackHref="/profile"
        />
      )}

      <View style={styles.sections}>
        <LanguageSection
          title={t("languagesScreen.speak")}
          hint={t("languagesScreen.speakHint")}
          codes={native}
          onRemove={(code) => setNative(native.filter((item) => item !== code))}
          onAdd={() => setPicking("native")}
          delay={80}
        />
        <LanguageSection
          title={t("languagesScreen.learning")}
          hint={t("languagesScreen.learningHint")}
          codes={learning}
          onRemove={(code) => setLearning(learning.filter((item) => item !== code))}
          onAdd={() => setPicking("learning")}
          delay={160}
        />

        {learning.length > 0 ? (
          <Animated.View entering={FadeInDown.delay(240).duration(400)} layout={LinearTransition} style={styles.section}>
            <Text style={[styles.sectionLabel, { color: colors.textTertiary }]}>{t("languagesScreen.levelTitle")}</Text>
            <Text style={[styles.hint, { color: colors.textSecondary }]}>{t("languagesScreen.levelHint")}</Text>
            {learning.map((code) => (
              <Animated.View key={code} entering={FadeIn} layout={LinearTransition} style={styles.levelRow}>
                <Text style={[styles.levelLanguage, { color: colors.text }]}>{languageLabel(t, code)}</Text>
                <SegmentedControl<LearnerLevel>
                  options={LEARNER_LEVELS.map((level) => ({ value: level, label: t(`levels.${level}`) }))}
                  value={levels[code] ?? "BEGINNER"}
                  onChange={(level) => setLevels((current) => ({ ...current, [code]: level }))}
                />
              </Animated.View>
            ))}
          </Animated.View>
        ) : null}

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
          label={onboarding ? t("common.continue") : t("common.save")}
          icon={onboarding ? "arrow-forward" : "checkmark"}
          onPress={handleSave}
          loading={saving}
          disabled={!canSave}
        />
      </View>

      <LanguagePicker
        visible={picking !== null}
        title={picking === "native" ? t("picker.speakTitle") : t("picker.learningTitle")}
        multiple
        max={MAX_LANGUAGES}
        selected={picking === "native" ? native : learning}
        disabled={picking === "native" ? learning : native}
        onChange={picking === "native" ? setNative : setLearning}
        onClose={() => setPicking(null)}
      />
    </Screen>
  );
}

function LanguageSection({
  title,
  hint,
  codes,
  onRemove,
  onAdd,
  delay,
}: {
  title: string;
  hint: string;
  codes: LanguageCode[];
  onRemove: (code: LanguageCode) => void;
  onAdd: () => void;
  delay: number;
}) {
  const { colors } = useTheme();
  const { t } = useTranslation();

  return (
    <Animated.View entering={FadeInDown.delay(delay).duration(400)} style={styles.section}>
      <Text style={[styles.sectionLabel, { color: colors.textTertiary }]}>{title}</Text>
      <Text style={[styles.hint, { color: colors.textSecondary }]}>{hint}</Text>
      <View style={styles.chips}>
        {codes.map((code) => {
          const name = languageLabel(t, code);
          return (
            <Animated.View key={code} entering={ZoomIn.springify().damping(16)} layout={LinearTransition}>
              <PressableScale
                onPress={() => onRemove(code)}
                haptic="selection"
                accessibilityLabel={t("languagesScreen.remove", { language: name })}
                style={[styles.chip, { backgroundColor: colors.surface, borderColor: colors.border }]}
              >
                <LanguageBadge code={code} size={28} />
                <Text style={[styles.chipText, { color: colors.text }]}>{name}</Text>
                <Ionicons name="close" size={16} color={colors.textTertiary} />
              </PressableScale>
            </Animated.View>
          );
        })}
        {codes.length < MAX_LANGUAGES ? (
          <Animated.View layout={LinearTransition}>
            <PressableScale
              onPress={onAdd}
              accessibilityLabel={t("languagesScreen.addTo", { section: title })}
              style={[styles.chip, styles.addChip, { borderColor: colors.accent }]}
            >
              <Ionicons name="add" size={18} color={colors.accent} />
              <Text style={[styles.chipText, { color: colors.accent }]}>
                {codes.length === 0 ? t("languagesScreen.addLanguage") : t("languagesScreen.add")}
              </Text>
            </PressableScale>
          </Animated.View>
        ) : null}
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  intro: {
    gap: Spacing.xs,
    marginTop: Spacing.lg,
    marginBottom: Spacing.lg,
  },
  introIcon: {
    width: 56,
    height: 56,
    borderRadius: Radius.lg,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: Spacing.sm,
  },
  title: {
    ...Type.display,
  },
  subtitle: {
    ...Type.body,
  },
  sections: {
    gap: Spacing.lg,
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
  hint: {
    ...Type.caption,
    fontSize: 14,
  },
  chips: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: Spacing.xs,
    marginTop: Spacing.xxs,
  },
  chip: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.xs,
    height: 44,
    paddingLeft: Spacing.xs,
    paddingRight: Spacing.sm,
    borderRadius: Radius.pill,
    borderWidth: 1,
  },
  addChip: {
    paddingLeft: Spacing.sm,
    borderStyle: "dashed",
  },
  chipText: {
    fontSize: 15,
    fontWeight: "700",
  },
  levelRow: {
    gap: Spacing.xs,
    marginTop: Spacing.xs,
  },
  levelLanguage: {
    ...Type.body,
    fontWeight: "700",
  },
  errorBox: {
    padding: Spacing.sm,
    borderRadius: Radius.sm,
  },
  errorText: {
    ...Type.caption,
    fontWeight: "700",
  },
});
