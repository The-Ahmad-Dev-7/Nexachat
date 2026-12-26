/// <reference types="jest" />
/*
 * Chat list: unread badge (copper, 99+ cap, hidden at 0), live counters,
 * long-press -> "Delete Chat" -> themed confirmation with the contact's
 * name -> real DELETE request; failures are reported; Cancel changes
 * nothing; another device's deletion removes the row live.
 */
import React from "react";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { AuthContext } from "@/context/authcontext";
import { DialogHost } from "@/components/ThemedDialog";
import { formatUnread } from "@/components/conversationList";

const handlers: Record<string, Function[]> = {};
const emitted: { event: string; payload: any }[] = [];
const fakeSocket: any = {
  connected: true,
  on: (e: string, h: Function) => ((handlers[e] ||= []).push(h)),
  off: (e: string, h: Function) => (handlers[e] = (handlers[e] || []).filter((x) => x !== h)),
  emit: (event: string, payload: any) => emitted.push({ event, payload }),
};
const serverSends = (event: string, payload: any) =>
  act(() => (handlers[event] || []).forEach((h) => h(payload)));

jest.mock("@/socket/sockets", () => ({
  getSocket: () => fakeSocket,
  ConnectSocket: jest.fn(),
  disconnectSocket: jest.fn(),
}));
jest.mock("@/services/tokenStore", () => ({ getAccessToken: jest.fn(async () => "tok") }));
jest.mock("@/services/authservices", () => ({ refreshAccessToken: jest.fn(async () => null) }));

// eslint-disable-next-line import/first
import Home from "@/app/(main)/home";

const metrics = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 24, left: 0, right: 0, bottom: 24 },
};

const conv = (id: string, otherName: string, unreadCount: number, extra: object = {}) => ({
  _id: id,
  type: "direct",
  participants: [
    { _id: "me", name: "Me", email: "m@x" },
    { _id: `u-${id}`, name: otherName, email: `${id}@x` },
  ],
  unreadCount,
  lastMessage: {
    _id: `m-${id}`,
    content: `hello from ${otherName}`,
    senderId: { _id: `u-${id}`, name: otherName },
    createdAt: new Date().toISOString(),
  },
  createdAt: new Date().toISOString(),
  updatedAt: new Date().toISOString(),
  ...extra,
});

const mount = async () => {
  await render(
    <SafeAreaProvider initialMetrics={metrics}>
      <AuthContext.Provider
        value={{
          token: "t",
          user: { id: "me", name: "Me", email: "m@x", avatar: "" } as any,
          signIn: async () => {},
          signOut: async () => {},
          signUp: async () => {},
          updateToken: async () => {},
        }}
      >
        <Home />
        <DialogHost />
      </AuthContext.Provider>
    </SafeAreaProvider>
  );
  await serverSends("getconversation", {
    success: true,
    data: [conv("c1", "Sara Khan", 6), conv("c2", "Ali Raza", 150), conv("c3", "Quiet One", 0)],
  });
};

const fetchMock = jest.fn();
beforeEach(() => {
  for (const k of Object.keys(handlers)) delete handlers[k];
  emitted.length = 0;
  fetchMock.mockReset();
  fetchMock.mockImplementation(async () => ({ ok: true, status: 200, json: async () => ({ success: true }) }));
  (globalThis as any).fetch = fetchMock;
});

describe("unread badge", () => {
  it("formats counts: hidden at 0, exact to 99, then 99+", () => {
    expect(formatUnread(0)).toBeNull();
    expect(formatUnread(undefined)).toBeNull();
    expect(formatUnread(7)).toBe("7");
    expect(formatUnread(99)).toBe("99");
    expect(formatUnread(100)).toBe("99+");
  });

  it("renders the server counts and updates live", async () => {
    await mount();
    expect(screen.getByTestId("unread-c1")).toBeTruthy();
    expect(screen.getByText("6")).toBeTruthy();
    expect(screen.getByText("99+")).toBeTruthy();
    expect(screen.queryByTestId("unread-c3")).toBeNull();

    await serverSends("unreadUpdate", { conversationId: "c1", unreadCount: 7 });
    expect(screen.getByText("7")).toBeTruthy();
    await serverSends("unreadUpdate", { conversationId: "c1", unreadCount: 0 });
    expect(screen.queryByTestId("unread-c1")).toBeNull();
  });
});

describe("Delete Chat", () => {
  it("long-press -> menu -> confirmation with the contact name -> DELETE -> row gone", async () => {
    await mount();
    await act(() => fireEvent(screen.getByTestId("conversation-c1"), "longPress"));
    await act(async () => fireEvent.press(await screen.findByText("Delete Chat")));

    expect(await screen.findByText("Delete Chat?")).toBeTruthy();
    expect(
      screen.getByText(
        "This will permanently remove your existing conversation history with Sara Khan from your account. You can start a new conversation with this contact at any time."
      )
    ).toBeTruthy();

    const confirmButtons = screen.getAllByText("Delete Chat");
    await act(async () => fireEvent.press(confirmButtons[confirmButtons.length - 1]));

    await waitFor(() => expect(screen.queryByTestId("conversation-c1")).toBeNull());
    expect(String(fetchMock.mock.calls[0][0])).toMatch(/\/api\/conversations\/c1$/);
    expect(fetchMock.mock.calls[0][1].method).toBe("DELETE");
    expect(screen.getByTestId("conversation-c2")).toBeTruthy();
  });

  it("Cancel leaves the conversation unchanged", async () => {
    await mount();
    await act(() => fireEvent(screen.getByTestId("conversation-c2"), "longPress"));
    await act(async () => fireEvent.press(await screen.findByText("Cancel")));
    expect(fetchMock).not.toHaveBeenCalled();
    expect(screen.getByTestId("conversation-c2")).toBeTruthy();
  });

  it("a failed deletion is reported and the chat stays", async () => {
    fetchMock.mockImplementation(async () => {
      throw new Error("Network request failed");
    });
    await mount();
    await act(() => fireEvent(screen.getByTestId("conversation-c1"), "longPress"));
    await act(async () => fireEvent.press(await screen.findByText("Delete Chat")));
    const confirmButtons = await screen.findAllByText("Delete Chat");
    await act(async () => fireEvent.press(confirmButtons[confirmButtons.length - 1]));
    expect(await screen.findByText("Couldn't delete chat")).toBeTruthy();
    expect(screen.getByTestId("conversation-c1")).toBeTruthy();
  });

  it("deletion from another device removes the row live", async () => {
    await mount();
    await serverSends("conversationDeleted", { conversationId: "c2" });
    expect(screen.queryByTestId("conversation-c2")).toBeNull();
  });
});
