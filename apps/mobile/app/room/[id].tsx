import { Ionicons } from "@expo/vector-icons";
import { Image } from "expo-image";
import * as ImagePicker from "expo-image-picker";
import { Redirect, useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  ActivityIndicator,
  Alert,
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
import { LanguageBadge } from "@/components/ui/LanguageBadge";
import { LiveDot } from "@/components/ui/LiveDot";
import { MessageActionSheet } from "@/components/ui/MessageActionSheet";
import { MessageBubble } from "@/components/ui/MessageBubble";
import { triggerHaptic } from "@/components/ui/PressableScale";
import { Radius, Spacing, Type } from "@/constants/theme";
import { useAuth } from "@/context/auth-context";
import { useChatData } from "@/context/chat-context";
import { useAppMeta } from "@/context/meta-context";
import { useTheme } from "@/context/theme-context";
import {
  apiErrorMessage,
  formatDate,
  formatDateTime,
  levelText,
  pairText,
} from "@/i18n/helpers";
import {
  blockUser,
  flagMessage,
  getBlockedUsers,
  getRoomById,
  getRoomMessages,
  getStanding,
  requestReview,
  uploadImage,
  type FlagReason,
  type Message,
  type ReplyPreview,
  type Room,
  type Standing,
} from "@/services/api";
import { getSocket, type SendMessageResult } from "@/services/socket";
import type { TFunction } from "i18next";

/** How long to wait for the server to confirm a message before marking it failed. */
const SEND_TIMEOUT_MS = 10_000;

/** How long a message stays highlighted after jumping to it from a reply. */
const HIGHLIGHT_MS = 1600;

type ListItem = {
  message: Message;
  isFirstInGroup: boolean;
  isLastInGroup: boolean;
  dayLabel: string | null;
};

function newClientId() {
  return `c-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

/** Replaces a message matched by id or clientId (the optimistic copy), or appends it. */
function upsertMessage(list: Message[], message: Message) {
  const index = list.findIndex(
    (item) => item.id === message.id || (!!message.clientId && item.clientId === message.clientId),
  );
  if (index === -1) return [...list, message];
  const next = list.slice();
  next[index] = message;
  return next;
}

function isMutedNow(standing: Standing | null) {
  return (
    standing?.status === "MUTED" && (!standing.until || new Date(standing.until).getTime() > Date.now())
  );
}

/** Messages from the same person within this window are visually grouped. */
const GROUP_WINDOW_MS = 5 * 60 * 1000;

function sameGroup(a: Message | undefined, b: Message | undefined) {
  if (!a || !b || a.userId !== b.userId) return false;
  return Math.abs(new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()) < GROUP_WINDOW_MS;
}

function dayLabel(t: TFunction, value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  const today = new Date();
  const yesterday = new Date();
  yesterday.setDate(today.getDate() - 1);
  if (date.toDateString() === today.toDateString()) return t("chat.today");
  if (date.toDateString() === yesterday.toDateString()) return t("chat.yesterday");
  return formatDate(date, { weekday: "short", month: "short", day: "numeric" });
}

export default function ChatRoomScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { colors } = useTheme();
  const params = useLocalSearchParams<{ id: string }>();
  const roomId = String(params.id ?? "");
  const { user, token, loading: authLoading, signOutWithNotice } = useAuth();
  const { t } = useTranslation();
  const { meta } = useAppMeta();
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
  const [standing, setStanding] = useState<Standing | null>(null);
  const [replyingTo, setReplyingTo] = useState<Message | null>(null);
  const [sheetMessage, setSheetMessage] = useState<Message | null>(null);
  const [highlightedId, setHighlightedId] = useState<string | null>(null);
  const socketRef = useRef<ReturnType<typeof getSocket> | null>(null);
  const listRef = useRef<FlatList<ListItem>>(null);
  /** People the user blocked; their live messages are dropped. */
  const blockedIdsRef = useRef<Set<string>>(new Set());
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
        if (isMounted) setStatusMessage(t("chat.loadError"));
      })
      .finally(() => {
        if (isMounted) setLoadingMessages(false);
      });

    return () => {
      isMounted = false;
    };
  }, [hasRoom, roomId, token, user?.id, t]);

  // Whether the account is muted, so the input can say so up front.
  useEffect(() => {
    if (!token) return;
    let active = true;
    getStanding()
      .then((data) => active && setStanding(data))
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [token]);

  useEffect(() => {
    if (!token) return;
    getBlockedUsers()
      .then((blocked) => {
        blockedIdsRef.current = new Set(blocked.map((person) => person.id));
      })
      .catch(() => {});
  }, [token]);

  useEffect(() => {
    if (!hasRoom || !token) return;

    const socket = getSocket(token);
    socketRef.current = socket;

    const handleNewMessage = (message: Message) => {
      if (message.roomId && message.roomId !== roomId) return;
      if (blockedIdsRef.current.has(message.userId)) return;
      // Our own messages replace their optimistic copy (matched by clientId).
      setMessages((current) =>
        upsertMessage(current, { ...message, isCurrentUser: message.userId === user?.id }),
      );
      if (message.userId !== user?.id) triggerHaptic("light");
    };

    const handleAccountStatus = (next: Standing) => {
      setStanding(next);
      if (next.status === "SUSPENDED" || next.status === "BANNED") {
        signOutWithNotice(next.status === "BANNED" ? "ACCOUNT_BANNED" : "ACCOUNT_SUSPENDED");
      }
    };

    // Reported messages disappear for everyone except their sender, who sees them marked hidden.
    const handleMessageHidden = (payload: { roomId: string; messageId: string }) => {
      if (payload.roomId !== roomId) return;
      setMessages((current) =>
        current.flatMap((item) => {
          if (item.id === payload.messageId) {
            return item.isCurrentUser ? [{ ...item, status: "hidden" as const }] : [];
          }
          if (item.replyTo?.id === payload.messageId) {
            return [{ ...item, replyTo: { id: payload.messageId, unavailable: true as const } }];
          }
          return [item];
        }),
      );
      setReplyingTo((current) => (current?.id === payload.messageId ? null : current));
    };

    const handleRoomPresence = (payload: { roomId: string; onlineCount: number }) => {
      if (payload.roomId === roomId) setOnlineCount(payload.onlineCount);
    };

    socket.on("new-message", handleNewMessage);
    socket.on("room-presence", handleRoomPresence);
    socket.on("account-status", handleAccountStatus);
    socket.on("message-hidden", handleMessageHidden);
    socket.emit("join-room", { roomId });

    return () => {
      socket.off("new-message", handleNewMessage);
      socket.off("room-presence", handleRoomPresence);
      socket.off("account-status", handleAccountStatus);
      socket.off("message-hidden", handleMessageHidden);
      socket.emit("leave-room", { roomId });
    };
  }, [hasRoom, roomId, token, user?.id, signOutWithNotice]);

  // Auto-dismiss status banners.
  useEffect(() => {
    if (!statusMessage) return;
    const handle = setTimeout(() => setStatusMessage(null), 4000);
    return () => clearTimeout(handle);
  }, [statusMessage]);

  const markFailed = (clientId: string) =>
    setMessages((current) =>
      current.map((item) => (item.clientId === clientId && item.status === "sending" ? { ...item, status: "failed" } : item)),
    );

  /** Explains a blocked message and offers a review. */
  const showBlocked = (message: Message, current: Standing | null = standing) => {
    const category = message.moderation?.category ?? "OTHER";
    const reviewStatus = message.moderation?.reviewStatus ?? "NONE";
    const noStrike = category === "NEW_ACCOUNT_LINK" || category === "NEW_ACCOUNT_IMAGE";
    const lines = [
      t(`moderation.reasons.${category}`, { defaultValue: t("moderation.reasons.OTHER") }),
      noStrike
        ? t("moderation.noStrike")
        : current
          ? t("moderation.strike", { count: current.activeStrikes, limit: current.strikeLimit })
          : null,
      reviewStatus === "PENDING"
        ? t("moderation.reviewPending")
        : reviewStatus === "APPROVED"
          ? t("moderation.reviewApproved")
          : reviewStatus === "REJECTED"
            ? t("moderation.reviewRejected")
            : null,
    ].filter(Boolean);

    Alert.alert(t("moderation.blockedTitle"), lines.join("\n\n"), [
      ...(reviewStatus === "NONE" && !noStrike
        ? [{ text: t("moderation.requestReview"), onPress: () => handleRequestReview(message) }]
        : []),
      { text: t("common.ok"), style: "cancel" as const },
    ]);
  };

  const handleRequestReview = async (message: Message) => {
    try {
      const { reviewStatus } = await requestReview(message.id);
      setMessages((current) =>
        current.map((item) =>
          item.id === message.id && item.moderation
            ? { ...item, moderation: { ...item.moderation, reviewStatus } }
            : item,
        ),
      );
      triggerHaptic("success");
      setStatusMessage(t("moderation.reviewRequested"));
    } catch (err) {
      triggerHaptic("error");
      setStatusMessage(apiErrorMessage(t, err, "moderation.reviewError"));
    }
  };

  const handleSendResult = (clientId: string, result: SendMessageResult) => {
    if (result.status === "sent") {
      setMessages((current) => upsertMessage(current, { ...result.message, isCurrentUser: true }));
      return;
    }

    if (result.status === "blocked") {
      const blocked = { ...result.message, isCurrentUser: true };
      setMessages((current) => upsertMessage(current, blocked));
      setStanding(result.standing);
      triggerHaptic("error");
      showBlocked(blocked, result.standing);
      return;
    }

    markFailed(clientId);
    triggerHaptic("error");
    if (result.code === "ACCOUNT_MUTED") {
      setStanding((current) =>
        current ? { ...current, status: "MUTED", until: result.until ?? null } : current,
      );
    }
    setStatusMessage(t(`errors.${result.code}`, { defaultValue: t("common.genericError") }));
  };

  /** Shows the message right away, then confirms, fails or blocks it when the server answers. */
  const sendMessage = (
    content: { text?: string; imageUrl?: string; replyTo?: ReplyPreview },
    retryClientId?: string,
  ) => {
    if (!user) return;
    const clientId = retryClientId ?? newClientId();
    const optimistic: Message = {
      id: `local-${clientId}`,
      clientId,
      roomId,
      userId: user.id,
      content: content.text ?? null,
      imageUrl: content.imageUrl ?? null,
      type: content.imageUrl ? "image" : "text",
      createdAt: new Date().toISOString(),
      status: "sending",
      replyTo: content.replyTo,
      user: { id: user.id, name: user.name },
      isCurrentUser: true,
    };
    setMessages((current) => upsertMessage(current, optimistic));

    const socket = socketRef.current;
    if (!socket?.connected) {
      markFailed(clientId);
      setStatusMessage(t("chat.offline"));
      socket?.connect();
      return;
    }

    socket
      .timeout(SEND_TIMEOUT_MS)
      .emit(
        "send-message",
        {
          roomId,
          clientId,
          content: content.text,
          imageUrl: content.imageUrl,
          replyToId: content.replyTo?.id,
        },
        (err, result) => {
          if (err) markFailed(clientId);
          else handleSendResult(clientId, result);
        },
      );
  };

  /** The quote attached to the next message, from the message being replied to. */
  const takeReplyPreview = (): ReplyPreview | undefined => {
    if (!replyingTo) return undefined;
    setReplyingTo(null);
    return {
      id: replyingTo.id,
      userId: replyingTo.userId,
      userName: replyingTo.user.name,
      content: replyingTo.content ?? null,
      type: replyingTo.type,
    };
  };

  const handleSend = () => {
    const trimmed = draft.trim();
    if (!trimmed) return;
    sendMessage({ text: trimmed, replyTo: takeReplyPreview() });
    setDraft("");
  };

  const handleLongPress = useCallback((message: Message) => setSheetMessage(message), []);

  const handleReply = (message: Message) => setReplyingTo(message);

  const handleReport = async (message: Message, reason: FlagReason, note: string) => {
    const { hidden } = await flagMessage(message.id, reason, note || undefined);
    triggerHaptic("success");
    setStatusMessage(t("report.thanks"));
    if (hidden) setMessages((current) => current.filter((item) => item.id !== message.id));
  };

  const handleBlock = (message: Message) => {
    const { userId, user: person } = message;
    Alert.alert(t("block.confirmTitle", { name: person.name }), t("block.confirmBody"), [
      { text: t("common.cancel"), style: "cancel" },
      {
        text: t("block.confirm"),
        style: "destructive",
        onPress: async () => {
          try {
            await blockUser(userId);
            blockedIdsRef.current.add(userId);
            setMessages((current) => current.filter((item) => item.userId !== userId));
            setReplyingTo((current) => (current?.userId === userId ? null : current));
            triggerHaptic("success");
            setStatusMessage(t("block.done", { name: person.name }));
          } catch (err) {
            triggerHaptic("error");
            setStatusMessage(apiErrorMessage(t, err, "block.error"));
          }
        },
      },
    ]);
  };

  const handleStatusPress = useCallback(
    (message: Message) => {
      if (message.status === "sent") {
        setStatusMessage(t("status.sentAt", { time: formatDateTime(message.createdAt) }));
      } else if (message.status === "blocked") {
        showBlocked(message);
      } else if (message.status === "hidden") {
        Alert.alert(t("hidden.title"), t("hidden.body"));
      } else if (message.status === "failed") {
        Alert.alert(t("status.failedTitle"), t("status.failedBody"), [
          {
            text: t("common.delete"),
            style: "destructive",
            onPress: () =>
              setMessages((current) => current.filter((item) => item.clientId !== message.clientId)),
          },
          { text: t("common.cancel"), style: "cancel" },
          {
            text: t("common.retry"),
            onPress: () =>
              sendMessage(
                {
                  text: message.content ?? undefined,
                  imageUrl: message.imageUrl ?? undefined,
                  replyTo: message.replyTo,
                },
                message.clientId ?? undefined,
              ),
          },
        ]);
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [t, standing, roomId, user],
  );

  const handleAttach = async () => {
    if (!socketRef.current) {
      setStatusMessage(t("chat.attachError"));
      return;
    }

    if (typeof ImagePicker.requestMediaLibraryPermissionsAsync !== "function") {
      setStatusMessage(t("chat.pickerUnavailable"));
      return;
    }

    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) {
      setStatusMessage(t("chat.photoPermission"));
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
      setStatusMessage(t("chat.readImageError"));
      return;
    }

    setUploading(true);
    try {
      const imageUrl = await uploadImage(uri);
      sendMessage({ imageUrl, replyTo: takeReplyPreview() });
    } catch (err) {
      triggerHaptic("error");
      setStatusMessage(apiErrorMessage(t, err, "chat.uploadError"));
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
      message: t("create.shareMessage", { name: room.name, code: room.code }),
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
          dayLabel: newDay ? dayLabel(t, message.createdAt) : null,
        };
      })
      .reverse();
  }, [messages, t]);

  const openViewer = useCallback((uri: string) => setViewerUri(uri), []);

  // Tapping a quote scrolls to the original message and highlights it briefly.
  const handleReplyPress = useCallback(
    (messageId: string) => {
      const index = listData.findIndex((item) => item.message.id === messageId);
      if (index === -1) return;
      listRef.current?.scrollToIndex({ index, animated: true, viewPosition: 0.5 });
      setHighlightedId(messageId);
    },
    [listData],
  );

  useEffect(() => {
    if (!highlightedId) return;
    const handle = setTimeout(() => setHighlightedId(null), HIGHLIGHT_MS);
    return () => clearTimeout(handle);
  }, [highlightedId]);

  if (!authLoading && !user) {
    return <Redirect href="/login" />;
  }

  if (!room) {
    return (
      <View style={[styles.page, styles.centered, { backgroundColor: colors.background, paddingTop: insets.top }]}>
        {roomMissing ? (
          <EmptyState
            icon="compass-outline"
            title={t("chat.notFound")}
            subtitle={t("chat.notFoundHint")}
            actionLabel={t("chat.backToRooms")}
            onAction={() => router.replace("/rooms")}
          />
        ) : (
          <ActivityIndicator color={colors.accent} />
        )}
      </View>
    );
  }

  const online = onlineCount ?? room.online;
  const muted = isMutedNow(standing);

  return (
    <KeyboardAvoidingView behavior="padding" style={[styles.page, { backgroundColor: colors.background }]}>
      {/* Header */}
      <View
        style={[
          styles.header,
          { paddingTop: insets.top + Spacing.xs, borderBottomColor: colors.border, backgroundColor: colors.background },
        ]}
      >
        <IconButton icon="chevron-back" variant="plain" accessibilityLabel={t("chat.back")} onPress={handleBack} />
        <LanguageBadge code={room.targetLanguage} size={40} />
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
            <Text style={[styles.presenceText, { color: colors.textSecondary }]} numberOfLines={1}>
              {pairText(t, room.baseLanguage, room.targetLanguage)} · {levelText(t, room.level)} ·{" "}
              {online > 0 ? t("chat.online", { count: online }) : t("chat.quiet")}
            </Text>
          </View>
        </View>
        <IconButton icon="share-outline" variant="plain" accessibilityLabel={t("chat.share")} onPress={handleShare} />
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
            title={t("chat.sayHello")}
            subtitle={t("chat.firstHere", { name: room.name })}
          />
        </View>
      ) : (
        <FlatList
          ref={listRef}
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
                onStatusPress={handleStatusPress}
                onLongPress={handleLongPress}
                onReplyPress={handleReplyPress}
                highlighted={highlightedId === item.message.id}
                currentUserId={user?.id}
              />
            </View>
          )}
          contentContainerStyle={styles.messages}
          onScrollToIndexFailed={({ index, averageItemLength }) => {
            // The target isn't rendered yet: scroll near it, then try again.
            listRef.current?.scrollToOffset({ offset: index * averageItemLength, animated: true });
            setTimeout(() => {
              listRef.current?.scrollToIndex({ index, animated: true, viewPosition: 0.5 });
            }, 250);
          }}
          keyboardDismissMode="interactive"
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        />
      )}

      {muted ? (
        <View style={[styles.mutedBar, { backgroundColor: colors.dangerSoft }]} accessibilityLiveRegion="polite">
          <Ionicons name="volume-mute" size={16} color={colors.danger} />
          <Text style={[styles.mutedText, { color: colors.danger }]}>
            {standing?.until
              ? t("chat.mutedUntil", { time: formatDateTime(standing.until) })
              : t("chat.muted")}
          </Text>
        </View>
      ) : null}

      <ChatInput
        value={draft}
        onChangeText={setDraft}
        onSend={handleSend}
        onAttach={meta.features.imageMessages ? handleAttach : undefined}
        uploading={uploading}
        disabled={muted}
        disabledPlaceholder={t("chat.mutedPlaceholder")}
        replyingTo={
          replyingTo
            ? {
                userId: replyingTo.userId,
                name: replyingTo.user.name,
                preview: replyingTo.type === "image" ? t("reply.photo") : (replyingTo.content ?? ""),
              }
            : null
        }
        onCancelReply={() => setReplyingTo(null)}
      />

      <MessageActionSheet
        message={sheetMessage}
        onClose={() => setSheetMessage(null)}
        onReply={handleReply}
        onReport={handleReport}
        onBlock={(message) => {
          // Let the sheet finish closing before the confirmation alert opens.
          setTimeout(() => handleBlock(message), 350);
        }}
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
              accessibilityLabel={t("chat.closePhoto")}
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
  mutedBar: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.xs,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.xs,
  },
  mutedText: {
    ...Type.caption,
    fontWeight: "700",
    flex: 1,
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
