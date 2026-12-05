import { Ionicons } from "@expo/vector-icons";
import * as WebBrowser from "expo-web-browser";
import { StyleSheet, Text, View } from "react-native";
import Animated, { FadeInDown } from "react-native-reanimated";

import { Button } from "@/components/ui/Button";
import { Header } from "@/components/ui/Header";
import { Screen } from "@/components/ui/Screen";
import { Radius, Spacing, Type, withAlpha } from "@/constants/theme";
import { useTheme } from "@/context/theme-context";

type InfoItem = {
  icon: keyof typeof Ionicons.glyphMap;
  color: string;
  title: string;
  body: string;
};

type InfoScreenProps = {
  title: string;
  subtitle: string;
  items: InfoItem[];
  linkLabel: string;
  url: string;
};

/** Shared layout for the Privacy and Help pages. */
export function InfoScreen({ title, subtitle, items, linkLabel, url }: InfoScreenProps) {
  const { colors } = useTheme();

  return (
    <Screen>
      <Header title={title} subtitle={subtitle} fallbackHref="/profile" />

      <View style={styles.list}>
        {items.map((item, index) => (
          <Animated.View
            key={item.title}
            entering={FadeInDown.delay(index * 60).duration(350)}
            style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}
          >
            <View style={[styles.icon, { backgroundColor: withAlpha(item.color, 0.14) }]}>
              <Ionicons name={item.icon} size={20} color={item.color} />
            </View>
            <View style={styles.text}>
              <Text style={[styles.title, { color: colors.text }]}>{item.title}</Text>
              <Text style={[styles.body, { color: colors.textSecondary }]}>{item.body}</Text>
            </View>
          </Animated.View>
        ))}
      </View>

      <Button
        label={linkLabel}
        icon="open-outline"
        variant="secondary"
        onPress={() => WebBrowser.openBrowserAsync(url)}
        style={styles.button}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  list: {
    gap: Spacing.sm,
  },
  card: {
    flexDirection: "row",
    gap: Spacing.md,
    padding: Spacing.md,
    borderRadius: Radius.lg,
    borderWidth: 1,
  },
  icon: {
    width: 40,
    height: 40,
    borderRadius: Radius.md,
    alignItems: "center",
    justifyContent: "center",
  },
  text: {
    flex: 1,
    gap: 4,
  },
  title: {
    ...Type.body,
    fontWeight: "700",
  },
  body: {
    ...Type.caption,
    fontSize: 14,
    lineHeight: 20,
  },
  button: {
    marginTop: Spacing.lg,
  },
});
