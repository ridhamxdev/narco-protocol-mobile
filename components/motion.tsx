/**
 * NARCO PROTOCOL — motion kit.
 *
 * Everything that moves, in one place, so timing and easing stay coherent
 * across the app. Three rules the whole kit follows:
 *
 *  1. Only `transform` and `opacity` are animated on the native driver.
 *     `Ring` is the one exception (SVG stroke), and it is a single small node.
 *  2. Entrances use ease-out — the user sees movement immediately. Nothing
 *     ever animates in from `scale: 0`; the floor is 0.9.
 *  3. Every component checks Reduce Motion and jumps to the end state.
 *
 * Frequency governs delight: `Reveal` is seen on every screen load and stays
 * short and subtle; `Burst` fires only on a perfect day, so it gets to be loud.
 */
import React, { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, Platform, StyleProp, StyleSheet, View, ViewStyle } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import * as Haptics from 'expo-haptics';
import { colors } from '../theme/tokens';

// ---------------------------------------------------------------------------
// Reduce Motion
// ---------------------------------------------------------------------------

/** True when the OS "Reduce Motion" switch is on. Every primitive here honours it. */
export function useReduceMotion(): boolean {
  const [reduce, setReduce] = useState(false);
  useEffect(() => {
    let mounted = true;
    AccessibilityInfo.isReduceMotionEnabled?.()
      .then((v) => mounted && setReduce(!!v))
      .catch(() => {});
    const sub = AccessibilityInfo.addEventListener?.('reduceMotionChanged', (v: boolean) => setReduce(!!v));
    return () => {
      mounted = false;
      // @ts-ignore - RN <0.65 returns nothing, >=0.65 returns a subscription
      sub?.remove?.();
    };
  }, []);
  return reduce;
}

// ---------------------------------------------------------------------------
// Haptics
// ---------------------------------------------------------------------------

/**
 * Fire-and-forget haptics. Never throws and never blocks — on web, on a
 * simulator, or on a device with the taptic engine disabled it is a no-op.
 *
 * Vocabulary, deliberately narrow so taps don't all feel the same:
 *   tap     — a chip / drawer row / FAB. The lightest confirmation.
 *   tick    — closing a protocol item. Slightly firmer, it is a real commit.
 *   success — a perfect day. Reserved. If this fires often it means nothing.
 *   warn    — an action that costs something (deleting a log).
 */
export const hap = {
  tap: () => run(() => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light)),
  tick: () => run(() => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium)),
  success: () => run(() => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success)),
  warn: () => run(() => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning)),
};

function run(fn: () => Promise<unknown>): void {
  if (Platform.OS === 'web') return;
  fn().catch(() => {});
}

// ---------------------------------------------------------------------------
// Reveal — staggered mount entrance
// ---------------------------------------------------------------------------

export type RevealProps = {
  children: React.ReactNode;
  /** Position in the stack — drives the stagger delay. */
  index?: number;
  /** Ms between consecutive items. Kept short; long stagger reads as lag. */
  step?: number;
  style?: StyleProp<ViewStyle>;
};

/**
 * Fades and lifts its child in on mount, offset by `index * step`.
 *
 * Runs once per mount only, so a pull-to-refresh re-render never re-plays it —
 * an entrance that repeats on every data change stops reading as an entrance
 * and starts reading as a glitch.
 */
export function Reveal({ children, index = 0, step = 45, style }: RevealProps) {
  const reduceMotion = useReduceMotion();
  const progress = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (reduceMotion) {
      progress.setValue(1);
      return;
    }
    const anim = Animated.timing(progress, {
      toValue: 1,
      duration: 380,
      delay: Math.min(index, 8) * step,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    });
    anim.start();
    return () => anim.stop();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reduceMotion]);

  const translateY = progress.interpolate({ inputRange: [0, 1], outputRange: [12, 0] });

  return <Animated.View style={[style, { opacity: progress, transform: [{ translateY }] }]}>{children}</Animated.View>;
}

// ---------------------------------------------------------------------------
// Ring — circular progress
// ---------------------------------------------------------------------------

const AnimatedCircle = Animated.createAnimatedComponent(Circle);

export type RingProps = {
  /** 0–100. */
  pct: number;
  size?: number;
  stroke?: number;
  color?: string;
  trackColor?: string;
  style?: StyleProp<ViewStyle>;
  children?: React.ReactNode;
};

/** Circular meter — the header's live read on the day. Sweeps from 12 o'clock. */
export function Ring({
  pct,
  size = 34,
  stroke = 3.5,
  color = colors.gold,
  trackColor = colors.line,
  style,
  children,
}: RingProps) {
  const reduceMotion = useReduceMotion();
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;
  const clamped = Math.max(0, Math.min(100, pct));
  const anim = useRef(new Animated.Value(clamped)).current;

  useEffect(() => {
    if (reduceMotion) {
      anim.setValue(clamped);
      return;
    }
    const a = Animated.timing(anim, {
      toValue: clamped,
      duration: 620,
      easing: Easing.out(Easing.cubic),
      // strokeDashoffset is not a transform, so this one stays on the JS driver.
      useNativeDriver: false,
    });
    a.start();
    return () => a.stop();
  }, [clamped, reduceMotion, anim]);

  const strokeDashoffset = anim.interpolate({
    inputRange: [0, 100],
    outputRange: [circumference, 0],
  });

  return (
    <View style={[{ width: size, height: size }, style]}>
      <Svg width={size} height={size}>
        <Circle cx={size / 2} cy={size / 2} r={radius} stroke={trackColor} strokeWidth={stroke} fill="none" />
        <AnimatedCircle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          stroke={color}
          strokeWidth={stroke}
          fill="none"
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={strokeDashoffset}
          // Start the sweep at 12 o'clock instead of 3.
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
        />
      </Svg>
      {!!children && <View style={[StyleSheet.absoluteFill, styles.ringCenter]}>{children}</View>}
    </View>
  );
}

// ---------------------------------------------------------------------------
// Burst — perfect-day celebration
// ---------------------------------------------------------------------------

const BURST_COLORS = [colors.gold, colors.goldhi, colors.golddeep, colors.moss];
const PARTICLES = 14;

export type BurstProps = {
  /** Increment to fire. Any change to a truthy value replays the burst. */
  trigger: number;
  style?: StyleProp<ViewStyle>;
};

/**
 * Radial particle burst, anchored to its parent's centre.
 *
 * Only reachable at 100% — a genuinely rare event, which is the one case the
 * animation framework says earns pure delight. Angles are derived from the
 * particle index rather than Math.random so a replay looks identical.
 */
export function Burst({ trigger, style }: BurstProps) {
  const reduceMotion = useReduceMotion();
  const progress = useRef(new Animated.Value(0)).current;
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (!trigger || reduceMotion) return;
    setVisible(true);
    progress.setValue(0);
    const a = Animated.timing(progress, {
      toValue: 1,
      duration: 900,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    });
    a.start(({ finished }) => finished && setVisible(false));
    return () => a.stop();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [trigger, reduceMotion]);

  if (!visible) return null;

  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.burstHost, style]}>
      {Array.from({ length: PARTICLES }).map((_, i) => {
        // Golden-angle spacing keeps the spray even without randomness.
        const angle = (i * 137.5 * Math.PI) / 180;
        const distance = 54 + (i % 4) * 16;
        const translateX = progress.interpolate({
          inputRange: [0, 1],
          outputRange: [0, Math.cos(angle) * distance],
        });
        const translateY = progress.interpolate({
          inputRange: [0, 1],
          outputRange: [0, Math.sin(angle) * distance],
        });
        const scale = progress.interpolate({ inputRange: [0, 0.25, 1], outputRange: [0.4, 1, 0.3] });
        const opacity = progress.interpolate({ inputRange: [0, 0.15, 0.7, 1], outputRange: [0, 1, 1, 0] });
        return (
          <Animated.View
            key={i}
            style={[
              styles.particle,
              {
                backgroundColor: BURST_COLORS[i % BURST_COLORS.length],
                opacity,
                transform: [{ translateX }, { translateY }, { scale }],
              },
            ]}
          />
        );
      })}
    </View>
  );
}

// ---------------------------------------------------------------------------
// PressScale — tactile press feedback
// ---------------------------------------------------------------------------

/**
 * Returns props for an Animated.View that dips to 0.97 while pressed.
 *
 * Spring rather than timing so an interrupted press retains velocity instead of
 * snapping back from zero.
 */
export function usePressScale(active = true) {
  const scale = useRef(new Animated.Value(1)).current;
  const to = (v: number) =>
    Animated.spring(scale, { toValue: v, useNativeDriver: true, friction: 8, tension: 220 }).start();
  return {
    style: { transform: [{ scale }] },
    onPressIn: () => active && to(0.97),
    onPressOut: () => active && to(1),
  };
}

const styles = StyleSheet.create({
  ringCenter: { alignItems: 'center', justifyContent: 'center' },
  burstHost: { alignItems: 'center', justifyContent: 'center' },
  particle: { position: 'absolute', width: 7, height: 7, borderRadius: 3.5 },
});
