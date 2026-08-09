/**
 * NARCO PROTOCOL — time-range logging helpers.
 *
 * Used by Gym / Game / Targets editors (Today screen) wherever SPEC.md calls
 * for an optional "from → to" range with an auto-computed, locked-once-saved
 * duration. Pure helpers `rangeMin`/`fmtMin` are exported so screens can
 * compute durations without re-implementing the parsing logic.
 */
import React, { useMemo } from 'react';
import { StyleProp, StyleSheet, Text, View, ViewStyle } from 'react-native';
import { Clock } from 'lucide-react-native';
import { colors, radii, spacing, textStyles } from '../theme/tokens';
import { Input } from './ui';

/** "HH:MM" (24h) — empty string means unset. */
export type TimeString = string;

export type TimeRangeValue = { start: TimeString; end: TimeString };

const HHMM_RE = /^([01]\d|2[0-3]):([0-5]\d)$/;

/**
 * Minutes between two "HH:MM" times, wrapping past midnight (end < start means
 * the range crosses 00:00). Returns null if either time is missing/malformed.
 */
export function rangeMin(start: TimeString, end: TimeString): number | null {
  if (!HHMM_RE.test(start) || !HHMM_RE.test(end)) return null;
  const [sh, sm] = start.split(':').map(Number);
  const [eh, em] = end.split(':').map(Number);
  const startMin = sh * 60 + sm;
  const endMin = eh * 60 + em;
  const diff = endMin - startMin;
  return diff >= 0 ? diff : diff + 24 * 60;
}

/** Formats a minute count as "1h 30m" / "45m" / "2h". */
export function fmtMin(min: number): string {
  if (!Number.isFinite(min) || min < 0) return '';
  const h = Math.floor(min / 60);
  const m = Math.round(min % 60);
  if (h === 0) return `${m}m`;
  if (m === 0) return `${h}h`;
  return `${h}h ${m}m`;
}

function sanitizeTimeInput(raw: string): string {
  // Keep digits and colon only, cap at "HH:MM".
  let v = raw.replace(/[^0-9:]/g, '');
  if (v.length === 2 && !v.includes(':')) v = `${v}:`;
  return v.slice(0, 5);
}

export type TimeRangeProps = {
  value: TimeRangeValue;
  onChange: (value: TimeRangeValue) => void;
  /** Once a range is saved it is immutable (SPEC: "delete-and-relog to change") — pass true to lock the fields. */
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
};

/** Two "HH:MM" inputs (from / to) with an auto-computed duration readout below. */
export function TimeRange({ value, onChange, disabled, style }: TimeRangeProps) {
  const minutes = useMemo(() => rangeMin(value.start, value.end), [value.start, value.end]);
  return (
    <View style={style}>
      <View style={styles.row}>
        <Input
          label="From"
          value={value.start}
          onChangeText={(t) => onChange({ ...value, start: sanitizeTimeInput(t) })}
          placeholder="HH:MM"
          keyboardType="number-pad"
          maxLength={5}
          editable={!disabled}
          containerStyle={styles.field}
        />
        <Text style={styles.arrow}>→</Text>
        <Input
          label="To"
          value={value.end}
          onChangeText={(t) => onChange({ ...value, end: sanitizeTimeInput(t) })}
          placeholder="HH:MM"
          keyboardType="number-pad"
          maxLength={5}
          editable={!disabled}
          containerStyle={styles.field}
        />
      </View>
      {minutes != null && (
        <Text style={styles.duration}>
          Duration: <Text style={textStyles.monoData}>{fmtMin(minutes)}</Text>
        </Text>
      )}
    </View>
  );
}

export type TimeRangeTagProps = { start: TimeString; end: TimeString; style?: StyleProp<ViewStyle> };

/** Static, read-only chip: "18:00 → 19:00 · 1h" with a clock icon. */
export function TimeRangeTag({ start, end, style }: TimeRangeTagProps) {
  const minutes = rangeMin(start, end);
  return (
    <View style={[styles.tag, style]}>
      <Clock size={12} color={colors.golddeep} />
      <Text style={styles.tagText}>
        {start} → {end}
        {minutes != null ? ` · ${fmtMin(minutes)}` : ''}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'flex-end', gap: spacing.sm },
  field: { flex: 1 },
  arrow: { color: colors.faint, fontSize: 16, paddingBottom: 12 },
  duration: { marginTop: spacing.sm, fontSize: 12.5, color: colors.faint },
  tag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    alignSelf: 'flex-start',
    backgroundColor: colors.well,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: radii.pill,
    paddingHorizontal: spacing.sm,
    paddingVertical: 3,
  },
  tagText: { fontSize: 11.5, color: colors.golddeep, fontWeight: '600' },
});
