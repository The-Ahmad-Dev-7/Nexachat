/// <reference types="jest" />
/*
 * Themed dialog (Phase 15): Alert-compatible API with the NexaChat
 * palette, button callbacks behave like Alert's, and no screen falls
 * back to the white system Alert.
 */
import React from "react";
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { DialogHost, dialogColors, themedAlert } from "@/components/ThemedDialog";

declare const __dirname: string;
// eslint-disable-next-line @typescript-eslint/no-require-imports
const fs = require("fs");
// eslint-disable-next-line @typescript-eslint/no-require-imports
const path = require("path");

const mount = () =>
  render(
    <SafeAreaProvider initialMetrics={{ frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } }}>
      <DialogHost />
    </SafeAreaProvider>
  );

describe("themedAlert", () => {
  it("shows title/message on the dark surface and runs the pressed button", async () => {
    await mount();
    const onLogout = jest.fn();
    const onCancel = jest.fn();
    await act(async () =>
      themedAlert("Log out?", "You will need to sign in again.", [
        { text: "Cancel", style: "cancel", onPress: onCancel },
        { text: "Log out", style: "destructive", onPress: onLogout },
      ])
    );
    expect(screen.getByText("Log out?")).toBeTruthy();
    expect(screen.getByText("You will need to sign in again.")).toBeTruthy();
    await act(async () => fireEvent.press(screen.getByText("Log out")));
    expect(onLogout).toHaveBeenCalledTimes(1);
    expect(onCancel).not.toHaveBeenCalled();
    expect(screen.queryByText("Log out?")).toBeNull();
  });

  it("dismissing (backdrop / back) runs the cancel button, like Alert", async () => {
    await mount();
    const onCancel = jest.fn();
    await act(async () =>
      themedAlert("Discard?", undefined, [
        { text: "Keep", style: "cancel", onPress: onCancel },
        { text: "Discard", style: "destructive" },
      ])
    );
    await act(async () => fireEvent.press(screen.getByLabelText("Close dialog")));
    expect(onCancel).toHaveBeenCalledTimes(1);
  });

  it("uses the specified palette", () => {
    expect(dialogColors).toEqual({
      surface: "#1C120E",
      surfaceRaised: "#302019",
      border: "#80583C",
      accent: "#F4BF80",
      copper: "#C77C3B",
      text: "#FFF5EB",
      textMuted: "#BBA79A",
      danger: "#E06C60",
    });
  });
});

describe("no white system alerts", () => {
  it("no app source calls Alert.alert (outside comments)", () => {
    const root = path.join(__dirname, "..");
    const offenders: string[] = [];
    const walk = (dir: string) => {
      for (const name of fs.readdirSync(dir)) {
        const full = path.join(dir, name);
        if (fs.statSync(full).isDirectory()) {
          walk(full);
        } else if (/\.(tsx?|jsx?)$/.test(name)) {
          fs.readFileSync(full, "utf8")
            .split(/\r?\n/)
            .forEach((line: string, i: number) => {
              if (/\bAlert\.alert\(/.test(line) && !/^\s*(\/\/|\*)/.test(line)) {
                offenders.push(`${path.relative(root, full)}:${i + 1}`);
              }
            });
        }
      }
    };
    for (const dir of ["app", "components", "services", "context", "socket", "hooks", "utils"]) {
      walk(path.join(root, dir));
    }
    expect(offenders).toEqual([]);
  });
});
