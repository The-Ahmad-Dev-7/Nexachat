import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  AppState,
  LayoutChangeEvent,
  Pressable,
  StatusBar,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import { useVideoPlayer, VideoView } from "expo-video";
import { useEventListener } from "expo";
import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import { useCloseWhenDeleted } from "@/hooks/useCloseWhenDeleted";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import Animated, { FadeIn, FadeOut } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import * as Icon from "phosphor-react-native";
import { fonts } from "@/constants/theme";
import { dialogColors } from "@/components/ThemedDialog";
import MediaViewerHeader from "@/components/MediaViewerHeader";
import { clamp, formatTime, videoPosterUrl } from "@/utils/media";

/*
 * ============================================================
 * VideoPlayer: dedicated full-screen chat video
 * ============================================================
 * - expo-video with OUR controls (nativeControls off): one play/pause
 *   toggle that resumes from the current position, replay at the end,
 *   buffering spinner, mute, real current time / duration
 * - draggable timeline: while the finger is down the slider follows the
 *   finger only (time updates are ignored), the seek happens on release
 * - contain fit (portrait, landscape, square) over a blurred poster frame
 *   (Cloudinary still image, NOT a second player)
 * - tap toggles controls; they auto-hide after 3 s while playing
 * - pauses when the screen loses focus or the app goes to background;
 *   the player is released on unmount, so audio never continues
 * - download uses the shared mediaDownloadService and does not touch
 *   playback
 * ============================================================
 */

const HIDE_AFTER_MS = 3000;

const VideoPlayer = () => {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { uri, sender, createdAt, messageId } = useLocalSearchParams<{
    uri: string;
    sender?: string;
    createdAt?: string;
    messageId?: string;
  }>();

  const player = useVideoPlayer(uri ?? null, (p) => {
    p.timeUpdateEventInterval = 0.25;
    p.loop = false;
    p.play();
  });

  const [isPlaying, setIsPlaying] = useState(false);
  const [status, setStatus] = useState<string>("loading");
  const [current, setCurrent] = useState(0);
  const [duration, setDuration] = useState(0);
  const [ended, setEnded] = useState(false);
  const [muted, setMuted] = useState(false);
  const [controls, setControls] = useState(true);
  const [scrubTime, setScrubTime] = useState<number | null>(null);
  const [trackWidth, setTrackWidth] = useState(0);
  const hideTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEventListener(player, "playingChange", ({ isPlaying: playing }) => {
    setIsPlaying(playing);
    if (playing) setEnded(false);
  });
  useEventListener(player, "statusChange", ({ status: s }) => {
    setStatus(s);
    if (s === "readyToPlay" && player.duration > 0) setDuration(player.duration);
  });
  useEventListener(player, "sourceLoad", ({ duration: d }) => {
    if (d > 0) setDuration(d);
  });
  useEventListener(player, "timeUpdate", ({ currentTime }) => setCurrent(currentTime));
  useEventListener(player, "playToEnd", () => {
    setEnded(true);
    setControls(true);
  });

  // leaving the player (back, another screen) or backgrounding the app: pause
  useFocusEffect(
    useCallback(() => {
      return () => {
        try {
          player.pause();
        } catch {
          // player already released
        }
      };
    }, [player])
  );
  useEffect(() => {
    const sub = AppState.addEventListener("change", (state) => {
      if (state !== "active") player.pause();
    });
    return () => sub.remove();
  }, [player]);

  // auto-hide while playing; paused/ended keeps them up
  useEffect(() => {
    if (hideTimer.current) clearTimeout(hideTimer.current);
    if (controls && isPlaying && scrubTime === null) {
      hideTimer.current = setTimeout(() => setControls(false), HIDE_AFTER_MS);
    }
    return () => {
      if (hideTimer.current) clearTimeout(hideTimer.current);
    };
  }, [controls, isPlaying, scrubTime]);

  // the player is a native object: mutate it through a ref, in handlers only
  const playerRef = useRef(player);
  useEffect(() => {
    playerRef.current = player;
  }, [player]);

  const togglePlay = () => {
    if (ended) {
      playerRef.current.currentTime = 0;
      setCurrent(0);
      setEnded(false);
      player.play();
      return;
    }
    if (player.playing) player.pause();
    else player.play(); // continues from the current position
  };

  const toggleMute = () => {
    const p = playerRef.current;
    p.muted = !p.muted;
    setMuted(p.muted);
  };

  const seekTo = (seconds: number) => {
    const t = clamp(seconds, 0, duration || 0);
    // a method call, so the scrub gesture never touches a ref or mutates the player
    player.seekBy(t - player.currentTime);
    setCurrent(t);
    if (ended && t < duration) setEnded(false);
  };

  const timeAt = (x: number) =>
    trackWidth > 0 && duration > 0 ? clamp(x / trackWidth, 0, 1) * duration : 0;

  // timeline gestures run on the JS thread (simple, and the slider is tiny)
  const scrub = Gesture.Pan()
    .runOnJS(true)
    .minDistance(0)
    .hitSlop({ vertical: 14 })
    .onBegin((e) => setScrubTime(timeAt(e.x)))
    .onUpdate((e) => setScrubTime(timeAt(e.x)))
    .onEnd((e) => seekTo(timeAt(e.x)))
    .onFinalize(() => setScrubTime(null));

  const close = () => router.back();

  // deleted while open: stop playback and leave
  useCloseWhenDeleted(messageId, close, () => player.pause());
  const shown = scrubTime ?? current;
  const progress = duration > 0 ? clamp(shown / duration, 0, 1) : 0;
  const poster = videoPosterUrl(uri);
  const buffering = status === "loading" || status === "idle";

  if (!uri) {
    return (
      <View style={[styles.root, styles.center]}>
        <Text style={styles.error}>This video is not available.</Text>
      </View>
    );
  }

  return (
    <View style={styles.root}>
      <StatusBar barStyle="light-content" translucent backgroundColor="transparent" hidden={!controls} />

      {/* blurred poster frame behind the video */}
      {poster ? (
        <Image source={{ uri: poster }} style={StyleSheet.absoluteFill} contentFit="cover" blurRadius={45} accessible={false} testID="media-backdrop" />
      ) : (
        <LinearGradient colors={["#302019", "#160E0B"]} style={StyleSheet.absoluteFill} />
      )}
      <View style={[StyleSheet.absoluteFill, styles.overlay]} pointerEvents="none" />

      <Pressable
        style={StyleSheet.absoluteFill}
        onPress={() => setControls((c) => !c)}
        accessibilityLabel={controls ? "Hide controls" : "Show controls"}
        testID="video-stage"
      >
        <VideoView
          player={player}
          style={StyleSheet.absoluteFill}
          contentFit="contain"
          nativeControls={false}
          pointerEvents="none"
        />
      </Pressable>

      {buffering && !ended && (
        <View style={[StyleSheet.absoluteFill, styles.center]} pointerEvents="none">
          <ActivityIndicator size="large" color={dialogColors.accent} />
        </View>
      )}
      {status === "error" && (
        <View style={[StyleSheet.absoluteFill, styles.center]} pointerEvents="none">
          <Text style={styles.error}>The video could not be played.</Text>
        </View>
      )}

      {controls && (
        <>
          <Animated.View entering={FadeIn.duration(150)} exiting={FadeOut.duration(150)} style={styles.headerHost}>
            <MediaViewerHeader url={uri} kind="video" sender={sender} createdAt={createdAt} onBack={close} />
          </Animated.View>

          {!buffering && status !== "error" && (
            <Animated.View
              entering={FadeIn.duration(150)}
              exiting={FadeOut.duration(150)}
              style={[StyleSheet.absoluteFill, styles.center]}
              pointerEvents="box-none"
            >
              <Pressable
                onPress={togglePlay}
                style={({ pressed }) => [styles.bigButton, pressed && { opacity: 0.8 }]}
                accessibilityRole="button"
                accessibilityLabel={ended ? "Replay" : isPlaying ? "Pause" : "Play"}
                testID="video-big-toggle"
              >
                {ended ? (
                  <Icon.ArrowCounterClockwiseIcon size={34} color={dialogColors.surface} weight="bold" />
                ) : isPlaying ? (
                  <Icon.PauseIcon size={34} color={dialogColors.surface} weight="fill" />
                ) : (
                  <Icon.PlayIcon size={34} color={dialogColors.surface} weight="fill" />
                )}
              </Pressable>
            </Animated.View>
          )}

          <Animated.View entering={FadeIn.duration(150)} exiting={FadeOut.duration(150)} style={styles.bottomHost}>
            <LinearGradient
              colors={["rgba(22,14,11,0)", "rgba(22,14,11,0.9)"]}
              style={[styles.bottom, { paddingBottom: insets.bottom + 14 }]}
            >
              <Pressable
                onPress={togglePlay}
                hitSlop={10}
                accessibilityRole="button"
                accessibilityLabel={ended ? "Replay" : isPlaying ? "Pause" : "Play"}
                testID="video-small-toggle"
              >
                {ended ? (
                  <Icon.ArrowCounterClockwiseIcon size={22} color={dialogColors.text} weight="bold" />
                ) : isPlaying ? (
                  <Icon.PauseIcon size={22} color={dialogColors.text} weight="fill" />
                ) : (
                  <Icon.PlayIcon size={22} color={dialogColors.text} weight="fill" />
                )}
              </Pressable>

              <Text style={styles.time} testID="video-current">{formatTime(shown)}</Text>

              <GestureDetector gesture={scrub}>
                <View
                  style={styles.trackHit}
                  onLayout={(e: LayoutChangeEvent) => setTrackWidth(e.nativeEvent.layout.width)}
                  accessibilityRole="adjustable"
                  accessibilityLabel="Video position"
                  accessibilityValue={{ min: 0, max: Math.round(duration), now: Math.round(shown) }}
                  testID="video-track"
                >
                  <View style={styles.track}>
                    <View style={[styles.trackFill, { width: `${progress * 100}%` }]} />
                  </View>
                  <View style={[styles.thumb, { left: progress * trackWidth - 8 }]} />
                </View>
              </GestureDetector>

              <Text style={styles.time} testID="video-duration">{formatTime(duration)}</Text>

              <Pressable
                onPress={toggleMute}
                hitSlop={10}
                accessibilityRole="button"
                accessibilityLabel={muted ? "Unmute" : "Mute"}
              >
                {muted ? (
                  <Icon.SpeakerSlashIcon size={20} color={dialogColors.text} weight="bold" />
                ) : (
                  <Icon.SpeakerHighIcon size={20} color={dialogColors.text} weight="bold" />
                )}
              </Pressable>
            </LinearGradient>
          </Animated.View>
        </>
      )}
    </View>
  );
};

export default VideoPlayer;

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: "#160E0B" },
  overlay: { backgroundColor: "rgba(22,14,11,0.6)" },
  center: { alignItems: "center", justifyContent: "center" },
  headerHost: { position: "absolute", top: 0, left: 0, right: 0 },
  bottomHost: { position: "absolute", left: 0, right: 0, bottom: 0 },
  bottom: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingHorizontal: 16,
    paddingTop: 28,
  },
  bigButton: {
    width: 72,
    height: 72,
    borderRadius: 36,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(244,191,128,0.92)",
  },
  time: {
    color: dialogColors.text,
    fontFamily: fonts.semibold,
    fontSize: 12,
    minWidth: 38,
    textAlign: "center",
    fontVariant: ["tabular-nums"],
  },
  trackHit: { flex: 1, height: 32, justifyContent: "center" },
  track: {
    height: 4,
    borderRadius: 2,
    backgroundColor: "rgba(255,245,235,0.25)",
    overflow: "hidden",
  },
  trackFill: { height: 4, backgroundColor: dialogColors.copper },
  thumb: {
    position: "absolute",
    top: 8,
    width: 16,
    height: 16,
    borderRadius: 8,
    backgroundColor: dialogColors.accent,
  },
  error: { color: dialogColors.textMuted, fontFamily: fonts.medium, fontSize: 14 },
});
