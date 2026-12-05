import { useRouter } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import Animated, { FadeIn, LinearTransition } from "react-native-reanimated";

import { AuthShell } from "@/components/ui/AuthShell";
import { Button } from "@/components/ui/Button";
import { triggerHaptic } from "@/components/ui/PressableScale";
import { TextField } from "@/components/ui/TextField";
import { Radius, Spacing, Type } from "@/constants/theme";
import { useAuth } from "@/context/auth-context";
import { useTheme } from "@/context/theme-context";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function passwordStrength(value: string) {
  let score = 0;
  if (value.length >= 6) score++;
  if (value.length >= 10) score++;
  if (/[A-Z]/.test(value) && /[a-z]/.test(value)) score++;
  if (/\d/.test(value) || /[^A-Za-z0-9]/.test(value)) score++;
  return score; // 0..4
}

const strengthLabels = ["Too short", "Weak", "Okay", "Good", "Strong"];

export default function RegisterScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const { user, loading, register } = useAuth();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [touched, setTouched] = useState(false);
  const emailRef = useRef<TextInput>(null);
  const passwordRef = useRef<TextInput>(null);

  useEffect(() => {
    if (!loading && user) {
      router.replace("/");
    }
  }, [loading, router, user]);

  const emailValid = EMAIL_PATTERN.test(email.trim());
  const strength = passwordStrength(password);
  const canSubmit = name.trim().length > 0 && emailValid && password.length >= 6;

  const strengthColor =
    strength <= 1 ? colors.danger : strength === 2 ? "#F5A524" : colors.success;

  const handleSubmit = async () => {
    setTouched(true);
    if (!canSubmit) return;
    setError("");
    setSubmitting(true);
    try {
      await register(name.trim(), email.trim(), password);
      triggerHaptic("success");
    } catch (err) {
      triggerHaptic("error");
      setError((err as any)?.response?.data?.error || "Unable to register. Check your input.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthShell
      eyebrow="Join ChatFlow"
      title="Create your account"
      subtitle="Start rooms, invite friends with a code, and chat in real time."
      footer={
        <>
          <Text style={[styles.footerText, { color: colors.textSecondary }]}>
            Already have an account?
          </Text>
          <Pressable onPress={() => router.replace("/login")} hitSlop={12}>
            <Text style={[styles.footerLink, { color: colors.accent }]}>Sign in</Text>
          </Pressable>
        </>
      }
    >
      <TextField
        label="Name"
        icon="person-outline"
        placeholder="Ava Chen"
        autoComplete="name"
        textContentType="name"
        returnKeyType="next"
        value={name}
        onChangeText={setName}
        onSubmitEditing={() => emailRef.current?.focus()}
        error={touched && !name.trim() ? "Tell us what to call you." : null}
      />
      <TextField
        ref={emailRef}
        label="Email"
        icon="mail-outline"
        autoCapitalize="none"
        autoComplete="email"
        keyboardType="email-address"
        textContentType="emailAddress"
        placeholder="you@example.com"
        returnKeyType="next"
        value={email}
        onChangeText={setEmail}
        onSubmitEditing={() => passwordRef.current?.focus()}
        error={touched && !emailValid ? "Enter a valid email address." : null}
      />
      <View style={styles.passwordBlock}>
        <TextField
          ref={passwordRef}
          label="Password"
          icon="lock-closed-outline"
          secureTextEntry
          autoComplete="new-password"
          textContentType="newPassword"
          placeholder="At least 6 characters"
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
              {strengthLabels[strength]}
            </Text>
          </Animated.View>
        ) : null}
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
        label="Create account"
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
