/**
 * NARCO PROTOCOL — SVG chart primitives (react-native-svg).
 *
 * Matches the web app's dataviz language: thin rounded marks, recessive
 * dashed reference lines, ink-colored text (never the series color), and a
 * touch "readout" line instead of hover tooltips. Full prop docs live in
 * FOUNDATION.md.
 */
import React, { useState } from 'react';
import { GestureResponderEvent, LayoutChangeEvent, StyleProp, StyleSheet, Text, View, ViewStyle } from 'react-native';
import Svg, { Circle, Line as SvgLine, Path, Rect } from 'react-native-svg';
import { colors, rampStops } from '../theme/tokens';

// ---------------------------------------------------------------------------
// rampColor — amber ramp used by Heatmap and the Calendar month grid.
// ---------------------------------------------------------------------------

function hexToRgb(hex: string): [number, number, number] {
  const m = hex.replace('#', '');
  return [parseInt(m.slice(0, 2), 16), parseInt(m.slice(2, 4), 16), parseInt(m.slice(4, 6), 16)];
}

function rgbToHex(r: number, g: number, b: number): string {
  const c = (n: number) => Math.round(Math.max(0, Math.min(255, n))).toString(16).padStart(2, '0');
  return `#${c(r)}${c(g)}${c(b)}`;
}

/**
 * Maps a 0–100 percentage to the amber ramp defined in theme/tokens.ts
 * (`rampStops`): 0→#EFE6D2, 26→#EFD49A, 51→#E4B45D, 76→#CE9231, 100→#7D5A1A.
 */
export function rampColor(pct: number): string {
  const p = Math.max(0, Math.min(100, pct));
  const stops = rampStops;
  for (let i = 0; i < stops.length - 1; i++) {
    const a = stops[i];
    const b = stops[i + 1];
    if (p >= a.pct && p <= b.pct) {
      const t = b.pct === a.pct ? 0 : (p - a.pct) / (b.pct - a.pct);
      const [ar, ag, ab] = hexToRgb(a.color);
      const [br, bg, bb] = hexToRgb(b.color);
      return rgbToHex(ar + (br - ar) * t, ag + (bg - ag) * t, ab + (bb - ab) * t);
    }
  }
  return stops[stops.length - 1].color;
}

// ---------------------------------------------------------------------------
// Shared geometry helpers
// ---------------------------------------------------------------------------

const LINE_COLOR = '#C98E2E';
const AREA_COLOR = 'rgba(217,164,65,0.14)';
const OVER_COLOR = '#c6453a';

function niceMax(values: number[], extra?: number): number {
  const max = Math.max(1, ...values, extra ?? 0);
  return max;
}

// ---------------------------------------------------------------------------
// LineArea
// ---------------------------------------------------------------------------

export type LineAreaPoint = { label?: string; value: number };

export type LineAreaProps = {
  data: LineAreaPoint[];
  height?: number;
  /** Dashed reference line (e.g. the 100% target). */
  target?: number;
  max?: number;
  min?: number;
  color?: string;
  areaColor?: string;
  formatValue?: (value: number) => string;
  style?: StyleProp<ViewStyle>;
};

/** Line + area chart with an optional dashed target line and a touch readout above the plot. */
export function LineArea({
  data,
  height = 140,
  target,
  max,
  min = 0,
  color = LINE_COLOR,
  areaColor = AREA_COLOR,
  formatValue = (v) => String(Math.round(v)),
  style,
}: LineAreaProps) {
  const [width, setWidth] = useState(0);
  const [activeIndex, setActiveIndex] = useState<number | null>(null);
  const padTop = 24; // room for the readout label
  const padBottom = 4;
  const plotHeight = height - padTop - padBottom;

  const onLayout = (e: LayoutChangeEvent) => setWidth(e.nativeEvent.layout.width);

  const values = data.map((d) => d.value);
  const maxVal = max ?? niceMax(values, target);
  const scaleY = (v: number) => padTop + plotHeight - ((v - min) / (maxVal - min || 1)) * plotHeight;
  const stepX = data.length > 1 ? width / (data.length - 1) : width;

  const points = data.map((d, i) => ({ x: i * stepX, y: scaleY(d.value) }));
  const linePath = points.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x} ${p.y}`).join(' ');
  const areaPath =
    points.length > 0
      ? `${linePath} L ${points[points.length - 1].x} ${padTop + plotHeight} L ${points[0].x} ${padTop + plotHeight} Z`
      : '';
  const targetY = target != null ? scaleY(target) : null;

  const handleTouch = (e: GestureResponderEvent) => {
    if (!width || data.length === 0) return;
    const x = e.nativeEvent.locationX;
    const idx = Math.round(x / (stepX || 1));
    setActiveIndex(Math.max(0, Math.min(data.length - 1, idx)));
  };

  const active = activeIndex != null ? data[activeIndex] : null;
  const activeX = activeIndex != null ? points[activeIndex]?.x : null;

  return (
    <View style={style}>
      {active && (
        <Text style={styles.readout}>
          {active.label ? `${active.label} · ` : ''}
          {formatValue(active.value)}
        </Text>
      )}
      <View
        onLayout={onLayout}
        onStartShouldSetResponder={() => true}
        onMoveShouldSetResponder={() => true}
        onResponderMove={handleTouch}
        onResponderGrant={handleTouch}
        onResponderRelease={() => setActiveIndex(null)}
      >
        {width > 0 && (
          <Svg width={width} height={height}>
            {targetY != null && (
              <SvgLine
                x1={0}
                x2={width}
                y1={targetY}
                y2={targetY}
                stroke={colors.linehi}
                strokeWidth={1}
                strokeDasharray="4,4"
              />
            )}
            {!!areaPath && <Path d={areaPath} fill={areaColor} stroke="none" />}
            {!!linePath && <Path d={linePath} fill="none" stroke={color} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />}
            {activeX != null && (
              <SvgLine x1={activeX} x2={activeX} y1={padTop} y2={padTop + plotHeight} stroke={colors.linehi} strokeWidth={1} strokeDasharray="2,3" />
            )}
            {activeIndex != null && points[activeIndex] && (
              <Circle cx={points[activeIndex].x} cy={points[activeIndex].y} r={3.5} fill={color} />
            )}
          </Svg>
        )}
      </View>
    </View>
  );
}

// ---------------------------------------------------------------------------
// Bars
// ---------------------------------------------------------------------------

export type BarDatum = { label?: string; value: number; over?: boolean };

export type BarsProps = {
  data: BarDatum[];
  height?: number;
  target?: number;
  color?: string;
  overColor?: string;
  max?: number;
  gap?: number;
  formatValue?: (value: number) => string;
  style?: StyleProp<ViewStyle>;
};

/** Thin rounded vertical bars; `over` bars render in the danger color. Optional dashed target line. */
export function Bars({
  data,
  height = 120,
  target,
  color = LINE_COLOR,
  overColor = OVER_COLOR,
  max,
  gap = 4,
  formatValue = (v) => String(Math.round(v)),
  style,
}: BarsProps) {
  const [width, setWidth] = useState(0);
  const [activeIndex, setActiveIndex] = useState<number | null>(null);
  const padTop = 24;
  const plotHeight = height - padTop;
  const onLayout = (e: LayoutChangeEvent) => setWidth(e.nativeEvent.layout.width);

  const values = data.map((d) => d.value);
  const maxVal = max ?? niceMax(values, target);
  const barSlot = data.length > 0 ? width / data.length : 0;
  const barWidth = Math.max(2, barSlot - gap);
  const targetY = target != null ? padTop + plotHeight - (target / (maxVal || 1)) * plotHeight : null;

  const handleTouch = (e: GestureResponderEvent) => {
    if (!width || data.length === 0) return;
    const x = e.nativeEvent.locationX;
    const idx = Math.floor(x / (barSlot || 1));
    setActiveIndex(Math.max(0, Math.min(data.length - 1, idx)));
  };

  const active = activeIndex != null ? data[activeIndex] : null;

  return (
    <View style={style}>
      {active && (
        <Text style={styles.readout}>
          {active.label ? `${active.label} · ` : ''}
          {formatValue(active.value)}
        </Text>
      )}
      <View
        onLayout={onLayout}
        onStartShouldSetResponder={() => true}
        onMoveShouldSetResponder={() => true}
        onResponderMove={handleTouch}
        onResponderGrant={handleTouch}
        onResponderRelease={() => setActiveIndex(null)}
      >
        {width > 0 && (
          <Svg width={width} height={height}>
            {targetY != null && (
              <SvgLine x1={0} x2={width} y1={targetY} y2={targetY} stroke={colors.linehi} strokeWidth={1} strokeDasharray="4,4" />
            )}
            {data.map((d, i) => {
              const h = Math.max(1, (d.value / (maxVal || 1)) * plotHeight);
              const x = i * barSlot + (barSlot - barWidth) / 2;
              const y = padTop + plotHeight - h;
              return (
                <Rect
                  key={i}
                  x={x}
                  y={y}
                  width={barWidth}
                  height={h}
                  rx={Math.min(3, barWidth / 2)}
                  fill={d.over ? overColor : color}
                  opacity={activeIndex == null || activeIndex === i ? 1 : 0.45}
                />
              );
            })}
          </Svg>
        )}
      </View>
    </View>
  );
}

// ---------------------------------------------------------------------------
// Heatmap
// ---------------------------------------------------------------------------

export type HeatmapCell = { date: string; pct: number };

export type HeatmapProps = {
  /** Chronological (oldest first), any length — chunked into 7-day columns. */
  data: HeatmapCell[];
  cellSize?: number;
  gap?: number;
  style?: StyleProp<ViewStyle>;
};

/** 7-row week grid, amber ramp fill per day (GitHub-style "conquest" heatmap). */
export function Heatmap({ data, cellSize = 12, gap = 3, style }: HeatmapProps) {
  if (data.length === 0) return null;
  // Align the first column so row 0 = the weekday of the first entry, padding
  // with empty cells before it.
  const firstDow = new Date(data[0].date).getDay(); // 0=Sun..6=Sat
  const padded: (HeatmapCell | null)[] = [...Array(firstDow).fill(null), ...data];
  const weeks = Math.ceil(padded.length / 7);
  const width = weeks * (cellSize + gap) - gap;
  const height = 7 * (cellSize + gap) - gap;

  return (
    <View style={style}>
      <Svg width={width} height={height}>
        {padded.map((cell, i) => {
          if (!cell) return null;
          const col = Math.floor(i / 7);
          const row = i % 7;
          const x = col * (cellSize + gap);
          const y = row * (cellSize + gap);
          return <Rect key={i} x={x} y={y} width={cellSize} height={cellSize} rx={3} fill={rampColor(cell.pct)} />;
        })}
      </Svg>
    </View>
  );
}

// ---------------------------------------------------------------------------
// DotStrip
// ---------------------------------------------------------------------------

export type DotState = 'on' | 'off' | 'none';

export type DotStripProps = {
  data: DotState[];
  size?: number;
  gap?: number;
  style?: StyleProp<ViewStyle>;
};

/** Row of status marks: square=on (gold), ✕=off (red), dash=none (grey) — shape+color, not color alone. */
export function DotStrip({ data, size = 12, gap = 6, style }: DotStripProps) {
  const width = data.length * (size + gap) - gap;
  return (
    <View style={style}>
      <Svg width={Math.max(width, 0)} height={size}>
        {data.map((s, i) => {
          const x = i * (size + gap);
          if (s === 'on') {
            return <Rect key={i} x={x} y={0} width={size} height={size} rx={2.5} fill={colors.gold} />;
          }
          if (s === 'off') {
            return (
              <React.Fragment key={i}>
                <SvgLine x1={x + 2} y1={2} x2={x + size - 2} y2={size - 2} stroke={colors.blooddim} strokeWidth={2} strokeLinecap="round" />
                <SvgLine x1={x + size - 2} y1={2} x2={x + 2} y2={size - 2} stroke={colors.blooddim} strokeWidth={2} strokeLinecap="round" />
              </React.Fragment>
            );
          }
          return <SvgLine key={i} x1={x + 1} y1={size / 2} x2={x + size - 1} y2={size / 2} stroke={colors.linehi} strokeWidth={2} strokeLinecap="round" />;
        })}
      </Svg>
    </View>
  );
}

const styles = StyleSheet.create({
  readout: {
    fontSize: 11.5,
    fontWeight: '600',
    color: colors.cream,
    marginBottom: 2,
  },
});
