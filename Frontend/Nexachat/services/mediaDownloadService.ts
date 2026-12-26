import { useSyncExternalStore } from "react";
import { Linking, Platform } from "react-native";
import { File, Paths } from "expo-file-system";
import * as MediaLibrary from "expo-media-library";
import { API_URL } from "@/constants/config";
import { getAccessToken } from "@/services/tokenStore";
import { showDialog, showToast } from "@/components/ThemedDialog";

/*
 * ============================================================
 * mediaDownloadService: chat media -> device gallery
 * ============================================================
 *
 * The ONE download path used by the chat bubble and both
 * full-screen viewers.
 *
 *   1. Ask only for what saving needs (write access, granular
 *      photo|video on Android 13+).
 *   2. Stream the original file to a cache file natively
 *      (File.downloadFileAsync: no bytes pass through JS) with
 *      real progress.
 *   3. Asset.create() puts it in MediaStore / Photos, inside the
 *      "NexaChat Images" / "NexaChat Videos" album when the OS
 *      allows; otherwise it stays in the standard library.
 *   4. Success is reported only after the asset exists.
 *   5. The cache file is always removed.
 *
 * Why the old one failed: expo-media-library 57 turned the
 * functional `createAssetAsync` into a stub that always throws
 * ("will throw in runtime"); the new API is class based.
 *
 * Auth: chat media are Cloudinary URLs. The app's JWT is sent ONLY
 * when the URL is on NexaChat's own API host, never to a third party.
 * ============================================================
 */

export type MediaKind = "image" | "video";

export type DownloadState =
  | { status: "idle" }
  | { status: "downloading"; progress: number | null }
  | { status: "saved" }
  | { status: "failed"; reason: string }
  | { status: "denied" };

const IDLE: DownloadState = { status: "idle" };
const states = new Map<string, DownloadState>();
const listeners = new Set<() => void>();
const inFlight = new Map<string, Promise<DownloadState>>();

const setState = (url: string, state: DownloadState) => {
  states.set(url, state);
  listeners.forEach((l) => l());
};

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

/** Live download state for one media URL (shared by every button showing it). */
export const useMediaDownload = (url: string | null | undefined): DownloadState =>
  useSyncExternalStore(
    subscribe,
    () => (url ? states.get(url) ?? IDLE : IDLE),
    () => IDLE
  );

export const getDownloadState = (url: string): DownloadState => states.get(url) ?? IDLE;

export const ALBUMS: Record<MediaKind, string> = {
  image: "NexaChat Images",
  video: "NexaChat Videos",
};

const IMAGE_EXT = ["jpg", "jpeg", "png", "webp", "gif", "heic", "heif"];
const VIDEO_EXT = ["mp4", "mov", "m4v", "webm", "3gp", "mkv"];

/** Keeps the original format: extension from the URL path, else a safe default. */
export const extensionFor = (url: string, kind: MediaKind): string => {
  const pathPart = url.split("?")[0].split("#")[0];
  const match = pathPart.match(/\.([a-zA-Z0-9]{2,5})$/);
  const ext = match?.[1]?.toLowerCase() ?? "";
  const allowed = kind === "video" ? VIDEO_EXT : IMAGE_EXT;
  if (allowed.includes(ext)) return ext === "jpeg" ? "jpg" : ext;
  return kind === "video" ? "mp4" : "jpg";
};

const pad = (n: number) => String(n).padStart(2, "0");

/** NexaChat_IMG_20261226_134502_123.jpg style name (unique per download). */
export const fileNameFor = (url: string, kind: MediaKind, now = new Date()): string => {
  const stamp =
    `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}_` +
    `${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}_` +
    String(now.getMilliseconds()).padStart(3, "0");
  return `NexaChat_${kind === "video" ? "VID" : "IMG"}_${stamp}.${extensionFor(url, kind)}`;
};

const isOwnApi = (url: string): boolean => {
  try {
    return new URL(url).host === new URL(API_URL).host;
  } catch {
    return false;
  }
};

/** Maps a native/network error to a message a person can act on. */
export const describeError = (error: unknown): string => {
  const text = String((error as any)?.message ?? error ?? "").toLowerCase();
  if (/enospc|no space|storage|disk full|insufficient/.test(text)) {
    return "Not enough storage space on this device.";
  }
  if (/40[13]|unauthori[sz]ed|forbidden/.test(text)) {
    return "You don't have access to this file any more.";
  }
  if (/404|410|not found|gone|expired/.test(text)) {
    return "This file is no longer available.";
  }
  if (/network|timed? ?out|offline|unable to resolve|connection|socket|host/.test(text)) {
    return "Network problem. Check your connection and try again.";
  }
  return "The file could not be downloaded. Please try again.";
};

const askPermission = async (kind: MediaKind): Promise<"granted" | "denied"> => {
  const granular: MediaLibrary.GranularPermission[] = [kind === "video" ? "video" : "photo"];
  const current = await MediaLibrary.getPermissionsAsync(true, granular);
  if (current.granted) return "granted";
  if (!current.canAskAgain) return "denied";
  const asked = await MediaLibrary.requestPermissionsAsync(true, granular);
  return asked.granted ? "granted" : "denied";
};

const explainDenied = async () => {
  const choice = await showDialog({
    title: "Allow saving to your gallery",
    message:
      Platform.OS === "ios"
        ? "NexaChat needs permission to add photos and videos. Open Settings > NexaChat > Photos and choose \"Add Photos Only\" or \"Full Access\"."
        : "NexaChat needs permission to save photos and videos. Open Settings > Apps > NexaChat > Permissions and allow Photos and videos.",
    buttons: [
      { text: "Not now", style: "cancel" },
      { text: "Open Settings" },
    ],
  });
  if (choice === 1) void Linking.openSettings();
};

/** Saves the local file into the album (creating it if needed), or the plain library. */
const saveToLibrary = async (localUri: string, kind: MediaKind): Promise<"album" | "library"> => {
  const albumName = ALBUMS[kind];
  try {
    const album = await MediaLibrary.Album.get(albumName);
    if (album) {
      await MediaLibrary.Asset.create(localUri, album);
      return "album";
    }
  } catch {
    // album lookup can be restricted (e.g. limited access); fall through
  }

  const asset = await MediaLibrary.Asset.create(localUri);
  try {
    await MediaLibrary.Album.create(albumName, [asset], true);
    return "album";
  } catch {
    // the asset is already in the library; album creation is best effort
    return "library";
  }
};

const run = async (url: string, kind: MediaKind): Promise<DownloadState> => {
  setState(url, { status: "downloading", progress: null });

  let permission: "granted" | "denied";
  try {
    permission = await askPermission(kind);
  } catch {
    permission = "denied";
  }
  if (permission === "denied") {
    const state: DownloadState = { status: "denied" };
    setState(url, state);
    void explainDenied();
    return state;
  }

  const cacheFile = new File(Paths.cache, fileNameFor(url, kind));
  try {
    const headers: Record<string, string> = {};
    if (isOwnApi(url)) {
      const token = await getAccessToken();
      if (token) headers.Authorization = `Bearer ${token}`;
    }

    const downloaded = await File.downloadFileAsync(url, cacheFile, {
      headers,
      idempotent: true,
      onProgress: ({ bytesWritten, totalBytes }) => {
        setState(url, {
          status: "downloading",
          progress: totalBytes > 0 ? Math.min(1, bytesWritten / totalBytes) : null,
        });
      },
    });

    if (!downloaded?.exists || (downloaded.size ?? 0) <= 0) {
      throw new Error("Downloaded file is empty");
    }

    const where = await saveToLibrary(downloaded.uri, kind);
    const state: DownloadState = { status: "saved" };
    setState(url, state);
    showToast(
      where === "album"
        ? `Saved to ${ALBUMS[kind]}`
        : `Saved to your ${Platform.OS === "ios" ? "Photos" : "gallery"}`
    );
    return state;
  } catch (error) {
    // never log the URL: it can be a private media link
    console.log("Media download failed:", (error as any)?.message ?? "unknown error");
    const state: DownloadState = { status: "failed", reason: describeError(error) };
    setState(url, state);
    return state;
  } finally {
    try {
      if (cacheFile.exists) cacheFile.delete();
    } catch {
      // cache is cleaned by the OS eventually
    }
  }
};

/**
 * Downloads one chat media file into the gallery. Repeated taps while a
 * download for the same URL is running return the same promise (no
 * duplicate downloads). A failed/denied download can simply be retried.
 */
export const downloadMediaToGallery = (url: string, kind: MediaKind): Promise<DownloadState> => {
  const running = inFlight.get(url);
  if (running) return running;
  const task = run(url, kind).finally(() => inFlight.delete(url));
  inFlight.set(url, task);
  return task;
};

/** Test hook: forget all state. */
export const __resetDownloadsForTests = () => {
  states.clear();
  inFlight.clear();
};
