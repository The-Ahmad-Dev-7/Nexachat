/// <reference types="jest" />
import React from "react";
import { render, screen } from "@testing-library/react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { AuthContext } from "@/context/authcontext";
import ProfileDashboard from "@/app/(main)/profileDashboard";

const metrics = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 24, left: 0, right: 0, bottom: 24 },
};

const renderWithUser = async (user: any) =>
  await render(
    <SafeAreaProvider initialMetrics={metrics}>
      <AuthContext.Provider
        value={{
          token: "t",
          user,
          signIn: async () => {},
          signOut: async () => {},
          signUp: async () => {},
          updateToken: async () => {},
        }}
      >
        <ProfileDashboard />
      </AuthContext.Provider>
    </SafeAreaProvider>
  );

describe("Profile tab", () => {
  it("renders with a complete user", async () => {
    await renderWithUser({ id: "1", name: "Ada Lovelace", email: "a@x.io", avatar: "https://x/a.png" });
    expect(screen.getByText("Ada Lovelace")).toBeTruthy();
    expect(screen.getByText("Edit Info")).toBeTruthy();
  });

  it("renders while the user is still loading (null)", async () => {
    await renderWithUser(null);
    expect(screen.getAllByText("Profile").length).toBeGreaterThanOrEqual(2); // header fallback + tab label
  });

  it("renders with missing / empty profile fields", async () => {
    await renderWithUser({ id: "1", name: "", email: "", avatar: "" });
    expect(screen.getByText("Logout")).toBeTruthy();
  });
});
