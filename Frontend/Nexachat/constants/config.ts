
import Constants from "expo-constants";
import { Platform } from "react-native";

/*
 * Nexachat runtime API configuration (single source of truth).
 *
 * By default both HTTP and Socket.IO use the deployed HTTPS API.
 * EXPO_PUBLIC_API_URL overrides it with a custom URL.
 * Set EXPO_PUBLIC_API_URL=lan to opt into Metro LAN autodetection
 * and emulator/localhost fallback for local development.
 *
 * Restart Metro (npx expo start -c) after changing .env.local.
 */

/** Backend port. Override with EXPO_PUBLIC_API_PORT in .env.local. */
const API_PORT = process.env.EXPO_PUBLIC_API_PORT?.trim() || "3000";
const HOSTED_API_URL = "https://nexachat-backend.vercel.app";

type Maybe<T> = T | null | undefined;

/** Reads the hostname part of a "host:port" or "[v6]:port" pair. */
const getHostname = (hostUri: string): string | null => {
  if (hostUri.startsWith("[")) {
    const end = hostUri.indexOf("]");
    return end === -1 ? null : hostUri.slice(1, end);
  }

  const colonIndex = hostUri.lastIndexOf(":");
  const host = colonIndex === -1 ? hostUri : hostUri.slice(0, colonIndex);

  return host.trim() || null;
};

/**
 * The LAN host Expo used to load this bundle, e.g. "192.168.1.9".
 * Returns null when it cannot be determined (production builds,
 * tunnel mode, plain web deploy, ...).
 */
const resolveExpoLanHost = (): string | null => {
  const hostUri =
    // Expo Go / dev clients on recent SDKs
    (Constants.expoConfig as Maybe<{ hostUri?: string }>)?.hostUri ??
    // Expo Go on older SDKs
    (Constants.expoGoConfig as Maybe<{ debuggerHost?: string }>)
      ?.debuggerHost ??
    // Legacy manifest fallback
    (Constants.manifest as Maybe<{ debuggerHost?: string }>)?.debuggerHost;

  if (typeof hostUri !== "string" || hostUri.length === 0) {
    return null;
  }

  const hostname = getHostname(hostUri);

  // Tunnel mode (*.exp.direct) only forwards Metro, not the API
  // on :3000, so it must NOT be used as the backend host.
  if (
    !hostname ||
    hostname.endsWith(".exp.direct") ||
    hostname.endsWith(".expo.dev")
  ) {
    return null;
  }

  return hostname;
};

const normalizeEnvUrl = (value: string): string => {
  const trimmed = value.trim().replace(/\/+$/, "");

  if (trimmed.length === 0) {
    return "";
  }

  return /^https?:\/\//i.test(trimmed) ? trimmed : `http://${trimmed}`;
};

const buildApiUrl = (): string => {
  const override = process.env.EXPO_PUBLIC_API_URL?.trim() ?? "";

  if (!override) return HOSTED_API_URL;
  if (override.toLowerCase() !== "lan") {
    return normalizeEnvUrl(override) || HOSTED_API_URL;
  }

  // Explicit LAN mode: automatic host detection while developing with Expo.
  const lanHost = resolveExpoLanHost();

  if (lanHost) {
    return `http://${lanHost}:${API_PORT}`;
  }

  // Local-development platform defaults.
  if (Platform.OS === "android") {
    // The Android emulator reaches the host machine via this alias.
    return `http://10.0.2.2:${API_PORT}`;
  }

  // Web on the same machine + iOS simulator.
  return `http://localhost:${API_PORT}`;
};

export const API_URL = buildApiUrl();

if (__DEV__) {
  console.log(`[Nexachat] API_URL resolved to: ${API_URL}`);
}

export const CLOUDINARY_CLOUD_NAME = "yv7ffnux";
export const CLOUDINARY_UPLOAD_PRESET = "Nexachat";