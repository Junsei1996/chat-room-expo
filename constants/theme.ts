/**
 * ChatFlow design tokens.
 *
 * Palette: warm paper / deep ink neutrals with a single "ember" accent.
 * Spacing follows an 8pt grid (with 4pt half-steps).
 */

import { Platform } from "react-native";

import type { RoomCategory } from "@/data/mock-chat";

export type ColorScheme = "light" | "dark";

const palette = {
  ember: "#FF5A36",
  emberDeep: "#E5431F",
  mint: "#1FB88A",
  danger: "#E5484D",
  amber: "#F5A524",
};

export const Colors = {
  light: {
    // Legacy keys (used by hooks/use-theme-color and React Navigation).
    text: "#14151A",
    background: "#F6F4EF",
    tint: palette.ember,
    icon: "#6B6F7B",
    tabIconDefault: "#9A9EA8",
    tabIconSelected: palette.ember,

    surface: "#FFFFFF",
    surfaceMuted: "#EFECE5",
    surfaceRaised: "#FFFFFF",
    border: "rgba(20,21,26,0.08)",
    borderStrong: "rgba(20,21,26,0.16)",
    textSecondary: "rgba(20,21,26,0.64)",
    textTertiary: "rgba(20,21,26,0.44)",
    accent: palette.ember,
    accentPressed: palette.emberDeep,
    accentSoft: "rgba(255,90,54,0.10)",
    onAccent: "#FFFFFF",
    success: palette.mint,
    successSoft: "rgba(31,184,138,0.12)",
    danger: palette.danger,
    dangerSoft: "rgba(229,72,77,0.10)",
    bubbleOther: "#FFFFFF",
    bubbleOtherText: "#14151A",
    shadow: "#5A4632",
    overlay: "rgba(20,21,26,0.4)",
  },
  dark: {
    text: "#F3F1EC",
    background: "#0E0F13",
    tint: palette.ember,
    icon: "#8C909B",
    tabIconDefault: "#6E727D",
    tabIconSelected: palette.ember,

    surface: "#17191F",
    surfaceMuted: "#1F222A",
    surfaceRaised: "#22252E",
    border: "rgba(243,241,236,0.08)",
    borderStrong: "rgba(243,241,236,0.16)",
    textSecondary: "rgba(243,241,236,0.66)",
    textTertiary: "rgba(243,241,236,0.42)",
    accent: palette.ember,
    accentPressed: palette.emberDeep,
    accentSoft: "rgba(255,90,54,0.16)",
    onAccent: "#FFFFFF",
    success: "#3DD6A3",
    successSoft: "rgba(61,214,163,0.14)",
    danger: "#FF6B6F",
    dangerSoft: "rgba(255,107,111,0.14)",
    bubbleOther: "#1F222A",
    bubbleOtherText: "#F3F1EC",
    shadow: "#000000",
    overlay: "rgba(0,0,0,0.55)",
  },
};

export type ThemeColors = (typeof Colors)["light"];

export const Spacing = {
  xxs: 4,
  xs: 8,
  sm: 12,
  md: 16,
  lg: 24,
  xl: 32,
  xxl: 48,
} as const;

export const Radius = {
  sm: 10,
  md: 14,
  lg: 20,
  xl: 28,
  pill: 999,
} as const;

/** Four sizes, two weights. */
export const Type = {
  display: { fontSize: 32, lineHeight: 38, fontWeight: "700" as const, letterSpacing: -0.8 },
  title: { fontSize: 20, lineHeight: 26, fontWeight: "700" as const, letterSpacing: -0.3 },
  body: { fontSize: 16, lineHeight: 22, fontWeight: "400" as const },
  caption: { fontSize: 13, lineHeight: 18, fontWeight: "400" as const },
};

export const CategoryStyles: Record<
  RoomCategory,
  { color: string; icon: "code-slash" | "game-controller" | "book" | "sparkles" | "rocket" }
> = {
  Tech: { color: "#3B82F6", icon: "code-slash" },
  Gaming: { color: "#8B5CF6", icon: "game-controller" },
  Study: { color: "#10B981", icon: "book" },
  Random: { color: "#F59E0B", icon: "sparkles" },
  Startups: { color: "#FF5A36", icon: "rocket" },
};

const avatarPalette = ["#FF5A36", "#3B82F6", "#8B5CF6", "#10B981", "#F59E0B", "#EC4899", "#06B6D4"];

/** Deterministic color for a person or room based on a seed string. */
export function colorForSeed(seed: string) {
  let hash = 0;
  for (let i = 0; i < seed.length; i++) {
    hash = (hash * 31 + seed.charCodeAt(i)) | 0;
  }
  return avatarPalette[Math.abs(hash) % avatarPalette.length];
}

export function withAlpha(hex: string, alpha: number) {
  const value = Math.round(alpha * 255)
    .toString(16)
    .padStart(2, "0");
  return `${hex}${value}`;
}

export function shadow(colors: ThemeColors, level: 1 | 2 = 1) {
  return Platform.select({
    ios: {
      shadowColor: colors.shadow,
      shadowOpacity: level === 1 ? 0.06 : 0.12,
      shadowRadius: level === 1 ? 12 : 24,
      shadowOffset: { width: 0, height: level === 1 ? 4 : 12 },
    },
    android: { elevation: level === 1 ? 1 : 4 },
    default: {},
  });
}

export const Fonts = Platform.select({
  ios: { sans: "system-ui", serif: "ui-serif", rounded: "ui-rounded", mono: "ui-monospace" },
  default: { sans: "normal", serif: "serif", rounded: "normal", mono: "monospace" },
  web: {
    sans: "system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif",
    serif: "Georgia, 'Times New Roman', serif",
    rounded: "'SF Pro Rounded', 'Hiragino Maru Gothic ProN', Meiryo, 'MS PGothic', sans-serif",
    mono: "SFMono-Regular, Menlo, Monaco, Consolas, 'Liberation Mono', 'Courier New', monospace",
  },
});
