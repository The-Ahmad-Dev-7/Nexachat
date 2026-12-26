import { setAudioModeAsync, useAudioRecorder } from "expo-audio";
import { File } from "expo-file-system";
import { useCallback, useEffect, useRef, useState } from "react";
import { AppState } from "react-native";

import { showToast } from "@/components/ThemedDialog";
import { ensureMicPermission } from "@/services/voice/micPermission";
import { pauseVoice } from "@/services/voice/voicePlayer";
import {
  buildWaveform,
  levelFromDb,
  VOICE_LIMITS,
  VOICE_MIME,
  VOICE_RECORDING_OPTIONS,
} from "@/services/voice/voiceShared";
import { haptic } from "@/utils/haptics";

/*
 * ============================================================
 * Voice recording state machine
 * ============================================================
 *
 *   idle ──hold──▶ holding ──release──▶ (send)
 *                    │  └─slide left──▶ (cancelled, file deleted)
 *                    └─slide up──▶ locked ◀──resume── paused
 *                                   │  └──pause──▶ paused
 *                                   └─stop──▶ preview ──send / delete
 *
 * Every number on screen comes from the recorder itself: the timer is
 * its durationMillis and the bars are its metering (mic level), read
 * every 100 ms. Pause / resume are the recorder's own, so the final
 * file is one continuous recording.
 *
 * The microphone is never left on: cancel, send, leaving the screen and
 * the app going to the background all stop or pause it.
 * ============================================================
 */

export type RecorderPhase = "idle" | "starting" | "holding" | "locked" | "paused" | "preview";

export interface FinishedRecording {
  uri: string;
  durationMs: number;
  waveform: number[];
  size: number;
  mimeType: string;
}

const LIVE_BARS = 32;
const POLL_MS = 100;

const deleteFile = (uri: string | null | undefined) => {
  if (!uri) return;
  try {
    const f = new File(uri);
    if (f.exists) f.delete();
  } catch {
    /* already gone */
  }
};

export const useVoiceRecorder = () => {
  const recorder = useAudioRecorder(VOICE_RECORDING_OPTIONS);
  const [phase, setPhaseState] = useState<RecorderPhase>("idle");
  const [durationMs, setDurationMs] = useState(0);
  const [liveLevels, setLiveLevels] = useState<number[]>([]);
  const [preview, setPreview] = useState<FinishedRecording | null>(null);

  const phaseRef = useRef<RecorderPhase>("idle");
  const samples = useRef<number[]>([]);
  const lastDuration = useRef(0);
  const poll = useRef<ReturnType<typeof setInterval> | null>(null);
  const releasedEarly = useRef(false);
  const previewRef = useRef<FinishedRecording | null>(null);
  const autoStop = useRef<() => void>(() => {});

  const setPhase = useCallback((p: RecorderPhase) => {
    phaseRef.current = p;
    setPhaseState(p);
  }, []);

  const stopPolling = () => {
    if (poll.current) clearInterval(poll.current);
    poll.current = null;
  };

  const startPolling = () => {
    stopPolling();
    poll.current = setInterval(() => {
      let s;
      try {
        s = recorder.getStatus();
      } catch {
        return;
      }
      lastDuration.current = s.durationMillis ?? lastDuration.current;
      setDurationMs(lastDuration.current);
      if (s.isRecording) {
        const level = levelFromDb(s.metering);
        samples.current.push(level);
        setLiveLevels((prev) => {
          const next = prev.length >= LIVE_BARS ? prev.slice(1) : prev.slice();
          next.push(level);
          return next;
        });
      }
      if (lastDuration.current >= VOICE_LIMITS.maxDurationMs) autoStop.current();
    }, POLL_MS);
  };

  const micOff = () => {
    void setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true }).catch(() => {});
  };

  const reset = useCallback(() => {
    stopPolling();
    samples.current = [];
    lastDuration.current = 0;
    releasedEarly.current = false;
    setDurationMs(0);
    setLiveLevels([]);
    setPhase("idle");
  }, [setPhase]);

  /** stops the recorder; resolves with the file, or null if unusable */
  const finalize = useCallback(async (): Promise<FinishedRecording | null> => {
    stopPolling();
    let final = lastDuration.current;
    try {
      final = recorder.getStatus().durationMillis || final;
    } catch {
      /* keep the last polled value */
    }
    try {
      await recorder.stop();
    } catch {
      /* stopping an already stopped recorder */
    }
    micOff();
    const uri = recorder.uri;
    if (!uri) return null;

    if (final < VOICE_LIMITS.minDurationMs) {
      deleteFile(uri);
      showToast("Hold to record, release to send");
      return null;
    }
    let size = 0;
    try {
      size = new File(uri).size ?? 0;
    } catch {
      size = 0;
    }
    if (size <= 0) {
      deleteFile(uri);
      showToast("Couldn't save the recording");
      return null;
    }
    if (size > VOICE_LIMITS.maxBytes) {
      deleteFile(uri);
      showToast("Recording is too large to send");
      return null;
    }
    return {
      uri,
      durationMs: Math.min(final, VOICE_LIMITS.maxDurationMs),
      waveform: buildWaveform(samples.current),
      size,
      mimeType: VOICE_MIME,
    };
  }, [recorder]);

  /** Finger down on the mic. Resolves true when recording really started. */
  const begin = useCallback(async (): Promise<boolean> => {
    if (phaseRef.current !== "idle") return false;
    releasedEarly.current = false;
    setPhase("starting");

    const permission = await ensureMicPermission();
    if (permission !== "granted") {
      setPhase("idle");
      return false;
    }

    try {
      pauseVoice(); // never record over a playing message
      await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
      await recorder.prepareToRecordAsync();
      recorder.record();
    } catch {
      micOff();
      setPhase("idle");
      showToast("Couldn't start recording");
      return false;
    }

    samples.current = [];
    lastDuration.current = 0;
    setDurationMs(0);
    setLiveLevels([]);
    setPhase("holding");
    haptic("tap");
    startPolling();

    if (releasedEarly.current) {
      // the finger was lifted while we were starting: a tap, not a hold
      await finalize();
      reset();
      return false;
    }
    return true;
  }, [recorder, finalize, reset, setPhase]);

  /** Finger lifted while holding: the recording to send, or null. */
  const release = useCallback(async (): Promise<FinishedRecording | null> => {
    if (phaseRef.current === "starting") {
      releasedEarly.current = true;
      return null;
    }
    if (phaseRef.current !== "holding") return null;
    const rec = await finalize();
    reset();
    return rec;
  }, [finalize, reset]);

  const cancel = useCallback(async () => {
    const p = phaseRef.current;
    if (p === "starting") {
      releasedEarly.current = true;
      return;
    }
    if (p === "idle") return;
    if (p === "preview") {
      deleteFile(previewRef.current?.uri);
      previewRef.current = null;
      setPreview(null);
      reset();
      return;
    }
    stopPolling();
    try {
      await recorder.stop();
    } catch {
      /* not recording */
    }
    micOff();
    deleteFile(recorder.uri);
    haptic("tap");
    reset();
  }, [recorder, reset]);

  /** the finger is (still) holding the mic: slides may cancel or lock */
  const isHolding = useCallback(
    () => phaseRef.current === "holding" || phaseRef.current === "starting",
    []
  );

  const lock = useCallback(() => {
    if (phaseRef.current !== "holding") return;
    setPhase("locked");
    haptic("tap");
  }, [setPhase]);

  const pause = useCallback(() => {
    if (phaseRef.current !== "locked") return;
    try {
      recorder.pause();
    } catch {
      return;
    }
    setPhase("paused");
  }, [recorder, setPhase]);

  const resume = useCallback(() => {
    if (phaseRef.current !== "paused") return;
    try {
      pauseVoice();
      recorder.record(); // continues the same file
    } catch {
      return;
    }
    setPhase("locked");
  }, [recorder, setPhase]);

  /** Locked/paused: stop and listen before sending. */
  const stopToPreview = useCallback(async () => {
    const p = phaseRef.current;
    if (p !== "locked" && p !== "paused") return;
    const rec = await finalize();
    if (!rec) {
      reset();
      return;
    }
    stopPolling();
    previewRef.current = rec;
    setPreview(rec);
    setPhase("preview");
  }, [finalize, reset, setPhase]);

  /** Locked/paused/preview: the recording to send (the UI is reset). */
  const takeForSending = useCallback(async (): Promise<FinishedRecording | null> => {
    const p = phaseRef.current;
    if (p === "preview") {
      const rec = previewRef.current;
      previewRef.current = null;
      setPreview(null);
      reset();
      return rec;
    }
    if (p !== "locked" && p !== "paused") return null;
    const rec = await finalize();
    reset();
    return rec;
  }, [finalize, reset]);

  // the 15-minute limit: stop and let the user listen / send
  useEffect(() => {
    autoStop.current = () => {
      const p = phaseRef.current;
      if (p === "holding") {
        setPhase("locked");
      }
      if (p === "holding" || p === "locked" || p === "paused") {
        showToast("Reached the 15-minute limit");
        void stopToPreview();
      }
    };
  }, [stopToPreview, setPhase]);

  // app to background: a held recording is cancelled (the finger is
  // gone), a hands-free one is paused (kept, mic off)
  useEffect(() => {
    const sub = AppState.addEventListener("change", (state) => {
      if (state === "active") return;
      if (phaseRef.current === "holding" || phaseRef.current === "starting") void cancel();
      else if (phaseRef.current === "locked") pause();
    });
    return () => sub.remove();
  }, [cancel, pause]);

  // leaving the screen (or logging out): nothing keeps recording
  useEffect(
    () => () => {
      stopPolling();
      const p = phaseRef.current;
      if (p === "holding" || p === "locked" || p === "paused") {
        void recorder.stop().catch(() => {});
        micOff();
        deleteFile(recorder.uri);
      }
      if (p === "preview") deleteFile(previewRef.current?.uri);
    },
    [recorder]
  );

  return {
    phase,
    durationMs,
    liveLevels,
    preview,
    begin,
    release,
    cancel,
    lock,
    isHolding,
    pause,
    resume,
    stopToPreview,
    takeForSending,
  };
};

export type VoiceRecorderApi = ReturnType<typeof useVoiceRecorder>;
