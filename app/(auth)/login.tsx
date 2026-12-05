import { useRouter } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { Pressable, StyleSheet, Text, TextInput } from "react-native";
import { useTranslation } from "react-i18next";
import Animated, { FadeIn } from "react-native-reanimated";

import { AuthShell } from "@/components/ui/AuthShell";
import { Button } from "@/components/ui/Button";
import { triggerHaptic } from "@/components/ui/PressableScale";
import { TextField } from "@/components/ui/TextField";
import { Radius, Spacing, Type } from "@/constants/theme";
import { useAuth } from "@/context/auth-context";
import { useTheme } from "@/context/theme-context";
import { apiErrorMessage } from "@/i18n/helpers";

export default function LoginScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const { user, loading, login } = useAuth();
  const { t } = useTranslation();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const passwordRef = useRef<TextInput>(null);

  useEffect(() => {
    if (!loading && user) {
      router.replace("/");
    }
  }, [loading, router, user]);

  const canSubmit = email.trim().length > 0 && password.length > 0;

  const handleSubmit = async () => {
    if (!canSubmit) return;
    setError("");
    setSubmitting(true);
    try {
      await login(email.trim(), password);
      triggerHaptic("success");
    } catch (err) {
      triggerHaptic("error");
      setError(apiErrorMessage(t, err, "auth.login.error"));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthShell
      eyebrow="ChatFlow"
      title={t("auth.login.title")}
      subtitle={t("auth.login.subtitle")}
      footer={
        <>
          <Text style={[styles.footerText, { color: colors.textSecondary }]}>{t("auth.login.newHere")}</Text>
          <Pressable onPress={() => router.replace("/register")} hitSlop={12}>
            <Text style={[styles.footerLink, { color: colors.accent }]}>{t("auth.login.createAccount")}</Text>
          </Pressable>
        </>
      }
    >
      <TextField
        label={t("auth.email")}
        icon="mail-outline"
        autoCapitalize="none"
        autoComplete="email"
        keyboardType="email-address"
        textContentType="emailAddress"
        placeholder={t("auth.emailPlaceholder")}
        returnKeyType="next"
        value={email}
        onChangeText={setEmail}
        onSubmitEditing={() => passwordRef.current?.focus()}
      />
      <TextField
        ref={passwordRef}
        label={t("auth.password")}
        icon="lock-closed-outline"
        secureTextEntry
        autoComplete="current-password"
        textContentType="password"
        placeholder={t("auth.login.passwordPlaceholder")}
        returnKeyType="go"
        value={password}
        onChangeText={setPassword}
        onSubmitEditing={handleSubmit}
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

      <Button
        label={t("auth.login.submit")}
        icon="arrow-forward"
        onPress={handleSubmit}
        loading={submitting}
        disabled={!canSubmit}
        style={styles.submit}
      />
    </AuthShell>
  );
}

const styles = StyleSheet.create({
  errorBox: {
    padding: Spacing.sm,
    borderRadius: Radius.sm,
  },
  errorText: {
    ...Type.caption,
    fontWeight: "700",
  },
  submit: {
    marginTop: Spacing.xs,
  },
  footerText: {
    ...Type.body,
  },
  footerLink: {
    ...Type.body,
    fontWeight: "700",
  },
});
