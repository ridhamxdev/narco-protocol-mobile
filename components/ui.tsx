/**
 * NARCO PROTOCOL — shared primitive kit.
 *
 * Every screen should be built out of these primitives instead of raw RN
 * views/styles, so the whole app stays pixel-consistent with theme/tokens.ts.
 * Full prop docs + usage examples live in FOUNDATION.md.
 */
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  ActivityIndicator,
  Animated,
  Easing,
  KeyboardAvoidingView,
  LayoutChangeEvent,
  Modal,
  Platform,
  Pressable,
  PressableProps,
  RefreshControlProps,
  ScrollView,
  StyleProp,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  TextInputProps,
  TextStyle,
  View,
  ViewProps,
  ViewStyle,
  RefreshControl,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { Check, X as XIcon, Minus, Plus } from 'lucide-react-native';
import {
  colors,
  radii,
  spacing,
  textStyles,
  cardShadow,
  MIN_TAP,
  TAB_BAR_BASE,
  FAB_SIZE,
  FAB_SCROLL_CLEARANCE,
} from '../theme/tokens';
import { hap, useReduceMotion } from './motion';

export { useReduceMotion };

// ---------------------------------------------------------------------------
// Card
// ---------------------------------------------------------------------------

export type CardProps = ViewProps & { children?: React.ReactNode };

/** Paper-white bordered card — the base container for every section. */
export function Card({ style, children, ...rest }: CardProps) {
  return (
    <View style={[styles.card, style]} {...rest}>
      {children}
    </View>
  );
}

// ---------------------------------------------------------------------------
// Button
// ---------------------------------------------------------------------------

export type ButtonVariant = 'gold' | 'line' | 'red' | 'ghost';

export type ButtonProps = Omit<PressableProps, 'style'> & {
  children: React.ReactNode;
  variant?: ButtonVariant;
  loading?: boolean;
  icon?: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  textStyle?: StyleProp<TextStyle>;
};

/** Primary action button. `variant="gold"` is the dark primary CTA. */
export function Button({
  children,
  variant = 'gold',
  loading = false,
  disabled,
  icon,
  style,
  textStyle,
  ...rest
}: ButtonProps) {
  const isDisabled = disabled || loading;
  return (
    <Pressable
      accessibilityRole="button"
      disabled={isDisabled}
      style={({ pressed }) => [
        styles.btnBase,
        variantStyles[variant].container,
        isDisabled && styles.btnDisabled,
        pressed && !isDisabled && styles.btnPressed,
        style,
      ]}
      {...rest}
    >
      {loading ? (
        <ActivityIndicator color={variantStyles[variant].text.color as string} />
      ) : (
        <View style={styles.btnContent}>
          {icon}
          <Text style={[variantStyles[variant].text, textStyle]}>{children}</Text>
        </View>
      )}
    </Pressable>
  );
}

const variantStyles: Record<ButtonVariant, { container: ViewStyle; text: TextStyle }> = {
  gold: {
    container: { backgroundColor: colors.inkbtn, borderWidth: 0 },
    text: { color: colors.inkbtnText, fontWeight: '700', fontSize: 15.5 },
  },
  line: {
    container: { backgroundColor: colors.panel, borderWidth: 1, borderColor: colors.linehi },
    text: { color: colors.cream, fontWeight: '600', fontSize: 15.5 },
  },
  red: {
    container: { backgroundColor: colors.blooddim, borderWidth: 0 },
    text: { color: '#fbf9f5', fontWeight: '700', fontSize: 15.5 },
  },
  ghost: {
    container: { backgroundColor: 'transparent', borderWidth: 0 },
    text: { color: colors.ash, fontWeight: '600', fontSize: 15.5 },
  },
};

// ---------------------------------------------------------------------------
// Chip
// ---------------------------------------------------------------------------

export type ChipProps = Omit<PressableProps, 'style'> & {
  children: React.ReactNode;
  active?: boolean;
  icon?: React.ReactNode;
  style?: StyleProp<ViewStyle>;
};

/** Pill toggle/filter chip. `active` switches to the gold "on" state. */
export function Chip({ children, active = false, icon, style, onPress, ...rest }: ChipProps) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: active }}
      onPress={
        onPress
          ? (e) => {
              hap.tap();
              onPress(e);
            }
          : undefined
      }
      style={({ pressed }) => [styles.chip, active && styles.chipActive, pressed && { opacity: 0.75 }, style]}
      {...rest}
    >
      {icon}
      <Text style={[styles.chipText, active && styles.chipTextActive]}>{children}</Text>
    </Pressable>
  );
}

// ---------------------------------------------------------------------------
// Input
// ---------------------------------------------------------------------------

export type InputProps = TextInputProps & {
  label?: string;
  error?: string;
  containerStyle?: StyleProp<ViewStyle>;
};

/** Well-background text input with focus glow. Optional `label` renders fieldLabel above. */
export function Input({ label, error, containerStyle, style, onFocus, onBlur, ...rest }: InputProps) {
  const [focused, setFocused] = useState(false);
  return (
    <View style={containerStyle}>
      {!!label && <Text style={[textStyles.fieldLabel, styles.inputLabel]}>{label}</Text>}
      <TextInput
        style={[styles.input, focused && styles.inputFocused, style]}
        placeholderTextColor={colors.faint}
        onFocus={(e) => {
          setFocused(true);
          onFocus?.(e);
        }}
        onBlur={(e) => {
          setFocused(false);
          onBlur?.(e);
        }}
        {...rest}
      />
      {!!error && <Text style={styles.inputError}>{error}</Text>}
    </View>
  );
}

// ---------------------------------------------------------------------------
// SectionHead
// ---------------------------------------------------------------------------

export type SectionHeadProps = {
  icon?: React.ReactNode;
  title: string;
  aside?: React.ReactNode;
  style?: StyleProp<ViewStyle>;
};

/**
 * Small label row used atop every card section: gold icon + uppercase-ish title
 * + optional right-side aside.
 *
 * Layout note: React Native defaults every flex child to `flexShrink: 0`, so a
 * long title next to a long aside used to push the aside straight off the card
 * edge (it read as the two colliding). The title group shrinks and truncates;
 * the aside never shrinks, so numbers stay readable.
 */
export function SectionHead({ icon, title, aside, style }: SectionHeadProps) {
  return (
    <View style={[styles.sectionHead, style]}>
      <View style={styles.sectionHeadLeft}>
        {icon}
        <Text style={[textStyles.ledgerHead, styles.sectionHeadTitle]} numberOfLines={1}>
          {title}
        </Text>
      </View>
      {aside != null && <View style={styles.sectionHeadAside}>{aside}</View>}
    </View>
  );
}

// ---------------------------------------------------------------------------
// TickBox
// ---------------------------------------------------------------------------

export type TickBoxProps = {
  checked: boolean;
  onPress?: () => void;
  disabled?: boolean;
  size?: number;
  style?: StyleProp<ViewStyle>;
};

/** Animated checkbox — springs in the check mark and gold fill when `checked` flips true. */
export function TickBox({ checked, onPress, disabled, size = 26, style }: TickBoxProps) {
  const reduceMotion = useReduceMotion();
  const progress = useRef(new Animated.Value(checked ? 1 : 0)).current;

  useEffect(() => {
    if (reduceMotion) {
      progress.setValue(checked ? 1 : 0);
      return;
    }
    Animated.spring(progress, {
      toValue: checked ? 1 : 0,
      useNativeDriver: false,
      friction: 6,
      tension: 140,
    }).start();
  }, [checked, reduceMotion, progress]);

  const backgroundColor = progress.interpolate({
    inputRange: [0, 1],
    outputRange: [colors.well, colors.gold],
  });
  const borderColor = progress.interpolate({
    inputRange: [0, 1],
    outputRange: [colors.line, colors.gold],
  });
  const scale = progress.interpolate({ inputRange: [0, 1], outputRange: [0.6, 1] });
  const opacity = progress;

  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityState={{ checked, disabled }}
      onPress={
        disabled
          ? undefined
          : () => {
              // Closing an item is the app's core commit — it gets the firmer tap.
              hap.tick();
              onPress?.();
            }
      }
      hitSlop={8}
      style={[{ width: Math.max(size, MIN_TAP), height: Math.max(size, MIN_TAP), alignItems: 'center', justifyContent: 'center' }, style]}
    >
      <Animated.View
        style={[
          styles.tickBox,
          { width: size, height: size, borderRadius: size * 0.28, backgroundColor, borderColor },
          disabled && { opacity: 0.5 },
        ]}
      >
        <Animated.View style={{ opacity, transform: [{ scale }] }}>
          <Check size={size * 0.62} color="#fbf9f5" strokeWidth={3} />
        </Animated.View>
      </Animated.View>
    </Pressable>
  );
}

// ---------------------------------------------------------------------------
// Stepper
// ---------------------------------------------------------------------------

export type StepperProps = {
  value: number;
  onChange: (value: number) => void;
  min?: number;
  max?: number;
  step?: number;
  formatValue?: (value: number) => string;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
};

/** −  value  + control. Clamps to [min,max] and formats the center label via `formatValue`. */
export function Stepper({
  value,
  onChange,
  min = -Infinity,
  max = Infinity,
  step = 1,
  formatValue,
  disabled,
  style,
}: StepperProps) {
  const dec = () => !disabled && onChange(Math.max(min, roundStep(value - step)));
  const inc = () => !disabled && onChange(Math.min(max, roundStep(value + step)));
  return (
    <View style={[styles.stepper, style]}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Decrease"
        onPress={dec}
        disabled={disabled || value <= min}
        style={({ pressed }) => [styles.stepperBtn, (disabled || value <= min) && styles.btnDisabled, pressed && styles.btnPressed]}
      >
        <Minus size={16} color={colors.cream} />
      </Pressable>
      <Text style={[textStyles.monoData, styles.stepperValue]}>{formatValue ? formatValue(value) : String(value)}</Text>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Increase"
        onPress={inc}
        disabled={disabled || value >= max}
        style={({ pressed }) => [styles.stepperBtn, (disabled || value >= max) && styles.btnDisabled, pressed && styles.btnPressed]}
      >
        <Plus size={16} color={colors.cream} />
      </Pressable>
    </View>
  );
}

function roundStep(n: number): number {
  return Math.round(n * 1000) / 1000;
}

// ---------------------------------------------------------------------------
// Toggle
// ---------------------------------------------------------------------------

export type ToggleProps = {
  value: boolean;
  onValueChange: (value: boolean) => void;
  disabled?: boolean;
};

/** Thin wrapper around RN Switch, tinted with the gold token. */
export function Toggle({ value, onValueChange, disabled }: ToggleProps) {
  return (
    <Switch
      value={value}
      onValueChange={onValueChange}
      disabled={disabled}
      trackColor={{ false: colors.line, true: colors.goldSoft }}
      thumbColor={value ? colors.gold : Platform.OS === 'android' ? colors.panel : undefined}
      ios_backgroundColor={colors.line}
    />
  );
}

// ---------------------------------------------------------------------------
// StatRow
// ---------------------------------------------------------------------------

export type StatTile = {
  label: string;
  value: string | number;
  accent?: 'gold' | 'blood' | 'moss' | 'default';
};

export type StatRowProps = {
  items: StatTile[];
  columns?: number;
  style?: StyleProp<ViewStyle>;
};

const accentColor: Record<NonNullable<StatTile['accent']>, string> = {
  gold: colors.goldhi,
  blood: colors.blood,
  moss: colors.moss,
  default: colors.cream,
};

/** Grid of small stat tiles (label + big numeral), e.g. Applications / Gym / Sleep on a day view. */
export function StatRow({ items, columns = 3, style }: StatRowProps) {
  return (
    <View style={[styles.statRow, style]}>
      {items.map((it, i) => (
        <View key={i} style={[styles.statTile, { width: `${100 / columns}%` }]}>
          <Text style={[textStyles.displayNum, styles.statValue, { color: accentColor[it.accent ?? 'default'] }]}>
            {it.value}
          </Text>
          <Text style={styles.statLabel}>{it.label}</Text>
        </View>
      ))}
    </View>
  );
}

// ---------------------------------------------------------------------------
// VaultRow — segmented meter
// ---------------------------------------------------------------------------

export type VaultSegment = { done?: boolean; danger?: boolean };

export type VaultRowProps = {
  segments: VaultSegment[];
  height?: number;
  style?: StyleProp<ViewStyle>;
};

/** Segmented "vault" meter: one pill per protocol item — gold=done, well=pending, blooddim=danger. */
export function VaultRow({ segments, height = 8, style }: VaultRowProps) {
  const reduceMotion = useReduceMotion();
  return (
    <View style={[styles.vaultRow, { height }, style]}>
      {segments.map((seg, i) => (
        <VaultSegmentView key={i} segment={seg} reduceMotion={reduceMotion} />
      ))}
    </View>
  );
}

function VaultSegmentView({ segment, reduceMotion }: { segment: VaultSegment; reduceMotion: boolean }) {
  const fill = useRef(new Animated.Value(segment.done || segment.danger ? 1 : 0)).current;
  useEffect(() => {
    const toValue = segment.done || segment.danger ? 1 : 0;
    if (reduceMotion) {
      fill.setValue(toValue);
      return;
    }
    Animated.timing(fill, { toValue, duration: 420, easing: Easing.out(Easing.cubic), useNativeDriver: false }).start();
  }, [segment.done, segment.danger, reduceMotion, fill]);

  const targetColor = segment.danger ? colors.blooddim : colors.gold;
  const backgroundColor = fill.interpolate({ inputRange: [0, 1], outputRange: [colors.well, targetColor] });

  return <Animated.View style={[styles.vaultSegment, { backgroundColor }]} />;
}

// ---------------------------------------------------------------------------
// NumberTicker
// ---------------------------------------------------------------------------

export type NumberTickerProps = {
  value: number;
  formatValue?: (value: number) => string;
  duration?: number;
  style?: StyleProp<TextStyle>;
};

/** Animated numeral — tweens the displayed digits from the previous value to `value`. */
export function NumberTicker({ value, formatValue, duration = 500, style }: NumberTickerProps) {
  const reduceMotion = useReduceMotion();
  const anim = useRef(new Animated.Value(value)).current;
  const [display, setDisplay] = useState(value);

  useEffect(() => {
    if (reduceMotion) {
      anim.setValue(value);
      setDisplay(value);
      return;
    }
    const id = anim.addListener(({ value: v }) => setDisplay(v));
    Animated.timing(anim, {
      toValue: value,
      duration,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: false,
    }).start();
    return () => anim.removeListener(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value, reduceMotion]);

  const rounded = Math.round(display);
  return <Text style={[textStyles.displayNum, style]}>{formatValue ? formatValue(rounded) : rounded}</Text>;
}

// ---------------------------------------------------------------------------
// Stamp / StampGold
// ---------------------------------------------------------------------------

export type StampProps = { children: React.ReactNode; style?: StyleProp<ViewStyle>; textStyle?: StyleProp<TextStyle> };

/** Small neutral pill badge. */
export function Stamp({ children, style, textStyle }: StampProps) {
  return (
    <View style={[styles.stamp, style]}>
      <Text style={[styles.stampText, textStyle]}>{children}</Text>
    </View>
  );
}

/** Gold-toned Stamp variant, e.g. "Day complete". */
export function StampGold({ children, style, textStyle }: StampProps) {
  return (
    <View style={[styles.stamp, styles.stampGold, style]}>
      <Text style={[styles.stampText, styles.stampGoldText, textStyle]}>{children}</Text>
    </View>
  );
}

// ---------------------------------------------------------------------------
// Sheet — bottom-sheet modal
// ---------------------------------------------------------------------------

export type SheetProps = {
  visible: boolean;
  onClose: () => void;
  title?: string;
  children?: React.ReactNode;
};

/** Bottom-sheet modal: dims the background, slides a panel up from the bottom. */
export function Sheet({ visible, onClose, title, children }: SheetProps) {
  const reduceMotion = useReduceMotion();
  const translateY = useRef(new Animated.Value(300)).current;
  const [rendered, setRendered] = useState(visible);

  useEffect(() => {
    if (visible) {
      setRendered(true);
      Animated.timing(translateY, {
        toValue: 0,
        duration: reduceMotion ? 0 : 260,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }).start();
    } else if (rendered) {
      Animated.timing(translateY, {
        toValue: 300,
        duration: reduceMotion ? 0 : 200,
        easing: Easing.in(Easing.cubic),
        useNativeDriver: true,
      }).start(() => setRendered(false));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);

  if (!rendered) return null;

  return (
    <Modal transparent visible animationType="fade" onRequestClose={onClose} statusBarTranslucent>
      <KeyboardAvoidingView style={styles.sheetRoot} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <Pressable style={styles.sheetBackdrop} onPress={onClose} accessibilityLabel="Close" />
        <Animated.View style={[styles.sheetPanel, { transform: [{ translateY }] }]}>
          <View style={styles.sheetHandle} />
          {!!title && (
            <View style={styles.sheetHeader}>
              <Text style={styles.sheetTitle} numberOfLines={1}>
                {title}
              </Text>
              <Pressable onPress={onClose} hitSlop={12} accessibilityLabel="Close" accessibilityRole="button">
                <XIcon size={20} color={colors.ash} />
              </Pressable>
            </View>
          )}
          <ScrollView
            style={styles.sheetScroll}
            contentContainerStyle={styles.sheetScrollContent}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
            bounces={false}
          >
            <SafeAreaView edges={['bottom']}>{children}</SafeAreaView>
          </ScrollView>
        </Animated.View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

// ---------------------------------------------------------------------------
// TwoTap — two-tap destructive confirm
// ---------------------------------------------------------------------------

export type TwoTapProps = {
  label: string;
  confirmLabel?: string;
  onConfirm: () => void;
  resetMs?: number;
  style?: StyleProp<ViewStyle>;
  disabled?: boolean;
};

/** Destructive button that requires a second tap within `resetMs` to actually fire. */
export function TwoTap({ label, confirmLabel = 'Tap again to confirm', onConfirm, resetMs = 2500, style, disabled }: TwoTapProps) {
  const [armed, setArmed] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
  }, []);

  const handlePress = () => {
    if (armed) {
      if (timer.current) clearTimeout(timer.current);
      setArmed(false);
      onConfirm();
      return;
    }
    setArmed(true);
    timer.current = setTimeout(() => setArmed(false), resetMs);
  };

  return (
    <Button variant="red" onPress={handlePress} disabled={disabled} style={style}>
      {armed ? confirmLabel : label}
    </Button>
  );
}

// ---------------------------------------------------------------------------
// EmptyState
// ---------------------------------------------------------------------------

export type EmptyStateProps = {
  icon?: React.ReactNode;
  title: string;
  subtitle?: string;
  style?: StyleProp<ViewStyle>;
};

/** Centered icon + title + subtitle for empty lists / "coming soon" placeholders. */
export function EmptyState({ icon, title, subtitle, style }: EmptyStateProps) {
  return (
    <View style={[styles.emptyState, style]}>
      {icon}
      <Text style={styles.emptyTitle}>{title}</Text>
      {!!subtitle && <Text style={styles.emptySubtitle}>{subtitle}</Text>}
    </View>
  );
}

// ---------------------------------------------------------------------------
// Skeleton
// ---------------------------------------------------------------------------

export type SkeletonProps = { width?: number | `${number}%`; height?: number; radius?: number; style?: StyleProp<ViewStyle> };

/** Shimmering placeholder box shown while a screen's first load is in flight. */
export function Skeleton({ width = '100%', height = 16, radius = 6, style }: SkeletonProps) {
  const reduceMotion = useReduceMotion();
  const pulse = useRef(new Animated.Value(0.4)).current;

  useEffect(() => {
    if (reduceMotion) return;
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 1, duration: 700, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
        Animated.timing(pulse, { toValue: 0.4, duration: 700, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [reduceMotion, pulse]);

  return (
    <Animated.View
      style={[
        { width, height, borderRadius: radius, backgroundColor: colors.panel2, opacity: reduceMotion ? 0.7 : pulse },
        style,
      ]}
    />
  );
}

// ---------------------------------------------------------------------------
// Toast
// ---------------------------------------------------------------------------

export type ToastType = 'default' | 'success' | 'error';

type ToastItem = { id: number; message: string; type: ToastType };

type ToastContextValue = {
  show: (message: string, type?: ToastType) => void;
};

const ToastContext = createContext<ToastContextValue | null>(null);

/** Mount once near the app root (above navigation). Renders a bottom-anchored toast stack. */
export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const idRef = useRef(0);

  const show = useCallback((message: string, type: ToastType = 'default') => {
    const id = ++idRef.current;
    setToasts((prev) => [...prev, { id, message, type }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3000);
  }, []);

  const value = useMemo(() => ({ show }), [show]);

  return (
    <ToastContext.Provider value={value}>
      {children}
      <ToastHost toasts={toasts} />
    </ToastContext.Provider>
  );
}

/**
 * Toasts sit above the tab bar rather than on top of it — the host lives at the
 * app root (outside the navigator), so it has to clear the bar height plus the
 * bottom safe-area inset itself.
 */
function ToastHost({ toasts }: { toasts: ToastItem[] }) {
  const insets = useSafeAreaInsets();
  if (toasts.length === 0) return null;
  return (
    <View pointerEvents="none" style={[styles.toastHost, { bottom: insets.bottom + TAB_BAR_BASE + spacing.md }]}>
      {toasts.map((t) => (
        <ToastBubble key={t.id} item={t} />
      ))}
    </View>
  );
}

function ToastBubble({ item }: { item: ToastItem }) {
  const opacity = useRef(new Animated.Value(0)).current;
  const translateY = useRef(new Animated.Value(8)).current;
  useEffect(() => {
    Animated.parallel([
      Animated.timing(opacity, { toValue: 1, duration: 180, useNativeDriver: true }),
      Animated.timing(translateY, { toValue: 0, duration: 180, useNativeDriver: true }),
    ]).start();
  }, [opacity, translateY]);
  return (
    <Animated.View
      style={[
        styles.toast,
        item.type === 'error' && styles.toastError,
        item.type === 'success' && styles.toastSuccess,
        { opacity, transform: [{ translateY }] },
      ]}
    >
      <Text style={styles.toastText}>{item.message}</Text>
    </Animated.View>
  );
}

/** `const { show } = useToast(); show('Saved', 'success')`. Must be used under <ToastProvider>. */
export function useToast(): ToastContextValue {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error('useToast must be used within a ToastProvider');
  return ctx;
}

// ---------------------------------------------------------------------------
// ScreenScroll
// ---------------------------------------------------------------------------

export type ScreenScrollProps = {
  children: React.ReactNode;
  refreshing?: boolean;
  onRefresh?: () => void;
  contentContainerStyle?: StyleProp<ViewStyle>;
  edges?: RefreshControlProps extends never ? never : ('top' | 'bottom' | 'left' | 'right')[];
  /** Ref to the underlying ScrollView — used by the FAB drawer to jump to a section. */
  scrollRef?: React.RefObject<ScrollView | null>;
  /** Reserve bottom padding so the last card clears a floating action button. */
  hasFab?: boolean;
  /** Animated value that tracks vertical scroll offset — feed it to ScreenHeader. */
  scrollY?: Animated.Value;
};

/** SafeAreaView + ScrollView shell for every tab screen. Wire `refreshing`/`onRefresh` to useApi's refresh(). */
export function ScreenScroll({
  children,
  refreshing,
  onRefresh,
  contentContainerStyle,
  edges = ['top'],
  scrollRef,
  hasFab = false,
  scrollY,
}: ScreenScrollProps) {
  // Animated.ScrollView + native-driven scroll events, so a header bound to
  // `scrollY` reacts on the UI thread instead of round-tripping through JS.
  const onScroll = scrollY
    ? Animated.event([{ nativeEvent: { contentOffset: { y: scrollY } } }], { useNativeDriver: true })
    : undefined;

  return (
    <SafeAreaView style={styles.screen} edges={edges as any}>
      <Animated.ScrollView
        ref={scrollRef as never}
        contentContainerStyle={[
          styles.screenContent,
          hasFab && { paddingBottom: FAB_SCROLL_CLEARANCE },
          contentContainerStyle,
        ]}
        keyboardShouldPersistTaps="handled"
        scrollEventThrottle={16}
        onScroll={onScroll}
        refreshControl={
          onRefresh ? (
            <RefreshControl refreshing={!!refreshing} onRefresh={onRefresh} tintColor={colors.gold} colors={[colors.gold]} />
          ) : undefined
        }
      >
        {children}
      </Animated.ScrollView>
    </SafeAreaView>
  );
}

// ---------------------------------------------------------------------------
// ScreenHeader
// ---------------------------------------------------------------------------

export type ScreenHeaderProps = {
  title: string;
  /** Small uppercase line above the title — the day, the month, the count. */
  eyebrow?: string;
  /** Right-hand slot: a Ring, a streak chip, a nav control. */
  right?: React.ReactNode;
  /** Pass ScreenScroll's `scrollY` to fade the hairline in as content moves under it. */
  scrollY?: Animated.Value;
};

/**
 * Fixed header for every tab screen. Owns the top safe-area inset, so the
 * screen's ScreenScroll should be given `edges={[]}`.
 *
 * It does not collapse on scroll: the bar is only 56pt of content, and
 * animating height would force the whole header off the native driver for a
 * few reclaimed points. Instead the bottom hairline fades in once content
 * slides underneath, which is the cue that actually communicates depth.
 */
export function ScreenHeader({ title, eyebrow, right, scrollY }: ScreenHeaderProps) {
  const insets = useSafeAreaInsets();
  // Held in a ref so an unbound header doesn't mint a fresh Animated.Value per render.
  const fallback = useRef(new Animated.Value(0)).current;
  const hairline = scrollY
    ? scrollY.interpolate({ inputRange: [0, 24], outputRange: [0, 1], extrapolate: 'clamp' })
    : fallback;

  return (
    <View style={[styles.header, { paddingTop: insets.top + spacing.sm }]}>
      <View style={styles.headerRow}>
        <View style={styles.headerLeft}>
          {!!eyebrow && (
            <Text style={styles.headerEyebrow} numberOfLines={1}>
              {eyebrow}
            </Text>
          )}
          <Text style={[textStyles.displayNum, styles.headerTitle]} numberOfLines={1}>
            {title}
          </Text>
        </View>
        {!!right && <View style={styles.headerRight}>{right}</View>}
      </View>
      <Animated.View style={[styles.headerHairline, { opacity: hairline }]} />
    </View>
  );
}

// ---------------------------------------------------------------------------
// Fab + ActionDrawer
// ---------------------------------------------------------------------------

export type FabProps = {
  onPress: () => void;
  icon?: React.ReactNode;
  accessibilityLabel?: string;
  /** Rotates the icon 45° — pair with a Plus icon so it reads as an X while the drawer is open. */
  active?: boolean;
  style?: StyleProp<ViewStyle>;
};

/**
 * Circular floating action button, pinned bottom-right of the screen.
 *
 * Render it as a *sibling* of ScreenScroll inside a `flex: 1` View so it floats
 * over the content but still sits above the tab bar.
 */
export function Fab({ onPress, icon, accessibilityLabel = 'Quick log', active = false, style }: FabProps) {
  const reduceMotion = useReduceMotion();
  const spin = useRef(new Animated.Value(active ? 1 : 0)).current;

  useEffect(() => {
    if (reduceMotion) {
      spin.setValue(active ? 1 : 0);
      return;
    }
    Animated.spring(spin, { toValue: active ? 1 : 0, useNativeDriver: true, friction: 7, tension: 120 }).start();
  }, [active, reduceMotion, spin]);

  const rotate = spin.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '45deg'] });

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      onPress={() => {
        hap.tap();
        onPress();
      }}
      style={({ pressed }) => [styles.fab, pressed && styles.fabPressed, style]}
    >
      <Animated.View style={{ transform: [{ rotate }] }}>
        {icon ?? <Plus size={26} color={colors.inkbtnText} strokeWidth={2.4} />}
      </Animated.View>
    </Pressable>
  );
}

export type SectionJump = {
  /** Wrap each jumpable card in `<View onLayout={register('key')}>`. */
  register: (key: string) => (e: LayoutChangeEvent) => void;
  /** Scroll the tracked ScrollView to the card registered under `key`. */
  jumpTo: (key: string) => void;
};

/**
 * Tracks the y-offset of named sections inside a ScrollView so the FAB drawer
 * can scroll straight to one. Offsets come from `onLayout`, so they stay correct
 * as cards grow and shrink with the day's data.
 */
export function useSectionJump(scrollRef: React.RefObject<ScrollView | null>): SectionJump {
  const offsets = useRef<Record<string, number>>({});

  const register = useCallback(
    (key: string) => (e: LayoutChangeEvent) => {
      offsets.current[key] = e.nativeEvent.layout.y;
    },
    []
  );

  const jumpTo = useCallback(
    (key: string) => {
      const y = offsets.current[key];
      if (y == null) return;
      // Small negative offset so the card's top edge isn't flush with the status bar.
      scrollRef.current?.scrollTo({ y: Math.max(0, y - spacing.sm), animated: true });
    },
    [scrollRef]
  );

  return { register, jumpTo };
}

export type DrawerAction = {
  key: string;
  label: string;
  hint?: string;
  icon?: React.ReactNode;
  onPress: () => void;
};

export type ActionDrawerProps = {
  visible: boolean;
  onClose: () => void;
  title?: string;
  actions: DrawerAction[];
};

/**
 * Bottom drawer of quick actions, opened by the Fab. Each row closes the drawer
 * before running its handler so a scroll-to-section lands on a settled layout.
 */
export function ActionDrawer({ visible, onClose, title = 'Quick log', actions }: ActionDrawerProps) {
  return (
    <Sheet visible={visible} onClose={onClose} title={title}>
      <View style={styles.drawerList}>
        {actions.map((a) => (
          <Pressable
            key={a.key}
            accessibilityRole="button"
            accessibilityLabel={a.label}
            onPress={() => {
              hap.tap();
              onClose();
              a.onPress();
            }}
            style={({ pressed }) => [styles.drawerRow, pressed && styles.drawerRowPressed]}
          >
            <View style={styles.drawerIcon}>{a.icon}</View>
            <View style={styles.drawerBody}>
              <Text style={styles.drawerLabel} numberOfLines={1}>
                {a.label}
              </Text>
              {!!a.hint && (
                <Text style={styles.drawerHint} numberOfLines={1}>
                  {a.hint}
                </Text>
              )}
            </View>
          </Pressable>
        ))}
      </View>
    </Sheet>
  );
}

// ---------------------------------------------------------------------------
// Styles
// ---------------------------------------------------------------------------

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.panel,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: radii.card,
    padding: spacing.lg,
    ...(cardShadow as object),
  },
  btnBase: {
    minHeight: MIN_TAP,
    borderRadius: radii.button,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.xl,
  },
  btnContent: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  btnDisabled: { opacity: 0.45 },
  btnPressed: { opacity: 0.85 },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    minHeight: 32,
    borderRadius: radii.pill,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.panel,
    paddingHorizontal: spacing.md,
    justifyContent: 'center',
  },
  chipActive: { backgroundColor: colors.goldSoft, borderColor: colors.gold },
  chipText: { color: '#4a4438', fontSize: 13.5, fontWeight: '600' },
  chipTextActive: { color: colors.goldhi },
  inputLabel: { marginBottom: spacing.xs },
  input: {
    minHeight: MIN_TAP,
    backgroundColor: colors.well,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: radii.input,
    paddingHorizontal: spacing.md,
    fontSize: 16,
    color: colors.cream,
  },
  inputFocused: {
    borderColor: colors.gold,
    shadowColor: colors.gold,
    shadowOpacity: 0.35,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 0 },
    elevation: 2,
  },
  inputError: { color: colors.blood, fontSize: 12.5, marginTop: spacing.xs },
  sectionHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
    marginBottom: spacing.md,
  },
  sectionHeadLeft: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, flexShrink: 1, minWidth: 0 },
  sectionHeadTitle: { flexShrink: 1 },
  sectionHeadAside: { flexShrink: 0, alignItems: 'flex-end' },
  tickBox: { borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
  stepper: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  stepperBtn: {
    width: 32,
    height: 32,
    borderRadius: radii.sm,
    borderWidth: 1,
    borderColor: colors.linehi,
    backgroundColor: colors.well,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepperValue: { minWidth: 40, textAlign: 'center', fontSize: 16, color: colors.cream },
  statRow: { flexDirection: 'row', flexWrap: 'wrap' },
  statTile: { paddingVertical: spacing.sm, alignItems: 'flex-start' },
  statValue: { fontSize: 20, color: colors.cream },
  statLabel: { fontSize: 12, color: colors.faint, marginTop: 2 },
  vaultRow: { flexDirection: 'row', gap: 3 },
  vaultSegment: { flex: 1, borderRadius: 4 },
  stamp: {
    alignSelf: 'flex-start',
    paddingHorizontal: spacing.md,
    paddingVertical: 4,
    borderRadius: radii.pill,
    backgroundColor: colors.panel2,
  },
  stampText: { fontSize: 12, fontWeight: '600', color: colors.ash },
  stampGold: { backgroundColor: colors.goldSoft },
  stampGoldText: { color: colors.goldhi },
  sheetRoot: { flex: 1, justifyContent: 'flex-end' },
  sheetBackdrop: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(28,25,18,0.35)' },
  sheetPanel: {
    backgroundColor: colors.panel,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.sm,
    paddingBottom: spacing.lg,
    maxHeight: '86%',
  },
  sheetScroll: { flexGrow: 0 },
  sheetScrollContent: { paddingBottom: spacing.xs },
  sheetHandle: {
    alignSelf: 'center',
    width: 36,
    height: 4,
    borderRadius: 2,
    backgroundColor: colors.linehi,
    marginBottom: spacing.md,
  },
  sheetHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: spacing.md,
  },
  sheetTitle: { fontSize: 17, fontWeight: '700', color: colors.cream },
  emptyState: { alignItems: 'center', justifyContent: 'center', paddingVertical: spacing.xxxl, gap: spacing.sm },
  emptyTitle: { fontSize: 15, fontWeight: '600', color: colors.cream },
  emptySubtitle: { fontSize: 13, color: colors.faint, textAlign: 'center' },
  toastHost: {
    position: 'absolute',
    left: 0,
    right: 0,
    alignItems: 'center',
    gap: spacing.sm,
  },
  toast: {
    backgroundColor: colors.inkbtn,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm + 2,
    borderRadius: radii.pill,
    maxWidth: '88%',
  },
  toastError: { backgroundColor: colors.blood },
  toastSuccess: { backgroundColor: colors.moss },
  toastText: { color: '#fbf9f5', fontSize: 13.5, fontWeight: '600' },
  screen: { flex: 1, backgroundColor: colors.void },
  screenContent: { padding: spacing.lg, gap: spacing.lg, flexGrow: 1 },
  header: {
    backgroundColor: colors.void,
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.md,
  },
  headerRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.md },
  headerLeft: { flexShrink: 1, minWidth: 0 },
  headerEyebrow: {
    fontSize: 10.5,
    fontWeight: '700',
    letterSpacing: 1.1,
    textTransform: 'uppercase',
    color: colors.golddeep,
    marginBottom: 2,
  },
  headerTitle: { fontSize: 26, color: colors.cream },
  headerRight: { flexShrink: 0, flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  headerHairline: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    height: 1,
    backgroundColor: colors.line,
  },
  fab: {
    position: 'absolute',
    right: spacing.lg,
    bottom: spacing.lg,
    width: FAB_SIZE,
    height: FAB_SIZE,
    borderRadius: FAB_SIZE / 2,
    backgroundColor: colors.inkbtn,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#1c1912',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.22,
    shadowRadius: 10,
    elevation: 6,
  },
  fabPressed: { opacity: 0.88, transform: [{ scale: 0.96 }] },
  drawerList: { gap: spacing.xs, paddingBottom: spacing.sm },
  drawerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    minHeight: MIN_TAP + 6,
    borderRadius: radii.card,
    paddingHorizontal: spacing.sm,
  },
  drawerRowPressed: { backgroundColor: colors.well },
  drawerIcon: {
    width: 38,
    height: 38,
    borderRadius: radii.sm + 2,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.well,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  drawerBody: { flex: 1, minWidth: 0 },
  drawerLabel: { fontSize: 14.5, fontWeight: '600', color: colors.cream },
  drawerHint: { marginTop: 1, fontSize: 11.5, color: colors.faint },
});
