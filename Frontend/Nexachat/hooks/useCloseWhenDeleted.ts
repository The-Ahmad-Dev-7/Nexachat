import { useEffect, useRef } from "react";

import { getSocket } from "@/socket/sockets";
import { showToast } from "@/components/ThemedDialog";

/**
 * Full-screen viewers: if the message being viewed is deleted (for
 * everyone by its sender, or for me from another of my devices), run
 * `onDeleted` (stop playback) and leave the viewer.
 */
export const useCloseWhenDeleted = (
  messageId: string | undefined,
  close: () => void,
  onDeleted?: () => void
): void => {
  const closeRef = useRef(close);
  const deletedRef = useRef(onDeleted);
  // keep the latest callbacks without re-subscribing (not during render)
  useEffect(() => {
    closeRef.current = close;
    deletedRef.current = onDeleted;
  });

  useEffect(() => {
    const socket = getSocket();
    if (!socket || !messageId) return;

    const handler = (p: { messageId?: string }) => {
      if (String(p?.messageId) !== String(messageId)) return;
      deletedRef.current?.();
      showToast("This message was deleted");
      closeRef.current();
    };

    socket.on("messageDeleted", handler);
    return () => {
      socket.off("messageDeleted", handler);
    };
  }, [messageId]);
};
