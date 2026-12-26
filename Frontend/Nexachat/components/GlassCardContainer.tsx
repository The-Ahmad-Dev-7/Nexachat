import React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import * as Icon from "phosphor-react-native";
import { fonts, mocha } from "@/constants/theme";
import { VerticalScale } from "@/utils/styling";
import BackButton from "./BackButton";
import Avatar from "./Avatar";
import GlassSurface from "./GlassSurface";

/** Floating glass chat header: back, ringed avatar, name + status, video and call. */
interface GlassCardContainerProps {
  name: string;
  /** members for a group, "Online" for a direct chat, or empty */
  subtitle?: string;
  avatar?: string | null;
  /** the other person's assigned default picture (direct chats) */
  defaultAvatarId?: string | null;
  isGroup?: boolean;
  onVideoPress?: () => void;
  onCallPress?: () => void;
}

const GlassCardContainer = ({
  name,
  subtitle,
  avatar,
  defaultAvatarId = null,
  isGroup = false,
  onVideoPress,
  onCallPress,
}: GlassCardContainerProps) => (
  <GlassSurface blur intensity={35} caramel style={styles.card}>
    <View style={styles.tint} />
    <BackButton iconsize={22} color="#FFFFFF" style={styles.back} />

    <View style={styles.ring}>
      <Avatar size={42} uri={avatar ?? null} defaultAvatarId={defaultAvatarId} isGroup={isGroup} />
    </View>

    <View style={styles.info}>
      <Text numberOfLines={1} style={styles.name}>
        {name}
      </Text>
      {!!subtitle && (
        <Text numberOfLines={1} style={styles.subtitle}>
          {subtitle}
        </Text>
      )}
    </View>

    <Pressable
      onPress={onVideoPress}
      accessibilityLabel="Video call"
      style={({ pressed }) => [styles.action, pressed && { opacity: 0.7 }]}
    >
      <Icon.VideoCamera size={VerticalScale(19)} color={mocha.accentLight} />
    </Pressable>
    <Pressable
      onPress={onCallPress}
      accessibilityLabel="Call"
      style={({ pressed }) => [styles.action, pressed && { opacity: 0.7 }]}
    >
      <Icon.Phone size={VerticalScale(19)} color={mocha.accentLight} />
    </Pressable>
  </GlassSurface>
);

export default GlassCardContainer;

const styles = StyleSheet.create({
  card: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingVertical: VerticalScale(10),
    paddingHorizontal: 14,
    borderRadius: 32,
    borderColor: "rgba(243,210,179,0.5)",
  },
  tint: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: "rgba(80,48,38,0.45)",
  },
  back: { paddingRight: 2 },
  ring: {
    padding: 2,
    borderRadius: 999,
    borderWidth: 2,
    borderColor: mocha.accentLight,
  },
  info: { flex: 1, minWidth: 0 },
  name: { color: "#FFFFFF", fontFamily: fonts.bold, fontSize: VerticalScale(16) },
  subtitle: { color: mocha.textMuted, fontFamily: fonts.medium, fontSize: VerticalScale(12), marginTop: 1 },
  action: {
    width: VerticalScale(40),
    height: VerticalScale(40),
    borderRadius: VerticalScale(20),
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: mocha.glassBorderCaramel,
    backgroundColor: "rgba(255,255,255,0.06)",
  },
});
