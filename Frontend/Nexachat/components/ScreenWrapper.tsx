import { ImageBackground, StatusBar, View } from "react-native";
import React from "react";
import { ScreenWrapperProps } from "@/types";
import { mocha } from "@/constants/theme";
import { LinearGradient } from "expo-linear-gradient";
import { useSafeAreaInsets } from "react-native-safe-area-context";

/**
 * Shared screen shell. Draws the mocha gradient edge to edge (behind the status
 * and navigation bars) and keeps content inside the LIVE safe-area insets.
 *
 * - Top: insets.top only (the old StatusBar.currentHeight margin doubled it).
 * - Bottom: insets.bottom, unless `padBottom={false}` — pass that on screens that
 *   own their bottom area (floating tab bar, pinned composer/CTA), which then
 *   apply the inset themselves.
 */
const ScreenWrapper = ({
  style,
  showPattren = false,
  backgroundOpacity = 0.05,
  padBottom = true,
  children,
}: ScreenWrapperProps) => {
  const insets = useSafeAreaInsets();

  const content = (
    <View
      style={[
        { paddingTop: insets.top, paddingBottom: padBottom ? insets.bottom : 0, flex: 1 },
        style,
      ]}
    >
      <StatusBar barStyle="light-content" backgroundColor="transparent" translucent />
      {children}
    </View>
  );

  return (
    <LinearGradient
      colors={mocha.bg}
      locations={mocha.bgLocations}
      start={{ x: 0.15, y: 0 }}
      end={{ x: 0.85, y: 1 }}
      style={{ flex: 1, backgroundColor: "#0E0707" }}
    >
      {showPattren ? (
        <ImageBackground
          style={{ flex: 1 }}
          imageStyle={{ opacity: backgroundOpacity }}
          source={require("../assets/images/bgtheme.png")}
        >
          {content}
        </ImageBackground>
      ) : (
        content
      )}
    </LinearGradient>
  );
};

export default ScreenWrapper;
