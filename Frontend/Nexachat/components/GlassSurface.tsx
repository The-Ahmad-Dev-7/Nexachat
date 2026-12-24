import React from "react";
import { StyleProp, StyleSheet, View, ViewStyle, Platform } from "react-native";
import { BlurView } from "expo-blur";
import { mocha, radius } from "@/constants/theme";

type Props = {
  children?: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  /** caramel-tinted border instead of the white one */
  caramel?: boolean;
  /** real blur (BlurView). On Android uses the experimental method. */
  blur?: boolean;
  intensity?: number;
};

const GlassSurface = ({ children, style, caramel, blur, intensity = 30 }: Props) => (
  <View
    style={[
      styles.base,
      { borderColor: caramel ? mocha.glassBorderCaramel : mocha.glassBorder },
      style,
    ]}
  >
    {blur && (
      <BlurView
        intensity={intensity}
        tint="dark"
        experimentalBlurMethod={Platform.OS === "android" ? "dimezisBlurView" : undefined}
        style={styles.fill}
      />
    )}
    {children}
  </View>
);

export default GlassSurface;

const styles = StyleSheet.create({
  base: {
    backgroundColor: mocha.glassFill,
    borderWidth: 1,
    borderRadius: radius._20,
    overflow: "hidden",
  },
  fill: { position: "absolute", top: 0, left: 0, right: 0, bottom: 0 },
});
