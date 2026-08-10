/**
 * NARCO PROTOCOL — design tokens.
 *
 * Single source of truth for color, spacing, radius and text-style presets.
 * Mirrors the web app's "ledger" aesthetic exactly — do not add new colors,
 * change hex values, or invent new spacing/radius steps here without also
 * updating SPEC.md. Every screen/component should import from this file
 * instead of hard-coding hex values or magic numbers.
 */
import { Platform, TextStyle } from 'react-native';

/** Exact hex values from SPEC.md — do not edit without checking the spec. */
export const colors = {
  void: '#f7f5f1', // page background
  panel: '#ffffff', // card background
  panel2: '#f2efe9',
  well: '#f5f2ec', // input / inset background
  line: '#e7e3da', // hairline border
  linehi: '#d6d0c2', // stronger border
  gold: '#d9a441', // amber fill (meters, active)
  goldhi: '#8a5f1b', // amber text / strong accent
  golddeep: '#8a6a2f', // amber text subtle (icons)
  cream: '#211d15', // primary ink (text)
  ash: '#6e675a', // secondary ink
  faint: '#6f6857', // minor ink
  blood: '#b3362a', // danger text
  blooddim: '#c6453a', // danger fill
  moss: '#5f7a4a',
  inkbtn: '#211d15', // primary button bg (dark)
  inkbtnText: '#fbf9f5',
  // Derived / composite tokens used across primitives (kept here so nothing
  // hard-codes rgba() outside this file).
  goldSoft: 'rgba(217,164,65,0.14)', // active chip bg, area fill
  goldGlow: 'rgba(217,164,65,0.35)', // focus ring
  shadow: 'rgba(28,25,18,0.04)',
} as const;

export type ColorToken = keyof typeof colors;

/** 4px base spacing scale. */
export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 24,
  xxxl: 32,
  huge: 40,
} as const;

export const radii = {
  sm: 8,
  input: 10,
  button: 10,
  card: 14,
  pill: 999,
} as const;

/** Amber ramp used by the Calendar month grid and stats heatmap. */
export const rampStops: { pct: number; color: string }[] = [
  { pct: 0, color: '#EFE6D2' },
  { pct: 26, color: '#EFD49A' },
  { pct: 51, color: '#E4B45D' },
  { pct: 76, color: '#CE9231' },
  { pct: 100, color: '#7D5A1A' },
];

/** Cross-platform tabular numerals (Android needs fontVariant too, iOS honors it directly). */
const tabularNums: Pick<TextStyle, 'fontVariant'> = {
  fontVariant: ['tabular-nums'],
};

const fontFamily = Platform.select({ ios: 'System', android: 'sans-serif', default: undefined });

/** Text style presets — spread onto a <Text style={[...]}> alongside color. */
export const textStyles = {
  /** Big numerals: %, counts, day-of-month, ring center value. */
  displayNum: {
    fontFamily,
    fontWeight: '800',
    letterSpacing: -0.4,
    ...tabularNums,
  } as TextStyle,
  /** Inline numeric data (stat tiles, table cells, chip values). */
  monoData: {
    fontFamily,
    fontWeight: '600',
    ...tabularNums,
  } as TextStyle,
  /** Small uppercase-ish section label row (13.5px / 650 / #4a4438). */
  ledgerHead: {
    fontFamily,
    fontSize: 13.5,
    fontWeight: '650' as TextStyle['fontWeight'],
    color: '#4a4438',
    letterSpacing: 0.2,
  } as TextStyle,
  /** Label above an Input. */
  fieldLabel: {
    fontFamily,
    fontSize: 12.5,
    fontWeight: '600',
    color: colors.faint,
    letterSpacing: 0.2,
    textTransform: 'uppercase',
  } as TextStyle,
} as const;

/** Card shadow — subtle, matches web's `0 1px 2px rgba(28,25,18,0.04)`. */
export const cardShadow = Platform.select({
  ios: {
    shadowColor: '#1c1912',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.04,
    shadowRadius: 2,
  },
  android: {
    elevation: 1,
  },
  default: {},
});

/** Minimum native tap target (SPEC: "Native min-height 44 for tap targets"). */
export const MIN_TAP = 44;

/**
 * Layout constants shared between the tab bar, the toast host and the FAB.
 * `TAB_BAR_BASE` is the bar's height *excluding* the bottom safe-area inset —
 * every consumer adds `insets.bottom` itself so the bar never sits under the
 * home indicator / gesture pill.
 */
export const TAB_BAR_BASE = 58;
export const FAB_SIZE = 56;
/** Bottom padding a scroll view needs so its last card clears the FAB. */
export const FAB_SCROLL_CLEARANCE = FAB_SIZE + spacing.xxl;

export const tokens = {
  colors,
  spacing,
  radii,
  rampStops,
  textStyles,
  cardShadow,
  MIN_TAP,
  TAB_BAR_BASE,
  FAB_SIZE,
  FAB_SCROLL_CLEARANCE,
} as const;

export default tokens;
