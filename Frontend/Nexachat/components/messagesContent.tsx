import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import React from "react";
import { Image } from "expo-image";
import * as Icon from "phosphor-react-native";

import { fonts, mocha, radius } from "@/constants/theme";
import { scale, VerticalScale } from "@/utils/styling";
import { MessageProps } from "@/types";
import { useAuth } from "@/context/authcontext";
import { haptic } from "@/utils/haptics";
import { videoPosterUrl } from "@/utils/media";
import { useMessageStatus, type DeliveryStatus } from "@/socket/receipts";

import Avatar from "./Avatar";
import DownloadButton from "./DownloadButton";
import MessageStatusIcon from "./MessageStatusIcon";
import Typos from "./typos";
import VoiceMessageBubble from "./voice/VoiceMessageBubble";

/*
 * ============================================================
 * MessagesContent — one chat bubble
 * ============================================================
 *
 * Pure presentation: renders text / image / video according to
 * `attachmentType`, the delivery ticks of the user's own messages,
 * the "deleted" placeholder, and outbox states (pending / failed).
 * Every action (menu, viewers, retry) belongs to the chat screen.
 * ============================================================
 */

interface MessagesContentProps {
  item: MessageProps;
  isDirect: boolean;
  onLongPressMessage?: (item: MessageProps) => void;
  onOpenMedia?: (
    mediaUrl: string,
    mediaType: "image" | "video"
  ) => void;
  onRetry?: (clientMessageId: string) => void;
}

const MessagesContent = ({
  item,
  isDirect,
  onLongPressMessage,
  onOpenMedia,
  onRetry,
}: MessagesContentProps) => {
  const { user: currentUser } = useAuth();

  const attachmentType: "image" | "video" =
    item.attachmentType === "video" ? "video" : "image";
  const isVideo = attachmentType === "video";

  const isMe = String(currentUser?.id) === String(item?.sender?.id);
  const isLocal = !!item.local;
  const deleted = item.deleted === true;

  // own server messages: snapshot from the server, raised by live updates
  const liveStatus = useMessageStatus(isLocal ? undefined : item._id, item.status);
  const status: DeliveryStatus = isLocal
    ? (item.local as DeliveryStatus)
    : liveStatus ?? "sent";

  const handleLongPress = () => {
    haptic("tap");
    onLongPressMessage?.(item);
  };

  const posterUrl = isVideo && !isLocal ? videoPosterUrl(item.attachment) : null;
  const isVoice = item.attachmentType === "audio" && !deleted;

  return (
    <View style={[styles.column, isMe ? styles.myMessage : styles.theirMessage]}>
      {isVoice ? (
        <View style={isMe ? styles.myMessage : styles.theirMessage}>
          {!isMe && !isDirect && (
            <Typos size={11} fontWeight="600" color={mocha.accent} style={styles.voiceSender}>
              {item.sender?.name}
            </Typos>
          )}
          <VoiceMessageBubble
            item={item}
            isMe={isMe}
            status={status}
            onLongPress={handleLongPress}
            uploadProgress={item.uploadProgress ?? null}
          />
        </View>
      ) : (
      <View
        style={[
          styles.messageContainer,
          isMe ? styles.myMessage : styles.theirMessage,
        ]}
      >
        {!isMe && !isDirect && (
          <Avatar
            uri={item?.sender?.avatar || null}
            defaultAvatarId={item?.sender?.defaultAvatarId}
            size={25}
            style={styles.messageAvatar}
          />
        )}

        {/* LONG PRESS CONTAINER */}
        <Pressable
          testID={`bubble-${item._id}`}
          onLongPress={handleLongPress}
          delayLongPress={300}
          style={({ pressed }) => [
            styles.messageBubble,
            isMe ? styles.myBubble : styles.theirBubble,
            deleted && (isMe ? styles.myDeletedBubble : styles.theirDeletedBubble),
            pressed && { opacity: 0.85 },
          ]}
        >
          {!isMe && !isDirect && (
            <Typos
              size={11}
              fontWeight="600"
              color={mocha.accent}
            >
              {item.sender?.name}
            </Typos>
          )}

          {deleted ? (
            <View style={styles.deletedRow} testID="deleted-placeholder">
              <Icon.ProhibitIcon size={15} color={isMe ? "rgba(255,245,235,0.75)" : "#BBA79A"} />
              <Text style={[styles.deletedText, isMe && { color: "rgba(255,245,235,0.8)" }]}>
                This message was deleted.
              </Text>
            </View>
          ) : (
            <>
              {/* ATTACHMENT */}
              {!!item.attachment && (
                <Pressable
                  onPress={() =>
                    !isLocal &&
                    onOpenMedia &&
                    onOpenMedia(item.attachment as string, attachmentType)
                  }
                  onLongPress={handleLongPress}
                  delayLongPress={300}
                  style={({ pressed }) => [{ opacity: pressed ? 0.9 : 1 }]}
                >
                  <View style={styles.attachmentWrapper}>
                    {isVideo ? (
                      <>
                        {/* RN Image cannot decode an .mp4; show Cloudinary's still frame */}
                        {posterUrl ? (
                          <Image
                            source={posterUrl}
                            contentFit="cover"
                            style={styles.attachment}
                            transition={100}
                          />
                        ) : (
                          <View style={[styles.attachment, styles.videoFallback]} />
                        )}

                        <View style={styles.playOverlay} pointerEvents="none">
                          <View style={styles.playCircle}>
                            {isLocal ? (
                              <Icon.VideoCameraIcon size={24} color="#FFFFFF" weight="fill" />
                            ) : (
                              <Icon.PlayIcon size={26} color="#FFFFFF" weight="fill" />
                            )}
                          </View>
                        </View>
                      </>
                    ) : (
                      <Image
                        source={item.attachment}
                        contentFit="cover"
                        style={styles.attachment}
                        transition={100}
                      />
                    )}

                    {isLocal ? (
                      status === "pending" && (
                        <View style={styles.uploadOverlay} pointerEvents="none">
                          <ActivityIndicator color="#FFF5EB" />
                        </View>
                      )
                    ) : (
                      /* shared control: same state as the full-screen viewer's button */
                      <DownloadButton
                        url={item.attachment}
                        kind={attachmentType}
                        size={VerticalScale(30)}
                        style={styles.downloadButton}
                      />
                    )}
                  </View>
                </Pressable>
              )}

              {/* TEXT CONTENT */}
              {!!item.content && (
                <Typos
                  color={isMe ? mocha.onCaramel : "#FFFFFF"}
                  size={15}
                  fontWeight="500"
                  style={styles.messageText}
                >
                  {item.content}
                </Typos>
              )}
            </>
          )}

          {/* ticks: own messages only */}
          {isMe && !deleted && (
            <View style={styles.metaRow}>
              <MessageStatusIcon status={status} />
            </View>
          )}
        </Pressable>
      </View>
      )}

      {isMe && status === "failed" && item.clientMessageId && (
        <Pressable
          testID="retry-send"
          onPress={() => onRetry?.(item.clientMessageId as string)}
          hitSlop={8}
          style={({ pressed }) => [styles.retryRow, pressed && { opacity: 0.7 }]}
          accessibilityRole="button"
          accessibilityLabel="Message not sent. Tap to retry"
        >
          <Icon.ArrowClockwiseIcon size={14} color="#E06C60" weight="bold" />
          <Text style={styles.retryText}>Not sent · Tap to retry</Text>
        </Pressable>
      )}
    </View>
  );
};

export default MessagesContent;

const styles = StyleSheet.create({
  column: {
    maxWidth: "88%",
    gap: 4,
  },
  voiceSender: { marginLeft: 12, marginBottom: 2 },
  metaRow: {
    flexDirection: "row",
    alignSelf: "flex-end",
    alignItems: "center",
    marginTop: 1,
    marginRight: -4,
  },
  deletedRow: { flexDirection: "row", alignItems: "center", gap: 6 },
  deletedText: {
    color: "#BBA79A",
    fontFamily: fonts.medium,
    fontStyle: "italic",
    fontSize: 14,
  },
  myDeletedBubble: {
    backgroundColor: "rgba(184,123,75,0.32)",
    borderColor: "rgba(233,185,140,0.45)",
  },
  theirDeletedBubble: {
    backgroundColor: "rgba(48,32,25,0.6)",
  },
  uploadOverlay: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    borderRadius: radius._10,
    backgroundColor: "rgba(22,14,11,0.45)",
    alignItems: "center",
    justifyContent: "center",
  },
  retryRow: {
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "flex-end",
    gap: 5,
    paddingHorizontal: 4,
  },
  retryText: { color: "#E06C60", fontFamily: fonts.semibold, fontSize: 12 },
  messageContainer: {
    flexDirection: "row",
    alignItems: "flex-end",
    gap: scale(5),
    maxWidth: "100%",
  },
  myMessage: {
    alignSelf: "flex-end",
  },
  theirMessage: {
    alignSelf: "flex-start",
  },
  messageAvatar: {
    alignSelf: "flex-end",
    marginBottom: VerticalScale(2),
  },
  messageBubble: {
    maxWidth: "100%",
    paddingHorizontal: scale(16),
    paddingVertical: VerticalScale(10),
    borderRadius: VerticalScale(22),
    borderWidth: 1,
    gap: VerticalScale(3),
  },
  // sent: caramel
  myBubble: {
    backgroundColor: "#B87B4B",
    borderColor: "#E9B98C",
  },
  // received: translucent dark with a caramel border
  theirBubble: {
    backgroundColor: "rgba(52,30,22,0.72)",
    borderColor: mocha.glassBorderCaramel,
  },
  messageText: {
    lineHeight: VerticalScale(20),
    fontFamily: fonts.medium,
  },
  attachment: {
    height: VerticalScale(220),
    width: scale(220),
    borderRadius: radius._10,
    marginBottom: VerticalScale(2),
  },
  videoFallback: { backgroundColor: "#302019" },
  attachmentWrapper: {
    position: "relative",
  },
  playOverlay: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    justifyContent: "center",
    alignItems: "center",
  },
  playCircle: {
    width: VerticalScale(48),
    height: VerticalScale(48),
    borderRadius: VerticalScale(24),
    backgroundColor: "rgba(0,0,0,0.55)",
    justifyContent: "center",
    alignItems: "center",
  },
  downloadButton: {
    position: "absolute",
    right: scale(8),
    bottom: VerticalScale(8),
    width: VerticalScale(30),
    height: VerticalScale(30),
    borderRadius: VerticalScale(15),
    backgroundColor: "rgba(0,0,0,0.55)",
    justifyContent: "center",
    alignItems: "center",
  },
});