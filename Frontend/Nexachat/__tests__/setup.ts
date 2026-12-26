/// <reference types="jest" />
/* Shared mocks for render tests: no network, no native-only modules. */

jest.mock("expo-router", () => {
  const router = {
    push: jest.fn(),
    replace: jest.fn(),
    back: jest.fn(),
    dismiss: jest.fn(),
    dismissTo: jest.fn(),
    setParams: jest.fn(),
    canGoBack: jest.fn(() => true),
  };
  return {
    useRouter: () => router,
    router,
    useLocalSearchParams: () => ({}),
    useFocusEffect: (cb: () => void) => {
      const React = require("react");
      React.useEffect(cb, []);
    },
    Stack: { Screen: () => null },
  };
});

jest.mock("expo-router/react-navigation", () => ({
  useFocusEffect: (cb: () => void) => {
    const React = require("react");
    React.useEffect(cb, []);
  },
}));

jest.mock("@react-native-async-storage/async-storage", () =>
  require("@react-native-async-storage/async-storage/jest/async-storage-mock")
);

jest.mock("@/socket/sockets", () => ({
  getSocket: () => null,
  ConnectSocket: jest.fn(),
  disconnectSocket: jest.fn(),
}));

// expo-video has no native module under jest: a tiny controllable player.
jest.mock("expo-video", () => {
  const React = require("react");
  const { View } = require("react-native");
  const makePlayer = () => {
    const listeners: Record<string, Set<Function>> = {};
    const p: any = {
      playing: false,
      currentTime: 0,
      duration: 0,
      muted: false,
      loop: false,
      status: "loading",
      timeUpdateEventInterval: 0,
      play: jest.fn(() => {
        p.playing = true;
        p.emit("playingChange", { isPlaying: true });
      }),
      pause: jest.fn(() => {
        p.playing = false;
        p.emit("playingChange", { isPlaying: false });
      }),
      replace: jest.fn(),
      replaceAsync: jest.fn(async () => {}),
      seekBy: jest.fn(),
      release: jest.fn(),
      addListener: jest.fn((event: string, cb: Function) => {
        (listeners[event] ||= new Set()).add(cb);
        return { remove: () => listeners[event]?.delete(cb) };
      }),
      removeListener: jest.fn((event: string, cb: Function) => listeners[event]?.delete(cb)),
      emit: (event: string, payload?: any) => listeners[event]?.forEach((cb) => cb(payload)),
    };
    (globalThis as any).__lastVideoPlayer = p;
    return p;
  };
  return {
    useVideoPlayer: (_src: any, setup?: (p: any) => void) => {
      const ref = React.useRef(null);
      if (!ref.current) {
        ref.current = makePlayer();
        setup?.(ref.current);
      }
      return ref.current;
    },
    VideoView: (props: any) => React.createElement(View, { testID: "video-view", ...props }),
    createVideoPlayer: makePlayer,
  };
});

jest.mock("expo-media-library", () => ({
  requestPermissionsAsync: jest.fn(async () => ({ granted: true, status: "granted", canAskAgain: true })),
  getPermissionsAsync: jest.fn(async () => ({ granted: true, status: "granted", canAskAgain: true })),
  Asset: { create: jest.fn(async (uri: string, album?: any) => ({ id: "asset1", uri, album })) },
  Album: {
    get: jest.fn(async () => null),
    create: jest.fn(async (name: string) => ({ id: "album1", name })),
  },
}));

jest.mock("expo-file-system", () => {
  class File {
    uri: string;
    exists = true;
    size = 1024;
    constructor(...parts: any[]) {
      this.uri = parts.map((p) => (typeof p === "string" ? p : p.uri)).join("/");
    }
    delete = jest.fn(() => { this.exists = false; });
    static downloadFileAsync = jest.fn(async (_url: string, dest: any) => dest);
  }
  class Directory {
    uri: string;
    exists = true;
    constructor(...parts: any[]) {
      this.uri = parts.map((p) => (typeof p === "string" ? p : p.uri)).join("/");
    }
    create() { this.exists = true; }
  }
  return { File, Directory, Paths: { cache: { uri: "file:///cache" }, document: { uri: "file:///doc" } } };
});

jest.mock("expo-image-picker", () => ({
  requestMediaLibraryPermissionsAsync: jest.fn(async () => ({ granted: true })),
  requestCameraPermissionsAsync: jest.fn(async () => ({ granted: true })),
  launchImageLibraryAsync: jest.fn(async () => ({ canceled: true, assets: [] })),
  launchCameraAsync: jest.fn(async () => ({ canceled: true, assets: [] })),
}));

// Reanimated 4 + worklets have no native runtime under jest.
jest.mock("react-native-worklets", () => require("react-native-worklets/lib/module/mock"));
jest.mock("react-native-reanimated", () => require("react-native-reanimated/mock"));

// expo-notifications: a recording fake (no native module in jest)
jest.mock("expo-notifications", () => {
  const state = {
    handler: null as any,
    permission: { granted: false, status: "undetermined", canAskAgain: true },
    presented: [] as any[],
    lastResponse: null as any,
  };
  return {
    __state: state,
    setNotificationHandler: jest.fn((h: any) => {
      state.handler = h;
    }),
    getPermissionsAsync: jest.fn(async () => state.permission),
    requestPermissionsAsync: jest.fn(async () => state.permission),
    setNotificationChannelAsync: jest.fn(async () => null),
    getExpoPushTokenAsync: jest.fn(async () => ({ data: "ExponentPushToken[test-device]" })),
    getPresentedNotificationsAsync: jest.fn(async () => state.presented),
    dismissNotificationAsync: jest.fn(async () => {}),
    dismissAllNotificationsAsync: jest.fn(async () => {}),
    clearLastNotificationResponseAsync: jest.fn(async () => {}),
    useLastNotificationResponse: () => state.lastResponse,
    DEFAULT_ACTION_IDENTIFIER: "expo.modules.notifications.actions.DEFAULT",
    AndroidImportance: { HIGH: 4, DEFAULT: 3 },
  };
});

jest.mock("expo-device", () => ({ isDevice: true }));

// expo-audio has no native module under jest: a controllable recorder and
// player. Tests drive time and mic level with `__audio.advance(ms, db)`.
jest.mock("expo-audio", () => {
  const React = require("react");
  const state: any = {
    permission: { granted: true, status: "granted", canAskAgain: true },
    requestResult: { granted: true, status: "granted", canAskAgain: true },
    recorders: [] as any[],
    players: [] as any[],
    files: 0,
  };
  const makeRecorder = () => {
    const r: any = {
      durationMillis: 0,
      metering: -160,
      isRecording: false,
      prepared: false,
      uri: null as string | null,
      prepareToRecordAsync: jest.fn(async () => {
        r.prepared = true;
        r.durationMillis = 0;
        state.files += 1;
        r.uri = `file:///doc/recording-${state.files}.m4a`;
      }),
      record: jest.fn(() => {
        r.isRecording = true;
      }),
      pause: jest.fn(() => {
        r.isRecording = false;
      }),
      stop: jest.fn(async () => {
        r.isRecording = false;
        r.prepared = false;
      }),
      getStatus: () => ({
        canRecord: r.prepared,
        isRecording: r.isRecording,
        durationMillis: r.durationMillis,
        metering: r.metering,
        mediaServicesDidReset: false,
        url: r.uri,
      }),
    };
    state.recorders.push(r);
    return r;
  };
  const makePlayer = () => {
    const listeners = new Set<Function>();
    const p: any = {
      playing: false,
      currentTime: 0,
      duration: 0,
      playbackRate: 1,
      source: null,
      replace: jest.fn((src: any) => {
        p.source = src;
        p.currentTime = 0;
      }),
      play: jest.fn(() => {
        p.playing = true;
        p.emit({});
      }),
      pause: jest.fn(() => {
        p.playing = false;
        p.emit({});
      }),
      seekTo: jest.fn(async (s: number) => {
        p.currentTime = s;
      }),
      setPlaybackRate: jest.fn((r: number) => {
        p.playbackRate = r;
      }),
      remove: jest.fn(),
      addListener: jest.fn((_e: string, cb: Function) => {
        listeners.add(cb);
        return { remove: () => listeners.delete(cb) };
      }),
      emit: (patch: any) => {
        Object.assign(p, patch.playing === undefined ? {} : { playing: patch.playing });
        if (patch.currentTime !== undefined) p.currentTime = patch.currentTime;
        if (patch.duration !== undefined) p.duration = patch.duration;
        const status = {
          id: "p",
          currentTime: p.currentTime,
          duration: p.duration,
          playing: p.playing,
          isLoaded: true,
          isBuffering: false,
          didJustFinish: false,
          error: null,
          ...patch,
        };
        listeners.forEach((cb) => cb(status));
      },
    };
    state.players.push(p);
    return p;
  };
  state.advance = (ms: number, db = -20) => {
    const r = state.recorders[state.recorders.length - 1];
    if (r?.isRecording) {
      r.durationMillis += ms;
      r.metering = db;
    }
  };
  state.reset = () => {
    state.permission = { granted: true, status: "granted", canAskAgain: true };
    state.requestResult = { granted: true, status: "granted", canAskAgain: true };
    state.players.length = 0;
  };
  return {
    __audio: state,
    useAudioRecorder: () => {
      const ref = React.useRef(null);
      if (!ref.current) ref.current = makeRecorder();
      return ref.current;
    },
    createAudioPlayer: jest.fn(() => makePlayer()),
    setAudioModeAsync: jest.fn(async () => {}),
    getRecordingPermissionsAsync: jest.fn(async () => state.permission),
    requestRecordingPermissionsAsync: jest.fn(async () => state.requestResult),
    AudioQuality: { MIN: 0, LOW: 32, MEDIUM: 64, HIGH: 96, MAX: 127 },
    IOSOutputFormat: { MPEG4AAC: "aac " },
  };
});
