import moment from "moment";
import * as Icon from "phosphor-react-native";
import React, { useMemo, useState } from "react";
import { ActivityIndicator, Pressable, StyleSheet, Text, useWindowDimensions, View } from "react-native";
import { Gesture, GestureDetector } from "react-native-gesture-handler";

import Avatar from "@/components/Avatar";
import MessageStatusIcon from "@/components/MessageStatusIcon";
import { fonts } from "@/constants/theme";
import { cycleVoiceRate, seekVoice, toggleVoice, useVoicePlayback } from "@/services/voice/voicePlayer";
import { formatVoiceTime, resampleWaveform, WAVEFORM_BARS } from "@/services/voice/voiceShared";
import { useListened, type DeliveryStatus } from "@/socket/receipts";
import type { MessageProps } from "@/types";
import { haptic } from "@/utils/haptics";

import Waveform from "./Waveform";

/*
 * ============================================================
 * Voice message bubble
 * ============================================================
 *   outgoing:  [avatar•mic] [play] [waveform……………]
 *                                   0:45     10:42 AM ✓✓
 *   incoming:  [play] [waveform……………] [avatar•mic]
 *                     0:32           10:43 AM
 *
 * The waveform is the one stored with the message (same bars on every
 * device). It is also the timeline: tap to jump, drag to scrub. Progress,
 * elapsed time and the play icon all follow the real player.
 * The mic badge turns gold once the message was listened to.
 * ============================================================
 */

interface Props {
  item: MessageProps;
  isMe: boolean;
  status: DeliveryStatus;
  onLongPress: () => void;
  /** 0..1 while uploading */
  uploadProgress?: number | null;
}

const MINE = {
  bg: "#B87B4B",
  border: "#E9B98C",
  played: "#FFF1D6",
  idle: "rgba(255,236,214,0.42)",
  knob: "#FFE3B0",
  icon: "#FFF5E6",
  meta: "rgba(255,245,235,0.82)",
};
const THEIRS = {
  bg: "rgba(52,30,22,0.72)",
  border: "rgba(199,124,59,0.45)",
  played: "#F4BF80",
  idle: "rgba(230,200,170,0.36)",
  knob: "#FFE3B0",
  icon: "#F4BF80",
  meta: "#BBA79A",
};

const VoiceMessageBubble = ({ item, isMe, status, onLongPress, uploadProgress = null }: Props) => {
  const { width: screenW } = useWindowDimensions();
  const theme = isMe ? MINE : THEIRS;
  const isLocal = !!item.local;
  const id = String(item._id);
  const uri = item.attachment ?? "";
  const durationMs = item.voice?.durationMs ?? 0;

  const snap = useVoicePlayback(id);
  const listened = useListened(isLocal ? undefined : id, item.listened);
  const bars = useMemo(() => resampleWaveform(item.voice?.waveform, WAVEFORM_BARS), [item.voice?.waveform]);

  // drag in progress: the bars follow the finger, the seek happens on release
  const [scrubMs, setScrubMs] = useState<number | null>(null);
  const [waveW, setWaveW] = useState(0);

  const bubbleW = Math.round(Math.min(320, Math.max(236, screenW * 0.76)));
  const shownDuration = snap.durationMs || durationMs;
  const positionMs = scrubMs ?? snap.positionMs;
  const started = snap.active || positionMs > 0;
  const progress = shownDuration > 0 && started ? Math.min(1, positionMs / shownDuration) : 0;

  const src = { messageId: id, uri, durationMs, reportListened: !isMe && !isLocal };
  const canPlay = !!uri && durationMs > 0;

  const onPlay = () => {
    if (!canPlay) return;
    haptic("tap");
    void toggleVoice(src);
  };

  const msAt = (x: number) =>
    waveW > 0 ? Math.max(0, Math.min(1, x / waveW)) * durationMs : 0;

  const tap = Gesture.Tap()
    .runOnJS(true)
    .maxDuration(280)
    .onEnd((e, ok) => {
      if (ok && canPlay) void seekVoice(src, msAt(e.x));
    });
  const pan = Gesture.Pan()
    .runOnJS(true)
    .activeOffsetX([-8, 8])
    .failOffsetY([-12, 12])
    .onStart((e) => setScrubMs(msAt(e.x)))
    .onUpdate((e) => setScrubMs(msAt(e.x)))
    .onEnd((e) => {
      if (canPlay) void seekVoice(src, msAt(e.x));
    })
    .onFinalize(() => setScrubMs(null));
  const hold = Gesture.LongPress()
    .runOnJS(true)
    .minDuration(320)
    .onStart(() => onLongPress());
  const waveGesture = Gesture.Race(pan.withTestId(`wave-pan-${id}`), hold, tap.withTestId(`wave-${id}`));

  const elapsed =
    snap.active || positionMs > 0
      ? `${formatVoiceTime(positionMs)} / ${formatVoiceTime(shownDuration)}`
      : formatVoiceTime(shownDuration);

  const avatar = (
    <View style={styles.avatarWrap}>
      <Avatar
        uri={item.sender?.avatar || null}
        defaultAvatarId={item.sender?.defaultAvatarId}
        size={38}
      />
      <View
        style={[styles.micBadge, { backgroundColor: isMe ? "#8E5A33" : "#2B1A12" }]}
        testID={listened ? "voice-listened" : "voice-unlistened"}
      >
        <Icon.MicrophoneIcon size={11} weight="fill" color={listened ? "#F4BF80" : "#CDBBAE"} />
      </View>
    </View>
  );

  const playButton = (
    <Pressable
      onPress={onPlay}
      onLongPress={onLongPress}
      delayLongPress={320}
      hitSlop={8}
      disabled={!canPlay}
      style={({ pressed }) => [styles.play, pressed && { opacity: 0.75 }]}
      accessibilityRole="button"
      accessibilityLabel={snap.playing ? "Pause voice message" : "Play voice message"}
      testID={`voice-play-${id}`}
    >
      {snap.loading && snap.active ? (
        <ActivityIndicator size="small" color={theme.icon} testID="voice-loading" />
      ) : snap.playing ? (
        <Icon.PauseIcon size={26} weight="fill" color={theme.icon} />
      ) : (
        <Icon.PlayIcon size={26} weight="fill" color={theme.icon} />
      )}
    </Pressable>
  );

  return (
    <Pressable
      onLongPress={onLongPress}
      delayLongPress={320}
      testID={`bubble-${item._id}`}
      style={[styles.bubble, { width: bubbleW, backgroundColor: theme.bg, borderColor: theme.border }]}
    >
      {item.forwarded && (
        <View style={styles.forwardedRow}>
          <Icon.ShareFatIcon size={12} color={theme.meta} weight="fill" />
          <Text style={[styles.forwarded, { color: theme.meta }]}>Forwarded</Text>
        </View>
      )}
      <View style={styles.row}>
        {isMe && avatar}
        {playButton}
        <View style={styles.middle}>
          <GestureDetector gesture={waveGesture}>
            <View
              style={styles.waveBox}
              onLayout={(e) => setWaveW(Math.floor(e.nativeEvent.layout.width))}
              accessibilityLabel={`Voice message, ${formatVoiceTime(durationMs)}`}
            >
              <Waveform
                bars={bars}
                width={waveW}
                height={30}
                progress={started ? progress : 0}
                playedColor={theme.played}
                idleColor={theme.idle}
                knobColor={theme.knob}
                testID={`voice-wave-${id}`}
              />
            </View>
          </GestureDetector>
          <View style={styles.metaRow}>
            <Text style={[styles.duration, { color: theme.meta }]} testID={`voice-time-${id}`}>
              {elapsed}
            </Text>
            {snap.active && (
              <Pressable
                onPress={() => {
                  haptic("tap");
                  cycleVoiceRate();
                }}
                hitSlop={8}
                style={styles.rateChip}
                accessibilityRole="button"
                accessibilityLabel={`Playback speed ${snap.rate}x`}
                testID="voice-rate"
              >
                <Text style={styles.rateText}>{`${snap.rate}×`}</Text>
              </Pressable>
            )}
            <View style={{ flex: 1 }} />
            <Text style={[styles.time, { color: theme.meta }]}>{moment(item.createdAt).format("h:mm A")}</Text>
            {isMe && <MessageStatusIcon status={status} />}
          </View>
          {isLocal && uploadProgress !== null && status === "pending" && (
            <View style={styles.uploadTrack} testID="voice-upload-progress">
              <View style={[styles.uploadFill, { width: `${Math.round(uploadProgress * 100)}%` }]} />
            </View>
          )}
          {snap.error && <Text style={styles.error}>{snap.error}</Text>}
        </View>
        {!isMe && avatar}
      </View>
    </Pressable>
  );
};

export default VoiceMessageBubble;

const styles = StyleSheet.create({
  bubble: {
    maxWidth: "100%",
    borderRadius: 18,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 10,
    gap: 4,
  },
  forwardedRow: { flexDirection: "row", alignItems: "center", gap: 4, marginLeft: 2 },
  forwarded: { fontFamily: fonts.medium, fontStyle: "italic", fontSize: 11 },
  row: { flexDirection: "row", alignItems: "center", gap: 8 },
  avatarWrap: { width: 40, height: 40, justifyContent: "center", alignItems: "center" },
  micBadge: {
    position: "absolute",
    right: -2,
    bottom: -2,
    width: 18,
    height: 18,
    borderRadius: 9,
    alignItems: "center",
    justifyContent: "center",
  },
  play: { width: 34, height: 40, alignItems: "center", justifyContent: "center" },
  middle: { flex: 1, minWidth: 0 },
  waveBox: { height: 30, justifyContent: "center" },
  metaRow: { flexDirection: "row", alignItems: "center", gap: 6, marginTop: 2 },
  duration: { fontFamily: fonts.medium, fontSize: 11.5, fontVariant: ["tabular-nums"] },
  time: { fontFamily: fonts.medium, fontSize: 10.5 },
  rateChip: {
    paddingHorizontal: 7,
    paddingVertical: 1,
    borderRadius: 9,
    backgroundColor: "rgba(22,14,11,0.45)",
  },
  rateText: { color: "#FFE3B0", fontFamily: fonts.semibold, fontSize: 11 },
  uploadTrack: {
    height: 3,
    borderRadius: 2,
    backgroundColor: "rgba(22,14,11,0.3)",
    marginTop: 4,
    overflow: "hidden",
  },
  uploadFill: { height: 3, backgroundColor: "#FFE3B0" },
  error: { color: "#FFB3A8", fontFamily: fonts.medium, fontSize: 11, marginTop: 2 },
});
