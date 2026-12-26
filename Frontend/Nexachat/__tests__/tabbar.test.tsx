/// <reference types="jest" />
/* The active-tab highlight must be the same true circle on every tab. */
import React from "react";
import { StyleSheet } from "react-native";
import { render, screen } from "@testing-library/react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import FloatingTabBar, { TabKey } from "@/components/FloatingTabBar";

const metrics = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 24, left: 0, right: 0, bottom: 24 },
};

describe("FloatingTabBar highlight", () => {
  const tabs: TabKey[] = ["chats", "groups", "profile", "settings"];
  it.each(tabs)("is a circle when %s is active", async (active) => {
    await render(
      <SafeAreaProvider initialMetrics={metrics}>
        <FloatingTabBar active={active} />
      </SafeAreaProvider>
    );
    const style = StyleSheet.flatten(screen.getByTestId(`tab-${active}-highlight`).props.style);
    expect(style.width).toBeGreaterThan(0);
    expect(style.width).toBe(style.height);
    expect(style.borderRadius).toBe(style.width / 2);
    expect(style.backgroundColor).toBeTruthy(); // highlighted
  });
});
