import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AppState,
  FlatList,
  Image,
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  StatusBar,
  StyleSheet,
  View,
} from "react-native";

import { LinearGradient } from "expo-linear-gradient";
import {
  SafeAreaView,
  useSafeAreaInsets,
} from "react-native-safe-area-context";
import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import * as Icon from "phosphor-react-native";

// Constants
import { fonts, mocha } from "@/constants/theme";

// Components
import GlassCardContainer from "@/components/GlassCardContainer";
import MessagesContent from "@/components/messagesContent";
import ChatBackground from "@/components/ChatBackground";
import moment from "moment";
import { usePresence } from "@/socket/presence";
import { haptic } from "@/utils/haptics";
import { ActivityIndicator, Pressable, Text, TextInput } from "react-native";
import { showDialog, showToast, type DialogButton } from "@/components/ThemedDialog";
import { deleteMessageRequest } from "@/services/chatApi";
import {
  dismissConversationNotifications,
  setActiveConversation,
} from "@/services/notificationService";
import {
  discardMessage,
  enqueueMessage,
  isUploading,
  onOutboxSent,
  retryMessage,
  useOutboxItems,
} from "@/services/outbox";
import VoiceComposer from "@/components/voice/VoiceComposer";
import { useVoiceRecorder, type FinishedRecording } from "@/hooks/useVoiceRecorder";
import { releaseVoicePlayer, stopVoiceFor } from "@/services/voice/voicePlayer";

// Context
import { useAuth } from "@/context/authcontext";

// Utils
import { scale, VerticalScale } from "@/utils/styling";

// Services
import {
  pickChatImage,
  pickChatVideo,
  saveToGallery,
  takeChatPhoto,
} from "@/services/mediaService";

// Socket
import {
  getMessages,
  newMessage,
} from "@/socket/socketEvents";

import { getSocket } from "@/socket/sockets";

// Types
import {
  MessageProps,
  ResponseProps,
} from "@/types";

const DELETED_TEXT = "This message was deleted.";

// Primary chat screen: real-time listeners, outbox-backed sending
// (pending -> sent -> delivered -> read), visibility-based read marking
// and message deletion.
const Chatting = () => {
  const { user: currentUser } = useAuth();
  const insets = useSafeAreaInsets();

  const [message, setMessage] = useState("");
  const router = useRouter();

  // The single pending attachment in the composer (image or video, never both).
  const [selectedMedia, setSelectedMedia] = useState<{
    uri: string;
    type: "image" | "video";
  } | null>(null);

  // Media opens in dedicated full-screen routes pushed over this chat, so
  // closing them returns to the same, still-mounted conversation.
  const openMedia = (item: MessageProps, uri: string, kind: "image" | "video") =>
    router.push({
      pathname: kind === "video" ? "/(main)/VideoPlayer" : "/(main)/ImageViewer",
      params: {
        uri,
        sender:
          String(item.sender?.id) === String(currentUser?.id)
            ? "You"
            : item.sender?.name ?? "",
        createdAt: item.createdAt ? String(item.createdAt) : "",
        // lets the viewer close itself if this message is deleted
        messageId: item._id,
      },
    });

  const [loading, setLoading] = useState(false);
  const [attachMenuOpen, setAttachMenuOpen] = useState(false);
  const onlineIds = usePresence();
  const [messages, setMessages] = useState<MessageProps[]>([]);

  const [keyboardVisible, setKeyboardVisible] = useState(false);

  /*
   * Auto-scroll. The list is INVERTED: offset 0 is the newest message at
   * the bottom, so "scroll to latest" is scrollToOffset(0) and new items
   * (prepended at index 0) stay visible while the user is at the bottom.
   */
  const listRef = useRef<FlatList<MessageProps>>(null);
  const nearBottomRef = useRef(true);
  const [unseenCount, setUnseenCount] = useState(0);
  const unseenRef = useRef(0);
  useEffect(() => {
    unseenRef.current = unseenCount;
  }, [unseenCount]);
  const NEAR_BOTTOM_PX = 120;

  const scrollToLatest = (animated = true) => {
    listRef.current?.scrollToOffset({ offset: 0, animated });
    nearBottomRef.current = true;
    if (unseenRef.current > 0) markReadNow();
    setUnseenCount(0);
  };

  const {
    id: conversationId,
    name,
    avatar,
    type,
    participants: stringifiedparticipants,
  } = useLocalSearchParams();

  /* =====================================================
      KEYBOARD LISTENERS
  ===================================================== */

  useEffect(() => {
    const showEvent =
      Platform.OS === "ios"
        ? "keyboardWillShow"
        : "keyboardDidShow";

    const hideEvent =
      Platform.OS === "ios"
        ? "keyboardWillHide"
        : "keyboardDidHide";

    // Only the visibility flag is needed here: the actual lift is done by
    // KeyboardAvoidingView, which measures the real overlap.
    const keyboardShowSubscription = Keyboard.addListener(showEvent, () =>
      setKeyboardVisible(true)
    );

    const keyboardHideSubscription = Keyboard.addListener(hideEvent, () =>
      setKeyboardVisible(false)
    );

    return () => {
      keyboardShowSubscription.remove();
      keyboardHideSubscription.remove();
    };
  }, []);

  /* =====================================================
      SOCKET SETUP
  ===================================================== */

  /*
   * Read receipts follow what is actually on screen: the conversation is
   * marked read when its messages have been displayed, when a new message
   * lands while the user is at the bottom, and when they scroll back down
   * to unseen messages — never while the app is in the background.
   */
  const markReadNow = () => {
    // "unknown" happens briefly at startup; only a known background skips
    const appState = AppState.currentState;
    if (!conversationId || appState === "background" || appState === "inactive") return;
    getSocket()?.emit("markRead", { conversationId });
    // what was just read no longer needs its notifications
    void dismissConversationNotifications(String(conversationId));
  };

  // this chat is on screen: its incoming messages need no banner.
  // Leaving it stops any voice message (no background playback).
  useFocusEffect(
    useCallback(() => {
      if (!conversationId) return;
      setActiveConversation(String(conversationId));
      return () => {
        setActiveConversation(null);
        releaseVoicePlayer();
      };
    }, [conversationId])
  );

  const voice = useVoiceRecorder();

  useEffect(() => {
    const socket = getSocket();

    if (!socket || !conversationId) {
      return;
    }

    const load = () => {
      socket.emit("joinConversation", conversationId);
      getMessages({ conversationId });
    };

    newMessage(newMessageEventHandler);
    getMessages(getNewMessagesHandler);
    load();

    // after a reconnect: rejoin and pick up whatever was missed
    socket.on("connect", load);

    const onDeleted = (p: { conversationId: string; messageId: string; scope: "me" | "everyone" }) => {
      if (String(p?.conversationId) !== String(conversationId)) return;
      applyDeletion(p.messageId, p.scope);
    };
    socket.on("messageDeleted", onDeleted);

    const onChatDeleted = (p: { conversationId: string }) => {
      if (String(p?.conversationId) === String(conversationId)) setMessages([]);
    };
    socket.on("conversationDeleted", onChatDeleted);

    // coming back to the app with this chat open and at the bottom
    const appState = AppState.addEventListener("change", (state) => {
      if (state === "active" && nearBottomRef.current) markReadNow();
    });

    // the server accepted one of our outbox messages: show the stored copy
    const offSent = onOutboxSent((item, stored) => {
      if (String(item.conversationId) !== String(conversationId)) return;
      setMessages((prev) =>
        prev.some((m) => m._id === stored._id) ? prev : [stored as MessageProps, ...prev]
      );
    });

    return () => {
      socket.emit("leaveConversation", conversationId);
      socket.off("connect", load);
      socket.off("messageDeleted", onDeleted);
      socket.off("conversationDeleted", onChatDeleted);
      appState.remove();
      offSent();

      newMessage(newMessageEventHandler, true);

      getMessages(getNewMessagesHandler, true);
    };
  }, [conversationId]);

  /* =====================================================
      GET MESSAGES HANDLER
  ===================================================== */

  const getNewMessagesHandler = (res: ResponseProps & { conversationId?: string }) => {
    if (!res.success) return;
    // the socket is shared: ignore replies meant for another screen
    if (res.conversationId && String(res.conversationId) !== String(conversationId)) return;
    setMessages(res.data);
    // the history is now on screen
    requestAnimationFrame(markReadNow);
  };

  /** "everyone": keep the bubble as a placeholder; "me": remove it. */
  const applyDeletion = (messageId: string, scope: "me" | "everyone") => {
    // a deleted voice message stops at once
    stopVoiceFor(String(messageId));
    setMessages((prev) =>
      scope === "me"
        ? prev.filter((m) => m._id !== messageId)
        : prev.map((m) =>
            m._id === messageId
              ? { ...m, deleted: true, content: DELETED_TEXT, attachment: null, attachmentType: null, voice: null }
              : m
          )
    );
  };

  /* =====================================================
      NEW MESSAGE HANDLER
  ===================================================== */

  const newMessageEventHandler = (res: ResponseProps) => {
    setLoading(false);

    if (!res.success) {
      return;
    }

    // Messages for other conversations are handled by Home (badges); the
    // socket is shared, so they arrive here too. Ignore them silently.
    if (String(res.data.conversationId) !== String(conversationId)) {
      return;
    }

    const isMine = String(res.data.sender?.id) === String(currentUser?.id);
    const visible = nearBottomRef.current;

    // read only if it is actually visible (user at the bottom, app open);
    // otherwise it stays unread until they scroll down to it
    if (!isMine && visible) {
      markReadNow();
    }

    setMessages((prev) =>
      // stable keys: never add the same server message twice
      prev.some((m) => m._id === res.data._id)
        ? prev
        : [res.data as MessageProps, ...prev]
    );

    if (isMine || visible) {
      // own message: always jump to it; incoming: only if already at the bottom
      requestAnimationFrame(() => scrollToLatest(true));
    } else {
      setUnseenCount((n) => n + 1);
    }
  };

  /* =====================================================
      MESSAGE MENU + DELETION
  ===================================================== */

  const confirmDelete = async (item: MessageProps) => {
    const isMine = String(item.sender?.id) === String(currentUser?.id);
    const kind = item.deleted
      ? "message"
      : item.attachment
        ? item.attachmentType === "video"
          ? "video"
          : item.attachmentType === "audio"
            ? "voice message"
            : "photo"
        : "message";

    const title =
      kind === "photo"
        ? "Delete Photo?"
        : kind === "video"
          ? "Delete Video?"
          : kind === "voice message"
            ? "Delete Voice Message?"
            : "Delete Message?";
    const message = `Choose how you want to delete this ${kind}.`;

    // only what this user may do: everyone = own, not-yet-deleted messages
    const canEveryone = isMine && !item.deleted;
    const buttons: DialogButton[] = [
      ...(canEveryone
        ? [{ text: "Delete for Everyone", style: "destructive" as const }]
        : []),
      { text: "Delete for Me", style: canEveryone ? ("secondary" as const) : ("destructive" as const) },
      { text: "Cancel", style: "cancel" as const },
    ];

    const choice = await showDialog({ title, message, buttons });
    const picked = buttons[choice];
    if (!picked || picked.style === "cancel") return;

    const scope = picked.text === "Delete for Everyone" ? "everyone" : "me";
    const result = await deleteMessageRequest(item._id, scope);

    if (!result.ok) {
      // never pretend it worked
      await showDialog({
        title: "Couldn't delete",
        message:
          result.status === 0
            ? "You're offline. Check your connection and try again."
            : result.message || "Something went wrong. Please try again.",
      });
      return;
    }

    applyDeletion(item._id, scope);
    showToast(scope === "everyone" ? "Deleted for everyone" : "Deleted for you");
  };

  const handleMessageLongPress = async (item: MessageProps) => {
    // not on the server yet: it can only be retried or discarded here
    if (item.local && item.clientMessageId) {
      const failed = item.local === "failed";
      const uploading = isUploading(item.clientMessageId);
      const buttons: DialogButton[] = [
        ...(failed ? [{ text: "Retry" }] : []),
        { text: failed ? "Delete" : "Cancel sending", style: "destructive" },
        { text: "Cancel", style: "cancel" },
      ];
      const choice = await showDialog({
        title: failed ? "Message not sent" : "Sending…",
        message: failed
          ? "This message couldn't be sent."
          : uploading
            ? "Uploading… cancel to stop it."
            : "This message will be sent when you're back online.",
        buttons,
      });
      const picked = buttons[choice];
      if (picked?.text === "Retry") retryMessage(item.clientMessageId);
      else if (picked?.style === "destructive") {
        stopVoiceFor(String(item._id));
        discardMessage(item.clientMessageId);
      }
      return;
    }

    // voice: Forward / Delete
    if (item.attachmentType === "audio" && !item.deleted && item.attachment) {
      const vButtons: DialogButton[] = [
        { text: "Forward", icon: <Icon.ShareFatIcon size={16} color="#1C120E" weight="fill" /> },
        { text: "Delete", style: "destructive", icon: <Icon.TrashIcon size={16} color="#FFF5EB" /> },
        { text: "Cancel", style: "cancel" },
      ];
      const vChoice = await showDialog({ title: "Voice message", buttons: vButtons });
      if (vButtons[vChoice]?.text === "Forward") {
        router.push({
          pathname: "/(main)/ForwardPicker",
          params: {
            mediaUrl: item.attachment,
            mediaType: "audio",
            messageId: String(item._id),
            voice: JSON.stringify(item.voice ?? null),
          },
        });
      } else if (vButtons[vChoice]?.text === "Delete") {
        await confirmDelete(item);
      }
      return;
    }

    const kind: "image" | "video" = item.attachmentType === "video" ? "video" : "image";
    const media = !item.deleted && item.attachment ? item.attachment : null;

    if (!media) {
      await confirmDelete(item);
      return;
    }

    const buttons: DialogButton[] = [
      { text: "Forward", icon: <Icon.ShareFatIcon size={16} color="#1C120E" weight="fill" /> },
      { text: "Save to Gallery", style: "secondary", icon: <Icon.DownloadSimpleIcon size={16} color="#FFF5EB" /> },
      { text: "Delete", style: "destructive", icon: <Icon.TrashIcon size={16} color="#FFF5EB" /> },
      { text: "Cancel", style: "cancel" },
    ];
    const choice = await showDialog({
      title: kind === "video" ? "Video" : "Photo",
      buttons,
    });
    switch (buttons[choice]?.text) {
      case "Forward":
        router.push({
          pathname: "/(main)/ForwardPicker",
          params: { mediaUrl: media, mediaType: kind, messageId: String(item._id) },
        });
        break;
      case "Save to Gallery":
        void saveToGallery(media, kind);
        break;
      case "Delete":
        await confirmDelete(item);
        break;
    }
  };

  /* =====================================================
      MEDIA PICKERS (device policy lives in mediaService)
  ===================================================== */

  const pickImage = async () => {
    const uri = await pickChatImage();

    if (uri) {
      setSelectedMedia({ uri, type: "image" });
    }
  };

  const takePhoto = async () => {
    const uri = await takeChatPhoto();

    if (uri) {
      setSelectedMedia({ uri, type: "image" });
    }
  };

  const pickVideo = async () => {
    const uri = await pickChatVideo();

    if (uri) {
      setSelectedMedia({ uri, type: "video" });
    }
  };

  /* =====================================================
      PARTICIPANTS
  ===================================================== */

  let participants: any[] = [];

  try {
    if (typeof stringifiedparticipants === "string") {
      participants = JSON.parse(
        stringifiedparticipants
      );
    }
  } catch {
    participants = [];
  }

  const isDirect = type === "direct";

  let conversationOfAvatar: string | null = null;

  if (
    typeof avatar === "string" &&
    avatar.trim().length > 0
  ) {
    conversationOfAvatar = avatar;
  }

  const otherparticipants = isDirect
    ? participants.find(
        (p: any) => p?._id !== currentUser?.id
      )
    : null;

  if (isDirect && otherparticipants) {
    conversationOfAvatar =
      typeof otherparticipants.avatar === "string"
        ? otherparticipants.avatar
        : null;
  }

  const ConversationName = isDirect
    ? otherparticipants?.name ||
      name ||
      "Chat"
    : name || "Conversation";

  // header status line: members for groups, presence for direct chats
  const headerSubtitle = isDirect
    ? otherparticipants && onlineIds.has(String(otherparticipants._id))
      ? "Online"
      : ""
    : participants
        .filter((p: any) => String(p?._id) !== String(currentUser?.id))
        .map((p: any) => String(p?.name ?? "").split(" ")[0])
        .filter(Boolean)
        .join(", ");

  const canSend = message.trim().length > 0 || !!selectedMedia;

  // centred time label above a message when it starts a new cluster
  const separatorFor = (index: number): string | null => {
    const current = displayed[index];
    const older = displayed[index + 1]; // list is newest-first
    if (!current) return null;
    const at = moment(current.createdAt);
    if (older && at.diff(moment(older.createdAt), "minutes") < 10 && at.isSame(older.createdAt, "day")) {
      return null;
    }
    return at.isSame(moment(), "day") ? at.format("h:mm A") : at.format("MMM D, h:mm A");
  };

  /* =====================================================
      SEND MESSAGE
  ===================================================== */

  const SendChat = () => {
    if (!message.trim() && !selectedMedia) {
      return;
    }

    if (!conversationId) {
      return;
    }

    /*
     * Into the outbox: it shows immediately with a clock, uploads its
     * media if any, and is sent with a clientMessageId as soon as the
     * socket is connected (now, or after a reconnect). The server ack
     * turns it into a real message with a single tick.
     */
    enqueueMessage({
      conversationId: String(conversationId),
      content: message.trim(),
      media: selectedMedia,
    });

    setMessage("");
    setSelectedMedia(null);
    haptic("tap");
    requestAnimationFrame(() => scrollToLatest(true));
  };

  /** A finished recording: into the outbox like any message (clock, upload, tick). */
  const sendVoice = (rec: FinishedRecording) => {
    if (!conversationId) return;
    enqueueMessage({
      conversationId: String(conversationId),
      content: "",
      media: { uri: rec.uri, type: "audio" },
      voice: {
        durationMs: rec.durationMs,
        waveform: rec.waveform,
        mimeType: rec.mimeType,
        size: rec.size,
      },
    });
    haptic("tap");
    requestAnimationFrame(() => scrollToLatest(true));
  };

  // outbox items of this chat, newest first, until the server has them
  const outboxItems = useOutboxItems();
  const displayed = useMemo(() => {
    const known = new Set(
      messages.map((m) => m.clientMessageId).filter(Boolean) as string[]
    );
    const local: MessageProps[] = outboxItems
      .filter(
        (o) =>
          String(o.conversationId) === String(conversationId) &&
          !known.has(o.clientMessageId)
      )
      .map((o) => ({
        _id: `local:${o.clientMessageId}`,
        clientMessageId: o.clientMessageId,
        sender: {
          id: String(currentUser?.id ?? ""),
          name: currentUser?.name ?? "",
          avatar: currentUser?.avatar ?? null,
          defaultAvatarId: currentUser?.defaultAvatarId ?? null,
        },
        content: o.content,
        attachment: o.attachment ?? o.media?.uri ?? null,
        attachmentType: o.attachmentType,
        voice: o.voice ?? null,
        uploadProgress: o.progress ?? null,
        createdAt: o.createdAt,
        local: o.state,
      }))
      .reverse();
    return [...local, ...messages];
  }, [outboxItems, messages, conversationId, currentUser?.id]);

  /* =====================================================
      LAYOUT METRICS
  ===================================================== */

  // live insets: 3-button nav, gesture bar and keyboard all flow through here
  const normalBottomInset = Math.max(
    insets.bottom,
    Platform.OS === "android"
      ? VerticalScale(10)
      : VerticalScale(8)
  );

  const keyboardGap = keyboardVisible
    ? VerticalScale(14)
    : 0;

  // keyboard open: KeyboardAvoidingView already lifted us above it, keep a
  // small gap; closed: sit on the live nav-bar inset.
  const composerBottomInset = keyboardVisible
    ? keyboardGap
    : normalBottomInset;

  /* =====================================================
      UI
  ===================================================== */

  return (
    <ChatBackground>
      <StatusBar
        barStyle="light-content"
        translucent
        backgroundColor="transparent"
      />

      <SafeAreaView
        style={styles.safeArea}
        edges={["top", "left", "right"]}
      >
        {/*
          Android is edge-to-edge (RN 0.86), so the window is NOT resized
          for the keyboard. The old translateY only moved the composer and
          left the newest messages under it. "padding" on both platforms
          shrinks the real layout by the measured overlap (0 if the window
          was resized), so the list and composer both end above the keyboard.
        */}
        <KeyboardAvoidingView
          style={styles.keyboardContainer}
          behavior="padding"
        >
          {/* FLOATING HEADER */}
          <View style={styles.headerPosition}>
            <GlassCardContainer
              name={ConversationName}
              subtitle={headerSubtitle}
              avatar={conversationOfAvatar}
              defaultAvatarId={isDirect ? otherparticipants?.defaultAvatarId ?? null : null}
              isGroup={type === "group"}
              onVideoPress={() => console.log("Video call pressed")}
              onCallPress={() => console.log("Audio call pressed")}
            />
          </View>

          {/* CHAT CONTAINER */}
          <View style={styles.chatContainer}>
            <View style={styles.listContainer}>
              <FlatList
                ref={listRef}
                testID="chat-messages"
                data={displayed}
                inverted
                style={styles.flatList}
                // inverted: offset 0 = newest. Keeps the reader's place when a
                // message is prepended while they read older ones, and follows
                // the bottom when they are within the threshold.
                maintainVisibleContentPosition={{
                  minIndexForVisible: 0,
                  autoscrollToTopThreshold: NEAR_BOTTOM_PX,
                }}
                scrollEventThrottle={32}
                onScroll={(e) => {
                  const near = e.nativeEvent.contentOffset.y < NEAR_BOTTOM_PX;
                  nearBottomRef.current = near;
                  if (near && unseenCount > 0) {
                    // the unseen messages just came into view
                    setUnseenCount(0);
                    markReadNow();
                  }
                }}
                initialNumToRender={20}
                windowSize={11}
                showsVerticalScrollIndicator={false}
                keyboardShouldPersistTaps="handled"
                keyboardDismissMode={
                  Platform.OS === "ios" ? "interactive" : "on-drag"
                }
                contentContainerStyle={styles.messagesContent}
                renderItem={({ item, index }) => {
                  const label = separatorFor(index);
                  return (
                    <View>
                      {label && <Text style={styles.timeLabel}>{label}</Text>}
                      <MessagesContent
                        item={item}
                        isDirect={isDirect}
                        onLongPressMessage={handleMessageLongPress}
                        onOpenMedia={(mediaUrl, mediaType) =>
                          openMedia(item, mediaUrl, mediaType)
                        }
                        onRetry={retryMessage}
                      />
                    </View>
                  );
                }}
                keyExtractor={(item, index) => item._id ?? `message-${index}`}
              />

              {/* new messages arrived while reading older ones */}
              {unseenCount > 0 && (
                <Pressable
                  style={styles.newMessagesButton}
                  onPress={() => scrollToLatest(true)}
                  accessibilityLabel={`${unseenCount} new messages, scroll to latest`}
                >
                  <Icon.ArrowDownIcon size={16} color={mocha.onCaramel} weight="bold" />
                  <Text style={styles.newMessagesText}>
                    {unseenCount > 99 ? "99+" : unseenCount} new
                  </Text>
                </Pressable>
              )}
            </View>


            {/* COMPOSER */}
            <View
              style={[
                styles.footer,
                { paddingBottom: composerBottomInset },
              ]}
            >
              {/* attachment preview */}
              {selectedMedia && (
                <View style={styles.previewRow}>
                  <View style={styles.previewChip}>
                    {selectedMedia.type === "image" ? (
                      <Image source={{ uri: selectedMedia.uri }} style={styles.previewThumb} />
                    ) : (
                      <View style={[styles.previewThumb, styles.previewVideo]}>
                        <Icon.VideoCameraIcon size={20} color={mocha.accentLight} weight="fill" />
                      </View>
                    )}
                    <Text style={styles.previewText}>
                      {selectedMedia.type === "image" ? "Photo" : "Video"} ready to send
                    </Text>
                    <Pressable hitSlop={10} onPress={() => setSelectedMedia(null)}>
                      <Icon.XCircleIcon size={22} color={mocha.textMuted} weight="fill" />
                    </Pressable>
                  </View>
                </View>
              )}

              {/* + menu: photo or video */}
              {attachMenuOpen && !canSend && voice.phase === "idle" && (
                <View style={styles.attachMenu}>
                  <Pressable
                    style={styles.attachItem}
                    onPress={() => {
                      setAttachMenuOpen(false);
                      void pickImage();
                    }}
                  >
                    <Icon.ImageIcon size={18} color={mocha.accentLight} />
                    <Text style={styles.attachText}>Photo</Text>
                  </Pressable>
                  <Pressable
                    style={styles.attachItem}
                    onPress={() => {
                      setAttachMenuOpen(false);
                      void pickVideo();
                    }}
                  >
                    <Icon.VideoCameraIcon size={18} color={mocha.accentLight} />
                    <Text style={styles.attachText}>Video</Text>
                  </Pressable>
                </View>
              )}

              {/* empty input: mic (hold to record); text or media: send */}
              <VoiceComposer
                recorder={voice}
                showSend={canSend}
                onSendVoice={sendVoice}
                sendButton={
                  <Pressable
                    style={({ pressed }) => [styles.roundButton, pressed && { opacity: 0.85 }]}
                    disabled={loading}
                    onPress={SendChat}
                    accessibilityLabel="Send"
                    testID="send-button"
                  >
                    {loading ? (
                      <ActivityIndicator color={mocha.onCaramel} />
                    ) : (
                      <Icon.PaperPlaneTiltIcon size={VerticalScale(24)} color={mocha.onCaramel} weight="fill" />
                    )}
                  </Pressable>
                }
              >
                <View style={styles.pill}>
                  <Pressable
                    hitSlop={10}
                    onPress={() => setAttachMenuOpen((o) => !o)}
                    accessibilityLabel="Attach"
                  >
                    <Icon.PlusCircleIcon size={VerticalScale(24)} color={mocha.accentLight} />
                  </Pressable>
                  <TextInput
                    value={message}
                    onChangeText={setMessage}
                    placeholder="Type here"
                    placeholderTextColor={mocha.textFaint}
                    selectionColor={mocha.accent}
                    multiline
                    style={styles.inputText}
                    onFocus={() => setAttachMenuOpen(false)}
                  />
                  <Pressable
                    hitSlop={10}
                    onPress={() => {
                      setAttachMenuOpen(false);
                      void takePhoto();
                    }}
                    accessibilityLabel="Take a photo"
                  >
                    <Icon.CameraIcon size={VerticalScale(22)} color={mocha.accentLight} />
                  </Pressable>
                </View>
              </VoiceComposer>
            </View>
          </View>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </ChatBackground>
  );
};

export default Chatting;

/* =====================================================
    STYLES
===================================================== */

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
  },

  keyboardContainer: {
    flex: 1,
    minHeight: 0,
  },

  headerPosition: {
    paddingHorizontal: scale(14),
    paddingTop: VerticalScale(6),
    paddingBottom: VerticalScale(6),
    zIndex: 20,
  },

  chatContainer: {
    flex: 1,
    minHeight: 0,
  },

  listContainer: {
    flex: 1,
    minHeight: 0,
  },

  newMessagesButton: {
    position: "absolute",
    alignSelf: "center",
    bottom: VerticalScale(10),
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 18,
    backgroundColor: "#C77C3B",
    borderWidth: 1,
    borderColor: "#F4BF80",
    elevation: 4,
  },
  newMessagesText: {
    color: mocha.onCaramel,
    fontFamily: fonts.bold,
    fontSize: 13,
  },

  flatList: {
    flex: 1,
  },

  messagesContent: {
    paddingHorizontal: scale(14),
    paddingTop: VerticalScale(8),
    paddingBottom: VerticalScale(12),
    gap: VerticalScale(8),
  },

  timeLabel: {
    alignSelf: "center",
    color: mocha.textMuted,
    fontFamily: fonts.medium,
    fontSize: VerticalScale(12),
    marginVertical: VerticalScale(8),
  },

  footer: {
    paddingHorizontal: scale(14),
    paddingTop: VerticalScale(6),
    position: "relative",
  },

  previewRow: { marginBottom: VerticalScale(8) },
  previewChip: {
    alignSelf: "flex-start",
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    padding: 6,
    paddingRight: 12,
    borderRadius: 18,
    backgroundColor: "rgba(40,22,16,0.8)",
    borderWidth: 1,
    borderColor: mocha.glassBorderCaramel,
  },
  previewThumb: { width: VerticalScale(44), height: VerticalScale(44), borderRadius: 12 },
  previewVideo: { alignItems: "center", justifyContent: "center", backgroundColor: "rgba(213,142,80,0.2)" },
  previewText: { color: "#FFFFFF", fontFamily: fonts.medium, fontSize: 13 },

  attachMenu: {
    alignSelf: "flex-end",
    marginBottom: VerticalScale(8),
    borderRadius: 18,
    paddingVertical: 4,
    backgroundColor: "rgba(34,19,13,0.96)",
    borderWidth: 1,
    borderColor: mocha.glassBorderCaramel,
  },
  attachItem: { flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 16, paddingVertical: 11 },
  attachText: { color: "#FFFFFF", fontFamily: fonts.semibold, fontSize: 14 },

  composerWrapper: {
    flexDirection: "row",
    alignItems: "flex-end",
    gap: 10,
  },

  pill: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    minHeight: VerticalScale(54),
    maxHeight: VerticalScale(120),
    paddingLeft: scale(14),
    paddingRight: scale(16),
    borderRadius: VerticalScale(27),
    backgroundColor: "rgba(40,22,16,0.55)",
    borderWidth: 1,
    borderColor: mocha.glassBorderCaramel,
  },

  inputText: {
    flex: 1,
    color: "#FFFFFF",
    fontFamily: fonts.medium,
    fontSize: VerticalScale(15),
    paddingVertical: VerticalScale(8),
    textAlignVertical: "center",
    includeFontPadding: false,
  },

  roundButton: {
    width: VerticalScale(54),
    height: VerticalScale(54),
    borderRadius: VerticalScale(27),
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#C98B58",
    borderWidth: 1,
    borderColor: "#F0C49A",
  },
});
