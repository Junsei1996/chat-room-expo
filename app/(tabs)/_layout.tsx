import { Ionicons } from "@expo/vector-icons";
import { Redirect, Tabs } from "expo-router";
import { Platform, StyleSheet, type ColorValue } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useTranslation } from "react-i18next";

import { LaunchAdDialog } from "@/components/ui/LaunchAdDialog";
import { triggerHaptic } from "@/components/ui/PressableScale";
import { useAuth } from "@/context/auth-context";
import { useTheme } from "@/context/theme-context";

type IconName = keyof typeof Ionicons.glyphMap;

function tabIcon(active: IconName, inactive: IconName) {
  // eslint-disable-next-line react/display-name
  return ({ color, focused }: { color: ColorValue; focused: boolean }) => (
    <Ionicons name={focused ? active : inactive} size={24} color={color} />
  );
}

export default function TabLayout() {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const { user, loading } = useAuth();
  const { t } = useTranslation();

  if (!loading && !user) {
    return <Redirect href="/login" />;
  }

  const userLanguages = [...(user?.nativeLanguages ?? []), ...(user?.learningLanguages ?? [])];

  return (
    <>
      <Tabs
        screenListeners={{
          tabPress: () => triggerHaptic("selection"),
        }}
        screenOptions={{
          headerShown: false,
          tabBarActiveTintColor: colors.accent,
          tabBarInactiveTintColor: colors.tabIconDefault,
          tabBarLabelStyle: styles.label,
          tabBarStyle: {
            backgroundColor: colors.surface,
            borderTopColor: colors.border,
            borderTopWidth: StyleSheet.hairlineWidth,
            height: 60 + insets.bottom,
            paddingTop: 6,
            paddingBottom: Platform.OS === "android" ? 8 + insets.bottom : insets.bottom,
            elevation: 0,
          },
          sceneStyle: { backgroundColor: colors.background },
          animation: "shift",
        }}
      >
        <Tabs.Screen
          name="rooms"
          options={{
            title: t("tabs.rooms"),
            tabBarIcon: tabIcon("chatbubbles", "chatbubbles-outline"),
          }}
        />
        <Tabs.Screen
          name="create"
          options={{
            title: t("tabs.create"),
            tabBarIcon: tabIcon("add-circle", "add-circle-outline"),
          }}
        />
        <Tabs.Screen
          name="profile"
          options={{
            title: t("tabs.profile"),
            tabBarIcon: tabIcon("person-circle", "person-circle-outline"),
          }}
        />
      </Tabs>
      <LaunchAdDialog userLanguages={userLanguages} />
    </>
  );
}

const styles = StyleSheet.create({
  label: {
    fontSize: 11,
    fontWeight: "700",
  },
});
