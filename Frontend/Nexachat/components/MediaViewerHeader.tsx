import React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import * as Icon from "phosphor-react-native";
import moment from "moment";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { fonts } from "@/constants/theme";
import { dialogColors } from "@/components/ThemedDialog";
import DownloadButton from "@/components/DownloadButton";
import { MediaKind } from "@/services/mediaDownloadService";

/*
 * Translucent top bar shared by the image viewer and video player:
 * back (left), sender + date (centre), download (right). Sits under
 * the status bar / cutout via live insets.
 */

type Props = {
  url: string;
  kind: MediaKind;
  sender?: string;
  createdAt?: string;
  onBack: () => void;
};

export const mediaDateLabel = (createdAt?: string): string => {
  if (!createdAt) return "";
  const at = moment(createdAt);
  if (!at.isValid()) return "";
  if (at.isSame(moment(), "day")) return `Today, ${at.format("h:mm A")}`;
  if (at.isSame(moment().subtract(1, "day"), "day")) return `Yesterday, ${at.format("h:mm A")}`;
  return at.format("MMM D, YYYY, h:mm A");
};

const MediaViewerHeader = ({ url, kind, sender, createdAt, onBack }: Props) => {
  const insets = useSafeAreaInsets();
  const date = mediaDateLabel(createdAt);

  return (
    <LinearGradient
      colors={["rgba(22,14,11,0.86)", "rgba(22,14,11,0.0)"]}
      style={[styles.bar, { paddingTop: insets.top + 8 }]}
      pointerEvents="box-none"
    >
      <Pressable
        onPress={onBack}
        hitSlop={10}
        style={({ pressed }) => [styles.round, pressed && { opacity: 0.7 }]}
        accessibilityRole="button"
        accessibilityLabel="Back to chat"
      >
        <Icon.ArrowLeftIcon size={20} color={dialogColors.text} weight="bold" />
      </Pressable>

      <View style={styles.center} pointerEvents="none">
        {!!sender && (
          <Text style={styles.sender} numberOfLines={1}>
            {sender}
          </Text>
        )}
        {!!date && (
          <Text style={styles.date} numberOfLines={1}>
            {date}
          </Text>
        )}
      </View>

      <DownloadButton url={url} kind={kind} size={40} variant="header" />
    </LinearGradient>
  );
};

export default MediaViewerHeader;

const styles = StyleSheet.create({
  bar: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingHorizontal: 14,
    paddingBottom: 18,
    zIndex: 10,
  },
  round: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(28,18,14,0.72)",
    borderWidth: 1,
    borderColor: "rgba(244,191,128,0.35)",
  },
  center: { flex: 1 },
  sender: { color: dialogColors.text, fontFamily: fonts.bold, fontSize: 15 },
  date: { color: dialogColors.textMuted, fontFamily: fonts.medium, fontSize: 12, marginTop: 1 },
});
