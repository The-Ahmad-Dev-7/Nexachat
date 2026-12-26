/*
 * ============================================================
 * Push notifications (device side)
 * ============================================================
 *
 * Delivery itself is remote push: the backend sends through the Expo
 * push service, which hands Android notifications to FCM. This module:
 *   - asks for permission once ("Stay Connected"), never on every launch
 *   - registers this device's Expo push token with the backend, and
 *     removes it on logout
 *   - creates the Android channels the backend picks from (sound /
 *     vibration preferences)
 *   - suppresses the banner only for the chat that is open on screen
 *   - opens the right conversation when a notification is tapped
 *   - clears a conversation's notifications once it is read or deleted
 *
 * Requirements outside this code (see BOOKMARK.md): an Android build
 * with Firebase configured (google-services.json) and the FCM V1 key
 * uploaded to EAS. Without them getExpoPushTokenAsync fails and this
 * module reports "unavailable" instead of pretending.
 * ============================================================
 */

import * as Notifications from "expo-notifications";
import * as Device from "expo-device";
import Constants from "expo-constants";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { Linking, Platform } from "react-native";

import { apiRequest } from "@/services/chatApi";
import { showDialog } from "@/components/ThemedDialog";

const PROMPTED_KEY = "nexachat.notifications.prompted.v1";
const DEVICE_TOKEN_KEY = "nexachat.notifications.deviceToken.v1";

// Expo Go has no remote push on Android (SDK 53+)
const isExpoGo = Constants.executionEnvironment === "storeClient";

/* ------------------------------------------------------------ foreground */

let activeConversationId: string | null = null;

/** The chat currently on screen (null when none). */
export const setActiveConversation = (conversationId: string | null): void => {
  activeConversationId = conversationId;
};

Notifications.setNotificationHandler({
  handleNotification: async (notification) => {
    const data = (notification.request.content.data ?? {}) as { conversationId?: string };
    // already reading that chat: the message is on screen, no banner
    const onScreen = !!data.conversationId && data.conversationId === activeConversationId;
    return {
      shouldShowBanner: !onScreen,
      shouldShowList: !onScreen,
      shouldPlaySound: !onScreen,
      shouldSetBadge: false,
    };
  },
});

/* ------------------------------------------------------------ channels */

export const ensureChannels = async (): Promise<void> => {
  if (Platform.OS !== "android") return;
  const base = {
    importance: Notifications.AndroidImportance.HIGH,
    lightColor: "#C77C3B",
    showBadge: true,
  };
  const pattern = [0, 220, 120, 220];
  // the backend picks one of these per recipient (services/push.ts)
  await Notifications.setNotificationChannelAsync("messages", {
    ...base,
    name: "Messages",
    sound: "default",
    enableVibrate: true,
    vibrationPattern: pattern,
  });
  await Notifications.setNotificationChannelAsync("messages_sound", {
    ...base,
    name: "Messages (sound, no vibration)",
    sound: "default",
    enableVibrate: false,
  });
  await Notifications.setNotificationChannelAsync("messages_vibrate", {
    ...base,
    name: "Messages (vibration, no sound)",
    sound: null,
    enableVibrate: true,
    vibrationPattern: pattern,
  });
  await Notifications.setNotificationChannelAsync("messages_silent", {
    ...base,
    name: "Messages (silent)",
    sound: null,
    enableVibrate: false,
  });
};

/* ------------------------------------------------------------ permission */

export type PermissionState =
  | "granted"
  | "undetermined"
  /** denied, but the system will still show its dialog */
  | "denied"
  /** permanently denied: only device settings can change it */
  | "blocked"
  /** this build/device cannot receive remote push at all */
  | "unavailable";

export const getPermissionState = async (): Promise<PermissionState> => {
  if (isExpoGo || !Device.isDevice) return "unavailable";
  try {
    const p = await Notifications.getPermissionsAsync();
    if (p.granted) return "granted";
    if (p.status === "undetermined") return "undetermined";
    return p.canAskAgain ? "denied" : "blocked";
  } catch {
    return "unavailable";
  }
};

/** Shows the system dialog (Android 13+ / iOS); older Android is granted by default. */
export const requestPermission = async (): Promise<PermissionState> => {
  if (isExpoGo || !Device.isDevice) return "unavailable";
  try {
    // channels first: Android 13 shows the prompt when a channel exists
    await ensureChannels();
    const p = await Notifications.requestPermissionsAsync();
    if (p.granted) return "granted";
    return p.canAskAgain ? "denied" : "blocked";
  } catch {
    return "unavailable";
  }
};

export const openSystemSettings = (): void => {
  void Linking.openSettings();
};

/* ------------------------------------------------------------ device token */

export type RegisterResult =
  | { ok: true }
  | { ok: false; reason: "permission" | "unavailable" | "push-service" | "backend" };

/** Registers this device with the backend. Never logs the token. */
export const registerDevice = async (): Promise<RegisterResult> => {
  if ((await getPermissionState()) !== "granted") return { ok: false, reason: "permission" };

  const projectId =
    Constants.expoConfig?.extra?.eas?.projectId ?? Constants.easConfig?.projectId;
  if (!projectId) return { ok: false, reason: "unavailable" };

  let pushToken: string;
  try {
    await ensureChannels();
    pushToken = (await Notifications.getExpoPushTokenAsync({ projectId })).data;
  } catch {
    // typically: Firebase / FCM not configured in this build
    return { ok: false, reason: "push-service" };
  }

  const res = await apiRequest("POST", "/api/notifications/push-token", { pushToken });
  if (!res.ok) return { ok: false, reason: "backend" };

  await AsyncStorage.setItem(DEVICE_TOKEN_KEY, pushToken).catch(() => {});
  return { ok: true };
};

/**
 * Logout: this device stops receiving the account's notifications.
 * Must run while the session is still valid. If the request cannot be
 * made (offline), the next sign-in on this phone moves the token to the
 * new account on the server.
 */
export const unregisterDevice = async (): Promise<void> => {
  try {
    const pushToken = await AsyncStorage.getItem(DEVICE_TOKEN_KEY);
    if (pushToken) {
      await apiRequest("DELETE", "/api/notifications/push-token", { pushToken });
    }
  } catch {
    // best effort
  } finally {
    await AsyncStorage.removeItem(DEVICE_TOKEN_KEY).catch(() => {});
    try {
      await Notifications.dismissAllNotificationsAsync();
    } catch {
      // not supported here
    }
  }
};

/* ------------------------------------------------------------ first-run prompt */

/**
 * After sign-in / app start: registers silently when allowed; asks once
 * with the "Stay Connected" explanation when the user was never asked.
 */
export const setupNotificationsAfterLogin = async (): Promise<void> => {
  const state = await getPermissionState();

  if (state === "granted") {
    await registerDevice();
    return;
  }
  if (state !== "undetermined") return;

  const prompted = await AsyncStorage.getItem(PROMPTED_KEY).catch(() => null);
  if (prompted) return;
  await AsyncStorage.setItem(PROMPTED_KEY, "1").catch(() => {});

  const choice = await showDialog({
    title: "Stay Connected",
    message:
      "Enable notifications to receive new messages, photos, and videos, even when NexaChat is closed.",
    buttons: [
      { text: "Not Now", style: "cancel" },
      { text: "Enable Notifications" },
    ],
  });
  if (choice !== 1) return;

  if ((await requestPermission()) === "granted") await registerDevice();
};

/** Kept for existing callers (sign-in / sign-up). */
export async function registerAndSavePushToken(_token: string): Promise<string | null> {
  await setupNotificationsAfterLogin();
  return null;
}

/* ------------------------------------------------------------ preferences */

export interface NotificationPrefs {
  enabled: boolean;
  direct: boolean;
  group: boolean;
  sound: boolean;
  vibrate: boolean;
  preview: boolean;
}

export const fetchNotificationPrefs = async (): Promise<NotificationPrefs | null> => {
  const res = await apiRequest("GET", "/api/notifications/preferences");
  return res.ok && res.data ? (res.data as NotificationPrefs) : null;
};

export const updateNotificationPrefs = async (
  patch: Partial<NotificationPrefs>
): Promise<NotificationPrefs | null> => {
  const res = await apiRequest("PUT", "/api/notifications/preferences", patch);
  return res.ok && res.data ? (res.data as NotificationPrefs) : null;
};

/* ------------------------------------------------------------ tray */

/** Removes the delivered notifications of one conversation. */
export const dismissConversationNotifications = async (
  conversationId: string
): Promise<void> => {
  try {
    const presented = await Notifications.getPresentedNotificationsAsync();
    await Promise.all(
      presented
        .filter(
          (n) =>
            (n.request.content.data as { conversationId?: string } | undefined)
              ?.conversationId === conversationId
        )
        .map((n) => Notifications.dismissNotificationAsync(n.request.identifier))
    );
  } catch {
    // not available on this platform/build
  }
};
