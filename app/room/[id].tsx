import { Ionicons } from "@expo/vector-icons";
import { Image } from "expo-image";
import * as ImagePicker from "expo-image-picker";
import { Redirect, useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  KeyboardAvoidingView,
  Modal,
  Pressable,
  Share,
  StyleSheet,
  Text,
  View,
} from "react-native";
import Animated, { FadeIn, FadeInUp, FadeOutUp } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { ChatInput } from "@/components/ui/ChatInput";
import { EmptyState } from "@/components/ui/EmptyState";
import { IconButton } from "@/components/ui/IconButton";
import { LiveDot } from "@/components/ui/LiveDot";
import { MessageBubble } from "@/components/ui/MessageBubble";
import { triggerHaptic } from "@/components/ui/PressableScale";
import { CategoryStyles, Radius, Spacing, Type, withAlpha } from "@/constants/theme";
import { useAuth } from "@/context/auth-context";
import { useChatData } from "@/context/chat-context";
import { useTheme } from "@/context/theme-context";
import { getRoomById, getRoomMessages, uploadImage, type Message, type Room } from "@/services/api";
import { getSocket } from "@/services/socket";

/** Messages from the same person within this window are visually grouped. */
const GROUP_WINDOW_MS = 5 * 60 * 1000;

function sameGroup(a: Message | undefined, b: Message | undefined) {
  if (!a || !b || a.userId !== b.userId) return false;
  return Math.abs(new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()) < GROUP_WINDOW_MS;
}

function dayLabel(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  const today = new Date();
  const yesterday = new Date();
  yesterday.setDate(today.getDate() - 1);
  if (date.toDateString() === today.toDateString()) return "Today";
  if (date.toDateString() === yesterday.toDateString()) return "Yesterday";
  return date.toLocaleDateString([], { weekday: "short", month: "short", day: "numeric" });
}

export default function ChatRoomScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { colors } = useTheme();
  const params = useLocalSearchParams<{ id: string }>();
  const roomId = String(params.id ?? "");
  const { user, token, loading: authLoading } = useAuth();
  const { findRoomById } = useChatData();

  const contextRoom = findRoomById(roomId);
  const [fetchedRoom, setFetchedRoom] = useState<Room | null>(null);
  const [roomMissing, setRoomMissing] = useState(false);
  const room = contextRoom ?? fetchedRoom;

  const [messages, setMessages] = useState<Message[]>([]);
  const [draft, setDraft] = useState("");
  const [loadingMessages, setLoadingMessages] = useState(true);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [onlineCount, setOnlineCount] = useState<number | null>(null);
  const [uploading, setUploading] = useState(false);
  const [viewerUri, setViewerUri] = useState<string | null>(null);
  const socketRef = useRef<ReturnType<typeof getSocket> | null>(null);
  /** Ids present when history loaded; anything else arrived live and animates in. */
  const initialIdsRef = useRef<Set<string>>(new Set());

  // Rooms joined by code may not be in the list; fetch them directly.
  useEffect(() => {
    if (contextRoom || !token || !roomId) return;
    let active = true;
    getRoomById(roomId)
      .then((data) => active && setFetchedRoom(data))
      .catch(() => active && setRoomMissing(true));
    return () => {
      active = false;
    };
  }, [contextRoom, roomId, token]);

  const hasRoom = !!room;

  useEffect(() => {
    if (!hasRoom || !token) return;

    let isMounted = true;
    // Reset UI for the new room before fetching its message history.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setLoadingMessages(true);
    setStatusMessage(null);
    setOnlineCount(null);

    getRoomMessages(roomId)
      .then((data) => {
        if (!isMounted) return;
        initialIdsRef.current = new Set(data.map((message) => message.id));
        setMessages(
          data.map((message) => ({ ...message, isCurrentUser: message.userId === user?.id })),
        );
      })
      .catch(() => {
        if (isMounted) setStatusMessage("Unable to load messages. Go back and try again.");
      })
      .finally(() => {
        if (isMounted) setLoadingMessages(false);
      });

    return () => {
      isMounted = false;
    };
  }, [hasRoom, roomId, token, user?.id]);

  useEffect(() => {
    if (!hasRoom || !token) return;

    const socket = getSocket(token);
    socketRef.current = socket;

    const handleNewMessage = (message: Message) => {
      if (message.roomId && message.roomId !== roomId) return;
      setMessages((current) => {
        if (current.some((item) => item.id === message.id)) return current;
        return [...current, { ...message, isCurrentUser: message.userId === user?.id }];
      });
      if (message.userId !== user?.id) triggerHaptic("light");
    };

    const handleRoomPresence = (payload: { roomId: string; onlineCount: number }) => {
      if (payload.roomId === roomId) setOnlineCount(payload.onlineCount);
    };

    socket.on("new-message", handleNewMessage);
    socket.on("room-presence", handleRoomPresence);
    socket.emit("join-room", { roomId });

    return () => {
      socket.off("new-message", handleNewMessage);
      socket.off("room-presence", handleRoomPresence);
      socket.emit("leave-room", { roomId });
    };
  }, [hasRoom, roomId, token, user?.id]);

  // Auto-dismiss status banners.
  useEffect(() => {
    if (!statusMessage) return;
    const handle = setTimeout(() => setStatusMessage(null), 4000);
    return () => clearTimeout(handle);
  }, [statusMessage]);

  const handleSend = () => {
    const trimmed = draft.trim();
    if (!trimmed) return;
    if (!socketRef.current?.connected) {
      setStatusMessage("You're offline. Reconnecting…");
      socketRef.current?.connect();
      return;
    }
    socketRef.current.emit("send-message", { roomId, type: "text", content: trimmed });
    setDraft("");
  };

  const handleAttach = async () => {
    if (!socketRef.current) {
      setStatusMessage("Unable to attach image. Please try again.");
      return;
    }

    if (typeof ImagePicker.requestMediaLibraryPermissionsAsync !== "function") {
      setStatusMessage("The image picker isn't available in this build.");
      return;
    }

    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) {
      setStatusMessage("Allow photo access in Settings to share images.");
      return;
    }

    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ["images"],
      quality: 0.7,
      allowsEditing: false,
    });
    if (result.canceled) return;

    const uri = result.assets?.[0]?.uri;
    if (!uri) {
      setStatusMessage("Unable to read the selected image.");
      return;
    }

    setUploading(true);
    try {
      const imageUrl = await uploadImage(uri);
      socketRef.current.emit("send-message", { roomId, type: "image", imageUrl });
      triggerHaptic("success");
    } catch {
      triggerHaptic("error");
      setStatusMessage("Image upload failed. Please try again.");
    } finally {
      setUploading(false);
    }
  };

  const handleBack = () => {
    if (router.canGoBack()) router.back();
    else router.replace("/rooms");
  };

  const handleShare = () => {
    if (!room) return;
    Share.share({
      message: `Join me in "${room.name}" on ChatFlow with code ${room.code}`,
    }).catch(() => {});
  };

  // Inverted list: newest first. Grouping is computed in chronological order.
  const listData = useMemo(() => {
    return messages
      .map((message, index) => {
        const previous = messages[index - 1];
        const next = messages[index + 1];
        const newDay =
          !previous ||
          new Date(previous.createdAt).toDateString() !== new Date(message.createdAt).toDateString();
        return {
          message,
          isFirstInGroup: newDay || !sameGroup(previous, message),
          isLastInGroup: !sameGroup(message, next),
          dayLabel: newDay ? dayLabel(message.createdAt) : null,
        };
      })
      .reverse();
  }, [messages]);

  const openViewer = useCallback((uri: string) => setViewerUri(uri), []);

  if (!authLoading && !user) {
    return <Redirect href="/login" />;
  }

  if (!room) {
    return (
      <View style={[styles.page, styles.centered, { backgroundColor: colors.background, paddingTop: insets.top }]}>
        {roomMissing ? (
          <EmptyState
            icon="compass-outline"
            title="Room not found"
            subtitle="It may have been removed, or the link is invalid."
            actionLabel="Back to rooms"
            onAction={() => router.replace("/rooms")}
          />
        ) : (
          <ActivityIndicator color={colors.accent} />
        )}
      </View>
    );
  }

  const category = CategoryStyles[room.category] ?? CategoryStyles.Random;
  const online = onlineCount ?? room.online;

  return (
    <KeyboardAvoidingView behavior="padding" style={[styles.page, { backgroundColor: colors.background }]}>
      {/* Header */}
      <View
        style={[
          styles.header,
          { paddingTop: insets.top + Spacing.xs, borderBottomColor: colors.border, backgroundColor: colors.background },
        ]}
      >
        <IconButton icon="chevron-back" variant="plain" accessibilityLabel="Back" onPress={handleBack} />
        <View style={[styles.roomTile, { backgroundColor: withAlpha(category.color, 0.14) }]}>
          <Ionicons name={category.icon} size={18} color={category.color} />
        </View>
        <View style={styles.headerText}>
          <View style={styles.headerTitleRow}>
            <Text style={[styles.headerTitle, { color: colors.text }]} numberOfLines={1}>
              {room.name}
            </Text>
            {room.privacy === "Private" ? (
              <Ionicons name="lock-closed" size={12} color={colors.textTertiary} />
            ) : null}
          </View>
          <View style={styles.presence}>
            {online > 0 ? <LiveDot color={colors.success} size={6} /> : null}
            <Text style={[styles.presenceText, { color: colors.textSecondary }]}>
              {online > 0 ? `${online} online` : "No one else here yet"}
            </Text>
          </View>
        </View>
        <IconButton icon="share-outline" variant="plain" accessibilityLabel="Share room code" onPress={handleShare} />
      </View>

      {/* Status banner */}
      {statusMessage ? (
        <Animated.View
          entering={FadeInUp}
          exiting={FadeOutUp}
          style={[styles.banner, { backgroundColor: colors.text, top: insets.top + 64 }]}
          accessibilityLiveRegion="polite"
        >
          <Ionicons name="information-circle" size={18} color={colors.background} />
          <Text style={[styles.bannerText, { color: colors.background }]}>{statusMessage}</Text>
        </Animated.View>
      ) : null}

      {/* Messages */}
      {loadingMessages ? (
        <View style={styles.centered}>
          <ActivityIndicator color={colors.accent} />
        </View>
      ) : messages.length === 0 ? (
        <View style={styles.centered}>
          <EmptyState
            icon="chatbubbles-outline"
            title="Say hello 👋"
            subtitle={`You're the first one here. Kick off the conversation in ${room.name}.`}
          />
        </View>
      ) : (
        <FlatList
          inverted
          data={listData}
          keyExtractor={(item) => item.message.id}
          renderItem={({ item }) => (
            <View>
              {item.dayLabel ? (
                <View style={styles.dayRow}>
                  <Text style={[styles.dayText, { color: colors.textTertiary, backgroundColor: colors.surfaceMuted }]}>
                    {item.dayLabel}
                  </Text>
                </View>
              ) : null}
              <MessageBubble
                message={item.message}
                isFirstInGroup={item.isFirstInGroup}
                isLastInGroup={item.isLastInGroup}
                animate={!initialIdsRef.current.has(item.message.id)}
                onImagePress={openViewer}
              />
            </View>
          )}
          contentContainerStyle={styles.messages}
          keyboardDismissMode="interactive"
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        />
      )}

      <ChatInput
        value={draft}
        onChangeText={setDraft}
        onSend={handleSend}
        onAttach={handleAttach}
        uploading={uploading}
      />

      {/* Full-screen image viewer */}
      <Modal
        visible={!!viewerUri}
        transparent
        animationType="fade"
        onRequestClose={() => setViewerUri(null)}
        statusBarTranslucent
      >
        <View style={styles.viewer}>
          {viewerUri ? (
            <Animated.View entering={FadeIn} style={styles.viewerImageWrap}>
              <Image source={{ uri: viewerUri }} style={styles.viewerImage} contentFit="contain" />
            </Animated.View>
          ) : null}
          <View style={[styles.viewerClose, { top: insets.top + Spacing.sm }]}>
            <Pressable
              onPress={() => setViewerUri(null)}
              accessibilityRole="button"
              accessibilityLabel="Close photo"
              hitSlop={12}
              style={styles.viewerCloseButton}
            >
              <Ionicons name="close" size={24} color="#FFFFFF" />
            </Pressable>
          </View>
        </View>
      </Modal>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  page: {
    flex: 1,
  },
  centered: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.xs,
    paddingHorizontal: Spacing.xs,
    paddingBottom: Spacing.xs,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  roomTile: {
    width: 40,
    height: 40,
    borderRadius: Radius.md,
    alignItems: "center",
    justifyContent: "center",
  },
  headerText: {
    flex: 1,
    gap: 2,
  },
  headerTitleRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  headerTitle: {
    ...Type.body,
    fontWeight: "700",
    flexShrink: 1,
  },
  presence: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  presenceText: {
    ...Type.caption,
    fontSize: 12,
  },
  banner: {
    position: "absolute",
    zIndex: 10,
    left: Spacing.md,
    right: Spacing.md,
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.xs,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    borderRadius: Radius.md,
  },
  bannerText: {
    ...Type.caption,
    fontWeight: "700",
    flex: 1,
  },
  messages: {
    paddingHorizontal: Spacing.sm,
    paddingVertical: Spacing.md,
  },
  dayRow: {
    alignItems: "center",
    marginVertical: Spacing.md,
  },
  dayText: {
    ...Type.caption,
    fontSize: 12,
    fontWeight: "700",
    paddingHorizontal: Spacing.sm,
    paddingVertical: 4,
    borderRadius: Radius.pill,
    overflow: "hidden",
  },
  viewer: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.94)",
  },
  viewerImageWrap: {
    flex: 1,
  },
  viewerImage: {
    flex: 1,
  },
  viewerClose: {
    position: "absolute",
    right: Spacing.md,
  },
  viewerCloseButton: {
    width: 44,
    height: 44,
    borderRadius: Radius.pill,
    backgroundColor: "rgba(255,255,255,0.16)",
    alignItems: "center",
    justifyContent: "center",
  },
});
