import { LinearGradient } from "expo-linear-gradient";
import * as Icon from "phosphor-react-native";
import React, { useEffect, useState } from "react";
import { Animated, Easing, Pressable, StyleSheet, Text, View } from "react-native";
import { Gesture, GestureDetector } from "react-native-gesture-handler";

import { fonts, mocha } from "@/constants/theme";
import type { FinishedRecording, VoiceRecorderApi } from "@/hooks/useVoiceRecorder";
import { seekVoice, stopVoiceFor, toggleVoice, useVoicePlayback } from "@/services/voice/voicePlayer";
import { formatRecordingTime, formatVoiceTime } from "@/services/voice/voiceShared";
import { VerticalScale } from "@/utils/styling";

import Waveform from "./Waveform";

/*
 * ============================================================
 * Composer with voice recording
 * ============================================================
 *   idle, empty input   [pill (children)] [mic]
 *   idle, text / media  [pill (children)] [send]
 *   holding the mic     [● 00:03  ‹ Slide to cancel] [mic, lock above]
 *   locked / paused     panel: timer + live bars, Delete · Pause/Resume · Stop · Send
 *   preview             panel: play, seekable waveform, Delete · Send
 *
 * Gesture (one pan on the mic, active from touch-down):
 *   release            send (if long enough)
 *   slide left 110 dp  cancel: recorder stopped, file deleted
 *   slide up 80 dp     lock: hands-free recording
 * Cancel and lock are exclusive: whichever threshold is crossed first wins.
 * ============================================================
 */

export const CANCEL_DISTANCE = 110;
export const LOCK_DISTANCE = 80;

const PREVIEW_ID = "voice-preview";

interface Props {
  recorder: VoiceRecorderApi;
  /** text or media in the composer: show Send instead of the mic */
  showSend: boolean;
  sendButton: React.ReactNode;
  onSendVoice: (rec: FinishedRecording) => void;
  /** the normal input pill */
  children: React.ReactNode;
}

const SwapIn = ({ children }: { children: React.ReactNode }) => {
  const v = useState(() => new Animated.Value(0.6))[0];
  useEffect(() => {
    Animated.spring(v, { toValue: 1, useNativeDriver: true, speed: 28, bounciness: 6 }).start();
  }, [v]);
  return (
    <Animated.View style={{ transform: [{ scale: v }], opacity: v.interpolate({ inputRange: [0.6, 1], outputRange: [0.3, 1] }) }}>
      {children}
    </Animated.View>
  );
};

const RecordingDot = () => {
  const v = useState(() => new Animated.Value(1))[0];
  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(v, { toValue: 0.25, duration: 550, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
        Animated.timing(v, { toValue: 1, duration: 550, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [v]);
  return <Animated.View style={[styles.dot, { opacity: v }]} testID="recording-indicator" />;
};

const VoiceComposer = ({ recorder, showSend, sendButton, onSendVoice, children }: Props) => {
  const { phase } = recorder;
  const slideX = useState(() => new Animated.Value(0))[0];
  const slideY = useState(() => new Animated.Value(0))[0];

  const holding = phase === "holding" || phase === "starting";

  const resetSlides = () => {
    slideX.setValue(0);
    slideY.setValue(0);
  };

  const mic = Gesture.Pan()
    .runOnJS(true)
    .minDistance(0)
    .shouldCancelWhenOutside(false)
    .onBegin(() => {
      resetSlides();
      void recorder.begin();
    })
    .onUpdate((e) => {
      // once cancelled or locked, the finger no longer matters
      if (!recorder.isHolding()) return;
      const x = Math.min(0, e.translationX);
      const y = Math.min(0, e.translationY);
      slideX.setValue(Math.max(-CANCEL_DISTANCE, x));
      slideY.setValue(Math.max(-LOCK_DISTANCE, y));
      if (x <= -CANCEL_DISTANCE) {
        resetSlides();
        void recorder.cancel();
      } else if (y <= -LOCK_DISTANCE) {
        resetSlides();
        recorder.lock();
      }
    })
    .onFinalize(() => {
      resetSlides();
      // only a recording still being held is sent on release
      void recorder.release().then((rec) => {
        if (rec) onSendVoice(rec);
      });
    })
    .withTestId("mic-gesture");

  // ---------------------------------------------------- hands-free panel
  if (phase === "locked" || phase === "paused" || phase === "preview") {
    return <LockedPanel recorder={recorder} onSendVoice={onSendVoice} />;
  }

  const cancelOpacity = slideX.interpolate({
    inputRange: [-CANCEL_DISTANCE, 0],
    outputRange: [0.25, 1],
    extrapolate: "clamp",
  });
  const lockLift = slideY.interpolate({
    inputRange: [-LOCK_DISTANCE, 0],
    outputRange: [-18, 0],
    extrapolate: "clamp",
  });

  return (
    <View style={styles.row}>
      {holding ? (
        <View style={styles.strip} testID="recording-strip">
          <RecordingDot />
          <Text style={styles.timer} testID="recording-timer">
            {formatRecordingTime(recorder.durationMs)}
          </Text>
          <Animated.View
            style={[styles.slideHint, { opacity: cancelOpacity, transform: [{ translateX: slideX }] }]}
          >
            <Icon.CaretLeftIcon size={14} color={mocha.textMuted} weight="bold" />
            <Text style={styles.slideText}>Slide to cancel</Text>
          </Animated.View>
        </View>
      ) : (
        children
      )}

      <View>
        {holding && (
          <Animated.View style={[styles.lockHint, { transform: [{ translateY: lockLift }] }]} testID="lock-hint">
            <Icon.LockSimpleIcon size={16} color={mocha.accent} weight="fill" />
            <Icon.CaretUpIcon size={12} color={mocha.textMuted} weight="bold" />
          </Animated.View>
        )}
        {showSend && !holding ? (
          <SwapIn key="send">{sendButton}</SwapIn>
        ) : (
          <SwapIn key="mic">
            <GestureDetector gesture={mic}>
              <View
                style={[styles.micButton, holding && styles.micActive]}
                accessible
                accessibilityRole="button"
                accessibilityLabel="Hold to record a voice message"
                testID="mic-button"
              >
                <LinearGradient
                  colors={mocha.caramel}
                  locations={mocha.caramelLocations}
                  style={StyleSheet.absoluteFill}
                />
                <Icon.MicrophoneIcon size={VerticalScale(24)} color={mocha.onCaramel} weight="fill" />
              </View>
            </GestureDetector>
          </SwapIn>
        )}
      </View>
    </View>
  );
};

// ------------------------------------------------------------------ panel

const PanelButton = ({
  label,
  onPress,
  children,
  primary,
  testID,
}: {
  label: string;
  onPress: () => void;
  children: React.ReactNode;
  primary?: boolean;
  testID?: string;
}) => (
  <Pressable
    onPress={onPress}
    hitSlop={6}
    accessibilityRole="button"
    accessibilityLabel={label}
    testID={testID}
    style={({ pressed }) => [primary ? styles.panelSend : styles.panelButton, pressed && { opacity: 0.75 }]}
  >
    {primary && (
      <LinearGradient colors={mocha.caramel} locations={mocha.caramelLocations} style={StyleSheet.absoluteFill} />
    )}
    {children}
  </Pressable>
);

const LockedPanel = ({
  recorder,
  onSendVoice,
}: {
  recorder: VoiceRecorderApi;
  onSendVoice: (rec: FinishedRecording) => void;
}) => {
  const { phase, preview } = recorder;
  const [waveW, setWaveW] = useState(0);
  const snap = useVoicePlayback(PREVIEW_ID);

  const send = () => {
    stopVoiceFor(PREVIEW_ID);
    void recorder.takeForSending().then((rec) => {
      if (rec) onSendVoice(rec);
    });
  };

  const previewSrc = preview
    ? { messageId: PREVIEW_ID, uri: preview.uri, durationMs: preview.durationMs, reportListened: false }
    : null;

  const seek = Gesture.Tap()
    .runOnJS(true)
    .onEnd((e, ok) => {
      if (ok && previewSrc && waveW > 0) {
        void seekVoice(previewSrc, (Math.max(0, Math.min(1, e.x / waveW))) * previewSrc.durationMs);
      }
    })
    .withTestId("preview-wave");

  const progress =
    preview && snap.durationMs > 0 ? Math.min(1, snap.positionMs / (snap.durationMs || preview.durationMs)) : 0;

  return (
    <View style={styles.panel} testID="voice-panel">
      <View style={styles.panelTop}>
        {phase === "preview" && preview ? (
          <>
            <Pressable
              onPress={() => previewSrc && void toggleVoice(previewSrc)}
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel={snap.playing ? "Pause preview" : "Play preview"}
              testID="preview-play"
            >
              {snap.playing ? (
                <Icon.PauseIcon size={26} color={mocha.accent} weight="fill" />
              ) : (
                <Icon.PlayIcon size={26} color={mocha.accent} weight="fill" />
              )}
            </Pressable>
            <GestureDetector gesture={seek}>
              <View style={styles.panelWave} onLayout={(e) => setWaveW(Math.floor(e.nativeEvent.layout.width))}>
                <Waveform
                  bars={preview.waveform}
                  width={waveW}
                  height={30}
                  progress={progress}
                  playedColor="#F4BF80"
                  idleColor="rgba(230,200,170,0.36)"
                  knobColor="#FFE3B0"
                />
              </View>
            </GestureDetector>
            <Text style={styles.panelTime} testID="preview-time">
              {snap.active
                ? `${formatVoiceTime(snap.positionMs)} / ${formatVoiceTime(preview.durationMs)}`
                : formatVoiceTime(preview.durationMs)}
            </Text>
          </>
        ) : (
          <>
            {phase === "paused" ? (
              <Icon.PauseCircleIcon size={18} color="#E06C60" weight="fill" />
            ) : (
              <RecordingDot />
            )}
            <Text style={styles.timer} testID="recording-timer">
              {formatRecordingTime(recorder.durationMs)}
            </Text>
            <View style={styles.panelWave} onLayout={(e) => setWaveW(Math.floor(e.nativeEvent.layout.width))}>
              <Waveform
                bars={recorder.liveLevels.length ? recorder.liveLevels : [0.05]}
                width={Math.min(waveW, Math.max(1, recorder.liveLevels.length) * 6)}
                height={28}
                progress={null}
                playedColor="#F4BF80"
                idleColor="#F4BF80"
                testID="live-waveform"
              />
            </View>
          </>
        )}
      </View>

      <View style={styles.panelBottom}>
        <PanelButton
          label="Delete recording"
          onPress={() => {
            stopVoiceFor(PREVIEW_ID);
            void recorder.cancel();
          }}
          testID="voice-delete"
        >
          <Icon.TrashIcon size={22} color="#E06C60" />
        </PanelButton>

        {phase === "locked" && (
          <PanelButton label="Pause recording" onPress={recorder.pause} testID="voice-pause">
            <Icon.PauseIcon size={22} color={mocha.accent} weight="fill" />
          </PanelButton>
        )}
        {phase === "paused" && (
          <PanelButton label="Resume recording" onPress={recorder.resume} testID="voice-resume">
            <Icon.MicrophoneIcon size={22} color="#E06C60" weight="fill" />
          </PanelButton>
        )}
        {(phase === "locked" || phase === "paused") && (
          <PanelButton label="Stop and listen" onPress={() => void recorder.stopToPreview()} testID="voice-stop">
            <Icon.StopIcon size={20} color={mocha.accentLight} weight="fill" />
          </PanelButton>
        )}

        <PanelButton label="Send voice message" onPress={send} primary testID="voice-send">
          <Icon.PaperPlaneTiltIcon size={22} color={mocha.onCaramel} weight="fill" />
        </PanelButton>
      </View>
    </View>
  );
};

export default VoiceComposer;

const BTN = VerticalScale(52);

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "flex-end", gap: 10 },
  strip: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    minHeight: VerticalScale(54),
    paddingHorizontal: 18,
    borderRadius: VerticalScale(27),
    backgroundColor: "rgba(40,22,16,0.72)",
    borderWidth: 1,
    borderColor: "rgba(199,124,59,0.35)",
    overflow: "hidden",
  },
  dot: { width: 10, height: 10, borderRadius: 5, backgroundColor: "#E0564B" },
  timer: {
    color: "#FFFFFF",
    fontFamily: fonts.semibold,
    fontSize: 15,
    fontVariant: ["tabular-nums"],
    minWidth: 48,
  },
  slideHint: { flex: 1, flexDirection: "row", alignItems: "center", justifyContent: "flex-end", gap: 4 },
  slideText: { color: mocha.textMuted, fontFamily: fonts.medium, fontSize: 13.5 },
  lockHint: {
    position: "absolute",
    bottom: BTN + 12,
    alignSelf: "center",
    width: 34,
    paddingVertical: 8,
    borderRadius: 17,
    alignItems: "center",
    gap: 2,
    backgroundColor: "rgba(40,22,16,0.85)",
    borderWidth: 1,
    borderColor: "rgba(199,124,59,0.4)",
  },
  micButton: {
    width: BTN,
    height: BTN,
    borderRadius: BTN / 2,
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
    borderWidth: 1,
    borderColor: "#F0C49A",
  },
  micActive: { transform: [{ scale: 1.18 }] },
  panel: {
    borderRadius: 24,
    paddingHorizontal: 14,
    paddingTop: 12,
    paddingBottom: 10,
    backgroundColor: "rgba(40,22,16,0.82)",
    borderWidth: 1,
    borderColor: "rgba(199,124,59,0.4)",
    gap: 10,
  },
  panelTop: { flexDirection: "row", alignItems: "center", gap: 10, minHeight: 34 },
  panelWave: { flex: 1, height: 30, justifyContent: "center", alignItems: "flex-end" },
  panelTime: { color: mocha.textMuted, fontFamily: fonts.medium, fontSize: 12, fontVariant: ["tabular-nums"] },
  panelBottom: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  panelButton: {
    width: 46,
    height: 46,
    borderRadius: 23,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(22,14,11,0.45)",
  },
  panelSend: {
    width: 50,
    height: 50,
    borderRadius: 25,
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
    borderWidth: 1,
    borderColor: "#F0C49A",
  },
});
