import React from "react";
import Svg, { Defs, LinearGradient, Path, Rect, Stop } from "react-native-svg";

/**
 * TEMPORARY NexaChat mark: the Applogo.png speech bubble redrawn as a vector in
 * caramel. Replace with nexachat-logo.png when the real file is supplied.
 */
const Logo = ({ size = 48 }: { size?: number }) => (
  <Svg width={size} height={size} viewBox="0 0 100 100">
    <Defs>
      <LinearGradient id="caramelStroke" x1="0" y1="0" x2="1" y2="1">
        <Stop offset="0" stopColor="#F6BC85" />
        <Stop offset="0.55" stopColor="#D58E50" />
        <Stop offset="1" stopColor="#B9692F" />
      </LinearGradient>
    </Defs>
    <Path
      d="M50 12 C74 12 90 28 90 48 C90 68 74 82 52 82 C47 82 43 81 39 80 L24 90 L28 74 C16 67 10 58 10 47 C10 27 26 12 50 12 Z"
      fill="#2A1812"
      stroke="url(#caramelStroke)"
      strokeWidth={5}
      strokeLinejoin="round"
    />
    <Rect x={31} y={38} width={28} height={7} rx={3.5} fill="#F3D2B3" />
    <Rect x={31} y={52} width={28} height={7} rx={3.5} fill="#F3D2B3" />
    <Rect x={65} y={38} width={7} height={7} rx={3.5} fill="#F3D2B3" />
  </Svg>
);

export default Logo;
