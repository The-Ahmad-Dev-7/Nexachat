import { API_URL } from "@/constants/config";
import { getAccessToken } from "@/services/tokenStore";
import { refreshAccessToken } from "@/services/authservices";

/*
 * Authenticated REST calls for chat actions. One refresh-and-retry on
 * 401. Never logs tokens or URLs with ids.
 */

export type ApiResult = { ok: boolean; status: number; message?: string; data?: any };

const request = async (
  method: "DELETE" | "GET" | "PUT" | "POST",
  path: string,
  body?: unknown
): Promise<ApiResult> => {
  const send = (token: string | null) =>
    fetch(`${API_URL}${path}`, {
      method,
      headers: {
        "Content-Type": "application/json",
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
    });

  try {
    let response = await send(await getAccessToken());
    if (response.status === 401) {
      const refreshed = await refreshAccessToken();
      if (refreshed?.token) response = await send(refreshed.token);
    }
    let data: any = null;
    try {
      data = await response.json();
    } catch {
      data = null;
    }
    return {
      ok: response.ok && data?.success !== false,
      status: response.status,
      message: data?.message ?? data?.msg,
      data: data?.data,
    };
  } catch {
    return { ok: false, status: 0, message: "network" };
  }
};

export const deleteMessageRequest = (
  messageId: string,
  scope: "me" | "everyone"
): Promise<ApiResult> =>
  request("DELETE", `/api/messages/${encodeURIComponent(messageId)}?scope=${scope}`);

export const deleteConversationRequest = (conversationId: string): Promise<ApiResult> =>
  request("DELETE", `/api/conversations/${encodeURIComponent(conversationId)}`);

export const apiRequest = request;
