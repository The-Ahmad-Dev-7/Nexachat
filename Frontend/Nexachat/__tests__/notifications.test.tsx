/// <reference types="jest" />
/*
 * Device-side notifications (expo-notifications is a recording fake):
 *   - the banner is suppressed only for the chat open on screen
 *   - "Stay Connected" is asked once; Enable -> OS prompt -> token sent
 *   - granted: token registered silently; blocked: never prompted
 *   - logout unregisters the device token
 *   - Settings never shows push "on" while the OS blocks it
 * This verifies our code paths, NOT real push delivery (needs a device).
 */
import React from "react";
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { DialogHost } from "@/components/ThemedDialog";

jest.mock("@/services/tokenStore", () => ({ getAccessToken: jest.fn(async () => "tok") }));
jest.mock("@/services/authservices", () => ({ refreshAccessToken: jest.fn(async () => null) }));
// a standalone build with an EAS project id (jest's Constants has none)
jest.mock("expo-constants", () => ({
  __esModule: true,
  default: {
    executionEnvironment: "standalone",
    expoConfig: { version: "1.0.0", extra: { eas: { projectId: "test-project" } } },
  },
}));
jest.mock("@/services/apiHealth", () => ({ verifyApiConnection: jest.fn(async () => true) }));

// eslint-disable-next-line import/first
import {
  setActiveConversation,
  setupNotificationsAfterLogin,
  unregisterDevice,
} from "@/services/notificationService";
// eslint-disable-next-line import/first
import AppSettings from "@/app/(main)/AppSettings";

const N = jest.requireMock("expo-notifications");
const fetchMock = jest.fn();

const prefs = { enabled: true, direct: true, group: true, sound: true, vibrate: true, preview: true };

beforeEach(async () => {
  await AsyncStorage.clear();
  N.__state.permission = { granted: false, status: "undetermined", canAskAgain: true };
  N.getExpoPushTokenAsync.mockClear();
  N.requestPermissionsAsync.mockClear();
  fetchMock.mockReset();
  fetchMock.mockImplementation(async (url: string) => ({
    ok: true,
    status: 200,
    json: async () => (String(url).includes("preferences") ? { success: true, data: prefs } : { success: true }),
  }));
  (globalThis as any).fetch = fetchMock;
});

const notification = (conversationId: string) => ({
  request: { content: { data: { conversationId } }, identifier: "n1" },
});

describe("foreground behaviour", () => {
  it("no banner for the chat on screen; a banner for any other chat", async () => {
    setActiveConversation("c1");
    const same = await N.__state.handler.handleNotification(notification("c1"));
    const other = await N.__state.handler.handleNotification(notification("c2"));
    expect(same.shouldShowBanner).toBe(false);
    expect(other.shouldShowBanner).toBe(true);
    setActiveConversation(null);
    expect((await N.__state.handler.handleNotification(notification("c1"))).shouldShowBanner).toBe(true);
  });
});

const mountDialogs = () =>
  render(
    <SafeAreaProvider initialMetrics={{ frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } }}>
      <DialogHost />
    </SafeAreaProvider>
  );

describe("permission flow", () => {
  it("asks once with 'Stay Connected'; Enable -> OS prompt -> device registered", async () => {
    await mountDialogs();
    N.requestPermissionsAsync.mockImplementationOnce(async () => {
      N.__state.permission = { granted: true, status: "granted", canAskAgain: true };
      return N.__state.permission;
    });

    let done!: Promise<void>;
    await act(async () => {
      done = setupNotificationsAfterLogin();
    });
    expect(await screen.findByText("Stay Connected")).toBeTruthy();
    expect(
      screen.getByText("Enable notifications to receive new messages, photos, and videos, even when NexaChat is closed.")
    ).toBeTruthy();
    expect(screen.getByText("Not Now")).toBeTruthy();
    await act(async () => fireEvent.press(screen.getByText("Enable Notifications")));
    await act(async () => {
      await done;
    });

    expect(N.requestPermissionsAsync).toHaveBeenCalledTimes(1);
    const post = fetchMock.mock.calls.find((c) => String(c[0]).endsWith("/api/notifications/push-token"));
    expect(post?.[1].method).toBe("POST");
    expect(JSON.parse(post?.[1].body)).toEqual({ pushToken: "ExponentPushToken[test-device]" });
  });

  it("'Not Now' is remembered: no prompt on the next launch", async () => {
    await mountDialogs();
    let done!: Promise<void>;
    await act(async () => {
      done = setupNotificationsAfterLogin();
    });
    await act(async () => fireEvent.press(await screen.findByText("Not Now")));
    await act(async () => {
      await done;
    });
    await act(async () => {
      await setupNotificationsAfterLogin();
    });
    expect(screen.queryByText("Stay Connected")).toBeNull();
    expect(N.requestPermissionsAsync).not.toHaveBeenCalled();
  });

  it("already granted: registers silently; blocked: never prompts", async () => {
    N.__state.permission = { granted: true, status: "granted", canAskAgain: true };
    await setupNotificationsAfterLogin();
    expect(N.getExpoPushTokenAsync).toHaveBeenCalledTimes(1);

    N.__state.permission = { granted: false, status: "denied", canAskAgain: false };
    await mountDialogs();
    await act(async () => {
      await setupNotificationsAfterLogin();
    });
    expect(screen.queryByText("Stay Connected")).toBeNull();
  });

  it("push service unavailable (no FCM): reports it and sends nothing to the backend", async () => {
    N.__state.permission = { granted: true, status: "granted", canAskAgain: true };
    N.getExpoPushTokenAsync.mockImplementationOnce(async () => {
      throw new Error("Default FirebaseApp is not initialized");
    });
    const { registerDevice } = require("@/services/notificationService");
    expect(await registerDevice()).toEqual({ ok: false, reason: "push-service" });
    expect(fetchMock.mock.calls.some((c) => String(c[0]).includes("push-token"))).toBe(false);
  });

  it("logout unregisters the stored device token", async () => {
    N.__state.permission = { granted: true, status: "granted", canAskAgain: true };
    await setupNotificationsAfterLogin();
    fetchMock.mockClear();
    await unregisterDevice();
    const del = fetchMock.mock.calls.find((c) => String(c[0]).endsWith("/api/notifications/push-token"));
    expect(del?.[1].method).toBe("DELETE");
    expect(JSON.parse(del?.[1].body)).toEqual({ pushToken: "ExponentPushToken[test-device]" });
  });
});

describe("Settings > Notifications", () => {
  const mountSettings = () =>
    render(
      <SafeAreaProvider initialMetrics={{ frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 24, left: 0, right: 0, bottom: 24 } }}>
        <AppSettings />
        <DialogHost />
      </SafeAreaProvider>
    );

  it("OS blocked: push shows off with Open Settings even if the server says enabled", async () => {
    N.__state.permission = { granted: false, status: "denied", canAskAgain: false };
    await mountSettings();
    expect(await screen.findByText("Blocked in device settings")).toBeTruthy();
    expect(screen.getByText("Open Settings")).toBeTruthy();
    expect(screen.getByLabelText("Push Notifications").props.on).toBe(false);
    expect(screen.getByLabelText("Message Preview").props.on).toBe(false);
  });

  it("granted: reflects server prefs and saves a change to the backend", async () => {
    N.__state.permission = { granted: true, status: "granted", canAskAgain: true };
    await mountSettings();
    expect(await screen.findByText("New message alerts, even when closed")).toBeTruthy();
    const preview = screen.getByLabelText("Message Preview");
    expect(preview.props.on).toBe(true);
    await act(async () => fireEvent(preview, "change", { nativeEvent: { value: false } }));
    const put = fetchMock.mock.calls.find((c) => c[1]?.method === "PUT");
    expect(String(put?.[0])).toMatch(/\/api\/notifications\/preferences$/);
    expect(JSON.parse(put?.[1].body)).toEqual({ preview: false });
  });
});
