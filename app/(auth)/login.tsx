import { useRouter } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { Pressable, StyleSheet, Text, TextInput } from "react-native";
import Animated, { FadeIn } from "react-native-reanimated";

import { AuthShell } from "@/components/ui/AuthShell";
import { Button } from "@/components/ui/Button";
import { triggerHaptic } from "@/components/ui/PressableScale";
import { TextField } from "@/components/ui/TextField";
import { Radius, Spacing, Type } from "@/constants/theme";
import { useAuth } from "@/context/auth-context";
import { useTheme } from "@/context/theme-context";

export default function LoginScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const { user, loading, login } = useAuth();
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
      setError(
        (err as any)?.response?.data?.error || "Unable to sign in. Check your credentials.",
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthShell
      eyebrow="ChatFlow"
      title="Welcome back"
      subtitle="Sign in to pick up your conversations where you left off."
      footer={
        <>
          <Text style={[styles.footerText, { color: colors.textSecondary }]}>New here?</Text>
          <Pressable onPress={() => router.replace("/register")} hitSlop={12}>
            <Text style={[styles.footerLink, { color: colors.accent }]}>Create an account</Text>
          </Pressable>
        </>
      }
    >
      <TextField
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
      />
      <TextField
        ref={passwordRef}
        label="Password"
        icon="lock-closed-outline"
        secureTextEntry
        autoComplete="current-password"
        textContentType="password"
        placeholder="Your password"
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
        label="Sign in"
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
