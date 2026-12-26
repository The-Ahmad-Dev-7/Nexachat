import { useEffect, useRef } from "react";
import * as Notifications from "expo-notifications";

import { openConversationById } from "@/services/openConversation";

/**
 * Notification tap -> the right conversation. Covers taps that launched
 * the app (cold start) and taps while it runs in the background or
 * foreground: `useLastNotificationResponse` reports both. Waits until
 * the session is restored and the first screen is chosen (`ready`).
 */
const NotificationBridge = ({ ready }: { ready: boolean }) => {
  const response = Notifications.useLastNotificationResponse();
  const handled = useRef<string | null>(null);

  useEffect(() => {
    if (!ready || !response) return;
    if (response.actionIdentifier !== Notifications.DEFAULT_ACTION_IDENTIFIER) return;

    const id = response.notification.request.identifier;
    if (handled.current === id) return;
    handled.current = id;

    const data = response.notification.request.content.data as
      | { conversationId?: unknown }
      | undefined;
    if (typeof data?.conversationId === "string") {
      void openConversationById(data.conversationId);
    }
    void Notifications.clearLastNotificationResponseAsync?.().catch(() => {});
  }, [ready, response]);

  return null;
};

export default NotificationBridge;
