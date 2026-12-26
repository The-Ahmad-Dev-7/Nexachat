/// <reference types="jest" />
/*
 * Startup: AuthProvider picks the first screen immediately (no 1.5 s timers),
 * hides the native splash only after routing, and does not log a user out
 * just because the refresh call could not reach the server.
 */
import React from "react";
import { act, render } from "@testing-library/react-native";
import * as SplashScreen from "expo-splash-screen";

const mockRouter = { replace: jest.fn(), push: jest.fn(), back: jest.fn() };
jest.mock("expo-router", () => ({ useRouter: () => mockRouter }));
jest.mock("expo-splash-screen", () => ({
  preventAutoHideAsync: jest.fn(async () => true),
  hideAsync: jest.fn(async () => true),
}));

jest.mock("@/services/tokenStore", () => ({
  getAccessToken: jest.fn(),
  saveAuthSession: jest.fn(async () => {}),
  clearTokens: jest.fn(async () => {}),
  decodeAccessToken: jest.fn(() => ({ user: { id: "u1", name: "Ada", email: "a@x", avatar: "" } })),
  isTokenExpired: jest.fn(),
}));
const mockStore = jest.requireMock("@/services/tokenStore");

jest.mock("@/services/authservices", () => ({
  refreshSession: jest.fn(),
  loginUser: jest.fn(),
  registerUser: jest.fn(),
}));
const mockAuth = jest.requireMock("@/services/authservices");
jest.mock("@/services/notificationService", () => ({
  registerAndSavePushToken: jest.fn(async () => null),
  setupNotificationsAfterLogin: jest.fn(async () => {}),
  unregisterDevice: jest.fn(async () => {}),
}));

// eslint-disable-next-line import/first
import { AuthProvider } from "@/context/authcontext";

const boot = async () => {
  jest.useFakeTimers();
  await render(<AuthProvider><></></AuthProvider>);
  // let the async loadToken chain settle WITHOUT advancing timers
  await act(async () => {
    for (let i = 0; i < 10; i++) await Promise.resolve();
  });
};

afterEach(() => {
  jest.useRealTimers();
  jest.clearAllMocks();
  mockStore.decodeAccessToken.mockReturnValue({ user: { id: "u1", name: "Ada", email: "a@x", avatar: "" } });
});

describe("app start", () => {
  it("no stored session -> Welcome immediately, then hides the native splash", async () => {
    mockStore.getAccessToken.mockResolvedValue(null);
    await boot();
    expect(mockRouter.replace).toHaveBeenCalledWith("/(auth)/welcome");
    await act(async () => jest.runOnlyPendingTimers()); // rAF
    expect(SplashScreen.hideAsync).toHaveBeenCalled();
  });

  it("valid token -> Home immediately (no auth screen first)", async () => {
    mockStore.getAccessToken.mockResolvedValue("valid");
    mockStore.isTokenExpired.mockReturnValue(false);
    await boot();
    expect(mockRouter.replace).toHaveBeenCalledTimes(1);
    expect(mockRouter.replace).toHaveBeenCalledWith("/(main)/home");
  });

  it("expired token + refresh ok -> Home with the new session saved", async () => {
    mockStore.getAccessToken.mockResolvedValue("old");
    mockStore.isTokenExpired.mockReturnValue(true);
    mockAuth.refreshSession.mockResolvedValue({ kind: "ok", result: { token: "new" } });
    await boot();
    expect(mockStore.saveAuthSession).toHaveBeenCalledWith({ token: "new" });
    expect(mockRouter.replace).toHaveBeenCalledWith("/(main)/home");
  });

  it("expired token + server unreachable -> stays logged in (Home), tokens kept", async () => {
    mockStore.getAccessToken.mockResolvedValue("old");
    mockStore.isTokenExpired.mockReturnValue(true);
    mockAuth.refreshSession.mockResolvedValue({ kind: "unreachable" });
    await boot();
    expect(mockStore.clearTokens).not.toHaveBeenCalled();
    expect(mockRouter.replace).toHaveBeenCalledWith("/(main)/home");
  });

  it("expired token + refresh refused -> Welcome and tokens cleared", async () => {
    mockStore.getAccessToken.mockResolvedValue("old");
    mockStore.isTokenExpired.mockReturnValue(true);
    mockAuth.refreshSession.mockResolvedValue({ kind: "rejected" });
    await boot();
    expect(mockStore.clearTokens).toHaveBeenCalled();
    expect(mockRouter.replace).toHaveBeenCalledWith("/(auth)/welcome");
  });
});
