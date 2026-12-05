import { Ionicons } from "@expo/vector-icons";
import { Redirect, useRouter } from "expo-router";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { StyleSheet, Text, TextInput, View } from "react-native";
import Animated, {
  FadeIn,
  useAnimatedStyle,
  useSharedValue,
  withSequence,
  withTiming,
} from "react-native-reanimated";

import { Button } from "@/components/ui/Button";
import { IconButton } from "@/components/ui/IconButton";
import { triggerHaptic } from "@/components/ui/PressableScale";
import { Screen } from "@/components/ui/Screen";
import { Fonts, Radius, Spacing, Type } from "@/constants/theme";
import { useAuth } from "@/context/auth-context";
import { useTheme } from "@/context/theme-context";
import { apiErrorCode, apiErrorMessage } from "@/i18n/helpers";
import { joinRoomByCode } from "@/services/api";

export default function JoinRoomScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const { user, loading } = useAuth();
  const { t } = useTranslation();
  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  const [joining, setJoining] = useState(false);
  const [focused, setFocused] = useState(false);
  const shake = useSharedValue(0);

  const shakeStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: shake.value }],
  }));

  useEffect(() => {
    if (error) {
      shake.set(
        withSequence(
          withTiming(-10, { duration: 50 }),
          withTiming(10, { duration: 50 }),
          withTiming(-6, { duration: 50 }),
          withTiming(6, { duration: 50 }),
          withTiming(0, { duration: 50 }),
        ),
      );
    }
  }, [error, shake]);

  if (!loading && !user) {
    return <Redirect href="/login" />;
  }

  const close = () => {
    if (router.canGoBack()) router.back();
    else router.replace("/rooms");
  };

  const handleJoin = async () => {
    const normalized = code.trim().toUpperCase();
    if (!normalized) {
      setError(t("join.enterCode"));
      triggerHaptic("error");
      return;
    }

    setJoining(true);
    setError("");
    try {
      const room = await joinRoomByCode(normalized);
      triggerHaptic("success");
      router.replace(`/room/${room.id}`);
    } catch (err) {
      triggerHaptic("error");
      setError(
        apiErrorCode(err) === "ROOM_CODE_NOT_FOUND"
          ? t("join.notFound")
          : apiErrorMessage(t, err, "join.error"),
      );
    } finally {
      setJoining(false);
    }
  };

  return (
    <Screen keyboard edges={["top", "bottom"]} scroll={false} contentStyle={styles.content}>
      <View style={styles.toolbar}>
        <IconButton icon="close" accessibilityLabel={t("common.close")} onPress={close} />
      </View>

      <View style={styles.body}>
        <View style={[styles.icon, { backgroundColor: colors.accentSoft }]}>
          <Ionicons name="keypad" size={28} color={colors.accent} />
        </View>
        <Text style={[styles.title, { color: colors.text }]} accessibilityRole="header">
          {t("join.title")}
        </Text>
        <Text style={[styles.subtitle, { color: colors.textSecondary }]}>
          {t("join.subtitle")}
        </Text>

        <Animated.View style={[styles.codeWrap, shakeStyle]}>
          <TextInput
            value={code}
            onChangeText={(value) => {
              setCode(value.replace(/\s/g, "").toUpperCase());
              if (error) setError("");
            }}
            placeholder="ROOMCODE"
            placeholderTextColor={colors.textTertiary}
            selectionColor={colors.accent}
            autoCapitalize="characters"
            autoCorrect={false}
            autoFocus
            maxLength={16}
            returnKeyType="go"
            onSubmitEditing={handleJoin}
            onFocus={() => setFocused(true)}
            onBlur={() => setFocused(false)}
            accessibilityLabel={t("join.codeA11y")}
            style={[
              styles.codeInput,
              {
                color: colors.text,
                backgroundColor: colors.surface,
                borderColor: error ? colors.danger : focused ? colors.accent : colors.border,
              },
            ]}
          />
        </Animated.View>

        {error ? (
          <Animated.Text
            entering={FadeIn}
            accessibilityLiveRegion="polite"
            style={[styles.error, { color: colors.danger }]}
          >
            {error}
          </Animated.Text>
        ) : null}
      </View>

      <Button
        label={t("join.submit")}
        icon="arrow-forward"
        onPress={handleJoin}
        loading={joining}
        disabled={code.trim().length === 0}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: {
    paddingHorizontal: Spacing.lg,
    paddingBottom: Spacing.md,
  },
  toolbar: {
    flexDirection: "row",
    justifyContent: "flex-end",
    paddingTop: Spacing.sm,
  },
  body: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    gap: Spacing.sm,
  },
  icon: {
    width: 64,
    height: 64,
    borderRadius: Radius.lg,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: Spacing.xs,
  },
  title: {
    ...Type.display,
    textAlign: "center",
  },
  subtitle: {
    ...Type.body,
    textAlign: "center",
    maxWidth: 300,
  },
  codeWrap: {
    alignSelf: "stretch",
    marginTop: Spacing.lg,
  },
  codeInput: {
    height: 72,
    borderRadius: Radius.lg,
    borderWidth: 2,
    textAlign: "center",
    fontFamily: Fonts?.mono,
    fontSize: 28,
    fontWeight: "700",
    letterSpacing: 4,
  },
  error: {
    ...Type.caption,
    fontWeight: "700",
  },
});
