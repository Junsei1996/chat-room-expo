import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import { useEffect, useRef, useState } from "react";
import { Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { useTranslation } from "react-i18next";
import Animated, { FadeIn, LinearTransition } from "react-native-reanimated";

import { AuthShell } from "@/components/ui/AuthShell";
import { Button } from "@/components/ui/Button";
import { triggerHaptic } from "@/components/ui/PressableScale";
import { TextField } from "@/components/ui/TextField";
import { Radius, Spacing, Type } from "@/constants/theme";
import { useAuth } from "@/context/auth-context";
import { useTheme } from "@/context/theme-context";
import { legalUrl } from "@/services/api";
import { apiErrorMessage } from "@/i18n/helpers";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function passwordStrength(value: string) {
  let score = 0;
  if (value.length >= 6) score++;
  if (value.length >= 10) score++;
  if (/[A-Z]/.test(value) && /[a-z]/.test(value)) score++;
  if (/\d/.test(value) || /[^A-Za-z0-9]/.test(value)) score++;
  return score; // 0..4
}

export default function RegisterScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const { user, loading, register } = useAuth();
  const { t } = useTranslation();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [touched, setTouched] = useState(false);
  const [ageConfirmed, setAgeConfirmed] = useState(false);
  const emailRef = useRef<TextInput>(null);
  const passwordRef = useRef<TextInput>(null);

  useEffect(() => {
    if (!loading && user) {
      router.replace("/");
    }
  }, [loading, router, user]);

  const emailValid = EMAIL_PATTERN.test(email.trim());
  const strength = passwordStrength(password);
  const canSubmit = name.trim().length > 0 && emailValid && password.length >= 6 && ageConfirmed;

  const strengthColor =
    strength <= 1 ? colors.danger : strength === 2 ? "#F5A524" : colors.success;

  const handleSubmit = async () => {
    setTouched(true);
    if (!canSubmit) return;
    setError("");
    setSubmitting(true);
    try {
      await register(name.trim(), email.trim(), password, ageConfirmed);
      triggerHaptic("success");
    } catch (err) {
      triggerHaptic("error");
      setError(apiErrorMessage(t, err, "auth.register.error"));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthShell
      eyebrow={t("auth.register.eyebrow")}
      title={t("auth.register.title")}
      subtitle={t("auth.register.subtitle")}
      footer={
        <>
          <Text style={[styles.footerText, { color: colors.textSecondary }]}>
            {t("auth.register.haveAccount")}
          </Text>
          <Pressable onPress={() => router.replace("/login")} hitSlop={12}>
            <Text style={[styles.footerLink, { color: colors.accent }]}>{t("auth.register.signIn")}</Text>
          </Pressable>
        </>
      }
    >
      <TextField
        label={t("auth.name")}
        icon="person-outline"
        placeholder={t("auth.namePlaceholder")}
        autoComplete="name"
        textContentType="name"
        returnKeyType="next"
        value={name}
        onChangeText={setName}
        onSubmitEditing={() => emailRef.current?.focus()}
        error={touched && !name.trim() ? t("auth.register.nameRequired") : null}
      />
      <TextField
        ref={emailRef}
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
        error={touched && !emailValid ? t("auth.register.emailInvalid") : null}
      />
      <View style={styles.passwordBlock}>
        <TextField
          ref={passwordRef}
          label={t("auth.password")}
          icon="lock-closed-outline"
          secureTextEntry
          autoComplete="new-password"
          textContentType="newPassword"
          placeholder={t("auth.register.passwordPlaceholder")}
          returnKeyType="go"
          value={password}
          onChangeText={setPassword}
          onSubmitEditing={handleSubmit}
        />
        {password.length > 0 ? (
          <Animated.View entering={FadeIn} style={styles.meterRow}>
            <View style={[styles.meterTrack, { backgroundColor: colors.surfaceMuted }]}>
              <Animated.View
                layout={LinearTransition.duration(250)}
                style={[
                  styles.meterFill,
                  { backgroundColor: strengthColor, width: `${Math.max(strength, 0.5) * 25}%` },
                ]}
              />
            </View>
            <Text style={[styles.meterLabel, { color: strengthColor }]}>
              {t(`auth.strength.${strength}`)}
            </Text>
          </Animated.View>
        ) : null}
      </View>

      <Pressable
        onPress={() => {
          triggerHaptic("selection");
          setAgeConfirmed(!ageConfirmed);
        }}
        accessibilityRole="checkbox"
        accessibilityState={{ checked: ageConfirmed }}
        accessibilityLabel={t("auth.register.ageConfirmA11y")}
        hitSlop={8}
        style={styles.ageRow}
      >
        <View
          style={[
            styles.checkbox,
            ageConfirmed
              ? { backgroundColor: colors.accent, borderColor: colors.accent }
              : { borderColor: touched ? colors.danger : colors.borderStrong },
          ]}
        >
          {ageConfirmed ? <Ionicons name="checkmark" size={16} color={colors.onAccent} /> : null}
        </View>
        <Text style={[styles.ageText, { color: colors.textSecondary }]}>
          {t("auth.register.ageConfirm")}
        </Text>
      </Pressable>

      {error ? (
        <Animated.View
          entering={FadeIn}
          style={[styles.errorBox, { backgroundColor: colors.dangerSoft }]}
          accessibilityLiveRegion="polite"
        >
          <Text style={[styles.errorText, { color: colors.danger }]}>{error}</Text>
        </Animated.View>
      ) : null}

      <View style={styles.legalBlock}>
        <Text style={[styles.legal, { color: colors.textTertiary }]}>{t("auth.register.legal")}</Text>
        <View style={styles.legalLinks}>
          <Pressable onPress={() => WebBrowser.openBrowserAsync(legalUrl("terms"))} accessibilityRole="link" hitSlop={8}>
            <Text style={[styles.legalLink, { color: colors.textSecondary }]}>{t("auth.register.terms")}</Text>
          </Pressable>
          <Pressable onPress={() => WebBrowser.openBrowserAsync(legalUrl("privacy"))} accessibilityRole="link" hitSlop={8}>
            <Text style={[styles.legalLink, { color: colors.textSecondary }]}>{t("auth.register.privacy")}</Text>
          </Pressable>
        </View>
      </View>

      <Button
        label={t("auth.register.submit")}
        icon="arrow-forward"
        onPress={handleSubmit}
        loading={submitting}
        style={styles.submit}
      />
    </AuthShell>
  );
}

const styles = StyleSheet.create({
  passwordBlock: {
    gap: Spacing.xs,
  },
  meterRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.sm,
  },
  meterTrack: {
    flex: 1,
    height: 4,
    borderRadius: Radius.pill,
    overflow: "hidden",
  },
  meterFill: {
    height: "100%",
    borderRadius: Radius.pill,
  },
  meterLabel: {
    ...Type.caption,
    fontWeight: "700",
    width: 72,
    textAlign: "right",
  },
  legalBlock: {
    gap: Spacing.xxs,
  },
  legal: {
    ...Type.caption,
  },
  legalLinks: {
    flexDirection: "row",
    gap: Spacing.md,
  },
  legalLink: {
    ...Type.caption,
    fontWeight: "700",
    textDecorationLine: "underline",
  },
  ageRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: Spacing.sm,
  },
  checkbox: {
    width: 24,
    height: 24,
    borderRadius: 7,
    borderWidth: 1.5,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 1,
  },
  ageText: {
    ...Type.body,
    fontSize: 15,
    flex: 1,
  },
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
