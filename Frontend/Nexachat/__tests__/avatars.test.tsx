/// <reference types="jest" />
/*
 * Default avatars (Phase 20): one id per account, assigned by the
 * backend, mapped to the four bundled pictures in ONE place; priority
 * custom photo -> assigned default -> Avatar.png; a broken photo falls
 * back to the default; removing the photo shows the same default again
 * (no new pick); every screen asks the same component.
 */
import React from "react";
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { AuthContext } from "@/context/authcontext";
import { DialogHost } from "@/components/ThemedDialog";

// expo-image -> a plain view that keeps the props we check
jest.mock("expo-image", () => {
  const { View } = require("react-native");
  return {
    Image: (props: any) => (
      <View testID={props.testID ?? "avatar-img"} source={props.source} onError={props.onError} />
    ),
  };
});

const handlers: Record<string, Function[]> = {};
const emitted: { event: string; payload: any }[] = [];
const fakeSocket: any = {
  connected: true,
  on: (e: string, h: Function) => ((handlers[e] ||= []).push(h)),
  off: (e: string, h: Function) => (handlers[e] = (handlers[e] || []).filter((x) => x !== h)),
  emit: (event: string, payload: any) => emitted.push({ event, payload }),
};
jest.mock("@/socket/sockets", () => ({ getSocket: () => fakeSocket, ConnectSocket: jest.fn(), disconnectSocket: jest.fn() }));

// eslint-disable-next-line import/first
import Avatar from "@/components/Avatar";
// eslint-disable-next-line import/first
import GlassCardContainer from "@/components/GlassCardContainer";
// eslint-disable-next-line import/first
import MyConversationList from "@/components/conversationList";
// eslint-disable-next-line import/first
import ProfileModel from "@/app/(main)/profileModel";
// eslint-disable-next-line import/first
import {
  DEFAULT_AVATARS,
  FALLBACK_AVATAR,
  defaultAvatarSource,
  resolveAvatarSource,
} from "@/constants/avatars";

declare const __dirname: string;
// eslint-disable-next-line @typescript-eslint/no-require-imports
const fs = require("fs");
// eslint-disable-next-line @typescript-eslint/no-require-imports
const path = require("path");

const IMG = {
  avatar_1: require("@/assets/images/Image1.jpeg"),
  avatar_2: require("@/assets/images/Image2.jpeg"),
  avatar_3: require("@/assets/images/Image3.jpeg"),
  avatar_4: require("@/assets/images/Image4.jpeg"),
};
const FALLBACK = require("@/assets/images/Avatar.png");
const PHOTO = "https://res.cloudinary.com/demo/image/upload/v1/profiles/me.jpg";

const metrics = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 24, left: 0, right: 0, bottom: 24 },
};
const withUser = (user: any, ui: React.ReactElement) => (
  <SafeAreaProvider initialMetrics={metrics}>
    <AuthContext.Provider
      value={{ token: "t", user, signIn: async () => {}, signOut: async () => {}, signUp: async () => {}, updateToken: async () => {} }}
    >
      {ui}
      <DialogHost />
    </AuthContext.Provider>
  </SafeAreaProvider>
);
const sourceOf = (testID = "avatar-img") => screen.getByTestId(testID).props.source;

beforeEach(() => {
  emitted.length = 0;
  for (const k of Object.keys(handlers)) delete handlers[k];
});

describe("avatar mapping", () => {
  it("has exactly the backend's ids, each a different supplied picture; Avatar.png is not in the pool", () => {
    const backend = fs.readFileSync(path.join(__dirname, "../../../App_Backend/utils/avatars.ts"), "utf8");
    const backendIds = [...backend.match(/DEFAULT_AVATAR_IDS = \[([^\]]+)\]/)![1]!.matchAll(/"([^"]+)"/g)].map((m: any) => m[1] as string);
    expect(Object.keys(DEFAULT_AVATARS)).toEqual(backendIds);
    expect(backendIds).toEqual(["avatar_1", "avatar_2", "avatar_3", "avatar_4"]);
    for (const id of backendIds) expect(DEFAULT_AVATARS[id as keyof typeof DEFAULT_AVATARS]).toBe(IMG[id as keyof typeof IMG]);
    expect(new Set(Object.values(DEFAULT_AVATARS)).size).toBe(4);
    expect(Object.values(DEFAULT_AVATARS)).not.toContain(FALLBACK);
    expect(FALLBACK_AVATAR).toBe(FALLBACK);
  });

  it("priority: custom photo, then the assigned default, then Avatar.png", () => {
    expect(resolveAvatarSource(PHOTO, "avatar_3")).toEqual({ uri: PHOTO });
    expect(resolveAvatarSource(PHOTO, "avatar_3", true)).toBe(IMG.avatar_3);
    expect(resolveAvatarSource(null, "avatar_2")).toBe(IMG.avatar_2);
    expect(resolveAvatarSource(" ", "avatar_4")).toBe(IMG.avatar_4); // contacts send " " for none
    expect(resolveAvatarSource("", null)).toBe(FALLBACK); // older account
    expect(resolveAvatarSource(null, "avatar_99")).toBe(FALLBACK); // unknown id
    expect(defaultAvatarSource(undefined)).toBe(FALLBACK);
  });

  it("the app never picks one itself (no randomness on the client)", () => {
    for (const f of ["constants/avatars.ts", "components/Avatar.tsx"]) {
      const src = fs.readFileSync(path.join(__dirname, "..", f), "utf8");
      expect(src).not.toMatch(/Math\.random|randomInt/);
    }
  });
});

describe("<Avatar />", () => {
  it("shows the assigned default, the same on every render", async () => {
    const view = await render(<Avatar uri={null} defaultAvatarId="avatar_2" />);
    expect(sourceOf()).toBe(IMG.avatar_2);
    for (let i = 0; i < 3; i++) {
      await view.rerender(<Avatar uri={null} defaultAvatarId="avatar_2" size={40 + i} />);
      expect(sourceOf()).toBe(IMG.avatar_2);
    }
  });

  it("a custom photo wins; if it fails to load the assigned default shows; a new photo is tried again", async () => {
    const view = await render(<Avatar uri={PHOTO} defaultAvatarId="avatar_1" />);
    expect(sourceOf()).toEqual({ uri: PHOTO });
    await act(async () => screen.getByTestId("avatar-img").props.onError());
    expect(sourceOf()).toBe(IMG.avatar_1);
    const next = PHOTO.replace("me.jpg", "me2.jpg");
    await view.rerender(<Avatar uri={next} defaultAvatarId="avatar_1" />);
    expect(sourceOf()).toEqual({ uri: next });
  });

  it("no id (older account) -> Avatar.png; groups never use a personal default", async () => {
    const view = await render(<Avatar uri="" />);
    expect(sourceOf()).toBe(FALLBACK);
    await view.rerender(<Avatar uri={null} defaultAvatarId="avatar_3" isGroup />);
    expect(sourceOf()).toBe(FALLBACK);
  });
});

describe("screens use it", () => {
  it("chat header shows the other person's assigned default", async () => {
    await render(<GlassCardContainer name="Bob" avatar={null} defaultAvatarId="avatar_4" />);
    expect(sourceOf()).toBe(IMG.avatar_4);
  });

  it("chat list row: the other participant's default, or their photo", async () => {
    const item: any = {
      _id: "c1",
      type: "direct",
      participants: [
        { _id: "me", name: "Me", email: "me@x", defaultAvatarId: "avatar_1" },
        { _id: "u2", name: "Bob", email: "b@x", avatar: "", defaultAvatarId: "avatar_3" },
      ],
      lastMessage: null,
      createdAt: "",
      updatedAt: "",
    };
    const router: any = { push: jest.fn() };
    const me = { id: "me", name: "Me", email: "me@x", defaultAvatarId: "avatar_1" };
    const view = await render(withUser(me, <MyConversationList item={item} showDivider={false} router={router} />));
    expect(sourceOf()).toBe(IMG.avatar_3);
    item.participants[1].avatar = PHOTO;
    await view.rerender(withUser(me, <MyConversationList item={{ ...item }} showDivider={false} router={router} />));
    expect(sourceOf()).toEqual({ uri: PHOTO });
  });
});

describe("Edit Profile", () => {
  it("Remove photo -> shows the same assigned default and saves removeAvatar (no new pick)", async () => {
    const user = { id: "me", name: "Ada", email: "a@x.io", avatar: PHOTO, defaultAvatarId: "avatar_2" };
    await render(withUser(user, <ProfileModel />));
    expect(sourceOf("edit-profile-avatar-image")).toEqual({ uri: PHOTO });

    await fireEvent.press(screen.getByTestId("remove-photo"));
    expect(screen.getByText("Remove Photo?")).toBeTruthy();
    await fireEvent.press(screen.getByText("Remove"));
    expect(sourceOf("edit-profile-avatar-image")).toBe(IMG.avatar_2);
    expect(screen.queryByTestId("remove-photo")).toBeNull();

    await fireEvent.press(screen.getByText("Save Changes"));
    const sent = emitted.find((e) => e.event === "Update Profile");
    expect(sent?.payload).toEqual({ name: "Ada", removeAvatar: true });
  });

  it("no custom photo: no Remove option, the default is shown", async () => {
    await render(withUser({ id: "me", name: "Ada", email: "a@x.io", avatar: "", defaultAvatarId: "avatar_4" }, <ProfileModel />));
    expect(screen.queryByTestId("remove-photo")).toBeNull();
    expect(sourceOf("edit-profile-avatar-image")).toBe(IMG.avatar_4);
  });
});
