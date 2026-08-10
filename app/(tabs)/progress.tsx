/**
 * Progress — range chips (30/90/180) + CSV/Share + the full stats dashboard
 * from GET /api/stats?days=. Built against FOUNDATION.md primitives only;
 * mirrors the web app's app/(protocol)/progress/page.jsx 1:1 in structure.
 */
import React, { useMemo, useRef, useState } from 'react';
import { Animated, ScrollView, Share, StyleSheet, Text, View } from 'react-native';
import {
  BarChart3,
  BookOpen,
  Briefcase,
  Cigarette,
  Download,
  Dumbbell,
  Flame,
  Gamepad2,
  MoonStar,
  Table2,
  TrendingUp,
  Utensils,
} from 'lucide-react-native';
import { ScreenHeader, ScreenScroll, Card, Chip, EmptyState, SectionHead, Skeleton, StatRow, Button } from '../../components/ui';
import { Ring } from '../../components/motion';
import { Bars, DotStrip, Heatmap, LineArea } from '../../components/charts';
import { fmtMin } from '../../components/logging';
import { colors, spacing, textStyles } from '../../theme/tokens';
import { useApi } from '../../lib/api';

const RANGES = [30, 90, 180] as const;

type DayStat = {
  date: string;
  pct: number;
  done: number;
  total: number;
  apps: number;
  gymMin: number;
  gymType: string;
  gameMin: number;
  cigs?: number | null;
  sleep: -1 | 0 | 1;
  sleepTime?: string;
  clean: -1 | 0 | 1;
  meals: number;
  tasksDone: number;
  tasksTotal: number;
  kcal: number;
  protein: number;
  carbs: number;
  fat: number;
};

type StreakStat = { key: string; name: string; emoji?: string; current: number; best: number };

type StatsPayload = {
  days: DayStat[];
  apps: { total: number; byStatus: Record<string, number>; bestDay: number; thisWeek: number };
  streaks: StreakStat[];
  gym: { weeks: { label: string; sessions: number; minutes: number }[] };
  game: { limit: number };
  smoking:
    | { track: false }
    | {
        track: true;
        total: number;
        thisWeek: number;
        smokeFreeDays: number;
        worstDay: number;
        perDay: number;
        cleanStreak: number;
      };
};

const shortDay = (d: string) => d.slice(8) + '/' + d.slice(5, 7);
const fmtDay = (d: string) => d.slice(8) + '/' + d.slice(5, 7) + '/' + d.slice(2, 4);

function weeklySum(days: DayStat[], pick: (d: DayStat) => number) {
  const buckets = new Map<string, number>();
  for (const d of days) {
    const [y, m, dd] = d.date.split('-').map(Number);
    const dt = new Date(Date.UTC(y, m - 1, dd));
    const monday = new Date(dt.getTime() - ((dt.getUTCDay() + 6) % 7) * 86400000);
    const key = monday.toISOString().slice(0, 10);
    buckets.set(key, (buckets.get(key) || 0) + pick(d));
  }
  return [...buckets.entries()]
    .sort(([a], [b]) => (a < b ? -1 : 1))
    .map(([k, v]) => ({ label: shortDay(k), value: v }));
}

const NUTRITION_METRICS: { key: 'kcal' | 'protein' | 'carbs' | 'fat'; label: string }[] = [
  { key: 'kcal', label: 'Calories' },
  { key: 'protein', label: 'Protein' },
  { key: 'carbs', label: 'Carbs' },
  { key: 'fat', label: 'Fat' },
];

export default function ProgressScreen() {
  const [range, setRange] = useState<(typeof RANGES)[number]>(90);
  const [metric, setMetric] = useState<'kcal' | 'protein' | 'carbs' | 'fat'>('kcal');
  const { data, error, loading, refreshing, refresh } = useApi<StatsPayload>(`/api/stats?days=${range}`);
  const scrollY = useRef(new Animated.Value(0)).current;

  const days = data?.days ?? [];
  const daily = days.length <= 35;
  const trackSmoking = !!data && data.smoking.track;

  const nutritionSeries = useMemo(
    () => days.map((d) => ({ label: shortDay(d.date), value: (d[metric] as number) || 0 })),
    [days, metric]
  );

  const perfect = data?.streaks.find((s) => s.key === 'perfect');
  const sleepDays = days.filter((d) => d.sleep !== -1);
  const onTimePct = sleepDays.length
    ? Math.round((100 * sleepDays.filter((d) => d.sleep === 1).length) / sleepDays.length)
    : null;
  const cleanDays = days.filter((d) => d.clean !== -1);
  const cleanPct = cleanDays.length
    ? Math.round((100 * cleanDays.filter((d) => d.clean === 1).length) / cleanDays.length)
    : null;

  async function shareCsv() {
    if (!days.length) return;
    const cols = [
      'date',
      'pct',
      'done',
      'total',
      'apps',
      'gymType',
      'gymMin',
      'gameMin',
      'sleepTime',
      'sleep',
      'clean',
      'meals',
      'kcal',
      'protein',
      'carbs',
      'fat',
      'tasksDone',
      'tasksTotal',
    ];
    if (trackSmoking) cols.push('cigs');
    const rows = [
      cols.join(','),
      ...days.map((d) => cols.map((c) => `"${String((d as any)[c] ?? '')}"`).join(',')),
    ];
    const csv = rows.join('\n');
    try {
      await Share.share({
        message: csv,
        title: `narco-protocol-${days[0]?.date}-to-${days[days.length - 1]?.date}.csv`,
      });
    } catch {
      // user cancelled or share failed silently — nothing to recover
    }
  }

  // One header across all three branches, so the screen never pops between
  // loading, error and loaded states.
  const header = (
    <ScreenHeader
      title="Progress"
      eyebrow={`Last ${range} days`}
      scrollY={scrollY}
      right={
        data ? (
          <Ring pct={data.streaks?.[0]?.current && data.streaks[0].best ? Math.round((100 * data.streaks[0].current) / data.streaks[0].best) : 0} size={38}>
            <Text style={styles.ringLabel}>{data.streaks?.[0]?.current ?? 0}</Text>
          </Ring>
        ) : undefined
      }
    />
  );

  if (loading && !data) {
    return (
      <View style={styles.screenRoot}>
        {header}
        <ScreenScroll edges={[]} scrollY={scrollY}>
          <Skeleton height={36} />
          <Skeleton height={180} />
          <Skeleton height={140} />
          <Skeleton height={140} />
        </ScreenScroll>
      </View>
    );
  }

  if (error && !data) {
    return (
      <View style={styles.screenRoot}>
        {header}
        <ScreenScroll refreshing={refreshing} onRefresh={refresh} edges={[]} scrollY={scrollY}>
          <Card style={{ alignItems: 'center' }}>
            <EmptyState icon={<BarChart3 size={28} color={colors.golddeep} />} title="Couldn't load progress" subtitle={error} />
            <Button variant="line" onPress={refresh} style={{ marginTop: spacing.md }}>
              Try again
            </Button>
          </Card>
        </ScreenScroll>
      </View>
    );
  }

  if (!data) return null;

  return (
    <View style={styles.screenRoot}>
    {header}
    <ScreenScroll refreshing={refreshing} onRefresh={refresh} edges={[]} scrollY={scrollY}>
      {/* range selector + export */}
      <View style={styles.rangeRow}>
        {RANGES.map((r) => (
          <Chip key={r} active={range === r} onPress={() => setRange(r)}>
            {r} days
          </Chip>
        ))}
        <Chip onPress={shareCsv} icon={<Download size={13} color={colors.golddeep} />} style={styles.exportChip}>
          CSV / Share
        </Chip>
      </View>

      {/* score trend */}
      <Card>
        <SectionHead
          icon={<TrendingUp size={14} color={colors.golddeep} />}
          title="Day score trend"
          aside={
            perfect ? (
              <Text style={styles.aside}>
                streak <Text style={styles.asideStrong}>{perfect.current}</Text> · best{' '}
                <Text style={styles.asideStrong}>{perfect.best}</Text>
              </Text>
            ) : undefined
          }
        />
        <LineArea
          data={days.map((d) => ({ label: shortDay(d.date), value: d.pct }))}
          target={100}
          max={110}
          formatValue={(v) => `${Math.round(v)}%`}
        />
      </Card>

      {/* conquest map */}
      <Card>
        <SectionHead
          icon={<BookOpen size={14} color={colors.golddeep} />}
          title={`Conquest map · last ${Math.ceil(days.length / 7)} weeks`}
        />
        <Heatmap data={days.map((d) => ({ date: d.date, pct: d.pct }))} />
      </Card>

      {/* applications */}
      <Card>
        <SectionHead
          icon={<Briefcase size={14} color={colors.golddeep} />}
          title={daily ? 'Applications per day' : 'Applications per week'}
          aside={
            <Text style={styles.aside}>
              best day {data.apps.bestDay} · this week {data.apps.thisWeek}
            </Text>
          }
        />
        <Bars
          data={
            daily
              ? days.map((d) => ({ label: shortDay(d.date), value: d.apps }))
              : weeklySum(days, (d) => d.apps)
          }
          formatValue={(v) => `${Math.round(v)} apps`}
        />
        <StatRow
          columns={3}
          style={{ marginTop: spacing.md }}
          items={[
            { label: 'Applied', value: data.apps.total },
            { label: 'Replied', value: data.apps.byStatus.replied || 0 },
            { label: 'Interview', value: data.apps.byStatus.interview || 0 },
            { label: 'Offer', value: data.apps.byStatus.offer || 0 },
            { label: 'Rejected', value: data.apps.byStatus.rejected || 0 },
          ]}
        />
      </Card>

      {/* nutrition */}
      <Card>
        <SectionHead
          icon={<Utensils size={14} color={colors.golddeep} />}
          title="Nutrition"
          aside={cleanPct != null ? <Text style={styles.aside}>{cleanPct}% clean days</Text> : undefined}
        />
        <View style={styles.metricChips}>
          {NUTRITION_METRICS.map((m) => (
            <Chip key={m.key} active={metric === m.key} onPress={() => setMetric(m.key)}>
              {m.label}
            </Chip>
          ))}
        </View>
        <LineArea data={nutritionSeries} formatValue={(v) => `${Math.round(v)}${metric === 'kcal' ? ' kcal' : ' g'}`} />
      </Card>

      {/* gym */}
      <Card>
        <SectionHead
          icon={<Dumbbell size={14} color={colors.golddeep} />}
          title="Gym sessions per week"
          aside={<Text style={styles.aside}>{fmtMin(days.reduce((s, d) => s + d.gymMin, 0))} total</Text>}
        />
        <Bars
          data={data.gym.weeks.map((w) => ({ label: w.label, value: w.sessions }))}
          target={7}
          formatValue={(v) => `${Math.round(v)} sessions`}
        />
      </Card>

      {/* game */}
      <Card>
        <SectionHead
          icon={<Gamepad2 size={14} color={colors.golddeep} />}
          title={daily ? 'Game time per day' : 'Game time per week'}
        />
        <Bars
          data={
            daily
              ? days.map((d) => ({ label: shortDay(d.date), value: d.gameMin, over: d.gameMin > data.game.limit }))
              : weeklySum(days, (d) => d.gameMin).map((w) => ({ ...w, over: w.value > data.game.limit * 7 }))
          }
          target={daily ? data.game.limit : data.game.limit * 7}
          formatValue={(v) => `${Math.round(v)}m`}
        />
        <Text style={styles.footnote}>red bar = over the limit</Text>
      </Card>

      {/* quit smoking */}
      {trackSmoking && (
        <Card>
          <SectionHead
            icon={<Cigarette size={14} color={colors.golddeep} />}
            title="Cigarettes per day"
            aside={
              <Text style={styles.aside}>
                {(data.smoking as any).smokeFreeDays} smoke-free · streak{' '}
                <Text style={styles.asideStrong}>{(data.smoking as any).cleanStreak}</Text>
              </Text>
            }
          />
          <LineArea
            data={days.map((d) => ({ label: shortDay(d.date), value: d.cigs || 0 }))}
            formatValue={(v) => `${Math.round(v)} cigs`}
          />
          <StatRow
            columns={3}
            style={{ marginTop: spacing.md }}
            items={[
              { label: 'This week', value: (data.smoking as any).thisWeek },
              { label: 'Avg / smoking day', value: (data.smoking as any).perDay },
              { label: 'Worst day', value: (data.smoking as any).worstDay },
              { label: 'Smoke-free', value: (data.smoking as any).smokeFreeDays },
              { label: 'Total', value: (data.smoking as any).total },
            ]}
          />
          <Text style={styles.footnote}>the line trending down is the whole game</Text>
        </Card>
      )}

      {/* sleep + clean */}
      <Card>
        <SectionHead
          icon={<MoonStar size={14} color={colors.golddeep} />}
          title="Sleep · on time"
          aside={onTimePct != null ? <Text style={styles.aside}>{onTimePct}% on time</Text> : undefined}
        />
        <DotStrip data={days.slice(-28).map((d) => (d.sleep === 1 ? 'on' : d.sleep === 0 ? 'off' : 'none'))} />

        <View style={{ marginTop: spacing.xl }}>
          <SectionHead
            icon={<Utensils size={14} color={colors.golddeep} />}
            title="Clean eating"
            aside={cleanPct != null ? <Text style={styles.aside}>{cleanPct}%</Text> : undefined}
          />
          <DotStrip data={days.slice(-28).map((d) => (d.clean === 1 ? 'on' : d.clean === 0 ? 'off' : 'none'))} />
        </View>
        <Text style={styles.footnote}>amber square = held the line · red X = slipped · dash = no log</Text>
      </Card>

      {/* streaks */}
      <Card>
        <SectionHead icon={<Flame size={14} color={colors.golddeep} />} title="Streaks" />
        <View style={styles.streakGrid}>
          {data.streaks.map((s) => (
            <View key={s.key} style={styles.streakTile}>
              <Text style={styles.streakName} numberOfLines={1}>
                {s.name}
              </Text>
              <Text style={styles.streakValue}>
                {s.current}
                <Text style={styles.streakNow}> now</Text>
              </Text>
              <Text style={styles.streakBest}>best {s.best}</Text>
            </View>
          ))}
        </View>
      </Card>

      {/* the full track */}
      <Card>
        <SectionHead
          icon={<Table2 size={14} color={colors.golddeep} />}
          title="The full track"
          aside={<Text style={styles.aside}>{days.length} days</Text>}
        />
        <DataTable days={days} trackSmoking={trackSmoking} gameLimit={data.game.limit} />
      </Card>
    </ScreenScroll>
    </View>
  );
}

// ---------------------------------------------------------------------------
// Data table — horizontal-scroll, newest first, mirrors the web columns.
// ---------------------------------------------------------------------------

const COL_WIDTH: Record<string, number> = {
  Date: 66,
  Score: 52,
  Apps: 44,
  Gym: 96,
  Game: 64,
  Sleep: 60,
  Clean: 52,
  Kcal: 56,
  Protein: 60,
  Carbs: 56,
  Fat: 48,
  Targets: 60,
  Cigs: 48,
};

function DataTable({ days, trackSmoking, gameLimit }: { days: DayStat[]; trackSmoking: boolean; gameLimit: number }) {
  const headers = ['Date', 'Score', 'Apps', 'Gym', 'Game', 'Sleep', 'Clean', 'Kcal', 'Protein', 'Carbs', 'Fat', 'Targets'];
  if (trackSmoking) headers.push('Cigs');
  const rows = [...days].reverse();

  return (
    <View style={{ overflow: 'hidden' }}>
      <ScrollableTable headers={headers}>
        {rows.map((d) => (
          <View key={d.date} style={styles.tableRow}>
            <Cell w={COL_WIDTH.Date}>
              <Text style={styles.cellText}>{fmtDay(d.date)}</Text>
            </Cell>
            <Cell w={COL_WIDTH.Score}>
              <Text style={[styles.cellText, styles.cellBold, d.pct === 100 && d.total > 0 && { color: colors.goldhi }]}>
                {d.total ? `${d.pct}%` : '—'}
              </Text>
            </Cell>
            <Cell w={COL_WIDTH.Apps}>
              <Text style={styles.cellText}>{d.apps}</Text>
            </Cell>
            <Cell w={COL_WIDTH.Gym}>
              <Text style={styles.cellText}>{d.gymMin ? `${d.gymType} ${fmtMin(d.gymMin)}` : '—'}</Text>
            </Cell>
            <Cell w={COL_WIDTH.Game}>
              <Text style={[styles.cellText, d.gameMin > gameLimit && { color: colors.blood, fontWeight: '700' }]}>
                {d.gameMin ? fmtMin(d.gameMin) : '—'}
              </Text>
            </Cell>
            <Cell w={COL_WIDTH.Sleep}>
              <Text style={[styles.cellText, d.sleep === 0 && { color: colors.blood }]}>{d.sleepTime || '—'}</Text>
            </Cell>
            <Cell w={COL_WIDTH.Clean}>
              <Text style={styles.cellText}>{d.clean === 1 ? '✓' : d.clean === 0 ? '✗' : '—'}</Text>
            </Cell>
            <Cell w={COL_WIDTH.Kcal}>
              <Text style={styles.cellText}>{d.kcal || '—'}</Text>
            </Cell>
            <Cell w={COL_WIDTH.Protein}>
              <Text style={styles.cellText}>{d.protein ? `${d.protein}g` : '—'}</Text>
            </Cell>
            <Cell w={COL_WIDTH.Carbs}>
              <Text style={styles.cellText}>{d.carbs ? `${d.carbs}g` : '—'}</Text>
            </Cell>
            <Cell w={COL_WIDTH.Fat}>
              <Text style={styles.cellText}>{d.fat ? `${d.fat}g` : '—'}</Text>
            </Cell>
            <Cell w={COL_WIDTH.Targets}>
              <Text style={styles.cellText}>{d.tasksTotal ? `${d.tasksDone}/${d.tasksTotal}` : '—'}</Text>
            </Cell>
            {trackSmoking && (
              <Cell w={COL_WIDTH.Cigs} last>
                <Text
                  style={[
                    styles.cellText,
                    d.cigs != null && d.cigs > 0 && { color: colors.blood, fontWeight: '700' },
                    d.cigs === 0 && { color: colors.goldhi },
                  ]}
                >
                  {d.cigs == null ? '—' : d.cigs}
                </Text>
              </Cell>
            )}
          </View>
        ))}
      </ScrollableTable>
    </View>
  );
}

function ScrollableTable({ headers, children }: { headers: string[]; children: React.ReactNode }) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false}>
      <View>
        <View style={styles.tableHeaderRow}>
          {headers.map((h) => (
            <Cell key={h} w={COL_WIDTH[h]} last={h === headers[headers.length - 1]}>
              <Text style={styles.tableHeaderText}>{h}</Text>
            </Cell>
          ))}
        </View>
        {children}
      </View>
    </ScrollView>
  );
}

function Cell({ w, last, children }: { w: number; last?: boolean; children: React.ReactNode }) {
  return <View style={[styles.cell, { width: w }, !last && styles.cellBorder]}>{children}</View>;
}

// ---------------------------------------------------------------------------
// Styles
// ---------------------------------------------------------------------------

const styles = StyleSheet.create({
  screenRoot: { flex: 1, backgroundColor: colors.void },
  ringLabel: { fontSize: 11, fontWeight: '800', color: colors.cream, ...textStyles.monoData },
  rangeRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, flexWrap: 'wrap' },
  exportChip: { marginLeft: 'auto' },
  aside: { fontSize: 12, color: colors.faint },
  asideStrong: { fontWeight: '700', color: colors.goldhi },
  footnote: { marginTop: spacing.sm, fontSize: 11.5, color: colors.faint, ...textStyles.monoData, fontWeight: '500' },
  metricChips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs, marginBottom: spacing.md },
  streakGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  streakTile: {
    width: '31%',
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.well,
    borderRadius: 12,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm + 2,
  },
  streakName: { fontSize: 11.5, fontWeight: '600', color: colors.ash },
  streakValue: { ...textStyles.displayNum, fontSize: 22, color: colors.cream, marginTop: 4 },
  streakNow: { fontSize: 12, fontWeight: '600', color: colors.faint },
  streakBest: { fontSize: 11, color: colors.faint, ...textStyles.monoData },
  tableHeaderRow: { flexDirection: 'row', borderBottomWidth: 1, borderBottomColor: colors.line },
  tableRow: { flexDirection: 'row', borderBottomWidth: 1, borderBottomColor: colors.line },
  cell: { paddingVertical: 8, paddingRight: 10 },
  cellBorder: {},
  tableHeaderText: { fontSize: 11, fontWeight: '700', color: colors.ash },
  cellText: { fontSize: 12.5, color: colors.cream, ...textStyles.monoData, fontWeight: '500' },
  cellBold: { fontWeight: '700' },
});
