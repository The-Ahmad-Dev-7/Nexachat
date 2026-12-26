import { AudioQuality, IOSOutputFormat, type RecordingOptions } from "expo-audio";

/*
 * Voice messages: format, limits and waveform maths (pure, no state).
 *
 * Format: AAC in an .m4a (MPEG-4) container, mono, 44.1 kHz, 64 kbps.
 * Clear for speech, ~480 KB a minute, plays everywhere (Android, iOS,
 * browsers). The same limits are enforced again on the server.
 */

export const VOICE_LIMITS = {
  /** shorter holds are treated as an accidental tap and discarded */
  minDurationMs: 500,
  /** recording stops by itself here */
  maxDurationMs: 15 * 60 * 1000,
  maxBytes: 12 * 1024 * 1024,
} as const;

export const VOICE_MIME = "audio/mp4";
export const WAVEFORM_BARS = 40;

export const VOICE_RECORDING_OPTIONS: RecordingOptions = {
  extension: ".m4a",
  sampleRate: 44100,
  numberOfChannels: 1,
  bitRate: 64000,
  isMeteringEnabled: true,
  // pending recordings must survive an app restart (offline sends), so
  // they are kept in documents, not in the cache the OS may clear
  directory: "document",
  android: {
    outputFormat: "mpeg4",
    audioEncoder: "aac",
    maxFileSize: VOICE_LIMITS.maxBytes,
  },
  ios: {
    outputFormat: IOSOutputFormat.MPEG4AAC,
    audioQuality: AudioQuality.MEDIUM,
  },
  web: { mimeType: "audio/webm", bitsPerSecond: 64000 },
};

/**
 * Recorder metering is in dBFS (-160 silence .. 0 loudest). Speech sits
 * roughly in -50..-5, so that range is mapped to 0..1.
 */
export const levelFromDb = (db: number | undefined | null): number => {
  if (typeof db !== "number" || !Number.isFinite(db)) return 0;
  const floor = -50;
  if (db <= floor) return 0;
  if (db >= 0) return 1;
  return (db - floor) / -floor;
};

/**
 * Reduces the levels sampled while recording to `bars` values (peak of
 * each slice), normalised so the loudest bar is 1. The result is what is
 * stored with the message and drawn on every device.
 */
export const buildWaveform = (samples: number[], bars = WAVEFORM_BARS): number[] => {
  if (samples.length === 0) return Array.from({ length: bars }, () => 0.05);
  const out: number[] = [];
  for (let i = 0; i < bars; i++) {
    const from = Math.floor((i * samples.length) / bars);
    const to = Math.max(from + 1, Math.floor(((i + 1) * samples.length) / bars));
    let peak = 0;
    for (let j = from; j < to && j < samples.length; j++) peak = Math.max(peak, samples[j]!);
    out.push(peak);
  }
  const max = Math.max(...out);
  return out.map((v) => {
    const n = max > 0 ? v / max : 0;
    // a quiet bar is still a visible dot; round for compact storage
    return Math.round(Math.max(0.05, n) * 100) / 100;
  });
};

/**
 * Resamples a stored waveform (any length) to `bars` values for drawing.
 */
export const resampleWaveform = (wave: number[] | null | undefined, bars = WAVEFORM_BARS): number[] => {
  if (!wave || wave.length === 0) return Array.from({ length: bars }, () => 0.05);
  if (wave.length === bars) return wave;
  return Array.from({ length: bars }, (_, i) => {
    const v = wave[Math.min(wave.length - 1, Math.floor((i * wave.length) / bars))];
    return typeof v === "number" ? Math.min(1, Math.max(0.05, v)) : 0.05;
  });
};

/** 0:07, 1:45, 12:03 */
export const formatVoiceTime = (ms: number | null | undefined): string => {
  const total = Math.max(0, Math.floor((ms ?? 0) / 1000));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
};

/** 00:01, 00:02 … for the live recording timer */
export const formatRecordingTime = (ms: number): string => {
  const total = Math.max(0, Math.floor(ms / 1000));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
};

export const PLAYBACK_RATES = [1, 1.5, 2] as const;
export type PlaybackRate = (typeof PLAYBACK_RATES)[number];

export const nextRate = (rate: number): PlaybackRate => {
  const i = PLAYBACK_RATES.indexOf(rate as PlaybackRate);
  return PLAYBACK_RATES[(i + 1) % PLAYBACK_RATES.length]!;
};

/**
 * "Listened": real playback passed half of the message, or 5 seconds of
 * it, whichever comes first (or it finished). Opening the chat or
 * tapping play and pausing at once does not count.
 */
export const LISTENED_FRACTION = 0.5;
export const LISTENED_MIN_MS = 5_000;
export const passedListenedThreshold = (positionMs: number, durationMs: number): boolean => {
  if (durationMs <= 0) return false;
  return positionMs >= Math.min(durationMs * LISTENED_FRACTION, LISTENED_MIN_MS);
};
