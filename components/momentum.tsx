/**
 * NARCO PROTOCOL — the Momentum card.
 *
 * Answers the only question that matters at 3pm: *what does finishing today
 * actually buy me, and what does stopping here cost?*
 *
 * The stakes are not invented — they mirror `perfectStreak()` in the web app's
 * lib/logic.js exactly:
 *
 *   • Every protocol item is weighted equally: pct = round(100 * done / total).
 *   • The streak counts **perfect days only** — `d.total > 0 && d.pct === 100`.
 *     A 99% day is worth precisely as much to the streak as a 0% day.
 *   • A day still in progress does not break the chain. The reset lands when
 *     the day rolls over (05:00) below 100%.
 *
 * So "what happens if I do 80% today" has a real, unpleasant answer, and the
 * card says it plainly rather than cheerleading. The simulator below lets you
 * tap the open items and watch the verdict flip before you commit.
 */
import React, { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Flame, Skull, Sparkles, Trophy, Zap } from 'lucide-react-native';
import { Card, NumberTicker, SectionHead, VaultRow } from './ui';
import { Burst, hap, usePressScale } from './motion';
import { ProtocolItem } from './editors';
import { colors, radii, spacing, textStyles } from '../theme/tokens';
import { Animated } from 'react-native';

export type MomentumProps = {
  items: ProtocolItem[];
  score: { pct: number; done: number; total: number };
  streak: { current: number; best: number };
  /** Warm-up days before the season starts aren't scored at all. */
  preStart?: boolean;
};

/** Rounds the same way the server does, so the simulated number matches reality. */
function pctOf(done: number, total: number): number {
  return total ? Math.round((100 * done) / total) : 0;
}

export function MomentumCard({ items, score, streak, preStart = false }: MomentumProps) {
  const open = useMemo(() => items.filter((i) => !i.done), [items]);
  const [simulated, setSimulated] = useState<string[]>([]);
  const [burst, setBurst] = useState(0);

  // Anything already closed can't be un-closed here — the simulator only ever
  // projects forward from where the day actually stands.
  const projectedDone = score.done + simulated.length;
  const projectedPct = pctOf(projectedDone, score.total);
  const perfect = score.total > 0 && projectedPct === 100;
  const alreadyPerfect = score.total > 0 && score.pct === 100;

  const perItem = score.total ? Math.round(100 / score.total) : 0;
  const nextStreak = streak.current + 1;
  const beatsBest = nextStreak > streak.best;

  function toggle(key: string) {
    setSimulated((prev) => {
      const next = prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key];
      const nowPerfect = score.total > 0 && pctOf(score.done + next.length, score.total) === 100;
      if (nowPerfect && !prev.includes(key)) {
        hap.success();
        setBurst((b) => b + 1);
      } else {
        hap.tap();
      }
      return next;
    });
  }

  function closeAll() {
    if (simulated.length === open.length) {
      setSimulated([]);
      hap.tap();
      return;
    }
    setSimulated(open.map((i) => i.key));
    hap.success();
    setBurst((b) => b + 1);
  }

  if (preStart) {
    return (
      <Card>
        <SectionHead icon={<Sparkles size={14} color={colors.golddeep} />} title="Momentum" />
        <Text style={styles.warmup}>
          Warm-up day — nothing is scored yet. The streak clock starts when the season does.
        </Text>
      </Card>
    );
  }

  if (score.total === 0) {
    return (
      <Card>
        <SectionHead icon={<Sparkles size={14} color={colors.golddeep} />} title="Momentum" />
        <Text style={styles.warmup}>Nothing is scheduled today, so nothing is scored. The streak holds.</Text>
      </Card>
    );
  }

  return (
    <Card>
      <SectionHead
        icon={<Zap size={14} color={colors.golddeep} />}
        title="What today is worth"
        aside={<Text style={styles.perItem}>each item ≈ {perItem}%</Text>}
      />

      {/* Projected score — big, and it moves as you tap the items below. */}
      <View style={styles.projection}>
        <View style={styles.projectionLeft}>
          <NumberTicker
            value={projectedPct}
            formatValue={(v) => `${v}%`}
            style={[styles.projectionPct, perfect && styles.projectionPctGold]}
          />
          <Text style={styles.projectionCaption}>
            {simulated.length > 0 ? `projected · ${projectedDone}/${score.total}` : `right now · ${score.done}/${score.total}`}
          </Text>
        </View>
        <View style={styles.burstAnchor}>
          <Burst trigger={burst} />
        </View>
      </View>

      <VaultRow
        style={styles.meter}
        height={10}
        segments={items.map((i) => ({ done: i.done || simulated.includes(i.key) }))}
      />

      {/* The verdict. This is the whole point of the card. */}
      <Verdict
        perfect={perfect}
        alreadyPerfect={alreadyPerfect}
        projectedPct={projectedPct}
        remaining={open.length - simulated.length}
        streak={streak}
        nextStreak={nextStreak}
        beatsBest={beatsBest}
      />

      {open.length > 0 && (
        <>
          <Text style={styles.simHint}>
            Tap what you still intend to close — the number above moves with you.
          </Text>
          <View style={styles.simRow}>
            {open.map((item) => (
              <SimChip
                key={item.key}
                item={item}
                on={simulated.includes(item.key)}
                worth={perItem}
                onPress={() => toggle(item.key)}
              />
            ))}
          </View>
          <Pressable
            accessibilityRole="button"
            onPress={closeAll}
            style={({ pressed }) => [styles.closeAll, pressed && styles.closeAllPressed]}
          >
            <Text style={styles.closeAllText}>
              {simulated.length === open.length ? 'Reset the projection' : `Play it forward — close all ${open.length}`}
            </Text>
          </Pressable>
        </>
      )}
    </Card>
  );
}

// ---------------------------------------------------------------------------
// Verdict
// ---------------------------------------------------------------------------

function Verdict({
  perfect,
  alreadyPerfect,
  projectedPct,
  remaining,
  streak,
  nextStreak,
  beatsBest,
}: {
  perfect: boolean;
  alreadyPerfect: boolean;
  projectedPct: number;
  remaining: number;
  streak: { current: number; best: number };
  nextStreak: number;
  beatsBest: boolean;
}) {
  if (perfect) {
    return (
      <View style={[styles.verdict, styles.verdictGood]}>
        <View style={styles.verdictIcon}>
          {beatsBest ? <Trophy size={18} color={colors.goldhi} /> : <Flame size={18} color={colors.goldhi} />}
        </View>
        <View style={styles.verdictBody}>
          <Text style={styles.verdictTitleGood}>
            {alreadyPerfect ? 'Day conquered.' : 'Perfect day — 100%.'}
          </Text>
          <Text style={styles.verdictCopy}>
            {beatsBest
              ? `Streak goes to ${nextStreak} — a new best, past ${streak.best}.`
              : `Streak goes to ${nextStreak}. Best is ${streak.best}.`}
          </Text>
        </View>
      </View>
    );
  }

  return (
    <View style={[styles.verdict, styles.verdictBad]}>
      <View style={styles.verdictIcon}>
        <Skull size={18} color={colors.blood} />
      </View>
      <View style={styles.verdictBody}>
        <Text style={styles.verdictTitleBad}>
          {remaining === 1 ? 'One item short.' : `${remaining} items short.`}
        </Text>
        <Text style={styles.verdictCopy}>
          {/*
            The blunt version, because it is the true version: the streak counts
            perfect days only. 80% and 0% are worth the same to it.
          */}
          End the day at {projectedPct}% and the streak{' '}
          {streak.current > 0 ? (
            <Text style={styles.verdictEmphasis}>resets from {streak.current} to 0</Text>
          ) : (
            <Text style={styles.verdictEmphasis}>stays at 0</Text>
          )}
          . Only 100% counts — the day still lands in the ledger either way.
        </Text>
      </View>
    </View>
  );
}

// ---------------------------------------------------------------------------
// SimChip
// ---------------------------------------------------------------------------

function SimChip({
  item,
  on,
  worth,
  onPress,
}: {
  item: ProtocolItem;
  on: boolean;
  worth: number;
  onPress: () => void;
}) {
  const press = usePressScale();
  return (
    <Animated.View style={press.style}>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ selected: on }}
        accessibilityLabel={`${item.name}, worth about ${worth} percent`}
        onPress={onPress}
        onPressIn={press.onPressIn}
        onPressOut={press.onPressOut}
        style={[styles.simChip, on && styles.simChipOn]}
      >
        <Text style={[styles.simChipText, on && styles.simChipTextOn]} numberOfLines={1}>
          {item.emoji ? `${item.emoji} ` : ''}
          {item.name}
        </Text>
        <Text style={[styles.simChipWorth, on && styles.simChipWorthOn]}>+{worth}%</Text>
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  warmup: { fontSize: 13, lineHeight: 19, color: colors.ash },
  perItem: { fontSize: 11.5, fontWeight: '600', color: colors.faint, ...textStyles.monoData },
  projection: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  projectionLeft: { flexShrink: 1, minWidth: 0 },
  projectionPct: { fontSize: 46, color: colors.cream },
  projectionPctGold: { color: colors.goldhi },
  projectionCaption: { marginTop: 2, fontSize: 11.5, color: colors.faint, ...textStyles.monoData },
  burstAnchor: { width: 1, height: 1, alignItems: 'center', justifyContent: 'center' },
  meter: { marginTop: spacing.md },
  verdict: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.md,
    marginTop: spacing.lg,
    borderRadius: radii.card,
    borderWidth: 1,
    padding: spacing.md,
  },
  verdictGood: { borderColor: 'rgba(217,164,65,0.5)', backgroundColor: 'rgba(217,164,65,0.08)' },
  verdictBad: { borderColor: 'rgba(179,54,42,0.35)', backgroundColor: 'rgba(179,54,42,0.06)' },
  verdictIcon: { flexShrink: 0, paddingTop: 1 },
  verdictBody: { flex: 1, minWidth: 0 },
  verdictTitleGood: { fontSize: 14.5, fontWeight: '700', color: colors.goldhi },
  verdictTitleBad: { fontSize: 14.5, fontWeight: '700', color: colors.blood },
  verdictCopy: { marginTop: 3, fontSize: 12.5, lineHeight: 18, color: colors.ash },
  verdictEmphasis: { fontWeight: '700', color: colors.blood },
  simHint: { marginTop: spacing.lg, fontSize: 11.5, color: colors.faint },
  simRow: { marginTop: spacing.sm, flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs },
  simChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    minHeight: 34,
    borderRadius: radii.pill,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.well,
    paddingHorizontal: spacing.md,
  },
  simChipOn: { borderColor: colors.gold, backgroundColor: colors.goldSoft },
  simChipText: { flexShrink: 1, fontSize: 12.5, fontWeight: '600', color: '#4a4438' },
  simChipTextOn: { color: colors.goldhi },
  simChipWorth: { flexShrink: 0, fontSize: 11, fontWeight: '700', color: colors.faint, ...textStyles.monoData },
  simChipWorthOn: { color: colors.goldhi },
  closeAll: {
    marginTop: spacing.md,
    minHeight: 40,
    borderRadius: radii.button,
    borderWidth: 1,
    borderColor: colors.linehi,
    backgroundColor: colors.panel,
    alignItems: 'center',
    justifyContent: 'center',
  },
  closeAllPressed: { opacity: 0.8 },
  closeAllText: { fontSize: 13.5, fontWeight: '700', color: colors.cream },
});
