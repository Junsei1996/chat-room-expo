import { Ionicons } from "@expo/vector-icons";
import * as Clipboard from "expo-clipboard";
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
import { AiSheet, type AiSheetState } from "@/components/ui/AiSheet";
import { MessageBubble } from "@/components/ui/MessageBubble";
import type { MessageAction } from "@/components/ui/MessageContextMenu";
import { RoomSponsorStrip } from "@/components/ui/RoomSponsorStrip";
import { triggerHaptic } from "@/components/ui/PressableScale";
import { Radius, Spacing, Type } from "@/constants/theme";
import { useAuth } from "@/context/auth-context";
import { useChatData } from "@/context/chat-context";
import { useAppMeta } from "@/context/meta-context";
import { useTheme } from "@/context/theme-context";
import {
  apiErrorMessage,
  blockReasonText,
  formatDate,
  formatDateTime,
  levelText,
  pairText,
} from "@/i18n/helpers";
import {
  blockUser,
  correctDraft,
  explainMessage,
  flagMessage,
  getBlockedUsers,
  getRoomById,
  getRoomMessages,
  MESSAGE_PAGE_SIZE,
  getStanding,
  requestReview,
  translateMessage,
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
  // Stable, so memoized message bubbles don't re-render on every screen update.
  const aiFeatures = useMemo(
    () => ({ canTranslate: meta.features.aiTranslate, canExplain: meta.features.aiExplain }),
    [meta.features.aiTranslate, meta.features.aiExplain],
  );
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
  const [sheetStart, setSheetStart] = useState<"actions" | "report">("actions");
  // Phase 6: translations shown under messages, the explain / check sheet, and a draft being checked.
  const [translations, setTranslations] = useState<Record<string, string>>({});
  const translatingRef = useRef(new Set<string>());
  const [aiSheet, setAiSheet] = useState<
    | { kind: "explain"; source: { label: string; text: string }; state: AiSheetState }
    | { kind: "check"; source: { label: string; text: string }; corrected: string; state: AiSheetState }
    | null
  >(null);
  const [checking, setChecking] = useState(false);
  const [highlightedId, setHighlightedId] = useState<string | null>(null);
  /** Older history exists on the server (the last page was full). */
  const [hasOlder, setHasOlder] = useState(false);
  const [loadingOlder, setLoadingOlder] = useState(false);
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
        setHasOlder(data.length === MESSAGE_PAGE_SIZE);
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

    // A moderator restored a message: put it back at its original time (or un-hide your own copy).
    const handleMessageRestored = (message: Message) => {
      if (message.roomId !== roomId || blockedIdsRef.current.has(message.userId)) return;
      const restored = { ...message, isCurrentUser: message.userId === user?.id };
      setMessages((current) => {
        if (current.some((item) => item.id === restored.id)) {
          return current.map((item) => (item.id === restored.id ? restored : item));
        }
        const at = current.findIndex((item) => new Date(item.createdAt) > new Date(restored.createdAt));
        return at === -1 ? [...current, restored] : [...current.slice(0, at), restored, ...current.slice(at)];
      });
    };

    const handleRoomPresence = (payload: { roomId: string; onlineCount: number }) => {
      if (payload.roomId === roomId) setOnlineCount(payload.onlineCount);
    };

    socket.on("new-message", handleNewMessage);
    socket.on("room-presence", handleRoomPresence);
    socket.on("account-status", handleAccountStatus);
    socket.on("message-hidden", handleMessageHidden);
    socket.on("message-restored", handleMessageRestored);
    socket.emit("join-room", { roomId });

    return () => {
      socket.off("new-message", handleNewMessage);
      socket.off("room-presence", handleRoomPresence);
      socket.off("account-status", handleAccountStatus);
      socket.off("message-hidden", handleMessageHidden);
      socket.off("message-restored", handleMessageRestored);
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
      blockReasonText(t, category, meta.moderation.newAccountDays),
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
      ...(replyingTo.user.isBot ? { userIsBot: true } : {}),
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

  const handleLongPress = useCallback((message: Message) => {
    setSheetStart("actions");
    setSheetMessage(message);
  }, []);

  const handleCopy = (message: Message) => {
    if (!message.content) return;
    Clipboard.setStringAsync(message.content).then(
      () => {
        triggerHaptic("success");
        setStatusMessage(t("chat.copied"));
      },
      () => setStatusMessage(t("common.genericError")),
    );
  };

  // --- AI learning features (Phase 6) ---

  const handleTranslate = async (message: Message) => {
    if (translatingRef.current.has(message.id)) return;
    translatingRef.current.add(message.id);
    setStatusMessage(t("translation.working"));
    // No try/finally: the React Compiler can't compile it yet.
    try {
      const result = await translateMessage(message.id);
      setTranslations((current) => ({ ...current, [message.id]: result.text }));
      setStatusMessage(result.remaining !== null ? t("ai.remaining", { count: result.remaining }) : null);
    } catch (err) {
      triggerHaptic("error");
      setStatusMessage(apiErrorMessage(t, err, "ai.error"));
    }
    translatingRef.current.delete(message.id);
  };

  const hideTranslation = (message: Message) =>
    setTranslations((current) => {
      const next = { ...current };
      delete next[message.id];
      return next;
    });

  const handleExplain = async (message: Message) => {
    const source = { label: message.user.isBot ? t("aiHost.name") : message.user.name, text: message.content ?? "" };
    setAiSheet({ kind: "explain", source, state: { status: "loading" } });
    try {
      const result = await explainMessage(message.id);
      setAiSheet((current) =>
        current?.kind === "explain"
          ? { ...current, state: { status: "done", body: result.text, remaining: result.remaining } }
          : current,
      );
    } catch (err) {
      // Read the error outside the updater: the React Compiler can't capture a catch variable in a closure.
      const errorText = apiErrorMessage(t, err, "ai.error");
      setAiSheet((current) =>
        current?.kind === "explain" ? { ...current, state: { status: "error", message: errorText } } : current,
      );
    }
  };

  const handleCheck = async () => {
    const text = draft.trim();
    if (!text || checking) return;
    setChecking(true);
    try {
      const result = await correctDraft(roomId, text);
      triggerHaptic(result.changed ? "selection" : "success");
      setAiSheet({
        kind: "check",
        source: { label: t("check.yourDraft"), text },
        corrected: result.corrected,
        state: result.changed
          ? { status: "done", body: result.explanation, highlight: result.corrected, remaining: result.remaining }
          : { status: "done", body: t("check.noChanges"), remaining: result.remaining },
      });
    } catch (err) {
      triggerHaptic("error");
      setStatusMessage(apiErrorMessage(t, err, "ai.error"));
    }
    setChecking(false);
  };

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

  // A choice from a message's native long-press menu (or the actions sheet). Alerts and
  // sheets wait for the menu's closing animation, or iOS may refuse to present them.
  const handleMessageAction = (message: Message, action: MessageAction) => {
    if (action === "reply") handleReply(message);
    else if (action === "copy") handleCopy(message);
    else if (action === "translate") handleTranslate(message);
    else if (action === "hideTranslation") hideTranslation(message);
    else if (action === "explain") setTimeout(() => handleExplain(message), 350);
    else if (action === "block") setTimeout(() => handleBlock(message), 350);
    else {
      setTimeout(() => {
        setSheetStart("report");
        setSheetMessage(message);
      }, 350);
    }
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
    }
    setUploading(false);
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

  // Scrolling to the top of the (inverted) list loads the previous page of history.
  const loadOlder = useCallback(async () => {
    if (!hasOlder || loadingOlder) return;
    const oldest = messages.find((message) => !message.id.startsWith("local-"));
    if (!oldest) return;
    setLoadingOlder(true);
    try {
      const older = await getRoomMessages(roomId, oldest.id);
      for (const message of older) initialIdsRef.current.add(message.id);
      setHasOlder(older.length === MESSAGE_PAGE_SIZE);
      setMessages((current) => {
        const known = new Set(current.map((item) => item.id));
        const fresh = older
          .filter((message) => !known.has(message.id))
          .map((message) => ({ ...message, isCurrentUser: message.userId === user?.id }));
        return [...fresh, ...current];
      });
    } catch {
      setStatusMessage(t("chat.loadError"));
    }
    setLoadingOlder(false);
  }, [hasOlder, loadingOlder, messages, roomId, user?.id, t]);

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
  const closed = !!room.closedAt;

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
      {room.sponsor ? <RoomSponsorStrip roomId={room.id} sponsor={room.sponsor} /> : null}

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
                onAction={handleMessageAction}
                aiFeatures={aiFeatures}
                translation={translations[item.message.id]}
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
          onEndReached={loadOlder}
          onEndReachedThreshold={0.3}
          ListFooterComponent={
            loadingOlder ? <ActivityIndicator style={styles.olderSpinner} color={colors.accent} /> : null
          }
          keyboardDismissMode="interactive"
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        />
      )}

      {closed ? (
        <View style={[styles.mutedBar, { backgroundColor: colors.surfaceMuted }]} accessibilityLiveRegion="polite">
          <Ionicons name="lock-closed" size={16} color={colors.textSecondary} />
          <Text style={[styles.mutedText, { color: colors.textSecondary }]}>{t("chat.closed")}</Text>
        </View>
      ) : muted ? (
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
        disabled={muted || closed}
        disabledPlaceholder={closed ? t("chat.closedPlaceholder") : t("chat.mutedPlaceholder")}
        replyingTo={
          replyingTo
            ? {
                userId: replyingTo.userId,
                name: replyingTo.user.isBot ? t("aiHost.name") : replyingTo.user.name,
                preview: replyingTo.type === "image" ? t("reply.photo") : (replyingTo.content ?? ""),
              }
            : null
        }
        onCancelReply={() => setReplyingTo(null)}
        onCheck={meta.features.aiCorrect && !muted && !closed ? handleCheck : undefined}
        checking={checking}
      />

      <AiSheet
        visible={!!aiSheet}
        title={aiSheet?.kind === "check" ? t("check.title") : t("explain.title")}
        source={aiSheet?.source ?? null}
        state={aiSheet?.state ?? { status: "loading" }}
        onClose={() => setAiSheet(null)}
        primary={
          aiSheet?.kind === "check" && aiSheet.corrected !== aiSheet.source.text
            ? {
                label: t("check.use"),
                onPress: () => {
                  setDraft(aiSheet.corrected);
                  setAiSheet(null);
                },
              }
            : null
        }
        secondary={
          aiSheet?.kind === "check" && aiSheet.corrected !== aiSheet.source.text
            ? { label: t("check.keep"), onPress: () => setAiSheet(null) }
            : null
        }
      />

      <MessageActionSheet
        message={sheetMessage}
        startAt={sheetStart}
        onClose={() => setSheetMessage(null)}
        onReply={handleReply}
        onCopy={handleCopy}
        aiOptions={{ ...aiFeatures, translated: !!(sheetMessage && translations[sheetMessage.id]) }}
        onAiAction={(message, action) => {
          if (action === "translate") handleTranslate(message);
          else if (action === "hideTranslation") hideTranslation(message);
          else if (action === "explain") handleExplain(message);
        }}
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
  olderSpinner: {
    marginVertical: Spacing.md,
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
