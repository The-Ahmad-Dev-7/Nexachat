import React, { useEffect, useState } from "react";
import {
  Alert,
  FlatList,
  Image,
  Keyboard,
  KeyboardAvoidingView,
  Modal,
  Platform,
  StatusBar,
  StyleSheet,
  TouchableOpacity,
  View,
} from "react-native";

import { LinearGradient } from "expo-linear-gradient";
import {
  SafeAreaView,
  useSafeAreaInsets,
} from "react-native-safe-area-context";
import { useLocalSearchParams, useRouter } from "expo-router";
import * as Icon from "phosphor-react-native";

// Constants
import { API_URL } from "@/constants/config";
import { fonts, mocha } from "@/constants/theme";

// Components
import GlassCardContainer from "@/components/GlassCardContainer";
import MessagesContent from "@/components/messagesContent";
import VideoPlayerModal from "@/components/VideoPlayerModal";
import ChatBackground from "@/components/ChatBackground";
import moment from "moment";
import { usePresence } from "@/socket/presence";
import { getAccessToken } from "@/services/tokenStore";
import { haptic } from "@/utils/haptics";
import { refreshAccessToken } from "@/services/authservices";
import { ActivityIndicator, Pressable, Text, TextInput } from "react-native";

// Context
import { useAuth } from "@/context/authcontext";

// Utils
import { scale, VerticalScale } from "@/utils/styling";

// Services
import { ReadyToUploadMedia } from "@/services/imageService";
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

// Primary chat screen managing real-time socket listeners,
// message sending, image uploading, and backend message deletion.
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

  // The one fullscreen media viewer — owned here, not per bubble.
  const [viewer, setViewer] = useState<{
    uri: string;
    type: "image" | "video";
  } | null>(null);

  const [loading, setLoading] = useState(false);
  const [attachMenuOpen, setAttachMenuOpen] = useState(false);
  const onlineIds = usePresence();
  const [messages, setMessages] = useState<MessageProps[]>([]);

  const [keyboardHeight, setKeyboardHeight] = useState(0);
  const [keyboardVisible, setKeyboardVisible] = useState(false);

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

    const keyboardShowSubscription = Keyboard.addListener(
      showEvent,
      (event) => {
        const height = event.endCoordinates?.height ?? 0;

        setKeyboardHeight(height);
        setKeyboardVisible(true);
      }
    );

    const keyboardHideSubscription = Keyboard.addListener(
      hideEvent,
      () => {
        setKeyboardHeight(0);
        setKeyboardVisible(false);
      }
    );

    return () => {
      keyboardShowSubscription.remove();
      keyboardHideSubscription.remove();
    };
  }, []);

  /* =====================================================
      SOCKET SETUP
  ===================================================== */

  useEffect(() => {
    const socket = getSocket();

    if (!socket || !conversationId) {
      return;
    }

    socket.emit("joinConversation", conversationId);
    // opening the chat clears its unread badge
    socket.emit("markRead", { conversationId });

    newMessage(newMessageEventHandler);

    getMessages(getNewMessagesHandler);

    getMessages({
      conversationId,
    });

    return () => {
      socket.emit("leaveConversation", conversationId);

      newMessage(newMessageEventHandler, true);

      getMessages(getNewMessagesHandler, true);
    };
  }, [conversationId]);

  /* =====================================================
      GET MESSAGES HANDLER
  ===================================================== */

  const getNewMessagesHandler = (res: ResponseProps) => {
    if (res.success) {
      setMessages(res.data);
    }
  };

  /* =====================================================
      NEW MESSAGE HANDLER
  ===================================================== */

  const newMessageEventHandler = (res: ResponseProps) => {
    setLoading(false);

    if (!res.success) {
      return;
    }

    if (res.data.conversationId === conversationId) {
      // the chat is open, so a message from someone else is read immediately
      if (String(res.data.sender?.id) !== String(currentUser?.id)) {
        getSocket()?.emit("markRead", { conversationId });
      }
      setMessages((prev) => [
        res.data as MessageProps,
        ...prev,
      ]);
    } else {
      Alert.alert(
        "Error",
        "Message belongs to another conversation."
      );
    }
  };

  /* =====================================================
      DELETE MESSAGE HANDLER
  ===================================================== */

  const handleDeleteMessage = async (messageId: string) => {
    if (!messageId) {
      Alert.alert("Error", "Invalid message ID.");
      return;
    }

    try {
      console.log(
        `Sending DELETE request to: ${API_URL}/api/messages/${messageId}`
      );

      const sendDelete = (token: string | null) =>
        fetch(`${API_URL}/api/messages/${messageId}`, {
          method: "DELETE",
          headers: {
            "Content-Type": "application/json",
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
          },
        });

      let response = await sendDelete(await getAccessToken());

      // access token expired: refresh once and retry
      if (response.status === 401) {
        const refreshed = await refreshAccessToken();
        if (refreshed?.token) {
          response = await sendDelete(refreshed.token);
        }
      }

      const data = await response.json();

      console.log("Delete response:", data);

      if (response.ok && data.success) {
        setMessages((prevMessages) =>
          prevMessages.filter(
            (msg) => msg._id !== messageId
          )
        );
      } else {
        Alert.alert(
          "Error",
          data.message || "Failed to delete message."
        );
      }
    } catch (error) {
      console.error(
        "Delete message fetch error:",
        error
      );

      Alert.alert(
        "Error",
        "Unable to delete message. Please check server connection."
      );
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
    const current = messages[index];
    const older = messages[index + 1]; // list is newest-first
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

  const SendChat = async () => {
    if (!message.trim() && !selectedMedia) {
      return;
    }

    if (!conversationId) {
      Alert.alert(
        "Error",
        "Conversation ID is missing."
      );

      return;
    }

    setLoading(true);

    try {
      let Attachment: string | null = null;
      let AttachmentType: "image" | "video" | null = null;

      /* -----------------------------
          UPLOAD — image and video share
          one Cloudinary path
      ----------------------------- */

      if (selectedMedia) {
        const uploaded = await ReadyToUploadMedia(
          selectedMedia,
          "message-attachment",
          selectedMedia.type
        );

        if (uploaded.success) {
          Attachment = uploaded.data;
          AttachmentType = selectedMedia.type;
        } else {
          Alert.alert(
            "Upload Error",
            `Unable to upload the ${selectedMedia.type}.`
          );

          return;
        }
      }

      /* -----------------------------
          SEND MESSAGE THROUGH SOCKET
          (the backend derives the sender
          from the authenticated socket)
      ----------------------------- */

      newMessage({
        conversationId,
        content: message.trim(),
        attachment: Attachment,
        attachmentType: AttachmentType,
      });

      setMessage("");
      setSelectedMedia(null);
      haptic("tap");
    } catch (error) {
      console.log(
        "Error in sending the message:",
        error
      );

      Alert.alert(
        "Error",
        "Failed to send message."
      );
    } finally {
      setLoading(false);
    }
  };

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

  const composerBottomInset = keyboardVisible
    ? keyboardGap
    : normalBottomInset;

  const composerKeyboardOffset =
    Platform.OS === "android"
      ? keyboardHeight + keyboardGap
      : 0;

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
        <KeyboardAvoidingView
          style={styles.keyboardContainer}
          behavior={
            Platform.OS === "ios"
              ? "padding"
              : undefined
          }
          keyboardVerticalOffset={
            Platform.OS === "ios" ? 14 : 0
          }
        >
          {/* FLOATING HEADER */}
          <View style={styles.headerPosition}>
            <GlassCardContainer
              name={ConversationName}
              subtitle={headerSubtitle}
              avatar={conversationOfAvatar}
              isGroup={type === "group"}
              onVideoPress={() => console.log("Video call pressed")}
              onCallPress={() => console.log("Audio call pressed")}
            />
          </View>

          {/* CHAT CONTAINER */}
          <View style={styles.chatContainer}>
            <View style={styles.listContainer}>
              <FlatList
                data={messages}
                inverted
                style={styles.flatList}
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
                        onDeleteMessage={handleDeleteMessage}
                        onOpenMedia={(mediaUrl, mediaType) =>
                          setViewer({ uri: mediaUrl, type: mediaType })
                        }
                        onForwardMedia={(mediaUrl, mediaType) =>
                          router.push({
                            // @ts-expect-error typed-routes registry regenerates on next expo start
                            pathname: "/(main)/ForwardPicker",
                            params: {
                              mediaUrl,
                              mediaType,
                            },
                          })
                        }
                        onSaveToGallery={saveToGallery}
                      />
                    </View>
                  );
                }}
                keyExtractor={(item, index) => item._id ?? `message-${index}`}
              />
            </View>

            {/* FULLSCREEN MEDIA VIEWER (one instance serves every bubble) */}
            <VideoPlayerModal
              source={viewer?.type === "video" ? viewer.uri : null}
              onClose={() => setViewer(null)}
            />

            <Modal
              visible={viewer?.type === "image"}
              transparent
              animationType="fade"
              statusBarTranslucent
              onRequestClose={() => setViewer(null)}
            >
              <View
                style={[
                  styles.viewerBackground,
                  { paddingTop: insets.top, paddingBottom: insets.bottom },
                ]}
              >
                <TouchableOpacity
                  style={styles.viewerBackdrop}
                  activeOpacity={1}
                  onPress={() => setViewer(null)}
                >
                  <View style={styles.imageCardWrapper}>
                    <TouchableOpacity
                      style={styles.viewerCloseButton}
                      onPress={() => setViewer(null)}
                      hitSlop={10}
                    >
                      <Icon.XIcon size={20} color="#FFFFFF" weight="bold" />
                    </TouchableOpacity>

                    <Image
                      source={
                        viewer?.type === "image"
                          ? { uri: viewer.uri }
                          : undefined
                      }
                      resizeMode="cover"
                      style={styles.fullScreenImage}
                    />
                  </View>
                </TouchableOpacity>
              </View>
            </Modal>

            {/* COMPOSER */}
            <View
              style={[
                styles.footer,
                {
                  paddingBottom: composerBottomInset,
                  transform: [{ translateY: -composerKeyboardOffset }],
                },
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
              {attachMenuOpen && !canSend && (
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

              <View style={styles.composerWrapper}>
                <View style={styles.pill}>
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

                <Pressable
                  style={({ pressed }) => [styles.roundButton, pressed && { opacity: 0.85 }]}
                  disabled={loading}
                  onPress={() => (canSend ? SendChat() : setAttachMenuOpen((o) => !o))}
                  accessibilityLabel={canSend ? "Send" : "Attach"}
                >
                  {loading ? (
                    <ActivityIndicator color={mocha.onCaramel} />
                  ) : canSend ? (
                    <Icon.PaperPlaneTiltIcon size={VerticalScale(24)} color={mocha.onCaramel} weight="fill" />
                  ) : (
                    <Icon.PlusIcon size={VerticalScale(26)} color={mocha.onCaramel} weight="bold" />
                  )}
                </Pressable>
              </View>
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
    paddingLeft: scale(18),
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

  viewerBackground: {
    flex: 1,
    backgroundColor: "rgba(0, 0, 0, 0.65)",
    justifyContent: "center",
    alignItems: "center",
  },

  viewerBackdrop: {
    flex: 1,
    width: "100%",
    justifyContent: "space-around",
    alignItems: "center",
    paddingHorizontal: scale(17),
  },

  imageCardWrapper: {
    width: "100%",
    maxHeight: "90%",
    borderRadius: VerticalScale(20),
    overflow: "hidden",
    position: "relative",
  },

  viewerCloseButton: {
    position: "absolute",
    top: VerticalScale(12),
    right: scale(12),
    zIndex: 10,
    padding: scale(6),
    borderRadius: VerticalScale(16),
    backgroundColor: "rgba(0,0,0,0.5)",
  },

  fullScreenImage: {
    width: "100%",
    height: "100%",
    minHeight: VerticalScale(320),
  },
});
