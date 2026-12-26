import React from "react";
import { View } from "react-native";
import { Image } from "expo-image";

/*
 * The NexaChat mark: the SUPPLIED artwork (assets/images/App_icon.png),
 * cropped square by scripts/make-icons.mjs, the same art as the
 * launcher icon.
 *   variant "mark": the bubble alone (headers on dark backgrounds)
 *   variant "tile": the launcher icon itself, on its rounded tile (About)
 */
const MARK = require("@/assets/images/app-logo.png");
const TILE = require("@/assets/images/icon.png");

const Logo = ({ size = 48, variant = "mark" }: { size?: number; variant?: "mark" | "tile" }) => (
  <View
    accessible
    accessibilityLabel="NexaChat"
    style={{
      width: size,
      height: size,
      borderRadius: variant === "tile" ? size * 0.225 : 0,
      overflow: "hidden",
    }}
  >
    <Image
      testID={`logo-${variant}`}
      source={variant === "tile" ? TILE : MARK}
      style={{ width: size, height: size }}
      contentFit="contain"
    />
  </View>
);

export default Logo;
