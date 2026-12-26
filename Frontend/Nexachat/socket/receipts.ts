import { useSyncExternalStore } from "react";
import type { Socket } from "socket.io-client";

/*
 * ============================================================
 * Delivery receipts (client side)
 * ============================================================
 *
 * Recipient role — this device tells the server it RECEIVED a
 * message (never that someone read it; reads come from "markRead"
 * when a chat is actually on screen):
 *   - every live "newMessage" from someone else
 *   - on (re)connect, "message:sync" returns what none of my devices
 *     acknowledged yet (sent while I was offline / app closed)
 * Acks are batched and retried after a reconnect.
 *
 * Sender role — "message:status" updates from the server are kept in
 * a store; a status only ever moves forward.
 * ============================================================
 */

export type ServerStatus = "sent" | "delivered" | "read";
export type DeliveryStatus = "pending" | "failed" | ServerStatus;

const RANK: Record<ServerStatus, number> = { sent: 1, delivered: 2, read: 3 };

const isServerStatus = (s: unknown): s is ServerStatus =>
  s === "sent" || s === "delivered" || s === "read";

/** The further-along of two statuses. */
export const maxStatus = (
  a?: string | null,
  b?: string | null
): ServerStatus | undefined => {
  const x = isServerStatus(a) ? a : undefined;
  const y = isServerStatus(b) ? b : undefined;
  if (!x) return y;
  if (!y) return x;
  return RANK[y] > RANK[x] ? y : x;
};

// ---------------------------------------------------------------- store

const statuses = new Map<string, ServerStatus>();
const listeners = new Set<() => void>();

const subscribe = (fn: () => void) => {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
};

export type StatusUpdate = {
  messageId: string;
  conversationId?: string;
  clientMessageId?: string | null;
  status: string;
};

export const applyStatusUpdates = (updates: StatusUpdate[]): void => {
  let changed = false;
  for (const u of updates) {
    if (!u || !u.messageId || !isServerStatus(u.status)) continue;
    const next = maxStatus(statuses.get(u.messageId), u.status);
    if (next && next !== statuses.get(u.messageId)) {
      statuses.set(u.messageId, next);
      changed = true;
    }
  }
  if (changed) listeners.forEach((l) => l());
};

export const getLiveStatus = (messageId: string): ServerStatus | undefined =>
  statuses.get(messageId);

/** Status of one of my messages: the server's snapshot or any later live update. */
export const useMessageStatus = (
  messageId: string | undefined,
  serverStatus?: string | null
): ServerStatus | undefined => {
  const live = useSyncExternalStore(
    subscribe,
    () => (messageId ? statuses.get(messageId) : undefined),
    () => undefined
  );
  return maxStatus(serverStatus, live);
};

// ---------------------------------------------------------------- listened (voice)

/*
 * Voice messages have a separate "listened" receipt. Incoming: set
 * when this user's real playback passed the threshold (reported by the
 * voice player). Outgoing: set when the server says every recipient
 * listened. Never set by opening a chat.
 */
const listened = new Set<string>();
const listenedListeners = new Set<() => void>();
const subscribeListened = (fn: () => void) => {
  listenedListeners.add(fn);
  return () => {
    listenedListeners.delete(fn);
  };
};

export const markListenedLocal = (messageId: string): void => {
  if (!messageId || listened.has(messageId)) return;
  listened.add(messageId);
  listenedListeners.forEach((l) => l());
};

export const isListened = (messageId: string): boolean => listened.has(messageId);

/** The server's snapshot, or a later live "listened" event. */
export const useListened = (messageId: string | undefined, serverListened?: boolean | null): boolean => {
  const live = useSyncExternalStore(
    subscribeListened,
    () => (messageId ? listened.has(messageId) : false),
    () => false
  );
  return serverListened === true || live;
};

// ---------------------------------------------------------------- acks

const pendingAcks = new Set<string>();
let ackTimer: ReturnType<typeof setTimeout> | null = null;
let activeSocket: Socket | null = null;
const ACK_DELAY_MS = 250;

const flushAcks = () => {
  ackTimer = null;
  const socket = activeSocket;
  if (!socket?.connected || pendingAcks.size === 0) return;

  const ids = [...pendingAcks].slice(0, 500);
  ids.forEach((id) => pendingAcks.delete(id));

  socket
    .timeout(10_000)
    .emit("message:delivered", { ids }, (err: unknown, res?: { success?: boolean }) => {
      if (err || !res?.success) {
        // not confirmed: try again on the next connect
        ids.forEach((id) => pendingAcks.add(id));
      }
    });

  if (pendingAcks.size > 0) scheduleAcks();
};

const scheduleAcks = () => {
  if (!ackTimer) ackTimer = setTimeout(flushAcks, ACK_DELAY_MS);
};

export const ackDelivered = (ids: string[]): void => {
  ids.filter(Boolean).forEach((id) => pendingAcks.add(String(id)));
  if (pendingAcks.size > 0) scheduleAcks();
};

// ---------------------------------------------------------------- install

const installed = new WeakSet<Socket>();

/**
 * Wires a socket once. `getMyId` is read on every event so a re-login
 * on the same socket instance can never ack as the previous user.
 */
export const installReceipts = (socket: Socket, getMyId: () => string | null | undefined): void => {
  activeSocket = socket;
  if (installed.has(socket)) return;
  installed.add(socket);

  socket.on("newMessage", (res: any) => {
    if (!res?.success || !res.data?._id) return;
    const sender = String(res.data.sender?.id ?? "");
    const me = getMyId();
    if (me && sender && sender !== String(me)) ackDelivered([String(res.data._id)]);
  });

  socket.on("message:status", (payload: { updates?: StatusUpdate[] }) => {
    applyStatusUpdates(payload?.updates ?? []);
  });

  socket.on("message:listened", (payload: { messageId?: string; listened?: boolean }) => {
    if (payload?.messageId && payload.listened) markListenedLocal(String(payload.messageId));
  });

  const sync = () => {
    socket
      .timeout(15_000)
      .emit("message:sync", {}, (err: unknown, res?: { success?: boolean; data?: { _id: string }[] }) => {
        if (err || !res?.success || !Array.isArray(res.data)) return;
        ackDelivered(res.data.map((m) => String(m._id)));
      });
    scheduleAcks();
  };

  socket.on("connect", sync);
  if (socket.connected) sync();
};

/** On logout: nothing of the previous account survives. */
export const resetReceipts = (): void => {
  statuses.clear();
  listened.clear();
  pendingAcks.clear();
  if (ackTimer) clearTimeout(ackTimer);
  ackTimer = null;
  activeSocket = null;
  listeners.forEach((l) => l());
  listenedListeners.forEach((l) => l());
};
