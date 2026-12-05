import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from "expo-router";
import { StatusBar } from "expo-status-bar";
import * as SystemUI from "expo-system-ui";
import { useEffect, useMemo, useState } from "react";

import { AuthProvider } from "@/context/auth-context";
import { MetaGate } from "@/components/ui/MetaGate";
import { ChatDataProvider } from "@/context/chat-context";
import { MetaProvider } from "@/context/meta-context";
import { ThemePreferenceProvider, useTheme } from "@/context/theme-context";
import { loadLanguagePreference } from "@/i18n";

function ThemedNavigation() {
  const { scheme, colors } = useTheme();

  const navigationTheme = useMemo(() => {
    const base = scheme === "dark" ? DarkTheme : DefaultTheme;
    return {
      ...base,
      colors: {
        ...base.colors,
        primary: colors.accent,
        background: colors.background,
        card: colors.surface,
        text: colors.text,
        border: colors.border,
      },
    };
  }, [scheme, colors]);

  useEffect(() => {
    // Keeps the root view (visible during transitions / keyboard) on-theme.
    SystemUI.setBackgroundColorAsync(colors.background).catch(() => {});
  }, [colors.background]);

  return (
    <ThemeProvider value={navigationTheme}>
      <MetaProvider>
        {/* Maintenance and forced-update screens replace the whole app when the server asks. */}
        <MetaGate>
          <AuthProvider>
            <ChatDataProvider>
              <Stack
                screenOptions={{
                  headerShown: false,
                  contentStyle: { backgroundColor: colors.background },
                  animation: "slide_from_right",
                }}
              >
                <Stack.Screen name="index" options={{ animation: "fade" }} />
                <Stack.Screen name="(auth)" options={{ animation: "fade" }} />
                <Stack.Screen name="(tabs)" options={{ animation: "fade" }} />
                <Stack.Screen
                  name="join"
                  options={{ presentation: "modal", animation: "slide_from_bottom" }}
                />
              </Stack>
            </ChatDataProvider>
          </AuthProvider>
        </MetaGate>
      </MetaProvider>
      <StatusBar style={scheme === "dark" ? "light" : "dark"} />
    </ThemeProvider>
  );
}

export default function RootLayout() {
  // Apply the saved interface language before any screen renders, so text doesn't flash.
  const [languageReady, setLanguageReady] = useState(false);
  useEffect(() => {
    loadLanguagePreference().finally(() => setLanguageReady(true));
  }, []);

  if (!languageReady) return null;

  return (
    <ThemePreferenceProvider>
      <ThemedNavigation />
    </ThemePreferenceProvider>
  );
}
