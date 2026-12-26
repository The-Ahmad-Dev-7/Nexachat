import { useEffect, useSyncExternalStore } from "react";
import { getSocket } from "./sockets";

/*
 * Online presence for the people you share a conversation with.
 *   - snapshot from the server ("getPresence") on mount and on every (re)connect
 *   - live "presence" { userId, online } events afterwards
 * One module-level Set, shared by every screen through usePresence().
 */

let online = new Set<string>();
const listeners = new Set<() => void>();

const emit = () => listeners.forEach((l) => l());

const setOnline = (next: Set<string>) => {
  online = next;
  emit();
};

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
};

/** Returns a stable-per-change Set; re-renders when presence changes. */
export const usePresence = (): Set<string> => {
  const snapshot = useSyncExternalStore(subscribe, () => online);

  useEffect(() => {
    const socket = getSocket();
    if (!socket) return;

    // A snapshot only speaks for the ids it `checked`; everything else is kept.
    const onSnapshot = (res: { success: boolean; data?: string[]; checked?: string[] }) => {
      if (!res.success) return;
      const next = new Set(online);
      (res.checked ?? [...next]).forEach((id) => next.delete(id));
      (res.data ?? []).forEach((id) => next.add(id));
      setOnline(next);
    };
    const onPresence = (p: { userId: string; online: boolean }) => {
      const next = new Set(online);
      if (p.online) next.add(p.userId);
      else next.delete(p.userId);
      setOnline(next);
    };
    const refresh = () => socket.emit("getPresence");

    socket.on("getPresence", onSnapshot);
    socket.on("presence", onPresence);
    socket.on("connect", refresh);
    if (socket.connected) refresh();

    return () => {
      socket.off("getPresence", onSnapshot);
      socket.off("presence", onPresence);
      socket.off("connect", refresh);
    };
  }, []);

  return snapshot;
};

/** Ask the server whether specific users (e.g. every contact) are online. */
export const requestPresence = (userIds: string[]) => {
  const socket = getSocket();
  if (socket?.connected && userIds.length) socket.emit("getPresence", { userIds });
};
