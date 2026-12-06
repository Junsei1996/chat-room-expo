import { Ionicons } from "@expo/vector-icons";
import { Redirect } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Alert, StyleSheet, Text, View } from "react-native";
import Animated, { FadeIn } from "react-native-reanimated";

import { Button } from "@/components/ui/Button";
import { Header } from "@/components/ui/Header";
import { triggerHaptic } from "@/components/ui/PressableScale";
import { Screen } from "@/components/ui/Screen";
import { TextField } from "@/components/ui/TextField";
import { Radius, Spacing, Type } from "@/constants/theme";
import { useAuth } from "@/context/auth-context";
import { useTheme } from "@/context/theme-context";
import { apiErrorCode, apiErrorMessage } from "@/i18n/helpers";
import { createExportLink, deleteAccount } from "@/services/api";

const WHAT_GOES = ["profile", "messages", "safety", "rooms"] as const;

/** Permanent account deletion (App Store requirement). Re-asks for the password. */
export default function DeleteAccountScreen() {
  const { colors } = useTheme();
  const { t } = useTranslation();
  const { user, loading, logout } = useAuth();
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [deleting, setDeleting] = useState(false);

  if (!loading && !user) {
    return <Redirect href="/login" />;
  }

  const downloadFirst = async () => {
    try {
      const { url } = await createExportLink();
      await WebBrowser.openBrowserAsync(url);
    } catch (err) {
      setError(apiErrorMessage(t, err, "profile.downloadError"));
    }
  };

  const remove = async () => {
    setDeleting(true);
    setError("");
    try {
      await deleteAccount(password);
      triggerHaptic("success");
      await logout();
      Alert.alert(t("deleteAccount.doneTitle"), t("deleteAccount.doneBody"));
    } catch (err) {
      triggerHaptic("error");
      setError(
        apiErrorCode(err) === "INVALID_CREDENTIALS"
          ? t("deleteAccount.wrongPassword")
          : apiErrorMessage(t, err, "deleteAccount.error"),
      );
      setDeleting(false);
    }
  };

  const confirm = () => {
    if (!password) {
      setError(t("deleteAccount.passwordRequired"));
      triggerHaptic("error");
      return;
    }
    Alert.alert(t("deleteAccount.confirmTitle"), t("deleteAccount.confirmBody"), [
      { text: t("common.cancel"), style: "cancel" },
      { text: t("deleteAccount.confirm"), style: "destructive", onPress: remove },
    ]);
  };

  return (
    <Screen keyboard>
      <Header title={t("deleteAccount.title")} subtitle={t("deleteAccount.subtitle")} fallbackHref="/profile" />

      <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
        <Text style={[styles.cardTitle, { color: colors.text }]}>{t("deleteAccount.whatGoes")}</Text>
        {WHAT_GOES.map((key) => (
          <View key={key} style={styles.item}>
            <Ionicons name="close-circle" size={18} color={colors.danger} />
            <Text style={[styles.itemText, { color: colors.textSecondary }]}>{t(`deleteAccount.items.${key}`)}</Text>
          </View>
        ))}
        <Text style={[styles.note, { color: colors.textTertiary }]}>{t("deleteAccount.adsNote")}</Text>
      </View>

      <View style={styles.form}>
        <Button label={t("deleteAccount.downloadFirst")} icon="download-outline" variant="secondary" onPress={downloadFirst} />

        <TextField
          label={t("deleteAccount.passwordLabel")}
          icon="lock-closed-outline"
          secureTextEntry
          autoComplete="current-password"
          textContentType="password"
          value={password}
          onChangeText={(value) => {
            setPassword(value);
            if (error) setError("");
          }}
          onSubmitEditing={confirm}
          returnKeyType="done"
        />

        {error ? (
          <Animated.View
            entering={FadeIn}
            style={[styles.errorBox, { backgroundColor: colors.dangerSoft }]}
            accessibilityLiveRegion="polite"
          >
            <Text style={[styles.errorText, { color: colors.danger }]}>{error}</Text>
          </Animated.View>
        ) : null}

        <Button label={t("deleteAccount.confirm")} icon="trash-outline" variant="danger" onPress={confirm} loading={deleting} />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  card: {
    padding: Spacing.md,
    borderRadius: Radius.lg,
    borderWidth: 1,
    gap: Spacing.sm,
  },
  cardTitle: {
    ...Type.body,
    fontWeight: "700",
  },
  item: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: Spacing.xs,
  },
  itemText: {
    ...Type.body,
    fontSize: 15,
    flex: 1,
  },
  note: {
    ...Type.caption,
    marginTop: Spacing.xxs,
  },
  form: {
    gap: Spacing.md,
    marginTop: Spacing.lg,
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
