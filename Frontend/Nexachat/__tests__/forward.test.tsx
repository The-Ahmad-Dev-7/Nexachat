/// <reference types="jest" />
/*
 * Camera -> Send To (Phase 16): captured photo previewed, uploaded ONCE
 * for all recipients, one idempotent message per chat, real outcomes
 * reported (partial failure named), double tap cannot duplicate, upload
 * failure sends nothing.
 */
import React from "react";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { AuthContext } from "@/context/authcontext";
import { DialogHost } from "@/components/ThemedDialog";

const handlers: Record<string, Function[]> = {};
const emitted: { event: string; payload: any }[] = [];
let ackResponder: (event: string, payload: any) => Promise<any> = async () => ({ success: false });
const fakeSocket: any = {
  connected: true,
  on: (e: string, h: Function) => ((handlers[e] ||= []).push(h)),
  off: (e: string, h: Function) => (handlers[e] = (handlers[e] || []).filter((x) => x !== h)),
  emit: (event: string, payload: any) => emitted.push({ event, payload }),
  timeout: () => ({
    emitWithAck: async (event: string, payload: any) => {
      emitted.push({ event, payload });
      return ackResponder(event, payload);
    },
  }),
};
const serverSends = (event: string, payload: any) =>
  act(() => (handlers[event] || []).forEach((h) => h(payload)));

jest.mock("@/socket/sockets", () => ({ getSocket: () => fakeSocket, ConnectSocket: jest.fn(), disconnectSocket: jest.fn() }));
const mockUpload = jest.fn();
jest.mock("@/services/imageService", () => ({ ReadyToUploadMedia: (...a: any[]) => mockUpload(...a) }));

jest.mock("expo-router", () => {
  const React = require("react");
  const router = { push: jest.fn(), back: jest.fn(), replace: jest.fn() };
  return {
    useRouter: () => router,
    router,
    useFocusEffect: (cb: () => void | (() => void)) => React.useEffect(cb, [cb]),
    useLocalSearchParams: () => ({ localUri: "file:///cache/capture.jpg", mediaType: "image" }),
    Stack: { Screen: () => null },
  };
});

// eslint-disable-next-line import/first
import ForwardPicker from "@/app/(main)/ForwardPicker";
// eslint-disable-next-line import/first
import { __resetOutboxForTests, startOutbox } from "@/services/outbox";

const router = jest.requireMock("expo-router").router;
const URL = "https://res.cloudinary.com/demo/image/upload/v1/capture.jpg";

const conv = (id: string, name: string) => ({
  _id: id,
  type: "direct",
  participants: [
    { _id: "me", name: "Me", email: "me@x" },
    { _id: `u-${id}`, name, email: `${id}@x.io` },
  ],
  lastMessage: null,
  createdAt: "",
  updatedAt: "",
});

const mount = async () => {
  await render(
    <SafeAreaProvider initialMetrics={{ frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 24, left: 0, right: 0, bottom: 24 } }}>
      <AuthContext.Provider
        value={{ token: "t", user: { id: "me", name: "Me", email: "me@x" } as any, signIn: async () => {}, signOut: async () => {}, signUp: async () => {}, updateToken: async () => {} }}
      >
        <ForwardPicker />
        <DialogHost />
      </AuthContext.Provider>
    </SafeAreaProvider>
  );
  await serverSends("getconversation", { success: true, data: [conv("c1", "Sara Khan"), conv("c2", "Ali Raza"), conv("c3", "Zoe")] });
};

beforeEach(async () => {
  for (const k of Object.keys(handlers)) delete handlers[k];
  emitted.length = 0;
  router.back.mockClear();
  mockUpload.mockReset();
  mockUpload.mockImplementation(async () => ({ success: true, data: URL }));
  __resetOutboxForTests();
  await startOutbox("me", fakeSocket);
  ackResponder = async (event, payload) => ({
    success: true,
    data: { _id: `srv-${payload.conversationId}`, ...payload, sender: { id: "me" }, status: "sent" },
  });
});

describe("Send To", () => {
  it("shows the preview, search filters, Send is disabled until a chat is chosen", async () => {
    await mount();
    expect(screen.getByText("Send To")).toBeTruthy();
    expect(screen.getByTestId("media-preview")).toBeTruthy();
    await act(() => fireEvent.changeText(screen.getByPlaceholderText("Search chats"), "ali"));
    expect(screen.queryByText("Sara Khan")).toBeNull();
    expect(screen.getByText("Ali Raza")).toBeTruthy();
    await act(() => fireEvent.press(screen.getByText("Send")));
    expect(mockUpload).not.toHaveBeenCalled();
  });

  it("uploads once, sends one idempotent message per chat with the caption, then closes", async () => {
    await mount();
    await act(() => fireEvent.press(screen.getByTestId("recipient-c1")));
    await act(() => fireEvent.press(screen.getByTestId("recipient-c2")));
    expect(screen.getByText("2 selected")).toBeTruthy();
    await act(() => fireEvent.changeText(screen.getByPlaceholderText("Add a caption…"), "look at this"));
    await act(async () => fireEvent.press(screen.getByText("Send to 2")));

    await waitFor(() => expect(router.back).toHaveBeenCalled());
    expect(mockUpload).toHaveBeenCalledTimes(1);
    const sends = emitted.filter((e) => e.event === "newMessage").map((e) => e.payload);
    expect(sends.map((s) => s.conversationId).sort()).toEqual(["c1", "c2"]);
    expect(sends.every((s) => s.attachment === URL && s.attachmentType === "image" && s.content === "look at this")).toBe(true);
    expect(new Set(sends.map((s) => s.clientMessageId)).size).toBe(2);
  });

  it("a double tap on Send cannot upload or send twice", async () => {
    let finishUpload!: () => void;
    mockUpload.mockImplementation(() => new Promise((r) => (finishUpload = () => r({ success: true, data: URL }))));
    await mount();
    await act(() => fireEvent.press(screen.getByTestId("recipient-c1")));
    const button = screen.getByText("Send");
    await act(async () => {
      fireEvent.press(button);
      fireEvent.press(button);
    });
    await act(async () => finishUpload());
    await waitFor(() => expect(router.back).toHaveBeenCalled());
    expect(mockUpload).toHaveBeenCalledTimes(1);
    expect(emitted.filter((e) => e.event === "newMessage")).toHaveLength(1);
  });

  it("partial failure names the chat that failed instead of claiming success", async () => {
    ackResponder = async (event, payload) =>
      payload.conversationId === "c2"
        ? { success: false, msg: "You are not a member of this conversation" }
        : { success: true, data: { _id: "srv-c1", ...payload, sender: { id: "me" }, status: "sent" } };
    await mount();
    await act(() => fireEvent.press(screen.getByTestId("recipient-c1")));
    await act(() => fireEvent.press(screen.getByTestId("recipient-c2")));
    // not awaited: send() waits on the dialog this test dismisses
    await act(async () => {
      fireEvent.press(screen.getByText("Send to 2"));
    });
    expect(await screen.findByText("Partly sent")).toBeTruthy();
    expect(screen.getByText(/Sent to 1 of 2\./)).toBeTruthy();
    expect(screen.getByText(/Not sent to Ali Raza/)).toBeTruthy();
    await act(async () => fireEvent.press(screen.getByText("OK")));
    await waitFor(() => expect(router.back).toHaveBeenCalled());
  });

  it("upload failure: nothing is sent and the user is told", async () => {
    mockUpload.mockImplementation(async () => ({ success: false, data: null }));
    await mount();
    await act(() => fireEvent.press(screen.getByTestId("recipient-c3")));
    await act(async () => {
      fireEvent.press(screen.getByText("Send"));
    });
    expect(await screen.findByText("Upload failed")).toBeTruthy();
    await act(async () => fireEvent.press(screen.getByText("OK")));
    expect(emitted.filter((e) => e.event === "newMessage")).toHaveLength(0);
    expect(router.back).not.toHaveBeenCalled();
  });
});
