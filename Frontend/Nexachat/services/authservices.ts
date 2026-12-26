import axios, { AxiosError } from "axios";
import { API_URL } from "../constants/index";
import { getRefreshToken } from "./tokenStore";

/*
 * ============================================================
 * authservices — pure backend API calls for auth
 * ============================================================
 *
 * No persistence here: token storage lives in tokenStore.ts,
 * session state lives in AuthContext. Each module does one
 * thing.
 * ============================================================
 */

export interface AuthSessionResponse {
  token: string;
  refreshToken?: string;
  user?: {
    id: string;
    email: string;
    name: string;
    avatar: string;
  };
}

export interface RefreshResult {
  token: string;
  user?: AuthSessionResponse["user"];
}

export type RefreshOutcome =
  | { kind: "ok"; result: RefreshResult }
  /** no refresh token, or the backend answered and refused it: really logged out */
  | { kind: "rejected" }
  /** no answer (offline, timeout, server down): the session may still be valid */
  | { kind: "unreachable" };

/**
 * Exchanges the stored refresh token for a fresh access token and says
 * WHY it failed, so app start can tell "logged out" from "offline".
 */
export const refreshSession = async (timeoutMs = 8000): Promise<RefreshOutcome> => {
  const refreshToken = await getRefreshToken();

  if (!refreshToken) {
    return { kind: "rejected" };
  }

  try {
    const response = await axios.post(
      `${API_URL}/auth/refresh`,
      { refreshToken },
      { timeout: timeoutMs }
    );

    const { token, user } = response.data ?? {};

    return token ? { kind: "ok", result: { token, user } } : { kind: "rejected" };
  } catch (error) {
    // an HTTP answer (401/403...) = refused; no response at all = unreachable
    if (axios.isAxiosError(error) && error.response) {
      return { kind: "rejected" };
    }
    return { kind: "unreachable" };
  }
};

/**
 * Exchanges the stored refresh token for a fresh access token.
 * Returns null when there is no refresh token, the backend rejects it,
 * or it cannot be reached.
 */
export const refreshAccessToken = async (): Promise<RefreshResult | null> => {
  const outcome = await refreshSession();
  return outcome.kind === "ok" ? outcome.result : null;
};

// Authentication function for login
export const loginUser = async (
  email: string,
  password: string,
): Promise<AuthSessionResponse> => {
  try {
    const response = await axios.post(`${API_URL}/auth/login`, {
      email,
      password,
    });

    return response.data;
  } catch (error) {
    if (axios.isAxiosError(error)) {
      const message = error.response?.data?.message || "Login failed";
      throw new Error(message);
    }

    throw new Error("An unexpected error occurred");
  }
};

// Authentication function for Registration
export const registerUser = async (
  name: string,
  email: string,
  password: string,
  avatar: string,
): Promise<AuthSessionResponse> => {
  try {
    const response = await axios.post(
      `${API_URL}/auth/register`,
      {
        name,
        email,
        password,
        avatar,
      }
    );

    return response.data;
  } catch (error) {
    if (axios.isAxiosError(error)) {
      const message =
        error.response?.data?.msg ||
        error.response?.data?.message ||
        "Registration failed";
      throw new Error(message);
    }

    throw new Error("An unexpected error occurred");
  }
};
