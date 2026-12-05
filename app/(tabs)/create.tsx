import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { useState } from "react";
import { Share, StyleSheet, Text, View } from "react-native";
import Animated, { FadeIn, FadeInDown, ZoomIn } from "react-native-reanimated";

import { Button } from "@/components/ui/Button";
import { PressableScale, triggerHaptic } from "@/components/ui/PressableScale";
import { RoomCard } from "@/components/ui/RoomCard";
import { Screen } from "@/components/ui/Screen";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { TextField } from "@/components/ui/TextField";
import { CategoryStyles, Fonts, Radius, Spacing, Type, withAlpha } from "@/constants/theme";
import { useChatData } from "@/context/chat-context";
import { useTheme } from "@/context/theme-context";
import { categories, type RoomCategory, type RoomPrivacy } from "@/data/mock-chat";
import type { Room } from "@/services/api";

const NAME_LIMIT = 40;
const DESCRIPTION_LIMIT = 160;

export default function CreateRoomScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const { addRoom } = useChatData();
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [category, setCategory] = useState<RoomCategory>("Tech");
  const [privacy, setPrivacy] = useState<RoomPrivacy>("Public");
  const [error, setError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [created, setCreated] = useState<Room | null>(null);

  const canSubmit = name.trim().length > 0 && description.trim().length > 0;

  const handleSubmit = async () => {
    if (!canSubmit) {
      setError("Give your room a name and a short description.");
      triggerHaptic("error");
      return;
    }
    setError("");
    setIsSubmitting(true);
    try {
      const room = await addRoom({
        name: name.trim(),
        description: description.trim(),
        category,
        privacy,
      });
      triggerHaptic("success");
      setCreated(room);
      setName("");
      setDescription("");
    } catch (err) {
      console.warn(err);
      triggerHaptic("error");
      setError("Unable to create room. Please try again.");
    } finally {
      setIsSubmitting(false);
    }
  };

  if (created) {
    return (
      <Screen contentStyle={styles.successContent}>
        <Animated.View
          entering={ZoomIn.springify().damping(12)}
          style={[styles.successHalo, { backgroundColor: colors.successSoft }]}
        >
          <View style={[styles.successIcon, { backgroundColor: colors.success }]}>
            <Ionicons name="checkmark" size={40} color="#FFFFFF" />
          </View>
        </Animated.View>
        <Animated.View entering={FadeInDown.delay(150)} style={styles.successText}>
          <Text style={[styles.title, { color: colors.text, textAlign: "center" }]}>
            {created.name} is live
          </Text>
          <Text style={[styles.subtitle, { color: colors.textSecondary, textAlign: "center" }]}>
            Share this code so friends can join you.
          </Text>
        </Animated.View>

        <Animated.View entering={FadeInDown.delay(250)} style={styles.codeWrap}>
          <PressableScale
            onPress={() =>
              Share.share({ message: `Join me in "${created.name}" on ChatFlow with code ${created.code}` })
            }
            accessibilityLabel={`Room code ${created.code}. Tap to share.`}
            style={[styles.codeCard, { backgroundColor: colors.surface, borderColor: colors.accent }]}
          >
            <Text style={[styles.codeLabel, { color: colors.textTertiary }]}>ROOM CODE</Text>
            <Text style={[styles.code, { color: colors.text }]}>{created.code}</Text>
            <View style={styles.shareHint}>
              <Ionicons name="share-outline" size={14} color={colors.accent} />
              <Text style={[styles.shareText, { color: colors.accent }]}>Tap to share</Text>
            </View>
          </PressableScale>
        </Animated.View>

        <Animated.View entering={FadeInDown.delay(350)} style={styles.successActions}>
          <Button
            label="Open room"
            icon="arrow-forward"
            onPress={() => {
              const id = created.id;
              setCreated(null);
              router.push(`/room/${id}`);
            }}
          />
          <Button label="Create another" variant="ghost" onPress={() => setCreated(null)} />
        </Animated.View>
      </Screen>
    );
  }

  const previewRoom: Room = {
    id: "preview",
    name: name.trim() || "Your room name",
    description,
    category,
    privacy,
    members: 1,
    online: 1,
    lastMessage: description.trim() || "Your description shows up here.",
    lastActive: "Just now",
    code: "",
  };

  return (
    <Screen keyboard>
      <Animated.View entering={FadeIn} style={styles.header}>
        <Text style={[styles.title, { color: colors.text }]} accessibilityRole="header">
          New room
        </Text>
        <Text style={[styles.subtitle, { color: colors.textSecondary }]}>
          Set up a space for your people. You can share its code once it&apos;s live.
        </Text>
      </Animated.View>

      <View style={styles.section}>
        <Text style={[styles.sectionLabel, { color: colors.textTertiary }]}>PREVIEW</Text>
        <View pointerEvents="none">
          <RoomCard room={previewRoom} onPress={() => {}} />
        </View>
      </View>

      <View style={styles.form}>
        <TextField
          label="Name"
          icon="text-outline"
          placeholder="Design feedback"
          value={name}
          onChangeText={(value) => setName(value.slice(0, NAME_LIMIT))}
          hint={`${name.length}/${NAME_LIMIT}`}
          returnKeyType="next"
        />
        <TextField
          label="Description"
          placeholder="What's this room about?"
          value={description}
          onChangeText={(value) => setDescription(value.slice(0, DESCRIPTION_LIMIT))}
          hint={`${description.length}/${DESCRIPTION_LIMIT}`}
          multiline
        />

        <View style={styles.section}>
          <Text style={[styles.sectionLabel, { color: colors.textTertiary }]}>CATEGORY</Text>
          <View style={styles.categoryGrid}>
            {categories.map((item) => {
              const meta = CategoryStyles[item];
              const selected = item === category;
              return (
                <PressableScale
                  key={item}
                  onPress={() => setCategory(item)}
                  haptic="selection"
                  accessibilityRole="radio"
                  accessibilityState={{ selected }}
                  accessibilityLabel={item}
                  style={[
                    styles.categoryTile,
                    {
                      backgroundColor: selected ? withAlpha(meta.color, 0.14) : colors.surface,
                      borderColor: selected ? meta.color : colors.border,
                    },
                  ]}
                >
                  <Ionicons name={meta.icon} size={22} color={meta.color} />
                  <Text style={[styles.categoryLabel, { color: colors.text }]}>{item}</Text>
                </PressableScale>
              );
            })}
          </View>
        </View>

        <View style={styles.section}>
          <Text style={[styles.sectionLabel, { color: colors.textTertiary }]}>WHO CAN JOIN</Text>
          <SegmentedControl<RoomPrivacy>
            value={privacy}
            onChange={setPrivacy}
            options={[
              { value: "Public", label: "Public", icon: "globe-outline" },
              { value: "Private", label: "Private", icon: "lock-closed-outline" },
            ]}
          />
          <Text style={[styles.helper, { color: colors.textTertiary }]}>
            {privacy === "Public"
              ? "Open to anyone who finds it in Rooms."
              : "Marked private with a lock. Share the code to invite people."}
          </Text>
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
          label="Create room"
          icon="sparkles"
          onPress={handleSubmit}
          loading={isSubmitting}
          disabled={!canSubmit}
        />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: {
    gap: Spacing.xs,
    marginBottom: Spacing.lg,
  },
  title: {
    ...Type.display,
  },
  subtitle: {
    ...Type.body,
  },
  form: {
    gap: Spacing.lg,
    marginTop: Spacing.lg,
  },
  section: {
    gap: Spacing.xs,
  },
  sectionLabel: {
    ...Type.caption,
    fontWeight: "700",
    letterSpacing: 0.6,
  },
  categoryGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: Spacing.xs,
  },
  categoryTile: {
    flexGrow: 1,
    flexBasis: "30%",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingVertical: Spacing.md,
    borderRadius: Radius.md,
    borderWidth: 1.5,
  },
  categoryLabel: {
    ...Type.caption,
    fontWeight: "700",
  },
  helper: {
    ...Type.caption,
  },
  errorBox: {
    padding: Spacing.sm,
    borderRadius: Radius.sm,
  },
  errorText: {
    ...Type.caption,
    fontWeight: "700",
  },
  successContent: {
    alignItems: "center",
    justifyContent: "center",
    gap: Spacing.lg,
  },
  successHalo: {
    width: 128,
    height: 128,
    borderRadius: Radius.pill,
    alignItems: "center",
    justifyContent: "center",
  },
  successIcon: {
    width: 80,
    height: 80,
    borderRadius: Radius.pill,
    alignItems: "center",
    justifyContent: "center",
  },
  successText: {
    gap: Spacing.xs,
    alignItems: "center",
  },
  codeWrap: {
    alignSelf: "stretch",
  },
  codeCard: {
    alignItems: "center",
    gap: Spacing.xs,
    padding: Spacing.lg,
    borderRadius: Radius.lg,
    borderWidth: 1.5,
    borderStyle: "dashed",
  },
  codeLabel: {
    ...Type.caption,
    fontWeight: "700",
    letterSpacing: 1.2,
  },
  code: {
    fontFamily: Fonts?.mono,
    fontSize: 32,
    fontWeight: "700",
    letterSpacing: 4,
  },
  shareHint: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  shareText: {
    ...Type.caption,
    fontWeight: "700",
  },
  successActions: {
    alignSelf: "stretch",
    gap: Spacing.sm,
  },
});
