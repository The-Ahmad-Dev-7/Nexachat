import React from "react";
import { ActivityIndicator, Pressable, StyleProp, StyleSheet, Text, View, ViewStyle } from "react-native";
import * as Icon from "phosphor-react-native";
import { fonts } from "@/constants/theme";
import { dialogColors, showToast } from "@/components/ThemedDialog";
import {
  downloadMediaToGallery,
  MediaKind,
  useMediaDownload,
} from "@/services/mediaDownloadService";
import { haptic } from "@/utils/haptics";

/*
 * One download control for a chat media URL. Idle arrow ->
 * spinner with real % -> check (saved) | warning (failed, tap to
 * retry) | lock (permission denied, tap to ask again).
 * State is shared per URL, so the bubble and the viewers agree.
 */

type Props = {
  url: string;
  kind: MediaKind;
  size?: number;
  style?: StyleProp<ViewStyle>;
  /** larger, labelled variant for viewer headers */
  variant?: "bubble" | "header";
};

const DownloadButton = ({ url, kind, size = 30, style, variant = "bubble" }: Props) => {
  const state = useMediaDownload(url);
  const busy = state.status === "downloading";

  const onPress = async () => {
    if (busy) return; // duplicate taps are ignored (the service dedupes too)
    haptic("tap");
    const result = await downloadMediaToGallery(url, kind);
    if (result.status === "failed") showToast(result.reason);
  };

  const iconSize = Math.round(size * 0.56);
  let content: React.ReactNode;
  let label = "Download";

  switch (state.status) {
    case "downloading":
      label =
        state.progress == null ? "Downloading" : `Downloading ${Math.round(state.progress * 100)}%`;
      content =
        state.progress == null ? (
          <ActivityIndicator size="small" color="#FFFFFF" />
        ) : (
          <Text style={[styles.percent, { fontSize: Math.max(9, size * 0.32) }]}>
            {Math.round(state.progress * 100)}%
          </Text>
        );
      break;
    case "saved":
      label = "Saved";
      content = <Icon.CheckIcon size={iconSize} color={dialogColors.accent} weight="bold" />;
      break;
    case "failed":
      label = "Download failed, tap to retry";
      content = <Icon.WarningIcon size={iconSize} color={dialogColors.danger} weight="bold" />;
      break;
    case "denied":
      label = "Permission needed, tap to allow";
      content = <Icon.LockSimpleIcon size={iconSize} color={dialogColors.accent} weight="bold" />;
      break;
    default:
      content = <Icon.DownloadSimpleIcon size={iconSize} color="#FFFFFF" weight="bold" />;
  }

  return (
    <Pressable
      onPress={onPress}
      disabled={busy}
      hitSlop={8}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ busy, disabled: busy }}
      style={({ pressed }) => [
        styles.base,
        { width: size, height: size, borderRadius: size / 2 },
        variant === "header" && styles.header,
        pressed && { opacity: 0.75 },
        style,
      ]}
    >
      <View style={styles.center}>{content}</View>
    </Pressable>
  );
};

export default DownloadButton;

const styles = StyleSheet.create({
  base: {
    backgroundColor: "rgba(0,0,0,0.55)",
    alignItems: "center",
    justifyContent: "center",
  },
  header: {
    backgroundColor: "rgba(28,18,14,0.72)",
    borderWidth: 1,
    borderColor: "rgba(244,191,128,0.35)",
  },
  center: { alignItems: "center", justifyContent: "center" },
  percent: { color: "#FFFFFF", fontFamily: fonts.bold },
});
