import React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { useRouter } from "expo-router";
import * as Icon from "phosphor-react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { fonts, mocha, tabBarMetrics } from "@/constants/theme";
import { VerticalScale } from "@/utils/styling";
import { haptic } from "@/utils/haptics";
import GlassSurface from "./GlassSurface";
import CaramelButton from "./CaramelButton";

export type TabKey = "chats" | "groups" | "profile" | "settings";

type Props = {
  active: TabKey;
  /** true only on Home (the stack root). Modal hosts replace instead of push. */
  isRoot?: boolean;
  /** true when this screen sits on top of another modal (Edit Info over Profile). */
  nested?: boolean;
  /** Home only: round + button to the right of the bar */
  onPlus?: () => void;
};

const TABS: { key: TabKey; label: string; Icon: any }[] = [
  { key: "chats", label: "Chats", Icon: Icon.ChatCircle },
  { key: "groups", label: "Groups", Icon: Icon.UsersThree },
  { key: "profile", label: "Profile", Icon: Icon.User },
  { key: "settings", label: "Settings", Icon: Icon.GearSix },
];

const HOME = "/(main)/home" as const;
// active-tab circle: 8 px clear of the bar's top and bottom edge
const PILL = tabBarMetrics.height - 8;

const FloatingTabBar = ({ active, isRoot, nested, onPlus }: Props) => {
  const router = useRouter();
  const insets = useSafeAreaInsets();

  const open = (target: "/profileDashboard" | "/(main)/AppSettings") => {
    if (isRoot) return router.push(target);
    if (nested) {
      router.dismiss();
      requestAnimationFrame(() => router.replace(target));
      return;
    }
    router.replace(target);
  };

  const go = (key: TabKey) => {
    haptic("tap");
    // Tapping the tab you are already on is a no-op, except Chats/Groups on a modal
    // (New Chat / New Group), where it means "go back to the list".
    const onOwnScreen = isRoot || key === "profile" || key === "settings";
    if (key === active && onOwnScreen && !nested) return;
    if (key === "chats" || key === "groups") {
      const filter = key === "groups" ? "groups" : "all";
      if (isRoot) router.setParams({ filter });
      else router.dismissTo({ pathname: HOME, params: { filter } });
      return;
    }
    if (key === "profile") {
      if (nested) return router.dismiss();
      return open("/profileDashboard");
    }
    open("/(main)/AppSettings");
  };

  return (
    <View
      pointerEvents="box-none"
      style={[
        styles.host,
        { bottom: insets.bottom + tabBarMetrics.gap, paddingHorizontal: tabBarMetrics.sideMargin },
      ]}
    >
      <GlassSurface blur intensity={40} style={styles.bar}>
        <View style={styles.darken} />
        {TABS.map(({ key, label, Icon: Ico }) => {
          const on = key === active;
          return (
            <Pressable
              key={key}
              onPress={() => go(key)}
              accessibilityRole="tab"
              accessibilityState={{ selected: on }}
              style={({ pressed }) => [styles.tab, pressed && { opacity: 0.7 }]}
            >
              {/* fixed square + half radius = a true circle on every tab, whatever the label length */}
              <View testID={`tab-${key}-highlight`} style={[styles.pill, on && styles.pillOn]}>
                <Ico
                  size={VerticalScale(22)}
                  weight={on ? "fill" : "regular"}
                  color={on ? mocha.text : mocha.textMuted}
                />
                <Text style={[styles.label, on && styles.labelOn]} numberOfLines={1} adjustsFontSizeToFit>
                  {label}
                </Text>
              </View>
            </Pressable>
          );
        })}
      </GlassSurface>
      {onPlus && (
        <CaramelButton
          title=""
          onPress={onPlus}
          height={56}
          style={styles.plus}
          right={<Icon.Plus size={VerticalScale(26)} color={mocha.onCaramel} weight="bold" />}
        />
      )}
    </View>
  );
};

export default FloatingTabBar;

const styles = StyleSheet.create({
  host: {
    position: "absolute",
    left: 0,
    right: 0,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  bar: {
    flex: 1,
    height: tabBarMetrics.height,
    borderRadius: tabBarMetrics.height / 2,
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 6,
    borderColor: mocha.glassBorderCaramel,
  },
  darken: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: "rgba(22,11,8,0.72)",
  },
  tab: { flex: 1, alignItems: "center", justifyContent: "center" },
  // Was a padded pill sized by its label: "Chats" came out roughly round, but
  // "Groups"/"Settings" stretched it into a rounded rectangle. Now every
  // highlight is the same fixed circle that fits inside the bar.
  pill: {
    width: PILL,
    height: PILL,
    borderRadius: PILL / 2,
    alignItems: "center",
    justifyContent: "center",
    gap: 1,
    overflow: "hidden",
  },
  pillOn: { backgroundColor: "rgba(213,142,80,0.28)" },
  label: { color: mocha.textMuted, fontFamily: fonts.semibold, fontSize: VerticalScale(10) },
  labelOn: { color: mocha.text, fontFamily: fonts.bold },
  plus: { width: tabBarMetrics.plusSize },
});
