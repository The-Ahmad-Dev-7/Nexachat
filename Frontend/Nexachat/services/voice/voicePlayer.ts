import AsyncStorage from "@react-native-async-storage/async-storage";
import { createAudioPlayer, setAudioModeAsync, type AudioPlayer, type AudioStatus } from "expo-audio";
import { useSyncExternalStore } from "react";

import { getSocket } from "@/socket/sockets";
import { isListened, markListenedLocal } from "@/socket/receipts";
import { cachedVoiceUri, cacheVoiceInBackground } from "@/services/voice/voiceCache";
import { nextRate, passedListenedThreshold, PLAYBACK_RATES, type PlaybackRate } from "@/services/voice/voiceShared";

/*
 * ============================================================
 * One voice player for the whole app
 * ============================================================
 *
 *   - exactly one message plays at a time: playing B pauses A (A keeps
 *     its position, so pressing play on A again resumes there)
 *   - every number shown (position, duration, played bars) comes from
 *     the real player's status events, nothing is animated on a timer
 *   - only the active message's subscribers re-render while it plays;
 *     every other bubble reads a constant snapshot
 *   - stopped when: a recording starts, the chat is left, a video
 *     opens, the message is deleted, the user logs out
 *   - audio focus (calls, other apps) is handled natively by expo-audio:
 *     it pauses us, and our status follows
 * ============================================================
 */

export interface VoiceSnapshot {
  /** this message is the one loaded in the player */
  active: boolean;
  playing: boolean;
  /** loading / buffering before audio is available */
  loading: boolean;
  positionMs: number;
  durationMs: number;
  rate: PlaybackRate;
  error: string | null;
}

const IDLE: VoiceSnapshot = Object.freeze({
  active: false,
  playing: false,
  loading: false,
  positionMs: 0,
  durationMs: 0,
  rate: 1,
  error: null,
}) as VoiceSnapshot;

const RATE_KEY = "nexachat.voice.rate.v1";

let player: AudioPlayer | null = null;
let statusSub: { remove: () => void } | null = null;
let activeId: string | null = null;
let activeMeta: { uri: string; durationMs: number; reportListened: boolean } | null = null;
let rate: PlaybackRate = 1;
let rateLoaded = false;
let lastSeekAt = 0;

/** per message: what its bubble shows (inactive ones keep their paused position) */
const snapshots = new Map<string, VoiceSnapshot>();
const listeners = new Map<string, Set<() => void>>();
const reporting = new Set<string>();

const emit = (id: string) => listeners.get(id)?.forEach((l) => l());

const setSnapshot = (id: string, patch: Partial<VoiceSnapshot>) => {
  const prev = snapshots.get(id) ?? IDLE;
  const next = { ...prev, ...patch, rate };
  if (
    prev.active === next.active &&
    prev.playing === next.playing &&
    prev.loading === next.loading &&
    prev.positionMs === next.positionMs &&
    prev.durationMs === next.durationMs &&
    prev.rate === next.rate &&
    prev.error === next.error
  ) {
    return;
  }
  snapshots.set(id, next);
  emit(id);
};

const loadRate = async () => {
  if (rateLoaded) return;
  rateLoaded = true;
  try {
    const raw = Number(await AsyncStorage.getItem(RATE_KEY));
    if ((PLAYBACK_RATES as readonly number[]).includes(raw)) rate = raw as PlaybackRate;
  } catch {
    /* default 1x */
  }
};

// ---------------------------------------------------------------- listened

const reportListened = (messageId: string) => {
  if (isListened(messageId) || reporting.has(messageId)) return;
  const socket = getSocket();
  if (!socket?.connected) return; // tried again on the next play
  reporting.add(messageId);
  socket
    .timeout(8_000)
    .emit("message:listened", { messageId }, (err: unknown, res?: { success?: boolean }) => {
      reporting.delete(messageId);
      if (!err && res?.success) markListenedLocal(messageId);
    });
};

// ---------------------------------------------------------------- status

const onStatus = (status: AudioStatus) => {
  const id = activeId;
  if (!id || !activeMeta) return;

  const durationMs =
    status.duration > 0 ? Math.round(status.duration * 1000) : activeMeta.durationMs;

  if (status.error) {
    setSnapshot(id, { playing: false, loading: false, error: "Couldn't play this voice message" });
    return;
  }

  if (status.didJustFinish) {
    // back to the start, ready to replay
    setSnapshot(id, { playing: false, loading: false, positionMs: 0, durationMs });
    if (activeMeta.reportListened) reportListened(id);
    void player?.seekTo(0).catch(() => {});
    return;
  }

  // right after a seek the native position may still be the old one
  const positionMs =
    Date.now() - lastSeekAt < 250
      ? (snapshots.get(id) ?? IDLE).positionMs
      : Math.min(durationMs || Infinity, Math.round(status.currentTime * 1000));

  setSnapshot(id, {
    playing: status.playing,
    loading: !status.isLoaded || (status.isBuffering && !status.playing),
    positionMs,
    durationMs,
    error: null,
  });

  if (
    status.playing &&
    activeMeta.reportListened &&
    passedListenedThreshold(positionMs, durationMs)
  ) {
    reportListened(id);
  }
};

const ensurePlayer = (): AudioPlayer => {
  if (player) return player;
  player = createAudioPlayer(null, { updateInterval: 100 });
  statusSub = player.addListener("playbackStatusUpdate", onStatus);
  return player;
};

// ---------------------------------------------------------------- API

export interface VoiceSource {
  messageId: string;
  /** remote https URL, or a local file for a message still uploading */
  uri: string;
  durationMs: number;
  /** incoming messages report "listened" once the threshold is passed */
  reportListened: boolean;
}

const load = async (src: VoiceSource, startAtMs: number) => {
  await loadRate();
  const p = ensurePlayer();

  // pause whoever was playing; they keep their position
  if (activeId && activeId !== src.messageId) {
    p.pause();
    setSnapshot(activeId, { active: false, playing: false, loading: false });
  }

  activeId = src.messageId;
  activeMeta = { uri: src.uri, durationMs: src.durationMs, reportListened: src.reportListened };
  setSnapshot(src.messageId, {
    active: true,
    loading: true,
    error: null,
    durationMs: src.durationMs,
    positionMs: startAtMs,
  });

  // the loudspeaker even in silent mode, like any messaging app
  await setAudioModeAsync({ playsInSilentMode: true, allowsRecording: false }).catch(() => {});

  const local = /^https:\/\//.test(src.uri) ? cachedVoiceUri(src.uri) : null;
  p.replace({ uri: local ?? src.uri });
  if (!local && /^https:\/\//.test(src.uri)) cacheVoiceInBackground(src.uri);

  p.setPlaybackRate(rate, "high"); // pitch corrected
  lastSeekAt = 0; // a seek on the previous message must not hide this one's position
  if (startAtMs > 0) {
    lastSeekAt = Date.now();
    await p.seekTo(startAtMs / 1000).catch(() => {});
  }
  p.play();
};

/** Play / pause button. */
export const toggleVoice = async (src: VoiceSource): Promise<void> => {
  if (activeId === src.messageId && player) {
    const snap = snapshots.get(src.messageId) ?? IDLE;
    if (snap.playing) {
      player.pause();
      setSnapshot(src.messageId, { playing: false });
    } else {
      player.setPlaybackRate(rate, "high");
      player.play();
      setSnapshot(src.messageId, { playing: true, error: null });
    }
    return;
  }
  const saved = snapshots.get(src.messageId)?.positionMs ?? 0;
  await load(src, saved);
};

/** Tap / drag on the waveform: jump there (and play from there). */
export const seekVoice = async (src: VoiceSource, positionMs: number): Promise<void> => {
  const ms = Math.max(0, Math.min(src.durationMs || positionMs, positionMs));
  if (activeId === src.messageId && player) {
    lastSeekAt = Date.now();
    setSnapshot(src.messageId, { positionMs: ms });
    await player.seekTo(ms / 1000).catch(() => {});
    if (!(snapshots.get(src.messageId) ?? IDLE).playing) {
      player.play();
      setSnapshot(src.messageId, { playing: true });
    }
    return;
  }
  await load(src, ms);
};

/** 1x -> 1.5x -> 2x -> 1x; remembered for next time. */
export const cycleVoiceRate = (): PlaybackRate => {
  rate = nextRate(rate);
  void AsyncStorage.setItem(RATE_KEY, String(rate)).catch(() => {});
  player?.setPlaybackRate(rate, "high");
  if (activeId) setSnapshot(activeId, {});
  return rate;
};

export const getVoiceRate = (): PlaybackRate => rate;

/** Pause whatever is playing (recording starts, a video opens, app leaves). */
export const pauseVoice = (): void => {
  if (!activeId || !player) return;
  player.pause();
  setSnapshot(activeId, { playing: false });
};

/** The message was deleted: stop it if it is the one loaded, forget it. */
export const stopVoiceFor = (messageId: string): void => {
  if (activeId === messageId) {
    player?.pause();
    activeId = null;
    activeMeta = null;
  }
  if (snapshots.delete(messageId)) emit(messageId);
};

/**
 * Leaving the chat / logging out: stop, free the native player and
 * forget every position.
 */
export const releaseVoicePlayer = (): void => {
  try {
    player?.pause();
  } catch {
    /* already released */
  }
  statusSub?.remove();
  statusSub = null;
  try {
    player?.remove();
  } catch {
    /* already released */
  }
  player = null;
  activeId = null;
  activeMeta = null;
  lastSeekAt = 0;
  const ids = [...snapshots.keys()];
  snapshots.clear();
  reporting.clear();
  ids.forEach(emit);
};

export const getActiveVoiceId = (): string | null => activeId;

/** One message's player state; other messages do not re-render. */
export const useVoicePlayback = (messageId: string): VoiceSnapshot =>
  useSyncExternalStore(
    (fn) => {
      let set = listeners.get(messageId);
      if (!set) listeners.set(messageId, (set = new Set()));
      set.add(fn);
      return () => {
        set!.delete(fn);
        if (set!.size === 0) listeners.delete(messageId);
      };
    },
    () => snapshots.get(messageId) ?? IDLE,
    () => IDLE
  );

export const __resetVoicePlayerForTests = () => {
  releaseVoicePlayer();
  rate = 1;
  rateLoaded = false;
};
