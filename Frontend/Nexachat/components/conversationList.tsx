import { Pressable, StyleSheet, Text, View } from "react-native";
import React from "react";
import Avatar from "./Avatar";
import moment from "moment";
import { ConversationListItemProps } from "@/types";
import { useAuth } from "@/context/authcontext";
import { fonts, mocha } from "@/constants/theme";
import { VerticalScale } from "@/utils/styling";

/** "now", "12 min", "3:05 PM", "Dec 22", "Dec 22, 2025" */
export const formatListTime = (iso?: string | null): string => {
  if (!iso) return "";
  const m = moment(iso);
  const now = moment();
  const mins = now.diff(m, "minutes");
  if (mins < 1) return "now";
  if (mins < 60) return `${mins} min`;
  if (m.isSame(now, "day")) return m.format("h:mm A");
  if (m.isSame(now, "year")) return m.format("MMM D");
  return m.format("MMM D, YYYY");
};

const MyConversationList = ({
  item,
  showDivider,
  router,
  online = false,
}: ConversationListItemProps) => {
  const { user: CurrentUser } = useAuth();

  const lastMessage: any = item.lastMessage;
  const isDirect = item.type == "direct";
  const other = isDirect
    ? item.participants.find((p) => String(p._id) !== String(CurrentUser?.id))
    : null;
  const avatar = isDirect ? other?.avatar : item.avatar;
  const title = isDirect ? other?.name : item.name;

  // The backend field is `attachment` (+ `attachmentType`), content is `content`.
  const preview = (): string => {
    if (!lastMessage) return "Say Hi 👋";
    if (lastMessage.attachment) {
      return lastMessage.attachmentType === "video" ? "🎥 Video" : "📷 Photo";
    }
    return lastMessage.content ?? "";
  };

  // Group previews start with the sender's first name ("You" for your own).
  // lastMessage comes in two shapes: from the server list `senderId: {_id, name}`,
  // live from a socket message `sender: {id, name}`.
  const senderPrefix = (): string => {
    if (isDirect || !lastMessage) return "";
    const senderId = String(lastMessage.sender?.id ?? lastMessage.senderId?._id ?? lastMessage.senderId ?? "");
    if (senderId && senderId === String(CurrentUser?.id)) return "You: ";
    const name: string | undefined = lastMessage.sender?.name ?? lastMessage.senderId?.name;
    return name ? `${name.split(" ")[0]}: ` : "";
  };

  const unread = item.unreadCount ?? 0;

  const open = () => {
    router.push({
      pathname: "/(main)/Chatting",
      params: {
        id: item._id,
        name: item.name,
        avatar: item.avatar,
        type: item.type,
        participants: JSON.stringify(item.participants),
      },
    });
  };

  return (
    <View>
      <Pressable
        onPress={open}
        style={({ pressed }) => [styles.row, pressed && { opacity: 0.7 }]}
      >
        <View>
          <Avatar uri={avatar ?? null} size={52} isGroup={item.type == "group"} />
          {online && <View style={styles.onlineDot} />}
        </View>
        <View style={{ flex: 1, gap: 3 }}>
          <View style={styles.line}>
            <Text style={styles.name} numberOfLines={1}>
              {title}
            </Text>
            {!!lastMessage && (
              <Text style={styles.time}>{formatListTime(lastMessage.createdAt)}</Text>
            )}
          </View>
          <View style={styles.line}>
            <Text
              style={[styles.preview, unread > 0 && styles.previewUnread]}
              numberOfLines={1}
            >
              {senderPrefix()}
              {preview()}
            </Text>
            {unread > 0 && (
              <View style={styles.badge}>
                <Text style={styles.badgeText}>{unread > 99 ? "99+" : unread}</Text>
              </View>
            )}
          </View>
        </View>
      </Pressable>
      {showDivider && <View style={styles.divider} />}
    </View>
  );
};

export default MyConversationList;

const styles = StyleSheet.create({
  row: {
    gap: 12,
    paddingVertical: VerticalScale(12),
    flexDirection: "row",
    alignItems: "center",
  },
  line: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  name: { flex: 1, color: "#FFFFFF", fontFamily: fonts.bold, fontSize: VerticalScale(16) },
  time: { color: mocha.textMuted, fontFamily: fonts.medium, fontSize: VerticalScale(12) },
  preview: { flex: 1, color: mocha.textMuted, fontFamily: fonts.regular, fontSize: VerticalScale(14) },
  previewUnread: { color: "#FFFFFF", fontFamily: fonts.semibold },
  badge: {
    minWidth: 20,
    height: 20,
    borderRadius: 10,
    paddingHorizontal: 6,
    backgroundColor: mocha.badge,
    alignItems: "center",
    justifyContent: "center",
  },
  badgeText: { color: "#FFFFFF", fontFamily: fonts.bold, fontSize: 11 },
  onlineDot: {
    position: "absolute",
    top: 0,
    right: 0,
    width: 12,
    height: 12,
    borderRadius: 6,
    backgroundColor: mocha.online,
    borderWidth: 2,
    borderColor: "#2A1812",
  },
  divider: { height: StyleSheet.hairlineWidth, backgroundColor: "rgba(255,255,255,0.14)" },
});
