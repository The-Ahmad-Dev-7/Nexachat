/// <reference types="jest" />
/*
 * Voice messages (Phase 21) against a fake socket, a fake recorder and a
 * fake player (expo-audio mock in setup.ts). What is proven here:
 *   - composer: mic when empty, Send when there is text, back to mic
 *   - permission: NexaChat explanation -> real OS request, recording
 *     never starts in the same press; permanently denied -> Settings
 *   - hold to record: timer = the recorder's own duration; release sends
 *     (into the outbox, upload as audio, metadata with the message);
 *     too short is discarded; slide left cancels; slide up locks
 *   - locked: pause/resume use the recorder's pause/record (one file),
 *     stop -> preview -> play the local file -> send
 *   - bubble: stored waveform + duration, play/pause/resume on the real
 *     player, elapsed time from player status, one message at a time,
 *     1x/1.5x/2x, waveform tap seeks, listened reported only past the
 *     threshold and only for incoming messages, deleted while playing
 *   - long press -> Forward opens Forward To with the voice details;
 *     Forward To shows a voice preview and forwards by message id
 *   - pure helpers: waveform from real levels, dB mapping, rates
 */
import React from "react";
import { Linking } from "react-native";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { getByGestureTestId } from "react-native-gesture-handler/jest-utils";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { AuthContext } from "@/context/authcontext";
import { DialogHost } from "@/components/ThemedDialog";

// --- fake socket ---
const handlers: Record<string, Function[]> = {};
const emitted: { event: string; payload: any }[] = [];
let ackResponder: (event: string, payload: any) => Promise<any> = async () => ({ success: false });
const fakeSocket: any = {
  connected: true,
  on: (e: string, h: Function) => ((handlers[e] ||= []).push(h)),
  once: (e: string, h: Function) => ((handlers[e] ||= []).push(h)),
  off: (e: string, h: Function) => (handlers[e] = (handlers[e] || []).filter((x) => x !== h)),
  emit: (event: string, payload: any) => emitted.push({ event, payload }),
  timeout: () => ({
    emitWithAck: async (event: string, payload: any) => {
      emitted.push({ event, payload });
      return ackResponder(event, payload);
    },
    emit: (event: string, payload: any, cb?: Function) => {
      emitted.push({ event, payload });
      cb?.(null, { success: true, data: [] });
    },
  }),
};
const serverSends = (event: string, payload: any) =>
  act(() => (handlers[event] || []).forEach((h) => h(payload)));

jest.mock("@/socket/sockets", () => ({
  getSocket: () => fakeSocket,
  ConnectSocket: jest.fn(),
  disconnectSocket: jest.fn(),
}));
jest.mock("@/services/tokenStore", () => ({ getAccessToken: jest.fn(async () => "access-token") }));
jest.mock("@/services/authservices", () => ({ refreshAccessToken: jest.fn(async () => null) }));

const VOICE_URL = "https://res.cloudinary.com/demo/video/upload/v1/message-attachment/voice-1.m4a";
jest.mock("@/services/imageService", () => ({
  ReadyToUploadMedia: jest.fn(async () => ({
    success: true,
    data: "https://res.cloudinary.com/demo/video/upload/v1/message-attachment/voice-1.m4a",
  })),
}));

let mockParams: Record<string, string> = {};
jest.mock("expo-router", () => {
  const React = require("react");
  const router = { push: jest.fn(), back: jest.fn(), replace: jest.fn() };
  return {
    useRouter: () => router,
    router,
    useFocusEffect: (cb: () => void | (() => void)) => React.useEffect(cb, [cb]),
    useLocalSearchParams: () => mockParams,
    Stack: { Screen: () => null },
  };
});

/* eslint-disable import/first */
import Chatting from "@/app/(main)/Chatting";
import ForwardPicker from "@/app/(main)/ForwardPicker";
import { __resetOutboxForTests, getOutboxItems, startOutbox } from "@/services/outbox";
import { resetReceipts } from "@/socket/receipts";
import { __resetVoicePlayerForTests } from "@/services/voice/voicePlayer";
import {
  buildWaveform,
  formatVoiceTime,
  levelFromDb,
  nextRate,
  passedListenedThreshold,
} from "@/services/voice/voiceShared";
import { ReadyToUploadMedia } from "@/services/imageService";
/* eslint-enable import/first */

const audio = () => require("expo-audio").__audio;
const lastRecorder = () => audio().recorders[audio().recorders.length - 1];
const lastPlayer = () => audio().players[audio().players.length - 1];
const router = () => require("expo-router").router;

const CHAT_PARAMS = {
  id: "c1",
  name: "Bob",
  type: "direct",
  participants: JSON.stringify([
    { _id: "me", name: "Me" },
    { _id: "bob", name: "Bob" },
  ]),
};

const metrics = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 24, left: 0, right: 0, bottom: 24 },
};

const WAVE = Array.from({ length: 40 }, (_, i) => Math.round(Math.abs(Math.sin(i / 4)) * 100) / 100);
const voiceMsg = (id: string, sender: string, extra: object = {}) => ({
  _id: id,
  conversationId: "c1",
  sender: { id: sender, name: sender, avatar: "" },
  content: "",
  attachment: VOICE_URL.replace("voice-1", id),
  attachmentType: "audio",
  voice: { durationMs: 45_000, waveform: WAVE, mimeType: "audio/mp4", size: 182_400 },
  listened: false,
  createdAt: new Date().toISOString(),
  ...extra,
});

const withProviders = (node: React.ReactNode) => (
  <SafeAreaProvider initialMetrics={metrics}>
    <AuthContext.Provider
      value={{
        token: "t",
        user: { id: "me", name: "Me", email: "m@x.io", avatar: "" } as any,
        signIn: async () => {},
        signOut: async () => {},
        signUp: async () => {},
        updateToken: async () => {},
      }}
    >
      {node}
      <DialogHost />
    </AuthContext.Provider>
  </SafeAreaProvider>
);

const mountChat = async (history: object[] = []) => {
  mockParams = CHAT_PARAMS;
  const view = await render(withProviders(<Chatting />));
  await serverSends("getMessages", { success: true, conversationId: "c1", data: history });
  return view;
};

const flush = (ms = 20) => new Promise((r) => setTimeout(r, ms));
const tick = (ms = 20) => act(async () => {
  await flush(ms);
});

// the mic gesture, driven step by step (finger stays down across awaits)
// The gesture grabbed at touch-down keeps receiving the finger's events,
// even after its button is replaced (lock -> panel), as on a device.
let heldMic: any = null;
const pressMic = () =>
  act(async () => {
    heldMic = getByGestureTestId("mic-gesture");
    heldMic.handlers.onBegin({});
    await flush(40);
  });
const moveFinger = (x: number, y: number) =>
  act(async () => {
    heldMic.handlers.onUpdate({ translationX: x, translationY: y });
    await flush(10);
  });
const liftFinger = () =>
  act(async () => {
    heldMic.handlers.onFinalize({}, true);
    await flush(60);
  });
/** the recorder records `ms` more; the hook polls every 100 ms */
const speak = (ms: number, db = -20) =>
  act(async () => {
    audio().advance(ms, db);
    await flush(130);
  });

const pressDialogButton = (label: string) => act(() => fireEvent.press(screen.getByText(label)));

beforeEach(async () => {
  for (const k of Object.keys(handlers)) delete handlers[k];
  emitted.length = 0;
  __resetOutboxForTests();
  resetReceipts();
  __resetVoicePlayerForTests();
  audio().reset();
  (ReadyToUploadMedia as jest.Mock).mockClear();
  router().push.mockClear();
  ackResponder = async (event, payload) =>
    event === "newMessage"
      ? {
          success: true,
          data: voiceMsg("srv-1", "me", {
            clientMessageId: payload.clientMessageId,
            status: "sent",
            voice: payload.voice,
          }),
        }
      : { success: false };
  await startOutbox("me", fakeSocket);
});

afterEach(() => {
  jest.restoreAllMocks();
});

// ===================================================================

describe("voice helpers", () => {
  it("builds the stored waveform from real mic levels (louder = taller), normalised", () => {
    const quiet = Array.from({ length: 50 }, () => 0.1);
    const loud = Array.from({ length: 50 }, () => 0.8);
    const wave = buildWaveform([...quiet, ...loud], 40);
    expect(wave).toHaveLength(40);
    expect(Math.max(...wave)).toBe(1);
    expect(wave[5]).toBeLessThan(wave[35]);
    expect(wave.every((v) => v >= 0.05 && v <= 1)).toBe(true);
  });

  it("maps dB metering, formats times, cycles rates, applies the listened threshold", () => {
    expect(levelFromDb(-160)).toBe(0);
    expect(levelFromDb(0)).toBe(1);
    expect(levelFromDb(-25)).toBeCloseTo(0.5);
    expect(formatVoiceTime(45_000)).toBe("0:45");
    expect(formatVoiceTime(725_000)).toBe("12:05");
    expect(nextRate(1)).toBe(1.5);
    expect(nextRate(1.5)).toBe(2);
    expect(nextRate(2)).toBe(1);
    expect(passedListenedThreshold(4_000, 45_000)).toBe(false);
    expect(passedListenedThreshold(5_000, 45_000)).toBe(true);
    expect(passedListenedThreshold(1_600, 3_000)).toBe(true); // half of a short one
  });
});

describe("composer", () => {
  it("shows the mic when empty, Send when there is text, the mic again when cleared", async () => {
    await mountChat();
    expect(screen.getByTestId("mic-button")).toBeTruthy();
    expect(screen.queryByTestId("send-button")).toBeNull();

    await act(() => fireEvent.changeText(screen.getByPlaceholderText("Type here"), "hi"));
    expect(screen.getByTestId("send-button")).toBeTruthy();
    expect(screen.queryByTestId("mic-button")).toBeNull();

    await act(() => fireEvent.changeText(screen.getByPlaceholderText("Type here"), ""));
    expect(screen.getByTestId("mic-button")).toBeTruthy();
  });
});

describe("microphone permission", () => {
  it("explains first, then asks the OS; the same press never starts recording", async () => {
    audio().permission = { granted: false, status: "undetermined", canAskAgain: true };
    const expoAudio = require("expo-audio");
    await mountChat();
    await pressMic();
    expect(screen.getByText("Enable Microphone")).toBeTruthy();
    expect(
      screen.getByText("Allow NexaChat to access your microphone so you can record and send voice messages.")
    ).toBeTruthy();
    await pressDialogButton("Allow Microphone");
    await tick();
    expect(expoAudio.requestRecordingPermissionsAsync).toHaveBeenCalled();
    expect(lastRecorder().record).not.toHaveBeenCalled();
    expect(screen.queryByTestId("recording-strip")).toBeNull();
  });

  it("'Not Now' asks nothing; permanently denied offers Settings", async () => {
    audio().permission = { granted: false, status: "undetermined", canAskAgain: true };
    const expoAudio = require("expo-audio");
    expoAudio.requestRecordingPermissionsAsync.mockClear();
    await mountChat();
    await pressMic();
    await pressDialogButton("Not Now");
    await tick();
    expect(expoAudio.requestRecordingPermissionsAsync).not.toHaveBeenCalled();

    audio().permission = { granted: false, status: "denied", canAskAgain: false };
    const open = jest.spyOn(Linking, "openSettings").mockResolvedValue(undefined as any);
    await pressMic();
    expect(screen.getByText("Microphone is off")).toBeTruthy();
    await pressDialogButton("Open Settings");
    await tick();
    expect(open).toHaveBeenCalled();
    expect(lastRecorder().record).not.toHaveBeenCalled();
  });
});

describe("hold to record", () => {
  it("timer follows the recorder; release sends it as a voice message through the outbox", async () => {
    await mountChat();
    await pressMic();
    expect(lastRecorder().record).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId("recording-strip")).toBeTruthy();
    expect(screen.getByText("Slide to cancel")).toBeTruthy();
    expect(screen.getByTestId("lock-hint")).toBeTruthy();

    await speak(1_000);
    expect(screen.getByTestId("recording-timer")).toHaveTextContent("00:01");
    await speak(2_000, -10);
    expect(screen.getByTestId("recording-timer")).toHaveTextContent("00:03");

    await liftFinger();
    await tick(50);
    expect(lastRecorder().stop).toHaveBeenCalled();
    expect(screen.queryByTestId("recording-strip")).toBeNull();

    // uploaded as audio, then sent with its metadata
    expect(ReadyToUploadMedia).toHaveBeenCalledWith(
      { uri: lastRecorder().uri },
      "message-attachment",
      "audio",
      expect.objectContaining({ mimeType: "audio/mp4" })
    );
    const sent = emitted.find((e) => e.event === "newMessage");
    expect(sent?.payload).toEqual(
      expect.objectContaining({
        attachmentType: "audio",
        attachment: VOICE_URL,
        content: "",
        voice: expect.objectContaining({ durationMs: 3_000, mimeType: "audio/mp4", size: 1024 }),
      })
    );
    expect(sent?.payload.voice.waveform).toHaveLength(40);
    expect(sent?.payload.clientMessageId).toMatch(/^[A-Za-z0-9_-]{8,64}$/);
  });

  it("a release under 0.5 s is discarded, never sent", async () => {
    await mountChat();
    await pressMic();
    await speak(300);
    await liftFinger();
    await tick(50);
    expect(getOutboxItems()).toHaveLength(0);
    expect(emitted.some((e) => e.event === "newMessage")).toBe(false);
    expect(screen.getByText("Hold to record, release to send")).toBeTruthy();
  });

  it("sliding left past the threshold cancels: recorder stopped, nothing uploaded", async () => {
    await mountChat();
    await pressMic();
    await speak(2_000);
    await moveFinger(-60, 0);
    expect(screen.getByTestId("recording-strip")).toBeTruthy();
    await moveFinger(-130, -10);
    await tick();
    expect(lastRecorder().stop).toHaveBeenCalled();
    expect(screen.queryByTestId("recording-strip")).toBeNull();
    await liftFinger();
    await tick(50);
    expect(ReadyToUploadMedia).not.toHaveBeenCalled();
    expect(getOutboxItems()).toHaveLength(0);
  });

  it("slide up locks: pause/resume on the same recording, stop to preview, play it, send", async () => {
    await mountChat();
    await pressMic();
    await speak(1_000);
    await moveFinger(-5, -90);
    await liftFinger(); // released: recording continues hands-free
    expect(screen.getByTestId("voice-panel")).toBeTruthy();
    expect(lastRecorder().stop).not.toHaveBeenCalled();
    await speak(1_000);
    expect(screen.getByTestId("recording-timer")).toHaveTextContent("00:02");

    await act(() => fireEvent.press(screen.getByTestId("voice-pause")));
    expect(lastRecorder().pause).toHaveBeenCalled();
    await speak(5_000); // paused: the recorder does not advance
    expect(screen.getByTestId("recording-timer")).toHaveTextContent("00:02");

    await act(() => fireEvent.press(screen.getByTestId("voice-resume")));
    expect(lastRecorder().record).toHaveBeenCalledTimes(2);
    expect(lastRecorder().prepareToRecordAsync).toHaveBeenCalledTimes(1); // one file
    await speak(1_000);
    expect(screen.getByTestId("recording-timer")).toHaveTextContent("00:03");

    await act(async () => {
      fireEvent.press(screen.getByTestId("voice-stop"));
      await flush(30);
    });
    expect(screen.getByTestId("preview-play")).toBeTruthy();
    expect(screen.getByTestId("preview-time")).toHaveTextContent("0:03");

    await act(async () => {
      fireEvent.press(screen.getByTestId("preview-play"));
      await flush(30);
    });
    expect(lastPlayer().source).toEqual({ uri: lastRecorder().uri });
    expect(lastPlayer().play).toHaveBeenCalled();

    await act(async () => {
      fireEvent.press(screen.getByTestId("voice-send"));
      await flush(60);
    });
    const sent = emitted.find((e) => e.event === "newMessage");
    expect(sent?.payload.voice.durationMs).toBe(3_000);
    expect(screen.queryByTestId("voice-panel")).toBeNull();
  });

  it("delete in the locked panel discards the recording", async () => {
    await mountChat();
    await pressMic();
    await speak(2_000);
    await moveFinger(0, -100);
    await liftFinger();
    await act(async () => {
      fireEvent.press(screen.getByTestId("voice-delete"));
      await flush(30);
    });
    expect(lastRecorder().stop).toHaveBeenCalled();
    expect(screen.queryByTestId("voice-panel")).toBeNull();
    expect(ReadyToUploadMedia).not.toHaveBeenCalled();
  });
});

describe("voice bubble playback", () => {
  it("shows the stored duration; play / pause / resume drive the real player", async () => {
    await mountChat([voiceMsg("v1", "bob")]);
    expect(screen.getByTestId("voice-time-v1")).toHaveTextContent("0:45");

    await act(async () => {
      fireEvent.press(screen.getByTestId("voice-play-v1"));
      await flush(30);
    });
    const p = lastPlayer();
    expect(p.source).toEqual({ uri: voiceMsg("v1", "bob").attachment });
    expect(p.play).toHaveBeenCalledTimes(1);

    await act(() => p.emit({ playing: true, currentTime: 18, duration: 45 }));
    expect(screen.getByTestId("voice-time-v1")).toHaveTextContent("0:18 / 0:45");
    expect(screen.getByLabelText("Pause voice message")).toBeTruthy();

    await act(() => fireEvent.press(screen.getByTestId("voice-play-v1")));
    expect(p.pause).toHaveBeenCalled();
    expect(screen.getByLabelText("Play voice message")).toBeTruthy();

    await act(() => fireEvent.press(screen.getByTestId("voice-play-v1")));
    expect(p.replace).toHaveBeenCalledTimes(1); // resumed, not reloaded
    expect(p.play).toHaveBeenCalledTimes(2);
  });

  it("only one voice message plays at a time", async () => {
    await mountChat([voiceMsg("v1", "bob"), voiceMsg("v2", "bob")]);
    await act(async () => {
      fireEvent.press(screen.getByTestId("voice-play-v1"));
      await flush(30);
    });
    const p = lastPlayer();
    await act(() => p.emit({ playing: true, currentTime: 3, duration: 45 }));
    await act(async () => {
      fireEvent.press(screen.getByTestId("voice-play-v2"));
      await flush(30);
    });
    expect(p.pause).toHaveBeenCalled();
    expect(p.source).toEqual({ uri: voiceMsg("v2", "bob").attachment });
    await act(() => p.emit({ playing: true, currentTime: 1, duration: 45 }));
    expect(screen.getAllByLabelText("Pause voice message")).toHaveLength(1);
    // v1 kept its place
    expect(screen.getByTestId("voice-time-v1")).toHaveTextContent("0:03 / 0:45");
  });

  it("speed cycles 1x -> 1.5x -> 2x on the real player", async () => {
    await mountChat([voiceMsg("v1", "bob")]);
    await act(async () => {
      fireEvent.press(screen.getByTestId("voice-play-v1"));
      await flush(30);
    });
    expect(screen.getByTestId("voice-rate")).toHaveTextContent("1×");
    await act(() => fireEvent.press(screen.getByTestId("voice-rate")));
    expect(lastPlayer().setPlaybackRate).toHaveBeenLastCalledWith(1.5, "high");
    expect(screen.getByTestId("voice-rate")).toHaveTextContent("1.5×");
    await act(() => fireEvent.press(screen.getByTestId("voice-rate")));
    expect(lastPlayer().setPlaybackRate).toHaveBeenLastCalledWith(2, "high");
    await act(() => fireEvent.press(screen.getByTestId("voice-rate")));
    expect(screen.getByTestId("voice-rate")).toHaveTextContent("1×");
  });

  it("tapping the waveform seeks to that point", async () => {
    await mountChat([voiceMsg("v1", "bob")]);
    await act(() =>
      fireEvent(screen.getByLabelText("Voice message, 0:45"), "layout", {
        nativeEvent: { layout: { width: 200, height: 30, x: 0, y: 0 } },
      })
    );
    await act(async () => {
      (getByGestureTestId("wave-v1") as any).handlers.onEnd({ x: 100 }, true);
      await flush(40);
    });
    // half of 45 s
    expect(lastPlayer().seekTo).toHaveBeenCalledWith(22.5);
    expect(lastPlayer().play).toHaveBeenCalled();
  });

  it("reports 'listened' only past the threshold, and only for incoming messages", async () => {
    await mountChat([voiceMsg("v1", "bob"), voiceMsg("mine", "me", { status: "read" })]);
    await act(async () => {
      fireEvent.press(screen.getByTestId("voice-play-v1"));
      await flush(30);
    });
    const p = lastPlayer();
    await act(() => p.emit({ playing: true, currentTime: 2, duration: 45 }));
    expect(emitted.some((e) => e.event === "message:listened")).toBe(false);
    await act(() => p.emit({ playing: true, currentTime: 6, duration: 45 }));
    expect(emitted.filter((e) => e.event === "message:listened")).toEqual([
      { event: "message:listened", payload: { messageId: "v1" } },
    ]);
    expect(screen.getAllByTestId("voice-listened")).toHaveLength(1);

    // my own voice message: played to the end, never reported
    await act(async () => {
      fireEvent.press(screen.getByTestId("voice-play-mine"));
      await flush(30);
    });
    await act(() => p.emit({ playing: true, currentTime: 40, duration: 45 }));
    await act(() => p.emit({ playing: false, didJustFinish: true, currentTime: 45, duration: 45 }));
    expect(emitted.filter((e) => e.event === "message:listened")).toHaveLength(1);
  });

  it("a voice message deleted while playing stops at once", async () => {
    await mountChat([voiceMsg("v1", "bob")]);
    await act(async () => {
      fireEvent.press(screen.getByTestId("voice-play-v1"));
      await flush(30);
    });
    const p = lastPlayer();
    await act(() => p.emit({ playing: true, currentTime: 5, duration: 45 }));
    p.pause.mockClear();
    await serverSends("messageDeleted", { conversationId: "c1", messageId: "v1", scope: "everyone" });
    expect(p.pause).toHaveBeenCalled();
    expect(screen.getByTestId("deleted-placeholder")).toBeTruthy();
    expect(screen.queryByTestId("voice-play-v1")).toBeNull();
  });

  it("the sender's bubble shows ticks and the listened mic; the recipient's shows no ticks", async () => {
    await mountChat([
      voiceMsg("mine", "me", { status: "read", listened: true }),
      voiceMsg("theirs", "bob"),
    ]);
    expect(screen.getByTestId("voice-listened")).toBeTruthy();
    expect(screen.getByTestId("voice-unlistened")).toBeTruthy();
    expect(screen.getAllByTestId("status-read")).toHaveLength(1);
  });
});

describe("outbox: voice uploads", () => {
  it("a retryable server answer keeps the message pending (not failed)", async () => {
    ackResponder = async () => ({ success: false, msg: "Couldn't check the voice message upload", retryable: true });
    await mountChat();
    await pressMic();
    await speak(2_000);
    await liftFinger();
    await tick(80);
    const item = getOutboxItems()[0];
    expect(item?.state).toBe("pending");
    expect(item?.attachment).toBe(VOICE_URL); // the upload is not repeated
  });
});

describe("voice forwarding", () => {
  it("long press -> Forward opens Forward To with the message id and voice details", async () => {
    await mountChat([voiceMsg("v1", "bob")]);
    await act(() => fireEvent(screen.getByTestId("bubble-v1"), "longPress"));
    expect(screen.getByText("Voice message")).toBeTruthy();
    await pressDialogButton("Forward");
    await tick();
    expect(router().push).toHaveBeenCalledWith({
      pathname: "/(main)/ForwardPicker",
      params: expect.objectContaining({
        mediaType: "audio",
        messageId: "v1",
        mediaUrl: voiceMsg("v1", "bob").attachment,
      }),
    });
    const sentParams = router().push.mock.calls[0][0].params;
    expect(JSON.parse(sentParams.voice).durationMs).toBe(45_000);
  });

  it("long press -> Delete asks 'Delete Voice Message?'", async () => {
    await mountChat([voiceMsg("mine", "me", { status: "sent" })]);
    await act(() => fireEvent(screen.getByTestId("bubble-mine"), "longPress"));
    await pressDialogButton("Delete");
    await tick();
    expect(screen.getByText("Delete Voice Message?")).toBeTruthy();
    expect(screen.getByText("Delete for Everyone")).toBeTruthy();
    await pressDialogButton("Cancel");
  });

  it("Forward To shows a compact voice preview (no caption) and forwards by message id", async () => {
    mockParams = {
      mediaUrl: VOICE_URL,
      mediaType: "audio",
      messageId: "v1",
      voice: JSON.stringify({ durationMs: 45_000, waveform: WAVE, mimeType: "audio/mp4", size: 182_400 }),
    };
    ackResponder = async (event, payload) =>
      event === "newMessage"
        ? { success: true, data: { ...voiceMsg("f1", "me"), clientMessageId: payload.clientMessageId, forwarded: true } }
        : { success: false };
    await render(withProviders(<ForwardPicker />));
    await serverSends("getconversation", {
      success: true,
      data: [
        {
          _id: "g1",
          type: "group",
          name: "Project Team",
          participants: [{ _id: "me" }, { _id: "bob" }],
        },
      ],
    });
    expect(screen.getByTestId("voice-forward-preview")).toBeTruthy();
    expect(screen.getByText("0:45")).toBeTruthy();
    expect(screen.queryByPlaceholderText("Add a caption…")).toBeNull();
    await act(() => fireEvent.press(screen.getByTestId("recipient-g1")));
    act(() => {
      fireEvent.press(screen.getByText("Send"));
    });
    await waitFor(() => expect(emitted.some((e) => e.event === "newMessage")).toBe(true));
    const sent = emitted.find((e) => e.event === "newMessage")!.payload;
    expect(sent).toEqual(
      expect.objectContaining({
        conversationId: "g1",
        forwardOf: "v1",
        attachmentType: "audio",
        content: "",
      })
    );
    expect(ReadyToUploadMedia).not.toHaveBeenCalled(); // no re-upload
    await tick(50);
  });
});
