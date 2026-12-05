import { Ionicons } from "@expo/vector-icons";
import { memo, useCallback, useMemo, useState } from "react";
import {
  FlatList,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { useTranslation } from "react-i18next";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { IconButton } from "@/components/ui/IconButton";
import { LanguageBadge } from "@/components/ui/LanguageBadge";
import { PressableScale, triggerHaptic } from "@/components/ui/PressableScale";
import {
  LANGUAGES,
  getLanguage,
  matchesLanguage,
  type Language,
  type LanguageCode,
} from "@/constants/languages";
import { Radius, Spacing, Type } from "@/constants/theme";
import { useTheme } from "@/context/theme-context";
import { languageLabel } from "@/i18n/helpers";

type LanguagePickerProps = {
  visible: boolean;
  title: string;
  selected: LanguageCode[];
  /** Languages that can't be picked here, e.g. ones already chosen in another list. */
  disabled?: LanguageCode[];
  /** Pick several (toggles) instead of one (closes on pick). */
  multiple?: boolean;
  max?: number;
  onChange: (codes: LanguageCode[]) => void;
  onClose: () => void;
};

/** Searchable language list in a native sheet. */
export function LanguagePicker({
  visible,
  title,
  selected,
  disabled = [],
  multiple = false,
  max = 5,
  onChange,
  onClose,
}: LanguagePickerProps) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const { t } = useTranslation();
  const [query, setQuery] = useState("");

  // Match the English name, the native name, or the name in the interface language.
  const results = useMemo(
    () =>
      LANGUAGES.filter(
        (language) =>
          matchesLanguage(language, query) ||
          languageLabel(t, language.code).toLowerCase().includes(query.trim().toLowerCase()),
      ),
    [query, t],
  );

  const handlePick = useCallback(
    (code: LanguageCode) => {
      if (!multiple) {
        onChange([code]);
        setQuery("");
        onClose();
        return;
      }
      if (selected.includes(code)) {
        onChange(selected.filter((item) => item !== code));
      } else if (selected.length >= max) {
        triggerHaptic("error");
      } else {
        onChange([...selected, code]);
      }
    },
    [multiple, selected, max, onChange, onClose],
  );

  const close = () => {
    setQuery("");
    onClose();
  };

  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle={Platform.OS === "ios" ? "formSheet" : undefined}
      onRequestClose={close}
    >
      <View style={[styles.sheet, { backgroundColor: colors.background }]}>
        <View style={styles.toolbar}>
          <View style={styles.titleBlock}>
            <Text style={[styles.title, { color: colors.text }]} accessibilityRole="header">
              {title}
            </Text>
            {multiple ? (
              <Text style={[styles.subtitle, { color: colors.textTertiary }]}>
                {t("picker.selected", { count: selected.length, max })}
              </Text>
            ) : null}
          </View>
          {multiple ? (
            <PressableScale
              onPress={close}
              accessibilityLabel={t("common.done")}
              style={[styles.done, { backgroundColor: colors.accent }]}
            >
              <Text style={[styles.doneText, { color: colors.onAccent }]}>{t("common.done")}</Text>
            </PressableScale>
          ) : (
            <IconButton icon="close" accessibilityLabel={t("common.close")} onPress={close} />
          )}
        </View>

        <View style={[styles.search, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <Ionicons name="search" size={18} color={colors.textTertiary} />
          <TextInput
            style={[styles.searchInput, { color: colors.text }]}
            value={query}
            onChangeText={setQuery}
            placeholder={t("picker.search")}
            placeholderTextColor={colors.textTertiary}
            selectionColor={colors.accent}
            autoCorrect={false}
            autoCapitalize="none"
            accessibilityLabel={t("picker.search")}
          />
        </View>

        <FlatList
          data={results}
          keyExtractor={(item) => item.code}
          renderItem={({ item }) => (
            <LanguageRow
              language={item}
              selected={selected.includes(item.code)}
              disabled={disabled.includes(item.code)}
              onPick={handlePick}
            />
          )}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          contentContainerStyle={{ paddingBottom: insets.bottom + Spacing.lg }}
          ListEmptyComponent={
            <Text style={[styles.empty, { color: colors.textTertiary }]}>
              {t("picker.noMatch", { query })}
            </Text>
          }
        />
      </View>
    </Modal>
  );
}

const LanguageRow = memo(function LanguageRow({
  language,
  selected,
  disabled,
  onPick,
}: {
  language: Language;
  selected: boolean;
  disabled: boolean;
  onPick: (code: LanguageCode) => void;
}) {
  const { colors } = useTheme();
  const { t } = useTranslation();
  const name = languageLabel(t, language.code);
  const showNative = language.nativeName !== name;

  return (
    <Pressable
      onPress={() => {
        triggerHaptic("selection");
        onPick(language.code);
      }}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityState={{ selected, disabled }}
      accessibilityLabel={name}
      android_ripple={{ color: colors.border }}
      style={({ pressed }) => [
        styles.row,
        { opacity: disabled ? 0.4 : 1 },
        pressed && Platform.OS === "ios" ? { backgroundColor: colors.surfaceMuted } : null,
      ]}
    >
      <LanguageBadge code={language.code} size={40} />
      <View style={[styles.rowText, { borderBottomColor: colors.border }]}>
        <View style={styles.names}>
          <Text style={[styles.name, { color: colors.text }]}>{name}</Text>
          {showNative ? (
            <Text style={[styles.native, { color: colors.textSecondary }]}>{language.nativeName}</Text>
          ) : null}
        </View>
        {selected ? (
          <Ionicons name="checkmark-circle" size={24} color={colors.accent} />
        ) : disabled ? (
          <Text style={[styles.native, { color: colors.textTertiary }]}>{t("picker.inUse")}</Text>
        ) : null}
      </View>
    </Pressable>
  );
});

type LanguageFieldProps = {
  label: string;
  value: LanguageCode | null;
  placeholder?: string;
  onPress: () => void;
};

/** Form field that shows the chosen language and opens a picker. */
export function LanguageField({ label, value, placeholder, onPress }: LanguageFieldProps) {
  const { colors } = useTheme();
  const { t } = useTranslation();
  const language = getLanguage(value);
  const name = language ? languageLabel(t, language.code) : "";

  return (
    <PressableScale
      onPress={onPress}
      scaleTo={0.98}
      accessibilityRole="button"
      accessibilityLabel={`${label}: ${language ? name : t("picker.notChosen")}`}
      accessibilityHint={t("picker.openHint")}
      style={[styles.field, { backgroundColor: colors.surface, borderColor: colors.border }]}
    >
      {language ? (
        <LanguageBadge code={language.code} size={36} />
      ) : (
        <View style={[styles.fieldEmpty, { backgroundColor: colors.surfaceMuted }]}>
          <Ionicons name="language" size={18} color={colors.textTertiary} />
        </View>
      )}
      <View style={styles.fieldText}>
        <Text style={[styles.fieldLabel, { color: colors.textTertiary }]}>{label}</Text>
        <Text
          style={[styles.fieldValue, { color: language ? colors.text : colors.textTertiary }]}
          numberOfLines={1}
        >
          {language ? name : (placeholder ?? t("picker.choose"))}
          {language && language.nativeName !== name ? (
            <Text style={{ color: colors.textSecondary }}> · {language.nativeName}</Text>
          ) : null}
        </Text>
      </View>
      <Ionicons name="chevron-down" size={18} color={colors.textTertiary} />
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  sheet: {
    flex: 1,
    paddingTop: Spacing.lg,
  },
  toolbar: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.sm,
    paddingHorizontal: Spacing.lg,
    marginBottom: Spacing.md,
  },
  titleBlock: {
    flex: 1,
    gap: 2,
  },
  title: {
    ...Type.title,
  },
  subtitle: {
    ...Type.caption,
    fontVariant: ["tabular-nums"],
  },
  done: {
    height: 40,
    paddingHorizontal: Spacing.md,
    borderRadius: Radius.pill,
    alignItems: "center",
    justifyContent: "center",
  },
  doneText: {
    fontSize: 15,
    fontWeight: "700",
  },
  search: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.xs,
    height: 48,
    marginHorizontal: Spacing.lg,
    marginBottom: Spacing.sm,
    paddingHorizontal: Spacing.md,
    borderRadius: Radius.md,
    borderWidth: 1,
  },
  searchInput: {
    flex: 1,
    ...Type.body,
    height: "100%",
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.sm,
    paddingLeft: Spacing.lg,
    minHeight: 64,
  },
  rowText: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.sm,
    paddingRight: Spacing.lg,
    alignSelf: "stretch",
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  names: {
    flex: 1,
    gap: 2,
  },
  name: {
    ...Type.body,
    fontWeight: "700",
  },
  native: {
    ...Type.caption,
  },
  empty: {
    ...Type.body,
    textAlign: "center",
    marginTop: Spacing.xl,
  },
  field: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.sm,
    minHeight: 60,
    paddingHorizontal: Spacing.sm,
    borderRadius: Radius.md,
    borderWidth: 1,
  },
  fieldEmpty: {
    width: 36,
    height: 36,
    borderRadius: Radius.sm,
    alignItems: "center",
    justifyContent: "center",
  },
  fieldText: {
    flex: 1,
    gap: 2,
  },
  fieldLabel: {
    ...Type.caption,
    fontSize: 12,
    fontWeight: "700",
  },
  fieldValue: {
    ...Type.body,
    fontWeight: "700",
  },
});
