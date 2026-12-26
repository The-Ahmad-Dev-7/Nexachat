import { router } from "expo-router";
import type { Socket } from "socket.io-client";

import { getSocket } from "@/socket/sockets";

/*
 * Opens a conversation knowing only its id (notification taps). The chat
 * screen needs the conversation's name / type / participants, so they
 * are fetched first; if that fails, it still opens with the id and the
 * screen loads the messages itself.
 */

const waitConnected = (socket: Socket, ms: number): Promise<boolean> =>
  socket.connected
    ? Promise.resolve(true)
    : new Promise((resolve) => {
        const timer = setTimeout(() => {
          socket.off("connect", onConnect);
          resolve(false);
        }, ms);
        const onConnect = () => {
          clearTimeout(timer);
          resolve(true);
        };
        socket.once("connect", onConnect);
      });

const fetchConversation = async (conversationId: string): Promise<any | null> => {
  const socket = getSocket();
  if (!socket || !(await waitConnected(socket, 8_000))) return null;

  return new Promise((resolve) => {
    const timer = setTimeout(() => {
      socket.off("getconversation", onReply);
      resolve(null);
    }, 8_000);
    const onReply = (res: any) => {
      clearTimeout(timer);
      socket.off("getconversation", onReply);
      resolve(
        res?.success && Array.isArray(res.data)
          ? res.data.find((c: any) => String(c._id) === conversationId) ?? null
          : null
      );
    };
    socket.on("getconversation", onReply);
    socket.emit("getconversation");
  });
};

export const openConversationById = async (conversationId: string): Promise<void> => {
  const conversation = await fetchConversation(conversationId);
  router.push({
    pathname: "/(main)/Chatting",
    params: conversation
      ? {
          id: conversationId,
          name: conversation.name ?? "",
          avatar: conversation.avatar ?? "",
          type: conversation.type,
          participants: JSON.stringify(conversation.participants ?? []),
        }
      : { id: conversationId },
  });
};
