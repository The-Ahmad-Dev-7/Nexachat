/// <reference types="jest" />
/*
 * Chat screen against a fake socket + fake REST:
 *   - room join / history; read is marked only once messages are on screen
 *   - other conversations ignored, duplicates shown once
 *   - "N new" button while reading older messages (and no read until seen)
 *   - outbox: pending clock -> server ack -> single tick, no duplicate
 *     bubble, timeouts -> failed -> retry with the SAME clientMessageId
 *   - live ticks only move forward
 *   - deletion menus: only permitted actions, real request, placeholder,
 *     failure is reported (never a fake success), live deletion events
 */
import React from "react";
import { Alert } from "react-native";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { AuthContext } from "@/context/authcontext";
import { DialogHost } from "@/components/ThemedDialog";

// --- fake socket (shared by socket/sockets and socket/socketEvents) ---
const handlers: Record<string, Function[]> = {};
const emitted: { event: string; payload: any }[] = [];
let ackResponder: (event: string, payload: any) => Promise<any> = async () => ({ success: false });
const fakeSocket: any = {
  connected: true,
  on: (e: string, h: Function) => ((handlers[e] ||= []).push(h)),
  once: (e: string, h: Function) => ((handlers[e] ||= []).push(h)),
  off: (e: string, h: Function) =>
    (handlers[e] = (handlers[e] || []).filter((x) => x !== h)),
  emit: (event: string, payload: any) => emitted.push({ event, payload }),
  timeout: () => ({
    emitWithAck: async (event: string, payload: any) => {
      emitted.push({ event, payload });
      return ackResponder(event, payload);
    },
    emit: (event: string, payload: any, cb?: Function) => {
      emitted.push({ event, payload });
      cb?.(null, { success: true, data: [] });
    },
  }),
};
const serverSends = (event: string, payload: any) =>
  act(() => (handlers[event] || []).forEach((h) => h(payload)));

jest.mock("@/socket/sockets", () => ({
  getSocket: () => fakeSocket,
  ConnectSocket: jest.fn(),
  disconnectSocket: jest.fn(),
}));

jest.mock("@/services/tokenStore", () => ({
  getAccessToken: jest.fn(async () => "access-token"),
}));
jest.mock("@/services/authservices", () => ({
  refreshAccessToken: jest.fn(async () => null),
}));
jest.mock("@/services/imageService", () => ({
  ReadyToUploadMedia: jest.fn(async () => ({ success: true, data: "https://res.cloudinary.com/demo/image/upload/v1/p.jpg" })),
}));

jest.mock("expo-router", () => {
  const React = require("react");
  const router = { push: jest.fn(), back: jest.fn(), replace: jest.fn() };
  return {
    useRouter: () => router,
    router,
    // focus == mounted in these tests
    useFocusEffect: (cb: () => void | (() => void)) => React.useEffect(cb, [cb]),
    useLocalSearchParams: () => ({
      id: "c1",
      name: "Bob",
      type: "direct",
      participants: JSON.stringify([
        { _id: "me", name: "Me" },
        { _id: "bob", name: "Bob" },
      ]),
    }),
  };
});

// eslint-disable-next-line import/first
import Chatting from "@/app/(main)/Chatting";
// eslint-disable-next-line import/first
import { __resetOutboxForTests, startOutbox } from "@/services/outbox";
// eslint-disable-next-line import/first
import { applyStatusUpdates, resetReceipts } from "@/socket/receipts";

const metrics = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 24, left: 0, right: 0, bottom: 24 },
};

const msg = (id: string, sender: string, content: string, extra: object = {}) => ({
  _id: id,
  conversationId: "c1",
  sender: { id: sender, name: sender, avatar: "" },
  content,
  attachment: null,
  attachmentType: null,
  createdAt: new Date().toISOString(),
  ...extra,
});

const mount = () =>
  render(
    <SafeAreaProvider initialMetrics={metrics}>
      <AuthContext.Provider
        value={{
          token: "t",
          user: { id: "me", name: "Me", email: "m@x.io", avatar: "" } as any,
          signIn: async () => {},
          signOut: async () => {},
          signUp: async () => {},
          updateToken: async () => {},
        }}
      >
        <Chatting />
        <DialogHost />
      </AuthContext.Provider>
    </SafeAreaProvider>
  );

const fetchMock = jest.fn();

beforeEach(async () => {
  for (const k of Object.keys(handlers)) delete handlers[k];
  emitted.length = 0;
  __resetOutboxForTests();
  resetReceipts();
  ackResponder = async () => ({ success: false });
  await startOutbox("me", fakeSocket);
  fetchMock.mockReset();
  fetchMock.mockImplementation(async () => ({
    ok: true,
    status: 200,
    json: async () => ({ success: true }),
  }));
  (globalThis as any).fetch = fetchMock;
});

const flushFrames = () => act(async () => {
  await new Promise((r) => setTimeout(r, 30));
});

describe("Chat screen", () => {
  it("joins the room, asks for history, and marks read only once it is displayed", async () => {
    await mount();
    let events = emitted.map((e) => e.event);
    expect(events).toEqual(expect.arrayContaining(["joinConversation", "getMessages"]));
    expect(events).not.toContain("markRead");

    await serverSends("getMessages", { success: true, conversationId: "c1", data: [msg("a", "bob", "hey")] });
    await flushFrames();
    events = emitted.map((e) => e.event);
    expect(events).toContain("markRead");
  });

  it("ignores history replies and messages for another conversation", async () => {
    const alert = jest.spyOn(Alert, "alert");
    await mount();
    await serverSends("getMessages", { success: true, conversationId: "c2", data: [msg("z", "bob", "other chat")] });
    await serverSends("newMessage", { success: true, data: { ...msg("x1", "bob", "elsewhere"), conversationId: "c2" } });
    expect(screen.queryByText("other chat")).toBeNull();
    expect(screen.queryByText("elsewhere")).toBeNull();
    expect(alert).not.toHaveBeenCalled();
  });

  it("shows a sent message once even if delivered twice", async () => {
    await mount();
    const m = msg("m1", "me", "hello there", { status: "sent" });
    await serverSends("newMessage", { success: true, data: m });
    await serverSends("newMessage", { success: true, data: m });
    expect(screen.getAllByText("hello there")).toHaveLength(1);
  });

  it("while reading older messages: shows 'N new', and marks read only when they are seen", async () => {
    await mount();
    await serverSends("getMessages", {
      success: true,
      conversationId: "c1",
      data: Array.from({ length: 30 }, (_, i) => msg(`old${i}`, "bob", `old ${i}`)),
    });
    await flushFrames();
    const list = screen.getByTestId("chat-messages");
    await act(() =>
      fireEvent.scroll(list, { nativeEvent: { contentOffset: { y: 900, x: 0 } } })
    );
    emitted.length = 0;
    await serverSends("newMessage", { success: true, data: msg("n1", "bob", "fresh one") });
    expect(screen.getByText("1 new")).toBeTruthy();
    expect(emitted.map((e) => e.event)).not.toContain("markRead");

    await act(() => fireEvent.press(screen.getByText("1 new")));
    expect(screen.queryByText("1 new")).toBeNull();
    expect(emitted.map((e) => e.event)).toContain("markRead");
  });

  it("at the bottom: an incoming message is shown and marked read", async () => {
    await mount();
    emitted.length = 0;
    await serverSends("newMessage", { success: true, data: msg("n2", "bob", "hi at bottom") });
    expect(screen.getByText("hi at bottom")).toBeTruthy();
    expect(screen.queryByText(/new$/)).toBeNull();
    expect(emitted.map((e) => e.event)).toContain("markRead");
  });

  it("send: pending clock, then a single tick from the server ack, never two bubbles", async () => {
    let release!: (v: any) => void;
    ackResponder = (event, payload) =>
      event === "newMessage"
        ? new Promise((r) => {
            release = () =>
              r({ success: true, data: msg("srv1", "me", payload.content, { status: "sent", clientMessageId: payload.clientMessageId }) });
          })
        : Promise.resolve({ success: true });

    await mount();
    await act(() => fireEvent.changeText(screen.getByPlaceholderText("Type here"), "outbox hello"));
    await act(() => fireEvent.press(screen.getByLabelText("Send")));

    expect(screen.getByText("outbox hello")).toBeTruthy();
    expect(screen.getByTestId("status-pending")).toBeTruthy();
    const sent = emitted.find((e) => e.event === "newMessage")!;
    expect(sent.payload.clientMessageId).toMatch(/^[A-Za-z0-9_-]{8,64}$/);

    // the room broadcast can arrive before the ack
    await serverSends("newMessage", {
      success: true,
      data: msg("srv1", "me", "outbox hello", { status: "sent", clientMessageId: sent.payload.clientMessageId }),
    });
    await act(async () => release(null));
    await flushFrames();

    expect(screen.getAllByText("outbox hello")).toHaveLength(1);
    expect(screen.queryByTestId("status-pending")).toBeNull();
    expect(screen.getByTestId("status-sent")).toBeTruthy();
  });

  it("send: repeated timeouts -> failed with retry; retry reuses the same clientMessageId", async () => {
    ackResponder = async (event) => {
      if (event === "newMessage") throw new Error("operation has timed out");
      return { success: true };
    };
    jest.useFakeTimers();
    try {
      await mount();
      await act(() => fireEvent.changeText(screen.getByPlaceholderText("Type here"), "flaky"));
      await act(() => fireEvent.press(screen.getByLabelText("Send")));
      for (let i = 0; i < 4; i++) {
        await act(async () => {
          jest.advanceTimersByTime(10_000);
        });
      }
      expect(screen.getByTestId("status-failed")).toBeTruthy();
      expect(screen.getByText("Not sent · Tap to retry")).toBeTruthy();

      const ids = new Set(emitted.filter((e) => e.event === "newMessage").map((e) => e.payload.clientMessageId));
      expect(ids.size).toBe(1);

      ackResponder = async (event, payload) =>
        event === "newMessage"
          ? { success: true, data: msg("srv9", "me", payload.content, { status: "sent", clientMessageId: payload.clientMessageId }) }
          : { success: true };
      await act(async () => {
        fireEvent.press(screen.getByTestId("retry-send"));
      });
      await act(async () => {
        jest.advanceTimersByTime(100);
      });
      const after = new Set(emitted.filter((e) => e.event === "newMessage").map((e) => e.payload.clientMessageId));
      expect(after.size).toBe(1);
      expect(screen.getByTestId("status-sent")).toBeTruthy();
      expect(screen.getAllByText("flaky")).toHaveLength(1);
    } finally {
      jest.useRealTimers();
    }
  });

  it("ticks: live status updates move forward only", async () => {
    await mount();
    await serverSends("getMessages", {
      success: true,
      conversationId: "c1",
      data: [msg("mine1", "me", "tick me", { status: "sent" })],
    });
    expect(screen.getByTestId("status-sent")).toBeTruthy();
    await act(() => applyStatusUpdates([{ messageId: "mine1", status: "delivered" }]));
    expect(screen.getByTestId("status-delivered")).toBeTruthy();
    await act(() => applyStatusUpdates([{ messageId: "mine1", status: "read" }]));
    expect(screen.getByTestId("status-read")).toBeTruthy();
    await act(() => applyStatusUpdates([{ messageId: "mine1", status: "delivered" }]));
    expect(screen.getByTestId("status-read")).toBeTruthy();
  });

  it("ticks are never shown on received messages", async () => {
    await mount();
    await serverSends("getMessages", { success: true, conversationId: "c1", data: [msg("t1", "bob", "from bob")] });
    expect(screen.queryByTestId(/^status-/)).toBeNull();
  });

  it("own message: Delete for Everyone sends the real request and leaves a placeholder", async () => {
    await mount();
    await serverSends("getMessages", { success: true, conversationId: "c1", data: [msg("d1", "me", "regret this", { status: "read" })] });
    await act(() => fireEvent(screen.getByTestId("bubble-d1"), "longPress"));
    expect(await screen.findByText("Delete Message?")).toBeTruthy();
    expect(screen.getByText("Delete for Everyone")).toBeTruthy();
    expect(screen.getByText("Delete for Me")).toBeTruthy();

    await act(() => fireEvent.press(screen.getByText("Delete for Everyone")));
    await waitFor(() => expect(screen.getByTestId("deleted-placeholder")).toBeTruthy());
    expect(String(fetchMock.mock.calls[0][0])).toMatch(/\/api\/messages\/d1\?scope=everyone$/);
    expect(fetchMock.mock.calls[0][1].method).toBe("DELETE");
    expect(screen.queryByText("regret this")).toBeNull();
  });

  it("received photo: only 'Delete for Me', titled 'Delete Photo?'", async () => {
    await mount();
    await serverSends("getMessages", {
      success: true,
      conversationId: "c1",
      data: [msg("p1", "bob", "", { attachment: "https://res.cloudinary.com/demo/image/upload/v1/x.jpg", attachmentType: "image" })],
    });
    await act(() => fireEvent(screen.getByTestId("bubble-p1"), "longPress"));
    await act(() => fireEvent.press(screen.getByText("Delete")));
    expect(await screen.findByText("Delete Photo?")).toBeTruthy();
    expect(screen.queryByText("Delete for Everyone")).toBeNull();
    await act(() => fireEvent.press(screen.getByText("Delete for Me")));
    await waitFor(() => expect(screen.queryByTestId("bubble-p1")).toBeNull());
    expect(String(fetchMock.mock.calls[0][0])).toMatch(/scope=me$/);
  });

  it("a failed delete is reported and nothing disappears", async () => {
    fetchMock.mockImplementation(async () => ({
      ok: false,
      status: 403,
      json: async () => ({ success: false, message: "You can only delete your own messages for everyone" }),
    }));
    await mount();
    await serverSends("getMessages", { success: true, conversationId: "c1", data: [msg("f1", "me", "keep me", { status: "sent" })] });
    await act(() => fireEvent(screen.getByTestId("bubble-f1"), "longPress"));
    await act(async () => fireEvent.press(await screen.findByText("Delete for Everyone")));
    expect(await screen.findByText("Couldn't delete")).toBeTruthy();
    expect(screen.getByText("keep me")).toBeTruthy();
  });

  it("live deletion events: everyone -> placeholder, me -> removed", async () => {
    await mount();
    await serverSends("getMessages", {
      success: true,
      conversationId: "c1",
      data: [msg("e1", "bob", "gone for all"), msg("e2", "bob", "gone for me")],
    });
    await serverSends("messageDeleted", { conversationId: "c1", messageId: "e1", scope: "everyone" });
    await serverSends("messageDeleted", { conversationId: "c1", messageId: "e2", scope: "me" });
    expect(screen.queryByText("gone for all")).toBeNull();
    expect(screen.getByText("This message was deleted.")).toBeTruthy();
    expect(screen.queryByTestId("bubble-e2")).toBeNull();
  });
});
