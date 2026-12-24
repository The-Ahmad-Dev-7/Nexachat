import React, { useCallback, useEffect, useState } from "react";
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  View,
} from "react-native";
import { Stack, useRouter, useFocusEffect } from "expo-router";
import Constants from "expo-constants";
import * as Icon from "phosphor-react-native";

import ScreenWrapper from "@/components/ScreenWrapper";
import FloatingTabBar from "@/components/FloatingTabBar";
import { useBottomClearance } from "@/hooks/useBottomClearance";
import { fonts, mocha } from "@/constants/theme";
import { VerticalScale } from "@/utils/styling";
import { API_URL } from "@/constants/config";
import { verifyApiConnection } from "@/services/apiHealth";
import {
  AppSettingsState,
  DEFAULT_SETTINGS,
  loadSettings,
  saveSettings,
} from "@/services/settingsStore";
import { haptic } from "@/utils/haptics";

/*
 * ============================================================
 * AppSettings — the "App Settings" hub (modal screen)
 * ============================================================
 * Preferences live in services/settingsStore.ts under the
 * "nexachat.settings.v1" key. What each row really does today:
 *   - Haptic feedback: WORKS (utils/haptics.ts reads it).
 *   - Push notifications, Message sounds, Auto-download media,
 *     Read receipts: not built yet, shown as "Soon" (a switch that
 *     changes nothing would be misleading). Their saved values are
 *     preserved for when they are built.
 *   - Dark mode: hidden (the app is dark mocha only). Its saved value
 *     is preserved too.
 *   - Server: read-only, with a live Connected / Unreachable status.
 * ============================================================
 */

/* ============================================================
   ROWS
============================================================ */

type RowProps = {
  icon: React.ReactNode;
  label: string;
  description: string;
  /** switch row */
  value?: boolean;
  onToggle?: (next: boolean) => void;
  /** not built yet: shows a SOON pill and dims the row */
  soon?: boolean;
  /** anything on the right (e.g. the server status chip) */
  right?: React.ReactNode;
  divider?: boolean;
};

const SettingRow = ({
  icon,
  label,
  description,
  value,
  onToggle,
  soon,
  right,
  divider,
}: RowProps) => (
  <>
    <View style={styles.row}>
      <View style={[styles.rowIcon, soon && styles.rowIconSoon]}>{icon}</View>

      <View style={styles.rowText}>
        <Text style={[styles.rowLabel, soon && styles.rowLabelSoon]}>{label}</Text>
        <Text style={[styles.rowDescription, soon && styles.rowDescriptionSoon]} numberOfLines={1}>
          {description}
        </Text>
      </View>

      {onToggle && !soon && (
        <Switch
          value={value ?? false}
          onValueChange={onToggle}
          accessibilityLabel={label}
          trackColor={{ false: "rgba(255,255,255,0.18)", true: "#D58E50" }}
          thumbColor="#FFFFFF"
        />
      )}
      {soon && (
        <View style={styles.soonPill}>
          <Text style={styles.soonText}>SOON</Text>
        </View>
      )}
      {right}
    </View>
    {divider && <View style={styles.divider} />}
  </>
);

const Section = ({ title, children }: { title: string; children: React.ReactNode }) => (
  <View style={styles.section}>
    <View style={styles.sectionHeader}>
      <View style={styles.sectionIndicator} />
      <Text style={styles.sectionTitle}>{title}</Text>
    </View>
    <View style={styles.sectionCard}>{children}</View>
  </View>
);

const rowIcon = (Ico: any, soon?: boolean) => (
  <Ico size={20} color={soon ? "#C9976B" : mocha.accent} weight="regular" />
);

/* ============================================================
   SCREEN
============================================================ */

const AppSettings = () => {
  const router = useRouter();
  const clearance = useBottomClearance();

  const [settings, setSettings] = useState<AppSettingsState>(DEFAULT_SETTINGS);
  const [loaded, setLoaded] = useState(false);
  const [server, setServer] = useState<"checking" | "up" | "down">("checking");

  // Reload every time the screen is focused (kept from the original)
  useFocusEffect(
    useCallback(() => {
      loadSettings().then((s) => {
        setSettings(s);
        setLoaded(true);
      });
    }, []),
  );

  // live connection status for the Server row
  useEffect(() => {
    let alive = true;
    verifyApiConnection()
      .then((ok) => alive && setServer(ok ? "up" : "down"))
      .catch(() => alive && setServer("down"));
    return () => {
      alive = false;
    };
  }, []);

  const persist = async (patch: Partial<AppSettingsState>) => {
    setSettings((prev) => ({ ...prev, ...patch }));
    await saveSettings(patch);
  };

  const version = Constants.expoConfig?.version ?? "1.0.0";

  return (
    <ScreenWrapper padBottom={false}>
      <Stack.Screen options={{ presentation: "modal", headerShown: false }} />

      {/* HERO */}
      <View style={styles.hero}>
        <View style={[styles.heroCircle, styles.circleOne]} />
        <View style={[styles.heroCircle, styles.circleTwo]} />
        <View style={[styles.heroCircle, styles.circleThree]} />

        <View style={styles.topBar}>
          <View style={styles.sideSlot} />
          <View style={styles.pageTitleBox}>
            <Text style={styles.pageTitle}>App Settings</Text>
            <Text style={styles.pageSubtitle}>Preferences</Text>
          </View>
          <Pressable
            hitSlop={10}
            accessibilityLabel="Close"
            onPress={() => router.back()}
            style={[styles.sideSlot, { alignItems: "flex-end" }]}
          >
            <Icon.XIcon size={21} color="#FFFFFF" weight="bold" />
          </Pressable>
        </View>

        <Text style={styles.heroTitle}>Make it yours.</Text>
      </View>

      {/* DARK SHEET */}
      <View style={styles.mainArea}>
        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={[styles.scrollContent, { paddingBottom: clearance }]}
        >
          <Section title="Notifications">
            <SettingRow
              soon
              divider
              icon={rowIcon(Icon.Bell, true)}
              label="Push notifications"
              description="New message alerts"
            />
            <SettingRow
              soon
              divider
              icon={rowIcon(Icon.SpeakerHigh, true)}
              label="Message sounds"
              description="Play a sound for incoming messages"
            />
            <SettingRow
              icon={rowIcon(Icon.Vibrate)}
              label="Haptic feedback"
              description="Vibrate on interactions"
              value={loaded && settings.hapticFeedback}
              onToggle={(next) => {
                void persist({ hapticFeedback: next });
                if (next) haptic("tap");
              }}
            />
          </Section>

          <Section title="Chat">
            <SettingRow
              soon
              divider
              icon={rowIcon(Icon.Images, true)}
              label="Auto-download media"
              description="Save received images automatically"
            />
            <SettingRow
              soon
              icon={rowIcon(Icon.Eye, true)}
              label="Read receipts"
              description="Let others see when you've read messages"
            />
          </Section>

          <Section title="Data & Connection">
            <SettingRow
              icon={rowIcon(Icon.Globe)}
              label="Server"
              description={API_URL}
              right={
                <View style={styles.statusChip}>
                  <View
                    style={[
                      styles.statusDot,
                      server === "down" && { backgroundColor: mocha.badge },
                      server === "checking" && { backgroundColor: mocha.textFaint },
                    ]}
                  />
                  <Text style={styles.statusText}>
                    {server === "up" ? "Connected" : server === "down" ? "Unreachable" : "Checking"}
                  </Text>
                </View>
              }
            />
          </Section>

          <Text style={styles.versionText}>Nexachat v{version}</Text>
        </ScrollView>
      </View>

      <FloatingTabBar active="settings" />
    </ScreenWrapper>
  );
};

export default AppSettings;

/* ==============================================================
   STYLES
============================================================== */

const styles = StyleSheet.create({
  /* HERO */
  hero: {
    height: VerticalScale(175),
    paddingHorizontal: 25,
    paddingTop: VerticalScale(8),
    justifyContent: "space-between",
    paddingBottom: VerticalScale(34),
    overflow: "hidden",
  },
  heroCircle: { position: "absolute", borderRadius: 999 },
  circleOne: { top: -95, right: -75, width: 230, height: 230, backgroundColor: mocha.circle },
  circleTwo: { bottom: -125, left: -95, width: 230, height: 230, backgroundColor: "rgba(138,79,48,0.55)" },
  circleThree: { top: "42%", right: "16%", width: 90, height: 90, backgroundColor: "rgba(213,142,80,0.14)" },

  topBar: { flexDirection: "row", alignItems: "center" },
  sideSlot: { width: 44, height: 44, justifyContent: "center" },
  pageTitleBox: { flex: 1, alignItems: "center" },
  pageTitle: { fontSize: 17, fontFamily: fonts.extrabold, color: "#FFFFFF" },
  pageSubtitle: { fontSize: 11, fontFamily: fonts.medium, color: mocha.textMuted, marginTop: 1 },
  heroTitle: { fontSize: 30, fontFamily: fonts.extrabold, color: "#FFFFFF", letterSpacing: -0.3 },

  /* SHEET */
  mainArea: {
    flex: 1,
    marginTop: -28,
    borderTopLeftRadius: 40,
    borderTopRightRadius: 40,
    backgroundColor: "#160B08",
    overflow: "hidden",
  },
  scrollContent: { paddingHorizontal: 20, paddingTop: VerticalScale(24) },

  /* SECTIONS */
  section: { marginBottom: VerticalScale(22) },
  sectionHeader: { flexDirection: "row", alignItems: "center", gap: 10, marginHorizontal: 4, marginBottom: 10 },
  sectionIndicator: { width: 4, height: 24, borderRadius: 3, backgroundColor: mocha.accent },
  sectionTitle: { fontSize: 17, fontFamily: fonts.extrabold, color: "#FFFFFF" },
  sectionCard: {
    borderRadius: 24,
    backgroundColor: "rgba(255,255,255,0.07)",
    borderWidth: 1,
    borderColor: "rgba(243,210,179,0.22)",
    overflow: "hidden",
  },

  /* ROW */
  row: { flexDirection: "row", alignItems: "center", gap: 14, paddingHorizontal: 16, paddingVertical: 14 },
  rowIcon: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(213,142,80,0.18)",
  },
  rowIconSoon: { backgroundColor: "rgba(213,142,80,0.10)" },
  rowText: { flex: 1, minWidth: 0 },
  rowLabel: { fontSize: 15, fontFamily: fonts.bold, color: "#FFFFFF" },
  rowLabelSoon: { color: "rgba(255,255,255,0.7)" },
  rowDescription: { fontSize: 12, fontFamily: fonts.medium, color: mocha.textMuted, marginTop: 2 },
  rowDescriptionSoon: { color: "rgba(255,255,255,0.5)" },
  divider: { height: StyleSheet.hairlineWidth, backgroundColor: "rgba(255,255,255,0.12)", marginLeft: 70 },

  soonPill: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: "rgba(213,142,80,0.4)",
  },
  soonText: { fontSize: 10, fontFamily: fonts.bold, letterSpacing: 0.3, color: mocha.accentLight },

  statusChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    backgroundColor: "rgba(240,172,112,0.14)",
  },
  statusDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: mocha.accent },
  statusText: { fontSize: 11, fontFamily: fonts.bold, color: mocha.accentLight },

  versionText: {
    textAlign: "center",
    marginTop: VerticalScale(4),
    fontSize: 12,
    fontFamily: fonts.semibold,
    color: mocha.textFaint,
  },
});
