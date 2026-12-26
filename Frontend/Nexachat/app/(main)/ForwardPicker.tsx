import React, { useCallback, useMemo, useRef, useState } from "react";
import {
  FlatList,
  KeyboardAvoidingView,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { Stack, useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import * as Icon from "phosphor-react-native";

import Avatar from "@/components/Avatar";
import CaramelButton from "@/components/CaramelButton";
import SearchField from "@/components/SearchField";
import { showDialog, showToast } from "@/components/ThemedDialog";
import { fonts, mocha } from "@/constants/theme";
import { useAuth } from "@/context/authcontext";
import { ReadyToUploadMedia } from "@/services/imageService";
import { enqueueMessage, waitForOutcome } from "@/services/outbox";
import { formatVoiceTime, resampleWaveform } from "@/services/voice/voiceShared";
import Waveform from "@/components/voice/Waveform";
import { getconversation } from "@/socket/socketEvents";
import { ConversationProps, ResponseProps, VoiceMetaProps } from "@/types";
import { VerticalScale } from "@/utils/styling";
import { videoPosterUrl } from "@/utils/media";

/*
 * ============================================================
 * Send To / Forward To
 * ============================================================
 *
 * Two entry points share this screen:
 *   - Home camera:  { localUri, mediaType: "image" }  -> "Send To"
 *     The captured photo is previewed here (original aspect ratio, on a
 *     blurred, darkened copy of itself) with an optional caption, and is
 *     uploaded ONCE when Send is pressed.
 *   - Chat "Forward": { mediaUrl, mediaType, messageId [, voice] } -> "Forward To"
 *     The server copies the media of `messageId` (forwardOf) after
 *     checking this user can still see it; voice messages keep their
 *     duration and waveform and show a compact preview here.
 *     Already uploaded; nothing is uploaded again.
 *
 * Send: one outbox message per selected chat (clientMessageId, so a
 * double tap or a retry can never duplicate), then the real outcome of
 * each is awaited and reported honestly — all sent, some failed, or
 * queued until the connection is back.
 * ============================================================
 */

const ForwardPicker = () => {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { user: currentUser } = useAuth();
  const { mediaUrl, localUri, mediaType, messageId, voice: voiceParam } = useLocalSearchParams<{
    mediaUrl?: string;
    localUri?: string;
    mediaType?: string;
    messageId?: string;
    voice?: string;
  }>();

  const kind: "image" | "video" | "audio" =
    mediaType === "video" ? "video" : mediaType === "audio" ? "audio" : "image";
  const isVoice = kind === "audio";
  const voice = useMemo<VoiceMetaProps | null>(() => {
    if (!voiceParam) return null;
    try {
      const v = JSON.parse(voiceParam);
      return v && typeof v.durationMs === "number" ? (v as VoiceMetaProps) : null;
    } catch {
      return null;
    }
  }, [voiceParam]);
  const isCapture = !!localUri && !mediaUrl;
  const previewUri = isVoice
    ? null
    : localUri || (kind === "video" ? videoPosterUrl(mediaUrl) : mediaUrl) || null;

  const [conversations, setConversations] = useState<ConversationProps[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState<string[]>([]);
  const [caption, setCaption] = useState("");
  const [sending, setSending] = useState(false);
  const sendingRef = useRef(false);
  const [aspect, setAspect] = useState(1);

  useFocusEffect(
    useCallback(() => {
      const onList = (res: ResponseProps) => {
        if (res.success) setConversations(res.data);
        setLoaded(true);
      };
      getconversation(onList);
      getconversation(null);
      return () => getconversation(onList, true);
    }, [])
  );

  const titleOf = (item: ConversationProps) => {
    if (item.type === "group") return item.name || "Group";
    const other = item.participants?.find((p) => String(p._id) !== String(currentUser?.id));
    return other?.name || "Direct chat";
  };
  const avatarOf = (item: ConversationProps) => {
    if (item.type === "group") return item.avatar ?? null;
    const other = item.participants?.find((p) => String(p._id) !== String(currentUser?.id));
    return other?.avatar ?? null;
  };
  const defaultAvatarOf = (item: ConversationProps) => {
    if (item.type === "group") return null;
    const other = item.participants?.find((p) => String(p._id) !== String(currentUser?.id));
    return other?.defaultAvatarId ?? null;
  };
  const subtitleOf = (item: ConversationProps) => {
    if (item.type === "group") return `Group · ${item.participants?.length ?? 0} members`;
    const other = item.participants?.find((p) => String(p._id) !== String(currentUser?.id));
    return other?.email ?? "";
  };

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return conversations;
    return conversations.filter(
      (c) => titleOf(c).toLowerCase().includes(q) || subtitleOf(c).toLowerCase().includes(q)
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [conversations, query]);

  const toggle = (id: string) =>
    setSelected((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));

  const send = async () => {
    // a second tap while sending does nothing
    if (sendingRef.current || selected.length === 0) return;
    sendingRef.current = true;
    setSending(true);

    try {
      // 1. the media: uploaded once, reused for every recipient
      let remoteUrl = mediaUrl ?? null;
      if (!remoteUrl && localUri) {
        const uploaded = await ReadyToUploadMedia(
          { uri: localUri },
          "message-attachment",
          kind === "audio" ? "image" : kind
        );
        if (!uploaded?.success || !uploaded.data) {
          await showDialog({
            title: "Upload failed",
            message: "The photo couldn't be uploaded, so nothing was sent. Check your connection and try again.",
          });
          return;
        }
        remoteUrl = String(uploaded.data);
      }
      if (!remoteUrl) return;

      // 2. one message per chat, each idempotent by its clientMessageId
      const targets = conversations.filter((c) => selected.includes(c._id));
      const queued = targets.map((c) => ({
        conversation: c,
        item: enqueueMessage({
          conversationId: c._id,
          content: isVoice ? "" : caption.trim(),
          attachment: remoteUrl,
          attachmentType: kind,
          voice: isVoice ? voice : null,
          // forwarding: the server takes the media from the original
          forwardOf: messageId || null,
        }),
      }));

      // 3. what really happened
      const results = await Promise.all(
        queued.map(async (q) => ({
          name: titleOf(q.conversation),
          outcome: await waitForOutcome(q.item.clientMessageId),
        }))
      );
      const sent = results.filter((r) => r.outcome === "sent");
      const failed = results.filter((r) => r.outcome === "failed");
      const waiting = results.filter((r) => r.outcome === "queued");

      if (failed.length === 0 && waiting.length === 0) {
        showToast(sent.length === 1 ? `Sent to ${sent[0].name}` : `Sent to ${sent.length} chats`);
      } else {
        const lines = [
          sent.length > 0 ? `Sent to ${sent.length} of ${results.length}.` : null,
          failed.length > 0
            ? `Not sent to ${failed.map((r) => r.name).join(", ")} — you can retry it from that chat.`
            : null,
          waiting.length > 0
            ? `Waiting for a connection: ${waiting.map((r) => r.name).join(", ")}. It will be sent automatically.`
            : null,
        ].filter(Boolean);
        await showDialog({
          title: sent.length === 0 && failed.length > 0 ? "Not sent" : "Partly sent",
          message: lines.join("\n\n"),
        });
      }
      router.back();
    } finally {
      sendingRef.current = false;
      setSending(false);
    }
  };

  const count = selected.length;
  const title = isCapture ? "Send To" : "Forward To";

  const renderRow = ({ item, index }: { item: ConversationProps; index: number }) => {
    const on = selected.includes(item._id);
    return (
      <>
        <Pressable
          testID={`recipient-${item._id}`}
          onPress={() => toggle(item._id)}
          disabled={sending}
          accessibilityRole="checkbox"
          accessibilityState={{ checked: on }}
          accessibilityLabel={titleOf(item)}
          style={({ pressed }) => [styles.row, on && styles.rowOn, pressed && { opacity: 0.8 }]}
        >
          <Avatar
            uri={avatarOf(item)}
            defaultAvatarId={defaultAvatarOf(item)}
            size={46}
            isGroup={item.type === "group"}
          />
          <View style={styles.rowText}>
            <Text style={styles.rowTitle} numberOfLines={1}>
              {titleOf(item)}
            </Text>
            {!!subtitleOf(item) && (
              <Text style={styles.rowSubtitle} numberOfLines={1}>
                {subtitleOf(item)}
              </Text>
            )}
          </View>
          <View style={[styles.check, on && styles.checkOn]}>
            {on && <Icon.CheckIcon size={14} color={mocha.onCaramel} weight="bold" />}
          </View>
        </Pressable>
        {index < visible.length - 1 && <View style={styles.separator} />}
      </>
    );
  };

  return (
    <LinearGradient colors={["#2A1812", "#1C120E", "#160E0B"]} style={styles.root}>
      <Stack.Screen options={{ presentation: "modal", headerShown: false }} />
      <KeyboardAvoidingView style={{ flex: 1 }} behavior="padding">
        {/* HEADER */}
        <View style={[styles.header, { paddingTop: insets.top + VerticalScale(8) }]}>
          <Pressable
            onPress={() => router.back()}
            hitSlop={10}
            accessibilityLabel="Back"
            style={({ pressed }) => [styles.roundBtn, pressed && { opacity: 0.7 }]}
          >
            <Icon.CaretLeftIcon size={20} color={mocha.accentLight} weight="bold" />
          </Pressable>
          <View style={{ flex: 1 }}>
            <Text style={styles.title}>{title}</Text>
            <Text style={styles.subtitle}>
              {count > 0 ? `${count} selected` : "Choose one or more chats"}
            </Text>
          </View>
        </View>

        {/* VOICE PREVIEW: compact, with its duration */}
        {isVoice && (
          <View style={styles.voicePreview} testID="voice-forward-preview">
            <View style={styles.voiceIcon}>
              <Icon.MicrophoneIcon size={18} color={mocha.onCaramel} weight="fill" />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.voiceTitle}>Voice message</Text>
              <Text style={styles.voiceSub}>{formatVoiceTime(voice?.durationMs ?? 0)}</Text>
            </View>
            {voice && (
              <Waveform
                bars={resampleWaveform(voice.waveform, 24)}
                width={110}
                height={24}
                progress={null}
                playedColor="#F4BF80"
                idleColor="rgba(244,191,128,0.6)"
              />
            )}
          </View>
        )}

        {/* MEDIA PREVIEW: original aspect ratio on a blurred, darkened copy */}
        {!!previewUri && (
          <View style={styles.previewCard} testID="media-preview">
            <Image source={previewUri} style={StyleSheet.absoluteFill} contentFit="cover" blurRadius={40} />
            <View style={[StyleSheet.absoluteFill, styles.previewDim]} />
            <Image
              source={previewUri}
              contentFit="contain"
              onLoad={(e) => {
                const { width, height } = e.source;
                if (width > 0 && height > 0) setAspect(width / height);
              }}
              style={[styles.previewImage, { aspectRatio: aspect }]}
            />
            {kind === "video" && (
              <View style={styles.playBadge} pointerEvents="none">
                <Icon.PlayIcon size={20} color="#FFF5EB" weight="fill" />
              </View>
            )}
          </View>
        )}

        <View style={styles.searchWrap}>
          <SearchField value={query} onChangeText={setQuery} placeholder="Search chats" />
        </View>

        <FlatList
          data={visible}
          keyExtractor={(item) => item._id}
          renderItem={renderRow}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          contentContainerStyle={styles.listContent}
          ListEmptyComponent={
            loaded ? (
              <Text style={styles.empty}>
                {query ? "No chats match your search" : "No conversations yet"}
              </Text>
            ) : null
          }
        />

        {/* BOTTOM ACTIONS */}
        <View style={[styles.bottom, { paddingBottom: Math.max(insets.bottom, VerticalScale(12)) }]}>
          {!isVoice && (
          <TextInput
            value={caption}
            onChangeText={setCaption}
            placeholder="Add a caption…"
            placeholderTextColor={mocha.textFaint}
            selectionColor={mocha.accent}
            style={styles.caption}
            editable={!sending}
            maxLength={1000}
          />
          )}
          <CaramelButton
            title={count > 0 ? `Send${count > 1 ? ` to ${count}` : ""}` : "Send"}
            onPress={send}
            disabled={count === 0}
            loading={sending}
            right={!sending ? <Icon.PaperPlaneTiltIcon size={18} color={mocha.onCaramel} weight="fill" /> : undefined}
            style={styles.sendButton}
          />
        </View>
      </KeyboardAvoidingView>
    </LinearGradient>
  );
};

export default ForwardPicker;

const styles = StyleSheet.create({
  root: { flex: 1 },
  header: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingHorizontal: 20,
    paddingBottom: VerticalScale(10),
  },
  roundBtn: {
    width: 42,
    height: 42,
    borderRadius: 21,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: mocha.glassFill,
    borderWidth: 1,
    borderColor: mocha.glassBorderCaramel,
  },
  title: { color: mocha.text, fontFamily: fonts.bold, fontSize: VerticalScale(20) },
  subtitle: { color: mocha.textMuted, fontFamily: fonts.medium, fontSize: VerticalScale(12), marginTop: 1 },
  previewCard: {
    marginHorizontal: 20,
    height: VerticalScale(210),
    borderRadius: 22,
    overflow: "hidden",
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: "#80583C",
    backgroundColor: "#302019",
  },
  previewDim: { backgroundColor: "rgba(22,14,11,0.55)" },
  voicePreview: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    marginHorizontal: 16,
    marginBottom: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderRadius: 18,
    backgroundColor: "rgba(52,30,22,0.72)",
    borderWidth: 1,
    borderColor: "rgba(199,124,59,0.45)",
  },
  voiceIcon: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: "#D58E50",
    alignItems: "center",
    justifyContent: "center",
  },
  voiceTitle: { color: "#FFFFFF", fontFamily: fonts.semibold, fontSize: 14 },
  voiceSub: { color: mocha.textMuted, fontFamily: fonts.medium, fontSize: 12, marginTop: 1 },
  previewImage: { height: "100%", maxWidth: "100%" },
  playBadge: {
    position: "absolute",
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: "rgba(22,14,11,0.6)",
    alignItems: "center",
    justifyContent: "center",
  },
  searchWrap: { paddingHorizontal: 20, paddingTop: VerticalScale(14), paddingBottom: VerticalScale(6) },
  listContent: { paddingHorizontal: 20, paddingBottom: VerticalScale(12) },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingVertical: VerticalScale(10),
    paddingHorizontal: 10,
    borderRadius: 16,
  },
  rowOn: { backgroundColor: "rgba(199,124,59,0.14)" },
  rowText: { flex: 1, gap: 2 },
  rowTitle: { color: mocha.text, fontFamily: fonts.bold, fontSize: VerticalScale(15) },
  rowSubtitle: { color: mocha.textMuted, fontFamily: fonts.regular, fontSize: VerticalScale(12) },
  check: {
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: "rgba(255,255,255,0.35)",
    alignItems: "center",
    justifyContent: "center",
  },
  checkOn: { backgroundColor: "#C77C3B", borderColor: "#F4BF80" },
  separator: { height: StyleSheet.hairlineWidth, backgroundColor: "rgba(255,255,255,0.12)", marginLeft: 68 },
  empty: { color: mocha.textMuted, fontFamily: fonts.medium, textAlign: "center", marginTop: VerticalScale(30) },
  bottom: {
    paddingHorizontal: 20,
    paddingTop: VerticalScale(10),
    gap: VerticalScale(10),
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: "rgba(255,255,255,0.12)",
    backgroundColor: "rgba(22,14,11,0.92)",
  },
  caption: {
    minHeight: VerticalScale(44),
    paddingHorizontal: 16,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: mocha.glassBorderCaramel,
    backgroundColor: mocha.glassFill,
    color: mocha.text,
    fontFamily: fonts.medium,
    fontSize: VerticalScale(14),
  },
  sendButton: { alignSelf: "stretch" },
});
