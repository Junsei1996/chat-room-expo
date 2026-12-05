import { useTheme } from "@/context/theme-context";

/** The app's resolved color scheme (respects the user's theme preference). */
export function useColorScheme(): "light" | "dark" {
  return useTheme().scheme;
}
