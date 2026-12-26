import React, { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, StatusBar, StyleSheet, Text, View, useWindowDimensions } from "react-native";
import { Image } from "expo-image";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useCloseWhenDeleted } from "@/hooks/useCloseWhenDeleted";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import Animated, {
  FadeIn,
  FadeOut,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";
import { fonts } from "@/constants/theme";
import { dialogColors } from "@/components/ThemedDialog";
import MediaViewerHeader from "@/components/MediaViewerHeader";
import { clamp, containSize, maxPan } from "@/utils/media";

/*
 * ============================================================
 * ImageViewer: full-screen chat photo
 * ============================================================
 * - original file, contain fit (never stretched/cropped), any orientation
 * - same photo, natively blurred + darkened, fills the background
 * - pinch zoom 1x-5x, double-tap 2.5x at the tapped point / back to 1x,
 *   pan only while zoomed and clamped so the photo never leaves the screen
 * - single tap hides/shows the header
 * - pushed on top of Chatting, so back (header or hardware) returns to the
 *   untouched conversation (same scroll position, no reload)
 * ============================================================
 */

const MAX_SCALE = 5;
const DOUBLE_TAP_SCALE = 2.5;
const TIMING = { duration: 220 };

const ImageViewer = () => {
  const router = useRouter();
  const { uri, sender, createdAt, messageId } = useLocalSearchParams<{
    uri: string;
    sender?: string;
    createdAt?: string;
    messageId?: string;
  }>();
  const { width: W, height: H } = useWindowDimensions();

  const [natural, setNatural] = useState<{ w: number; h: number } | null>(null);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [controls, setControls] = useState(true);

  const fit = containSize(natural?.w ?? W, natural?.h ?? H, W, H);
  // shared copies for the UI-thread gesture math
  const fitW = useSharedValue(fit.width);
  const fitH = useSharedValue(fit.height);
  useEffect(() => {
    fitW.value = fit.width;
    fitH.value = fit.height;
  }, [fit.width, fit.height, fitW, fitH]);

  const scale = useSharedValue(1);
  const savedScale = useSharedValue(1);
  const tx = useSharedValue(0);
  const ty = useSharedValue(0);
  const savedTx = useSharedValue(0);
  const savedTy = useSharedValue(0);

  const toggleControls = useCallback(() => setControls((c) => !c), []);
  const close = useCallback(() => router.back(), [router]);

  // deleted while open: leave the viewer
  useCloseWhenDeleted(messageId, close);

  const clampTranslation = () => {
    "worklet";
    const mx = maxPan(fitW.value, scale.value, W);
    const my = maxPan(fitH.value, scale.value, H);
    tx.value = clamp(tx.value, -mx, mx);
    ty.value = clamp(ty.value, -my, my);
  };

  const reset = () => {
    "worklet";
    scale.value = withTiming(1, TIMING);
    tx.value = withTiming(0, TIMING);
    ty.value = withTiming(0, TIMING);
    savedScale.value = 1;
    savedTx.value = 0;
    savedTy.value = 0;
  };

  const pinch = Gesture.Pinch()
    .onUpdate((e) => {
      scale.value = clamp(savedScale.value * e.scale, 1, MAX_SCALE);
      clampTranslation();
    })
    .onEnd(() => {
      if (scale.value < 1.02) {
        reset();
        return;
      }
      savedScale.value = scale.value;
      clampTranslation();
      savedTx.value = tx.value;
      savedTy.value = ty.value;
    });

  // Pan does nothing at 1x, so a stray drag can never fling the photo away.
  const pan = Gesture.Pan()
    .averageTouches(true)
    .onUpdate((e) => {
      if (scale.value <= 1) return;
      const mx = maxPan(fitW.value, scale.value, W);
      const my = maxPan(fitH.value, scale.value, H);
      tx.value = clamp(savedTx.value + e.translationX, -mx, mx);
      ty.value = clamp(savedTy.value + e.translationY, -my, my);
    })
    .onEnd(() => {
      savedTx.value = tx.value;
      savedTy.value = ty.value;
    });

  const doubleTap = Gesture.Tap()
    .numberOfTaps(2)
    .maxDelay(260)
    .onEnd((e) => {
      if (scale.value > 1.01) {
        reset();
        return;
      }
      const s = DOUBLE_TAP_SCALE;
      // keep the tapped point under the finger
      const mx = maxPan(fitW.value, s, W);
      const my = maxPan(fitH.value, s, H);
      const nx = clamp((W / 2 - e.x) * (s - 1), -mx, mx);
      const ny = clamp((H / 2 - e.y) * (s - 1), -my, my);
      scale.value = withTiming(s, TIMING);
      tx.value = withTiming(nx, TIMING);
      ty.value = withTiming(ny, TIMING);
      savedScale.value = s;
      savedTx.value = nx;
      savedTy.value = ny;
    });

  const singleTap = Gesture.Tap()
    .numberOfTaps(1)
    .onEnd(() => {
      scheduleOnRN(toggleControls);
    });

  const gesture = Gesture.Simultaneous(pinch, pan, Gesture.Exclusive(doubleTap, singleTap));

  const imageStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: tx.value }, { translateY: ty.value }, { scale: scale.value }],
  }));

  if (!uri) {
    return (
      <View style={[styles.root, styles.center]}>
        <Text style={styles.error}>This photo is not available.</Text>
      </View>
    );
  }

  return (
    <View style={styles.root}>
      <StatusBar barStyle="light-content" translucent backgroundColor="transparent" hidden={!controls} />

      {/* blurred, darkened copy of the same photo (native bitmap blur) */}
      <Image
        source={{ uri }}
        style={StyleSheet.absoluteFill}
        contentFit="cover"
        blurRadius={45}
        testID="media-backdrop"
        transition={150}
        accessible={false}
      />
      <View style={[StyleSheet.absoluteFill, styles.overlay]} pointerEvents="none" />

      <GestureDetector gesture={gesture}>
        <View style={styles.stage} collapsable={false} testID="image-viewer-stage">
          <Animated.View style={[{ width: fit.width, height: fit.height }, imageStyle]}>
            <Image
              testID="image-viewer-photo"
              source={{ uri }}
              style={styles.fill}
              contentFit="contain"
              transition={120}
              accessibilityLabel={sender ? `Photo from ${sender}` : "Photo"}
              onLoad={(e) => {
                const { width, height } = e.source ?? {};
                if (width && height) setNatural({ w: width, h: height });
                setLoading(false);
              }}
              onError={() => {
                setLoading(false);
                setFailed(true);
              }}
            />
          </Animated.View>
        </View>
      </GestureDetector>

      {loading && (
        <View style={[StyleSheet.absoluteFill, styles.center]} pointerEvents="none">
          <ActivityIndicator color={dialogColors.accent} size="large" />
        </View>
      )}
      {failed && (
        <View style={[StyleSheet.absoluteFill, styles.center]} pointerEvents="none">
          <Text style={styles.error}>The photo could not be loaded.</Text>
        </View>
      )}

      {controls && (
        <Animated.View entering={FadeIn.duration(150)} exiting={FadeOut.duration(150)} style={styles.headerHost}>
          <MediaViewerHeader url={uri} kind="image" sender={sender} createdAt={createdAt} onBack={close} />
        </Animated.View>
      )}
    </View>
  );
};

export default ImageViewer;

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: "#160E0B" },
  overlay: { backgroundColor: "rgba(22,14,11,0.55)" },
  stage: { flex: 1, alignItems: "center", justifyContent: "center", overflow: "hidden" },
  fill: { width: "100%", height: "100%" },
  center: { alignItems: "center", justifyContent: "center" },
  headerHost: { position: "absolute", top: 0, left: 0, right: 0 },
  error: { color: dialogColors.textMuted, fontFamily: fonts.medium, fontSize: 14 },
});
