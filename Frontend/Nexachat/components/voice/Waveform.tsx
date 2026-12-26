import React, { memo } from "react";
import Svg, { Circle, Rect } from "react-native-svg";

/*
 * Vertical waveform bars (one compact SVG, no per-bar views).
 * `progress` 0..1 colours the played part and draws the position dot;
 * null draws every bar in the idle colour (recording / not started).
 */

interface WaveformProps {
  bars: number[];
  width: number;
  height: number;
  progress?: number | null;
  playedColor: string;
  idleColor: string;
  knobColor?: string;
  barWidth?: number;
  /** recording: bars grow from the centre, newest on the right */
  testID?: string;
}

const Waveform = ({
  bars,
  width,
  height,
  progress = null,
  playedColor,
  idleColor,
  knobColor,
  barWidth = 2.5,
  testID,
}: WaveformProps) => {
  if (width <= 0 || bars.length === 0) return null;
  const n = bars.length;
  const gap = n > 1 ? Math.max(1, (width - n * barWidth) / (n - 1)) : 0;
  const step = barWidth + gap;
  const knobR = 5;
  const inner = height - (knobColor ? 2 : 0);
  const playedUntil = progress === null ? -1 : progress * n;

  return (
    <Svg width={width} height={height} testID={testID}>
      {bars.map((v, i) => {
        const h = Math.max(3, Math.min(1, v) * inner);
        return (
          <Rect
            key={i}
            x={i * step}
            y={(height - h) / 2}
            width={barWidth}
            height={h}
            rx={barWidth / 2}
            fill={i < playedUntil ? playedColor : idleColor}
          />
        );
      })}
      {knobColor && progress !== null && (
        <Circle
          cx={Math.min(width - knobR, Math.max(knobR, progress * width))}
          cy={height / 2}
          r={knobR}
          fill={knobColor}
        />
      )}
    </Svg>
  );
};

export default memo(Waveform);
