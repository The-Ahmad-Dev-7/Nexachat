/// <reference types="jest" />
/*
 * Full-screen media: pure helpers, the image viewer (contain fit, blurred
 * background, header, back) and the video player controls driven by a
 * mocked expo-video player that emits real events.
 */
import React from "react";
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { clamp, containSize, formatTime, maxPan, videoPosterUrl } from "@/utils/media";

const mockParams: Record<string, string> = {};
const mockRouter = { back: jest.fn(), push: jest.fn(), replace: jest.fn() };
jest.mock("expo-router", () => {
  const React = require("react");
  return {
    useRouter: () => mockRouter,
    useLocalSearchParams: () => mockParams,
    useFocusEffect: (cb: () => void | (() => void)) => React.useEffect(cb, []),
  };
});

// eslint-disable-next-line import/first
import ImageViewer from "@/app/(main)/ImageViewer";
// eslint-disable-next-line import/first
import VideoPlayer from "@/app/(main)/VideoPlayer";

const metrics = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 24, left: 0, right: 0, bottom: 24 },
};
const mount = (el: React.ReactElement) =>
  render(<SafeAreaProvider initialMetrics={metrics}>{el}</SafeAreaProvider>);

describe("media helpers", () => {
  it("derives a Cloudinary poster frame without a second player", () => {
    expect(
      videoPosterUrl("https://res.cloudinary.com/yv7ffnux/video/upload/v17/chat/clip.mp4")
    ).toBe("https://res.cloudinary.com/yv7ffnux/video/upload/so_0/v17/chat/clip.jpg");
    expect(videoPosterUrl("https://example.com/clip.mp4")).toBeNull();
    expect(videoPosterUrl("https://res.cloudinary.com/x/image/upload/a.png")).toBeNull();
    expect(videoPosterUrl(null)).toBeNull();
  });

  it("fits any orientation without distortion", () => {
    expect(containSize(4000, 3000, 400, 800)).toEqual({ width: 400, height: 300 }); // landscape
    expect(containSize(1080, 1920, 400, 800)).toEqual({ width: 400, height: 400 * (1920 / 1080) }); // portrait
    expect(containSize(500, 500, 400, 800)).toEqual({ width: 400, height: 400 }); // square
    const tall = containSize(300, 6000, 400, 800); // very tall strip
    expect(tall.height).toBe(800);
    expect(tall.width).toBeCloseTo(40);
  });

  it("limits panning so the zoomed photo never leaves the screen", () => {
    expect(maxPan(400, 1, 400)).toBe(0);
    expect(maxPan(400, 2, 400)).toBe(200);
    expect(maxPan(300, 1.2, 800)).toBe(0); // still smaller than the screen
    expect(clamp(500, -200, 200)).toBe(200);
  });

  it("formats playback times", () => {
    expect(formatTime(0)).toBe("0:00");
    expect(formatTime(24.9)).toBe("0:24");
    expect(formatTime(95)).toBe("1:35");
    expect(formatTime(3729)).toBe("1:02:09");
    expect(formatTime(NaN)).toBe("0:00");
  });
});

describe("ImageViewer", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    Object.assign(mockParams, {
      uri: "https://res.cloudinary.com/yv7ffnux/image/upload/v1/p.jpg",
      sender: "Bob",
      createdAt: new Date().toISOString(),
    });
  });

  it("shows the photo contain-fitted over a blurred copy, with header and download", async () => {
    await mount(<ImageViewer />);
    const photo = screen.getByTestId("image-viewer-photo");
    expect(photo.props.contentFit).toBe("contain");
    expect(screen.getByText("Bob")).toBeTruthy();
    expect(screen.getByText(/^Today, /)).toBeTruthy();
    expect(screen.getByLabelText("Download")).toBeTruthy();
    expect(screen.getByTestId("media-backdrop").props.blurRadius).toBe(45);
  });

  it("back returns to the chat", async () => {
    await mount(<ImageViewer />);
    await act(() => fireEvent.press(screen.getByLabelText("Back to chat")));
    expect(mockRouter.back).toHaveBeenCalled();
  });
});

describe("VideoPlayer", () => {
  const player = () => (globalThis as any).__lastVideoPlayer;

  beforeEach(() => {
    jest.clearAllMocks();
    Object.assign(mockParams, {
      uri: "https://res.cloudinary.com/yv7ffnux/video/upload/v1/clip.mp4",
      sender: "You",
      createdAt: new Date().toISOString(),
    });
  });

  const ready = async (duration = 95) => {
    const p = player();
    p.duration = duration;
    await act(() => {
      p.emit("sourceLoad", { duration });
      p.emit("statusChange", { status: "readyToPlay" });
    });
  };

  it("autoplays, shows real duration and time updates", async () => {
    await mount(<VideoPlayer />);
    expect(player().play).toHaveBeenCalled();
    expect(player().timeUpdateEventInterval).toBe(0.25);
    await ready(95);
    expect(screen.getByTestId("video-duration").props.children).toBe("1:35");
    await act(() => player().emit("timeUpdate", { currentTime: 24 }));
    expect(screen.getByTestId("video-current").props.children).toBe("0:24");
  });

  it("one toggle pauses and resumes from the same position", async () => {
    await mount(<VideoPlayer />);
    await ready();
    await act(() => {
      player().currentTime = 30;
      player().emit("timeUpdate", { currentTime: 30 });
    });
    await act(() => fireEvent.press(screen.getByTestId("video-small-toggle")));
    expect(player().pause).toHaveBeenCalled();
    expect(screen.getByTestId("video-small-toggle").props.accessibilityLabel).toBe("Play");
    await act(() => fireEvent.press(screen.getByTestId("video-small-toggle")));
    expect(player().currentTime).toBe(30); // resumed, not restarted
    expect(screen.getByTestId("video-small-toggle").props.accessibilityLabel).toBe("Pause");
  });

  it("offers replay at the end and restarts from 0", async () => {
    await mount(<VideoPlayer />);
    await ready();
    await act(() => {
      player().pause();
      player().emit("playToEnd");
    });
    const toggle = screen.getByTestId("video-small-toggle");
    expect(toggle.props.accessibilityLabel).toBe("Replay");
    await act(() => fireEvent.press(toggle));
    expect(player().currentTime).toBe(0);
    expect(player().playing).toBe(true);
  });

  it("uses a blurred Cloudinary poster, not a second player", async () => {
    await mount(<VideoPlayer />);
    const backdrop = screen.getByTestId("media-backdrop");
    expect(backdrop.props.blurRadius).toBe(45);
    expect(JSON.stringify(backdrop.props.source)).toContain("/so_0/");
    expect(screen.getAllByTestId("video-view")).toHaveLength(1);
  });

  it("pauses when leaving the player", async () => {
    const { unmount } = await mount(<VideoPlayer />);
    const p = player();
    await act(() => unmount());
    expect(p.pause).toHaveBeenCalled();
  });
});
