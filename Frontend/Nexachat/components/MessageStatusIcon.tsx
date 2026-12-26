import React from "react";
import { View } from "react-native";
import * as Icon from "phosphor-react-native";

import type { DeliveryStatus } from "@/socket/receipts";

/*
 * Pending (clock) · Sent (single tick) · Delivered (double tick) ·
 * Read (gold double tick) · Failed (warning). Shown only on the
 * user's own messages.
 */

type Tone = "bubble" | "list";

const COLORS: Record<Tone, { idle: string; read: string; failed: string }> = {
  // on the caramel own-bubble: dark ink, read = light gold
  bubble: { idle: "rgba(26,13,8,0.62)", read: "#FFEBC4", failed: "#5A1410" },
  // on the dark chat list: muted, read = copper gold
  list: { idle: "rgba(255,255,255,0.55)", read: "#F4BF80", failed: "#E06C60" },
};

const LABEL: Record<DeliveryStatus, string> = {
  pending: "Sending",
  sent: "Sent",
  delivered: "Delivered",
  read: "Read",
  failed: "Not sent",
};

const MessageStatusIcon = ({
  status,
  size = 14,
  tone = "bubble",
}: {
  status: DeliveryStatus;
  size?: number;
  tone?: Tone;
}) => {
  const c = COLORS[tone];
  let icon: React.ReactNode;
  switch (status) {
    case "pending":
      icon = <Icon.ClockIcon size={size - 1} color={c.idle} weight="bold" />;
      break;
    case "sent":
      icon = <Icon.CheckIcon size={size} color={c.idle} weight="bold" />;
      break;
    case "delivered":
      icon = <Icon.ChecksIcon size={size + 2} color={c.idle} weight="bold" />;
      break;
    case "read":
      icon = <Icon.ChecksIcon size={size + 2} color={c.read} weight="bold" />;
      break;
    case "failed":
      icon = <Icon.WarningCircleIcon size={size} color={c.failed} weight="fill" />;
      break;
  }
  return (
    <View
      testID={`status-${status}`}
      accessible
      accessibilityLabel={LABEL[status]}
    >
      {icon}
    </View>
  );
};

export default MessageStatusIcon;
