import AsyncStorage from "@react-native-async-storage/async-storage";
import { File } from "expo-file-system";
import { useSyncExternalStore } from "react";
import type { Socket } from "socket.io-client";

import { ReadyToUploadMedia } from "@/services/imageService";
import type { VoiceMetaProps } from "@/types";

/*
 * ============================================================
 * Outbox — messages the server has not acknowledged yet
 * ============================================================
 *
 *   pending  shown with a clock; sent as soon as a socket is connected
 *   failed   shown with a retry button (rejected by the server, or
 *            several timeouts / failed uploads in a row)
 *
 * Every item carries a clientMessageId; the server deduplicates on it,
 * so resending after a timeout or reconnect can never create a second
 * message. An item leaves the outbox only when the server's ack (after
 * persistence) arrives — that ack is the single tick.
 *
 * Persisted per account, so messages written offline survive an app
 * restart and go out on the next connection.
 *
 * Voice messages are items too: the recording (kept in the app's
 * documents folder until the server has it) is uploaded with progress,
 * then sent with its metadata. A retry reuses the same clientMessageId
 * and an upload that already finished is never repeated. Cancelling a
 * pending item aborts its upload; the local file is deleted once the
 * message is stored or discarded.
 * ============================================================
 */

export type OutboxState = "pending" | "failed";

export interface OutboxItem {
  clientMessageId: string;
  conversationId: string;
  content: string;
  /** local file picked/captured/recorded; uploaded before sending */
  media: { uri: string; type: "image" | "video" | "audio" } | null;
  /** remote URL once uploaded (or for forwards: already remote) */
  attachment: string | null;
  attachmentType: "image" | "video" | "audio" | null;
  /** voice messages: duration, waveform, type, size */
  voice?: VoiceMetaProps | null;
  /** forwards: the original message (the server copies its media) */
  forwardOf?: string | null;
  /** upload progress 0..1 */
  progress?: number | null;
  createdAt: string;
  state: OutboxState;
  attempts: number;
  /** "network" failures are retried automatically on reconnect */
  error?: "network" | "rejected" | "upload";
  reason?: string;
}

const MAX_AUTO_ATTEMPTS = 3;
const ACK_TIMEOUT_MS = 15_000;

let items: OutboxItem[] = [];
let storageKey: string | null = null;
let socketRef: Socket | null = null;
const inFlight = new Set<string>();
const uploads = new Map<string, AbortController>();
const listeners = new Set<() => void>();
const sentListeners = new Set<(item: OutboxItem, message: any) => void>();

const notify = () => listeners.forEach((l) => l());

const persist = () => {
  if (!storageKey) return;
  void AsyncStorage.setItem(storageKey, JSON.stringify(items)).catch(() => {});
};

const setItems = (next: OutboxItem[]) => {
  items = next;
  persist();
  notify();
};

const update = (cid: string, patch: Partial<OutboxItem>) => {
  setItems(items.map((i) => (i.clientMessageId === cid ? { ...i, ...patch } : i)));
};

const remove = (cid: string) => {
  setItems(items.filter((i) => i.clientMessageId !== cid));
};

/** the recording is ours (app documents): delete it once it is not needed */
const deleteLocalVoice = (item: OutboxItem | undefined) => {
  if (!item?.media || item.media.type !== "audio") return;
  try {
    const f = new File(item.media.uri);
    if (f.exists) f.delete();
  } catch {
    /* already gone */
  }
};

export const newClientMessageId = (): string =>
  `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}${Math.random()
    .toString(36)
    .slice(2, 8)}`;

// ---------------------------------------------------------------- sending

const sendOne = async (item: OutboxItem): Promise<void> => {
  const socket = socketRef;
  if (!socket?.connected || inFlight.has(item.clientMessageId)) return;
  inFlight.add(item.clientMessageId);

  try {
    let attachment = item.attachment;

    if (item.media && !attachment) {
      const controller = new AbortController();
      uploads.set(item.clientMessageId, controller);
      let lastShown = -1;
      const uploaded = await ReadyToUploadMedia(
        { uri: item.media.uri },
        "message-attachment",
        item.media.type,
        {
          signal: controller.signal,
          mimeType: item.voice?.mimeType,
          onProgress: (f) => {
            // a re-render every 5%, not on every chunk
            const step = Math.floor(f * 20);
            if (step !== lastShown) {
              lastShown = step;
              update(item.clientMessageId, { progress: f });
            }
          },
        }
      ).finally(() => uploads.delete(item.clientMessageId));
      // cancelled while uploading: the item is already gone
      if (controller.signal.aborted || !items.some((i) => i.clientMessageId === item.clientMessageId)) {
        return;
      }
      if (!uploaded?.success || !uploaded.data) {
        const attempts = item.attempts + 1;
        update(item.clientMessageId, {
          attempts,
          ...(attempts >= MAX_AUTO_ATTEMPTS
            ? { state: "failed" as const, error: "upload" as const }
            : {}),
        });
        return;
      }
      attachment = String(uploaded.data);
      update(item.clientMessageId, { attachment, progress: 1 });
    }

    const res = await socket.timeout(ACK_TIMEOUT_MS).emitWithAck("newMessage", {
      conversationId: item.conversationId,
      content: item.content,
      attachment,
      attachmentType: attachment ? item.attachmentType : null,
      clientMessageId: item.clientMessageId,
      ...(item.attachmentType === "audio" && item.voice ? { voice: item.voice } : {}),
      ...(item.forwardOf ? { forwardOf: item.forwardOf } : {}),
    });

    if (res?.success && res.data) {
      const current = items.find((i) => i.clientMessageId === item.clientMessageId) ?? item;
      remove(item.clientMessageId);
      deleteLocalVoice(current);
      sentListeners.forEach((fn) => fn(current, res.data));
      return;
    }

    // a temporary server-side problem: keep it pending, try again
    if (res?.retryable) {
      const latest = items.find((i) => i.clientMessageId === item.clientMessageId);
      if (latest) {
        const attempts = latest.attempts + 1;
        update(item.clientMessageId, {
          attempts,
          ...(attempts >= MAX_AUTO_ATTEMPTS
            ? { state: "failed" as const, error: "network" as const }
            : {}),
        });
      }
      return;
    }

    // the server looked at it and said no: retrying would not help
    update(item.clientMessageId, {
      state: "failed",
      error: "rejected",
      reason: typeof res?.msg === "string" ? res.msg : undefined,
    });
  } catch {
    // ack timeout / connection dropped mid-send
    const latest = items.find((i) => i.clientMessageId === item.clientMessageId);
    if (!latest) return;
    const attempts = latest.attempts + 1;
    update(item.clientMessageId, {
      attempts,
      ...(attempts >= MAX_AUTO_ATTEMPTS
        ? { state: "failed" as const, error: "network" as const }
        : {}),
    });
  } finally {
    inFlight.delete(item.clientMessageId);
  }

  // another try for a still-pending item, while connected
  const again = items.find(
    (i) => i.clientMessageId === item.clientMessageId && i.state === "pending"
  );
  if (again && socketRef?.connected) {
    setTimeout(() => void sendOne(again), 1_500 * again.attempts);
  }
};

/** Sends every pending item (oldest first). Safe to call any time. */
export const flushOutbox = (): void => {
  if (!socketRef?.connected) return;
  for (const item of items) {
    if (item.state === "pending") void sendOne(item);
  }
};

// ---------------------------------------------------------------- API

export const enqueueMessage = (input: {
  conversationId: string;
  content: string;
  media?: { uri: string; type: "image" | "video" | "audio" } | null;
  attachment?: string | null;
  attachmentType?: "image" | "video" | "audio" | null;
  voice?: VoiceMetaProps | null;
  forwardOf?: string | null;
}): OutboxItem => {
  const item: OutboxItem = {
    clientMessageId: newClientMessageId(),
    conversationId: input.conversationId,
    content: input.content,
    media: input.media ?? null,
    attachment: input.attachment ?? null,
    attachmentType: input.media?.type ?? input.attachmentType ?? null,
    voice: input.voice ?? null,
    forwardOf: input.forwardOf ?? null,
    progress: input.media ? 0 : null,
    createdAt: new Date().toISOString(),
    state: "pending",
    attempts: 0,
  };
  setItems([...items, item]);
  flushOutbox();
  return item;
};

export const retryMessage = (clientMessageId: string): void => {
  update(clientMessageId, { state: "pending", attempts: 0, error: undefined, reason: undefined });
  flushOutbox();
};

export const discardMessage = (clientMessageId: string): void => {
  const upload = uploads.get(clientMessageId);
  if (upload) {
    // still uploading: nothing reached the server yet, stop it
    upload.abort();
    uploads.delete(clientMessageId);
  } else if (inFlight.has(clientMessageId)) {
    return; // already handed to the server: its ack may still land
  }
  const item = items.find((i) => i.clientMessageId === clientMessageId);
  remove(clientMessageId);
  deleteLocalVoice(item);
};

/** True while the item's file is uploading (it can still be cancelled). */
export const isUploading = (clientMessageId: string): boolean => uploads.has(clientMessageId);

/** Called with every outbox item the server accepted. */
export const onOutboxSent = (fn: (item: OutboxItem, message: any) => void) => {
  sentListeners.add(fn);
  return () => {
    sentListeners.delete(fn);
  };
};

/**
 * Resolves with what really happened to one outbox item: "sent" (the
 * server stored it), "failed" (gave up; retry is in its chat), or
 * "queued" (still pending when `ms` ran out, e.g. offline — it goes
 * out automatically later).
 */
export const waitForOutcome = (
  clientMessageId: string,
  ms = 20_000
): Promise<"sent" | "failed" | "queued"> =>
  new Promise((resolve) => {
    let done = false;
    const finish = (r: "sent" | "failed" | "queued") => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      offSent();
      listeners.delete(onChange);
      resolve(r);
    };
    const offSent = onOutboxSent((item) => {
      if (item.clientMessageId === clientMessageId) finish("sent");
    });
    const onChange = () => {
      const item = items.find((i) => i.clientMessageId === clientMessageId);
      if (item?.state === "failed") finish("failed");
    };
    listeners.add(onChange);
    const timer = setTimeout(() => finish("queued"), ms);
    onChange();
  });

const subscribe = (fn: () => void) => {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
};

/** All outbox items (stable reference until something changes). */
export const useOutboxItems = (): OutboxItem[] =>
  useSyncExternalStore(subscribe, () => items, () => items);

export const getOutboxItems = (): OutboxItem[] => items;

// ---------------------------------------------------------------- lifecycle

const attached = new WeakSet<Socket>();

/**
 * Loads this account's outbox and sends it whenever the socket
 * (re)connects. Network failures get a fresh round on reconnect.
 */
export const startOutbox = async (userId: string, socket: Socket): Promise<void> => {
  socketRef = socket;
  const key = `nexachat.outbox.v1.${userId}`;

  if (storageKey !== key) {
    storageKey = key;
    try {
      const raw = await AsyncStorage.getItem(key);
      const parsed = raw ? (JSON.parse(raw) as OutboxItem[]) : [];
      items = Array.isArray(parsed) ? parsed : [];
    } catch {
      items = [];
    }
    notify();
  }

  if (!attached.has(socket)) {
    attached.add(socket);
    socket.on("connect", () => {
      setItems(
        items.map((i) =>
          i.state === "failed" && i.error !== "rejected"
            ? { ...i, state: "pending", attempts: 0, error: undefined }
            : i
        )
      );
      flushOutbox();
    });
  }

  flushOutbox();
};

/** Logout: forget the in-memory queue (the stored one stays with its account). */
export const stopOutbox = (): void => {
  socketRef = null;
  storageKey = null;
  items = [];
  uploads.forEach((c) => c.abort());
  uploads.clear();
  inFlight.clear();
  notify();
};

export const __resetOutboxForTests = () => {
  stopOutbox();
  sentListeners.clear();
};
