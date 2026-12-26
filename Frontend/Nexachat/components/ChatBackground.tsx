import React from "react";
import { StyleSheet, View } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import Svg, { Defs, RadialGradient, Rect, Stop } from "react-native-svg";
import { mocha } from "@/constants/theme";

/** Chat backdrop: warm linear gradient + a soft radial glow (#986952) lower right. */
const ChatBackground = ({ children }: { children?: React.ReactNode }) => (
  <LinearGradient
    colors={mocha.chatBg}
    locations={[0, 0.25, 0.5, 0.75, 1]}
    start={{ x: 0.2, y: 0 }}
    end={{ x: 0.8, y: 1 }}
    style={{ flex: 1 }}
  >
    <View style={StyleSheet.absoluteFill as any} pointerEvents="none">
      <Svg width="100%" height="100%">
        <Defs>
          <RadialGradient id="glow" cx="78%" cy="82%" rx="70%" ry="45%" fx="78%" fy="82%">
            <Stop offset="0" stopColor={mocha.chatGlow} stopOpacity={0.55} />
            <Stop offset="1" stopColor={mocha.chatGlow} stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <Rect x="0" y="0" width="100%" height="100%" fill="url(#glow)" />
      </Svg>
    </View>
    {children}
  </LinearGradient>
);

export default ChatBackground;
