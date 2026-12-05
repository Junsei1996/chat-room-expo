import { Ionicons } from "@expo/vector-icons";
import { useEffect, useState } from "react";
import { ActivityIndicator, Keyboard, Platform, StyleSheet, TextInput, View } from "react-native";
import Animated, { useAnimatedStyle, withSpring } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { IconButton } from "@/components/ui/IconButton";
import { PressableScale } from "@/components/ui/PressableScale";
import { Radius, Spacing, Type } from "@/constants/theme";
import { useTheme } from "@/context/theme-context";

type ChatInputProps = {
  value: string;
  onChangeText: (value: string) => void;
  onSend: () => void;
  onAttach?: () => void;
  uploading?: boolean;
  disabled?: boolean;
};

export function ChatInput({
  value,
  onChangeText,
  onSend,
  onAttach,
  uploading = false,
  disabled = false,
}: ChatInputProps) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const canSend = value.trim().length > 0 && !disabled;
  const [keyboardOpen, setKeyboardOpen] = useState(false);

  useEffect(() => {
    const showEvent = Platform.OS === "ios" ? "keyboardWillShow" : "keyboardDidShow";
    const hideEvent = Platform.OS === "ios" ? "keyboardWillHide" : "keyboardDidHide";
    const show = Keyboard.addListener(showEvent, () => setKeyboardOpen(true));
    const hide = Keyboard.addListener(hideEvent, () => setKeyboardOpen(false));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);

  const sendStyle = useAnimatedStyle(() => ({
    transform: [
      { scale: withSpring(canSend ? 1 : 0.85, { damping: 14, stiffness: 260 }) },
      { rotate: withSpring(canSend ? "0deg" : "-30deg", { damping: 14 }) },
    ],
  }));

  return (
    <View
      style={[
        styles.container,
        {
          paddingBottom: (keyboardOpen ? Spacing.xs : Math.max(insets.bottom, Spacing.xs)) + Spacing.xs,
          backgroundColor: colors.background,
          borderTopColor: colors.border,
        },
      ]}
    >
      {onAttach ? (
        uploading ? (
          <View style={[styles.uploading, { backgroundColor: colors.surface }]}>
            <ActivityIndicator size="small" color={colors.accent} />
          </View>
        ) : (
          <IconButton
            icon="image-outline"
            accessibilityLabel="Attach a photo"
            onPress={onAttach}
            disabled={disabled}
          />
        )
      ) : null}

      <View style={[styles.field, { backgroundColor: colors.surface, borderColor: colors.border }]}>
        <TextInput
          placeholder="Message"
          placeholderTextColor={colors.textTertiary}
          selectionColor={colors.accent}
          style={[styles.input, { color: colors.text }]}
          value={value}
          onChangeText={onChangeText}
          multiline
          maxLength={2000}
          editable={!disabled}
          accessibilityLabel="Message"
        />
      </View>

      <Animated.View style={sendStyle}>
        <PressableScale
          onPress={onSend}
          disabled={!canSend}
          haptic="medium"
          scaleTo={0.88}
          accessibilityLabel="Send message"
          style={[styles.send, { backgroundColor: colors.accent }]}
        >
          <Ionicons name="arrow-up" size={22} color={colors.onAccent} />
        </PressableScale>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: "row",
    alignItems: "flex-end",
    gap: Spacing.xs,
    paddingHorizontal: Spacing.sm,
    paddingTop: Spacing.xs,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  uploading: {
    width: 44,
    height: 44,
    borderRadius: Radius.pill,
    alignItems: "center",
    justifyContent: "center",
  },
  field: {
    flex: 1,
    minHeight: 44,
    maxHeight: 132,
    borderRadius: 22,
    borderWidth: 1,
    paddingHorizontal: Spacing.md,
    justifyContent: "center",
  },
  input: {
    ...Type.body,
    paddingTop: 11,
    paddingBottom: 11,
  },
  send: {
    width: 44,
    height: 44,
    borderRadius: Radius.pill,
    alignItems: "center",
    justifyContent: "center",
  },
});
