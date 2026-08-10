/**
 * Calendar — month grid (amber ramp per day) + a day panel below it.
 * Today is editable (reuses the shared editors); past days are a locked,
 * read-only record. Mirrors narco-protocol's web calendar page.
 */
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import {
  Briefcase,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Cigarette,
  CircleCheck,
  Circle,
  Dumbbell,
  Gamepad2,
  Heart,
  ListChecks,
  Lock,
  MoonStar,
  Phone,
  Utensils,
} from 'lucide-react-native';
import {
  ActionDrawer,
  Button,
  Card,
  Chip,
  DrawerAction,
  Fab,
  ScreenHeader,
  ScreenScroll,
  SectionHead,
  Skeleton,
  StatRow,
  VaultRow,
  useSectionJump,
} from '../../components/ui';
import { Reveal, Ring } from '../../components/motion';
import { rampColor } from '../../components/charts';
import { fmtMin, TimeRangeTag } from '../../components/logging';
import {
  AppsQuickAdd,
  Application,
  ChecklistEditor,
  FoodLog,
  GameData,
  GameEditor,
  GymEditor,
  GymLog,
  Meal,
  MealEditor,
  PeopleEditor,
  PersonEntry,
  ProtocolItem,
  SleepEditor,
  SleepLog,
  SmokingEditor,
  Task,
  TargetsEditor,
} from '../../components/editors';
import { useApi } from '../../lib/api';
import { colors, spacing, textStyles } from '../../theme/tokens';

const WEEK = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];
const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];
const MEALS: Meal[] = ['breakfast', 'lunch', 'snacks', 'dinner'];
const MEAL_LABELS: Record<Meal, string> = { breakfast: 'Breakfast', lunch: 'Lunch', snacks: 'Snacks', dinner: 'Dinner' };

// ---------------------------------------------------------------------------
// Payload shapes — see SPEC.md `GET /api/stats` and `GET /api/day`
// ---------------------------------------------------------------------------

type StatsDay = { date: string; pct: number; done: number; total: number };
type StatsPayload = { days: StatsDay[] };

type Call = { _id: string; person: string; time: string; status: string };

type DayDetail = {
  apps: Application[];
  tasks: Task[];
  food: Partial<Record<Meal, FoodLog>>;
  gym: GymLog | null;
  game: GameData;
  smoking: { track: boolean; count: number };
  sleep: SleepLog | null;
  persons: PersonEntry[];
  calls: Call[];
  nutrition: { kcal: number; protein: number; carbs: number; fat: number };
};

type DayPayload = {
  date: string;
  isToday: boolean;
  pct: number;
  done: number;
  total: number;
  items: ProtocolItem[];
  sleepTarget: string;
  personDefault: string;
  appsTarget: number;
  detail: DayDetail;
};

// ---------------------------------------------------------------------------
// Small local helpers
// ---------------------------------------------------------------------------

function fmtDay(date: string): string {
  const d = new Date(`${date}T00:00:00`);
  if (Number.isNaN(d.getTime())) return date;
  return d.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });
}

function monthDates(ym: string): string[] {
  const [y, m] = ym.split('-').map(Number);
  const count = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return Array.from({ length: count }, (_, i) => `${ym}-${String(i + 1).padStart(2, '0')}`);
}

function shiftMonth(ym: string, delta: number): string {
  const [y, m] = ym.split('-').map(Number);
  const d = new Date(Date.UTC(y, m - 1 + delta, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
}

/** "2026-07" → "July 2026". */
function monthLabel(ym: string): string {
  const [y, m] = ym.split('-').map(Number);
  return `${MONTHS[m - 1]} ${y}`;
}

function dowMon0(dateStr: string): number {
  const [y, m, d] = dateStr.split('-').map(Number);
  return (new Date(Date.UTC(y, m - 1, d)).getUTCDay() + 6) % 7;
}

function itemValueLabel(item: ProtocolItem): string {
  switch (item.kind) {
    case 'apps':
    case 'clean':
    case 'calls':
      return `${item.value ?? 0}/${item.target ?? 0}`;
    case 'game':
      return `${fmtMin(Number(item.value) || 0)} / ${fmtMin(Number(item.target) || 0)}`;
    case 'sleep':
      return item.value ? String(item.value) : item.target ? `by ${item.target}` : '';
    default:
      return '';
  }
}

// ---------------------------------------------------------------------------
// Screen
// ---------------------------------------------------------------------------

export default function CalendarScreen() {
  const stats = useApi<StatsPayload>('/api/stats?days=180');
  const [ym, setYm] = useState<string | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const scrollRef = useRef<ScrollView>(null);
  const scrollY = useRef(new Animated.Value(0)).current;
  const [drawerOpen, setDrawerOpen] = useState(false);
  const sections = useSectionJump(scrollRef);

  const { byDate, today } = useMemo(() => {
    const map: Record<string, StatsDay> = {};
    for (const d of stats.data?.days ?? []) map[d.date] = d;
    return { byDate: map, today: stats.data?.days?.at(-1)?.date ?? null };
  }, [stats.data]);

  useEffect(() => {
    if (today && !ym) {
      setYm(today.slice(0, 7));
      setSelected(today);
    }
  }, [today, ym]);

  const currentYm = ym ?? (today ? today.slice(0, 7) : '');
  const ready = !stats.error && (!stats.loading || !!stats.data);

  const actions: DrawerAction[] = [
    {
      key: 'today',
      label: 'Jump to today',
      hint: today ? fmtDay(today) : 'the current day',
      icon: <CalendarDays size={17} color={colors.golddeep} />,
      onPress: () => {
        if (!today) return;
        setYm(today.slice(0, 7));
        setSelected(today);
        sections.jumpTo('day');
      },
    },
    {
      key: 'day',
      label: 'Open the day panel',
      hint: selected ? fmtDay(selected) : 'nothing selected',
      icon: <ListChecks size={17} color={colors.golddeep} />,
      onPress: () => sections.jumpTo('day'),
    },
    {
      key: 'prev',
      label: 'Previous month',
      hint: currentYm ? monthLabel(shiftMonth(currentYm, -1)) : undefined,
      icon: <ChevronLeft size={17} color={colors.golddeep} />,
      onPress: () => {
        if (currentYm) setYm(shiftMonth(currentYm, -1));
        sections.jumpTo('grid');
      },
    },
    {
      key: 'next',
      label: 'Next month',
      hint: currentYm ? monthLabel(shiftMonth(currentYm, 1)) : undefined,
      icon: <ChevronRight size={17} color={colors.golddeep} />,
      onPress: () => {
        if (currentYm) setYm(shiftMonth(currentYm, 1));
        sections.jumpTo('grid');
      },
    },
  ];

  const selectedDay = selected ? byDate[selected] : undefined;

  return (
    <View style={styles.screenRoot}>
      <ScreenHeader
        title="Calendar"
        eyebrow={currentYm ? monthLabel(currentYm) : 'The record'}
        scrollY={scrollY}
        right={
          selectedDay ? (
            <Ring pct={selectedDay.pct} size={38}>
              <Text style={styles.ringLabel}>{selectedDay.pct}</Text>
            </Ring>
          ) : undefined
        }
      />
      <ScreenScroll
        refreshing={stats.refreshing}
        onRefresh={stats.refresh}
        scrollRef={scrollRef}
        hasFab={ready}
        scrollY={scrollY}
        edges={[]}
      >
        {stats.loading && !stats.data ? (
          <CalendarSkeleton />
        ) : stats.error ? (
          <Card>
            <Text style={styles.errorText}>{stats.error}</Text>
            <Button variant="line" onPress={stats.refresh} style={styles.retryBtn}>
              Try again
            </Button>
          </Card>
        ) : (
          <>
            <View onLayout={sections.register('grid')}>
              <Reveal index={0}>
                <MonthGrid
                  byDate={byDate}
                  today={today}
                  hasData={(stats.data?.days ?? []).length > 0}
                  ym={currentYm}
                  setYm={setYm}
                  selected={selected}
                  setSelected={setSelected}
                />
              </Reveal>
            </View>
            <View onLayout={sections.register('day')}>
              <Reveal index={1}>
                <DayPanel date={selected} onChanged={stats.refresh} />
              </Reveal>
            </View>
          </>
        )}
      </ScreenScroll>

      {ready && (
        <>
          <Fab active={drawerOpen} onPress={() => setDrawerOpen(true)} accessibilityLabel="Calendar actions" />
          <ActionDrawer
            visible={drawerOpen}
            onClose={() => setDrawerOpen(false)}
            title="Calendar"
            actions={actions}
          />
        </>
      )}
    </View>
  );
}

function CalendarSkeleton() {
  return (
    <>
      <Card>
        <Skeleton width="50%" height={18} />
        <Skeleton height={220} style={{ marginTop: spacing.lg }} />
      </Card>
      <Card>
        <Skeleton width="40%" height={16} />
        <Skeleton height={80} style={{ marginTop: spacing.md }} />
      </Card>
    </>
  );
}

// ---------------------------------------------------------------------------
// Month grid
// ---------------------------------------------------------------------------

function MonthGrid({
  byDate,
  today,
  hasData,
  ym,
  setYm,
  selected,
  setSelected,
}: {
  byDate: Record<string, StatsDay>;
  today: string | null;
  hasData: boolean;
  ym: string;
  setYm: (ym: string) => void;
  selected: string | null;
  setSelected: (date: string) => void;
}) {
  const dates = ym ? monthDates(ym) : [];
  const pad = dates.length ? dowMon0(dates[0]) : 0;
  const [yy, mm] = ym ? ym.split('-').map(Number) : [0, 1];

  return (
    <Card>
      <View style={styles.monthHeader}>
        <View style={styles.monthTitleRow}>
          <CalendarDays size={14} color={colors.golddeep} />
          <Text style={textStyles.ledgerHead}>
            {MONTHS[mm - 1]} {yy}
          </Text>
        </View>
        <View style={styles.monthNav}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Previous month"
            onPress={() => setYm(shiftMonth(ym, -1))}
            style={styles.navBtn}
            hitSlop={8}
          >
            <ChevronLeft size={18} color={colors.cream} />
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Next month"
            onPress={() => setYm(shiftMonth(ym, 1))}
            style={styles.navBtn}
            hitSlop={8}
          >
            <ChevronRight size={18} color={colors.cream} />
          </Pressable>
        </View>
      </View>

      <View style={styles.weekRow}>
        {WEEK.map((w, i) => (
          <Text key={i} style={styles.weekLabel}>
            {w}
          </Text>
        ))}
      </View>

      <View style={styles.grid}>
        {Array.from({ length: pad }).map((_, i) => (
          <View key={`p${i}`} style={styles.cellOuter} />
        ))}
        {dates.map((d) => {
          const day = byDate[d];
          const inSeason = Boolean(day);
          const isToday = d === today;
          const isSel = d === selected;
          return (
            <View key={d} style={styles.cellOuter}>
              <Pressable
                disabled={!inSeason}
                onPress={() => setSelected(d)}
                accessibilityRole="button"
                accessibilityLabel={
                  inSeason ? `${fmtDay(d)} — ${day.total ? `${day.pct}% closed` : 'nothing scheduled'}` : fmtDay(d)
                }
                style={[
                  styles.dayCell,
                  inSeason ? styles.dayCellActive : styles.dayCellInactive,
                  isToday && styles.dayCellToday,
                  isSel && styles.dayCellSelected,
                ]}
              >
                <Text style={[styles.dayNum, !inSeason && styles.dayNumMuted]}>{Number(d.slice(8))}</Text>
                <View
                  style={[
                    styles.dayBar,
                    { backgroundColor: inSeason ? (day.total ? rampColor(day.pct) : colors.linehi) : 'transparent' },
                  ]}
                />
              </Pressable>
            </View>
          );
        })}
      </View>

      {!hasData && (
        <Text style={styles.noDataText}>The season hasn't started yet — days appear here from your start date onward.</Text>
      )}

      <View style={styles.legendRow}>
        <Text style={styles.legendText}>0%</Text>
        {[0, 30, 55, 80, 99, 100].map((p) => (
          <View key={p} style={[styles.legendDot, { backgroundColor: rampColor(p) }]} />
        ))}
        <Text style={styles.legendText}>100%</Text>
      </View>
      <Text style={styles.legendCopy}>Tap a day to open it — today is editable, past days are a locked record.</Text>
    </Card>
  );
}

/**
 * "68% · 5/8" aside.
 *
 * The percentage used to be a 15px <Text> nested inside a 12.5px one, which
 * blows up the parent's line box on Android and drags the whole aside upward
 * out of alignment with the section title. Two siblings on a baseline-aligned
 * row render identically on both platforms.
 */
function PctAside({ pct, done, total }: { pct: number; done: number; total: number }) {
  return (
    <View style={styles.pctAside}>
      <Text style={[textStyles.displayNum, styles.asidePct]}>{pct}%</Text>
      <Text style={styles.asideText}>
        · {done}/{total}
      </Text>
    </View>
  );
}

// ---------------------------------------------------------------------------
// Day panel
// ---------------------------------------------------------------------------

function DayPanel({ date, onChanged }: { date: string | null; onChanged: () => void | Promise<void> }) {
  const day = useApi<DayPayload>(date ? `/api/day?date=${date}` : null);

  if (!date) return null;

  if (day.loading && !day.data) {
    return (
      <Card>
        <Skeleton width="40%" height={16} />
        <Skeleton height={40} style={{ marginTop: spacing.md }} />
        <Skeleton height={40} style={{ marginTop: spacing.sm }} />
      </Card>
    );
  }

  if (day.error) {
    return (
      <Card>
        <Text style={styles.errorText}>{day.error}</Text>
        <Button variant="line" onPress={day.refresh} style={styles.retryBtn}>
          Try again
        </Button>
      </Card>
    );
  }

  if (!day.data || day.data.date !== date) {
    return (
      <Card>
        <Skeleton width="40%" height={16} />
        <Skeleton height={40} style={{ marginTop: spacing.md }} />
      </Card>
    );
  }

  const refresh = async () => {
    await day.refresh();
    await onChanged();
  };

  return day.data.isToday ? <EditableDay day={day.data} date={date} refresh={refresh} /> : <ReadOnlyDay day={day.data} />;
}

// ---------------------------------------------------------------------------
// Editable today stack
// ---------------------------------------------------------------------------

function EditableDay({ day, date, refresh }: { day: DayPayload; date: string; refresh: () => void | Promise<void> }) {
  const { detail } = day;

  return (
    <>
      <Card>
        <SectionHead
          icon={<CalendarDays size={14} color={colors.golddeep} />}
          title={`${fmtDay(day.date)} · today`}
          aside={day.total > 0 ? <PctAside pct={day.pct} done={day.done} total={day.total} /> : <Text style={styles.asideText}>nothing scheduled</Text>}
        />
        {day.items.length > 0 && <VaultRow segments={day.items.map((i) => ({ done: i.done }))} />}
      </Card>

      <Card>
        <SectionHead
          icon={<CircleCheck size={14} color={colors.golddeep} />}
          title="The protocol"
          aside={day.total ? <Text style={styles.asideText}>{day.done}/{day.total}</Text> : undefined}
        />
        <ChecklistEditor items={day.items} date={date} refresh={refresh} />
      </Card>

      <Card>
        <SectionHead
          icon={<Briefcase size={14} color={colors.golddeep} />}
          title="Applications"
          aside={<Text style={styles.asideText}>{detail.apps.length}/{day.appsTarget}</Text>}
        />
        {detail.apps.length > 0 && (
          <View style={styles.listCol}>
            {detail.apps.map((a) => (
              <View key={a._id} style={styles.appRow}>
                <View style={styles.dot} />
                <Text style={styles.appCompany} numberOfLines={1}>
                  {a.company}
                </Text>
                {!!a.role && (
                  <Text style={styles.appRole} numberOfLines={1}>
                    · {a.role}
                  </Text>
                )}
                <Text style={styles.appStatus}>{a.status}</Text>
              </View>
            ))}
          </View>
        )}
        <AppsQuickAdd count={detail.apps.length} target={day.appsTarget} date={date} refresh={refresh} showMeter={false} />
        <Text style={styles.hint}>Edit or delete individual applications on the Pipeline tab.</Text>
      </Card>

      <Card>
        <SectionHead
          icon={<ListChecks size={14} color={colors.golddeep} />}
          title="Targets"
          aside={detail.tasks.length ? <Text style={styles.asideText}>{detail.tasks.filter((t) => t.done).length}/{detail.tasks.length}</Text> : undefined}
        />
        <TargetsEditor tasks={detail.tasks} date={date} refresh={refresh} />
      </Card>

      <Card>
        <SectionHead
          icon={<Utensils size={14} color={colors.golddeep} />}
          title="Food"
          aside={detail.nutrition.kcal > 0 ? <Text style={styles.asideText}>{detail.nutrition.kcal} kcal · {detail.nutrition.protein}g protein</Text> : undefined}
        />
        <View style={styles.mealStack}>
          {MEALS.map((m) => (
            <MealEditor key={m} meal={m} log={detail.food[m]} date={date} refresh={refresh} />
          ))}
        </View>
        {detail.nutrition.kcal > 0 && (
          <Text style={styles.nutritionSummary}>
            Day: {detail.nutrition.kcal} kcal · P {detail.nutrition.protein}g · C {detail.nutrition.carbs}g · F {detail.nutrition.fat}g
          </Text>
        )}
      </Card>

      <Card>
        <SectionHead icon={<Dumbbell size={14} color={colors.golddeep} />} title="Gym" />
        <GymEditor log={detail.gym} date={date} refresh={refresh} />
      </Card>

      <Card>
        <SectionHead
          icon={<Gamepad2 size={14} color={colors.golddeep} />}
          title="Game time"
          aside={<Text style={styles.asideText}>{fmtMin(detail.game.minutes)} / {fmtMin(detail.game.limit)}</Text>}
        />
        <GameEditor game={detail.game} date={date} refresh={refresh} />
      </Card>

      <Card>
        <SectionHead icon={<MoonStar size={14} color={colors.golddeep} />} title={`Sleep · in bed by ${day.sleepTarget}`} />
        <SleepEditor log={detail.sleep} target={day.sleepTarget} date={date} refresh={refresh} />
      </Card>

      <Card>
        <SectionHead icon={<Heart size={14} color={colors.golddeep} />} title="Quality time" />
        <PeopleEditor entries={detail.persons} defaultPerson={day.personDefault} date={date} refresh={refresh} />
      </Card>

      {detail.smoking?.track && (
        <Card>
          <SectionHead
            icon={<Cigarette size={14} color={colors.golddeep} />}
            title="Quit smoking"
            aside={
              detail.smoking.count === 0 ? (
                <Text style={styles.cleanAside}>clean</Text>
              ) : (
                <Text style={styles.asideText}>{detail.smoking.count} today</Text>
              )
            }
          />
          <SmokingEditor count={detail.smoking.count} date={date} refresh={refresh} />
        </Card>
      )}
    </>
  );
}

// ---------------------------------------------------------------------------
// Read-only history for a past day
// ---------------------------------------------------------------------------

function ReadOnlyDay({ day }: { day: DayPayload }) {
  const { detail } = day;
  const n = detail.nutrition;
  const meals = MEALS.map((m) => [m, detail.food[m]] as const).filter(([, f]) => Boolean(f));
  const g = detail.game;
  const gover = g.minutes > g.limit;
  const gslots = Math.max(4, Math.ceil(g.limit / 15));
  const gfilled = Math.ceil(Math.min(g.minutes, g.limit) / 15);

  const tiles = [
    { label: 'Applications', value: detail.apps.length },
    { label: 'Gym', value: detail.gym ? fmtMin(detail.gym.minutes) : '—' },
    { label: 'Game', value: g.minutes ? fmtMin(g.minutes) : '—' },
    { label: 'Sleep', value: detail.sleep ? detail.sleep.time : '—' },
    { label: 'Targets', value: detail.tasks.length ? `${detail.tasks.filter((t) => t.done).length}/${detail.tasks.length}` : '—' },
  ];
  if (detail.smoking?.track) tiles.push({ label: 'Cigarettes', value: String(detail.smoking.count) });

  return (
    <>
      <Card>
        <SectionHead
          icon={<CalendarDays size={14} color={colors.golddeep} />}
          title={fmtDay(day.date)}
          aside={
            <View style={styles.lockAside}>
              <Lock size={12} color={colors.faint} />
              {day.total > 0 ? (
                <PctAside pct={day.pct} done={day.done} total={day.total} />
              ) : (
                <Text style={styles.asideText}>nothing scheduled</Text>
              )}
            </View>
          }
        />
        {day.items.length > 0 && (
          <VaultRow
            style={styles.mb}
            segments={day.items.map((i) => ({ done: i.done, danger: !i.done && i.kind === 'game' && Number(i.value) > Number(i.target) }))}
          />
        )}
        <StatRow items={tiles.map((t) => ({ label: t.label, value: t.value }))} />
        {n.kcal > 0 && (
          <Text style={styles.nutritionSummary}>
            Day: {n.kcal} kcal · P {n.protein}g · C {n.carbs}g · F {n.fat}g
          </Text>
        )}
        <View style={styles.lockNoteRow}>
          <Lock size={12} color={colors.faint} />
          <Text style={styles.lockNoteText}>The past is locked — this is a read-only record.</Text>
        </View>
      </Card>

      <Card>
        <SectionHead
          icon={<CircleCheck size={14} color={colors.golddeep} />}
          title="The protocol"
          aside={day.total ? <Text style={styles.asideText}>{day.done}/{day.total}</Text> : undefined}
        />
        <View>
          {day.items.map((i, idx) => {
            const label = itemValueLabel(i);
            return (
              <View key={i.key} style={[styles.protoRow, idx === day.items.length - 1 && styles.rowLast]}>
                <View style={[styles.protoBadge, i.done && styles.protoBadgeDone]}>
                  {i.done ? <CircleCheck size={14} color={colors.goldhi} /> : <Circle size={12} color={colors.faint} />}
                </View>
                <Text style={[styles.protoLabel, i.done && styles.struck]} numberOfLines={1}>
                  {i.emoji ? `${i.emoji} ` : ''}
                  {i.name}
                </Text>
                {!!label && <Text style={styles.protoValue}>{label}</Text>}
              </View>
            );
          })}
        </View>
      </Card>

      {detail.apps.length > 0 && (
        <Card>
          <SectionHead icon={<Briefcase size={14} color={colors.golddeep} />} title="Applications" aside={<Text style={styles.asideText}>{detail.apps.length}</Text>} />
          <View style={styles.listCol}>
            {detail.apps.map((a) => (
              <View key={a._id} style={styles.appRow}>
                <View style={styles.dot} />
                <Text style={styles.appCompany} numberOfLines={1}>
                  {a.company}
                </Text>
                {!!a.role && (
                  <Text style={styles.appRole} numberOfLines={1}>
                    · {a.role}
                  </Text>
                )}
                <Text style={styles.appStatus}>{a.status}</Text>
              </View>
            ))}
          </View>
        </Card>
      )}

      {detail.tasks.length > 0 && (
        <Card>
          <SectionHead
            icon={<ListChecks size={14} color={colors.golddeep} />}
            title="Targets"
            aside={<Text style={styles.asideText}>{detail.tasks.filter((t) => t.done).length}/{detail.tasks.length}</Text>}
          />
          <View>
            {detail.tasks.map((t, idx) => (
              <View key={t._id} style={[styles.targetRow, idx === detail.tasks.length - 1 && styles.rowLast]}>
                <View style={[styles.protoBadgeSm, t.done && styles.protoBadgeDone]}>
                  {t.done ? <CircleCheck size={12} color={colors.goldhi} /> : <Circle size={10} color={colors.faint} />}
                </View>
                <View style={styles.targetBody}>
                  <Text style={[styles.targetTitle, t.done && styles.struck]} numberOfLines={1}>
                    {t.title}
                  </Text>
                  {!!t.start && !!t.end && <TimeRangeTag start={t.start} end={t.end} style={styles.taskTag} />}
                </View>
              </View>
            ))}
          </View>
        </Card>
      )}

      {meals.length > 0 && (
        <Card>
          <SectionHead icon={<Utensils size={14} color={colors.golddeep} />} title="Food" aside={n.kcal > 0 ? <Text style={styles.asideText}>{n.kcal} kcal · {n.protein}g P</Text> : undefined} />
          <View style={styles.listCol}>
            {meals.map(([m, f]) => (
              <View key={m} style={styles.mealRow}>
                <Text style={styles.mealRowLabel}>{MEAL_LABELS[m]}</Text>
                <Text style={styles.mealRowItems} numberOfLines={1}>
                  {f!.items || 'logged'}
                </Text>
                <Text style={[styles.mealRowTag, f!.clean ? styles.mealTagClean : styles.mealTagOily]}>
                  {f!.clean ? 'clean' : 'oily'}
                  {f!.oats ? ' · oats' : ''}
                </Text>
              </View>
            ))}
          </View>
        </Card>
      )}

      {detail.gym && (
        <Card>
          <SectionHead icon={<Dumbbell size={14} color={colors.golddeep} />} title="Gym" />
          <Text style={styles.gymTitle}>
            {detail.gym.type} · {fmtMin(detail.gym.minutes)}
          </Text>
          {!!detail.gym.start && !!detail.gym.end && <TimeRangeTag start={detail.gym.start} end={detail.gym.end} style={styles.mtSm} />}
        </Card>
      )}

      {(g.entries.length > 0 || g.minutes > 0) && (
        <Card>
          <SectionHead
            icon={<Gamepad2 size={14} color={colors.golddeep} />}
            title="Game time"
            aside={<Text style={styles.asideText}>{fmtMin(g.minutes)} / {fmtMin(g.limit)}</Text>}
          />
          <VaultRow segments={Array.from({ length: gslots }, (_, i) => ({ done: i < gfilled && !gover, danger: gover }))} />
          {gover && <Text style={styles.overLimitText}>{fmtMin(g.minutes - g.limit)} past the limit.</Text>}
          {g.entries.length > 0 && (
            <View style={styles.chipRow}>
              {g.entries.map((e) => (
                <Chip key={e._id}>{e.start && e.end ? `${e.start}–${e.end} · ${fmtMin(e.minutes)}` : fmtMin(e.minutes)}</Chip>
              ))}
            </View>
          )}
        </Card>
      )}

      {detail.persons.length > 0 && (
        <Card>
          <SectionHead icon={<Heart size={14} color={colors.golddeep} />} title="Quality time" />
          <View style={styles.chipRow}>
            {detail.persons.map((p) => (
              <Chip key={p._id} icon={<Heart size={12} color={colors.goldhi} />}>
                {p.person} · {fmtMin(p.minutes)}
              </Chip>
            ))}
          </View>
        </Card>
      )}

      {detail.smoking?.track && (
        <Card>
          <SectionHead icon={<Cigarette size={14} color={colors.golddeep} />} title="Quit smoking" />
          <View style={styles.smokeReadRow}>
            <Text style={[textStyles.displayNum, styles.smokeReadNum, { color: detail.smoking.count === 0 ? colors.goldhi : colors.blood }]}>
              {detail.smoking.count}
            </Text>
            <Text style={styles.smokeReadLabel}>{detail.smoking.count === 0 ? 'smoke-free' : 'cigarettes'}</Text>
          </View>
        </Card>
      )}

      {detail.calls.length > 0 && (
        <Card>
          <SectionHead icon={<Phone size={14} color={colors.golddeep} />} title="Calls" />
          <View style={styles.listCol}>
            {detail.calls.map((c) => (
              <View key={c._id} style={styles.callRow}>
                <Phone size={14} color={colors.golddeep} />
                <Text style={styles.callText} numberOfLines={1}>
                  {c.person} · {c.time}
                </Text>
                <Text style={[styles.callStatus, { color: c.status === 'done' ? colors.goldhi : colors.blood }]}>
                  {c.status === 'done' ? 'closed' : 'pending'}
                </Text>
              </View>
            ))}
          </View>
        </Card>
      )}
    </>
  );
}

// ---------------------------------------------------------------------------
// Styles
// ---------------------------------------------------------------------------

const styles = StyleSheet.create({
  screenRoot: { flex: 1, backgroundColor: colors.void },
  ringLabel: { fontSize: 11, fontWeight: '800', color: colors.cream, ...textStyles.monoData },
  errorText: { fontSize: 13, color: colors.blood, textAlign: 'center', ...textStyles.monoData },
  retryBtn: { marginTop: spacing.md },
  monthHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: spacing.md },
  monthTitleRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  monthNav: { flexDirection: 'row', gap: spacing.xs },
  navBtn: {
    width: 32,
    height: 32,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  weekRow: { flexDirection: 'row' },
  weekLabel: {
    width: `${100 / 7}%`,
    textAlign: 'center',
    fontSize: 10.5,
    fontWeight: '700',
    color: colors.faint,
    paddingBottom: spacing.xs,
  },
  grid: { flexDirection: 'row', flexWrap: 'wrap' },
  cellOuter: { width: `${100 / 7}%`, padding: 2 },
  dayCell: {
    aspectRatio: 1,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
  },
  dayCellActive: { borderColor: colors.line, backgroundColor: colors.well },
  dayCellInactive: { borderColor: 'transparent', backgroundColor: 'transparent' },
  dayCellToday: { borderColor: colors.cream },
  dayCellSelected: { borderColor: colors.gold, borderWidth: 2, backgroundColor: colors.goldSoft },
  dayNum: { fontSize: 13, fontWeight: '600', color: colors.cream, ...textStyles.monoData },
  dayNumMuted: { color: colors.faint, opacity: 0.6 },
  dayBar: { width: 20, height: 4, borderRadius: 2 },
  noDataText: { marginTop: spacing.md, fontSize: 12.5, color: colors.ash },
  legendRow: { marginTop: spacing.md, flexDirection: 'row', alignItems: 'center', gap: 6 },
  legendText: { fontSize: 10.5, color: colors.faint },
  legendDot: { width: 10, height: 10, borderRadius: 2 },
  legendCopy: { marginTop: spacing.sm, fontSize: 11.5, color: colors.faint },
  asideText: { fontSize: 12.5, fontWeight: '600', color: colors.ash, ...textStyles.monoData },
  asidePct: { fontSize: 15, color: colors.cream },
  pctAside: { flexDirection: 'row', alignItems: 'baseline', gap: spacing.xs },
  cleanAside: { fontSize: 12.5, fontWeight: '700', color: colors.goldhi },
  lockAside: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  lockNoteRow: { marginTop: spacing.md, flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  lockNoteText: { fontSize: 11.5, color: colors.faint },
  mb: { marginBottom: spacing.md },
  mtSm: { marginTop: spacing.xs },
  hint: { marginTop: spacing.sm, fontSize: 11.5, color: colors.faint },
  listCol: { gap: spacing.sm, marginBottom: spacing.md },
  appRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: colors.gold },
  appCompany: { fontSize: 12.5, fontWeight: '600', color: colors.cream, flexShrink: 1 },
  appRole: { fontSize: 12.5, color: colors.faint, flexShrink: 1 },
  appStatus: {
    marginLeft: 'auto',
    flexShrink: 0,
    paddingLeft: spacing.sm,
    fontSize: 11,
    fontWeight: '600',
    color: colors.ash,
    textTransform: 'capitalize',
  },
  mealStack: { gap: spacing.sm },
  nutritionSummary: { marginTop: spacing.md, fontSize: 11.5, color: colors.ash, ...textStyles.monoData },
  protoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    minHeight: 40,
    borderBottomWidth: 1,
    borderBottomColor: colors.line,
    paddingVertical: spacing.xs,
  },
  rowLast: { borderBottomWidth: 0 },
  protoBadge: {
    width: 26,
    height: 26,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: colors.linehi,
    alignItems: 'center',
    justifyContent: 'center',
  },
  protoBadgeSm: {
    width: 22,
    height: 22,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: colors.linehi,
    alignItems: 'center',
    justifyContent: 'center',
  },
  protoBadgeDone: { borderColor: colors.gold, backgroundColor: colors.goldSoft },
  protoLabel: { flex: 1, minWidth: 0, fontSize: 13.5, fontWeight: '500', color: colors.cream },
  protoValue: { flexShrink: 0, fontSize: 11.5, color: colors.ash, ...textStyles.monoData },
  struck: { color: colors.faint, textDecorationLine: 'line-through' },
  targetRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    minHeight: 36,
    borderBottomWidth: 1,
    borderBottomColor: colors.line,
    paddingVertical: spacing.xs,
  },
  targetBody: { flex: 1, minWidth: 0 },
  targetTitle: { fontSize: 13, color: colors.cream },
  taskTag: { marginTop: 4 },
  mealRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  mealRowLabel: { width: 68, flexShrink: 0, fontSize: 12.5, fontWeight: '600', color: colors.cream },
  mealRowItems: { flex: 1, minWidth: 0, fontSize: 12.5, color: colors.ash },
  mealRowTag: { flexShrink: 0, fontSize: 11, fontWeight: '600' },
  mealTagClean: { color: colors.goldhi },
  mealTagOily: { color: colors.blood },
  gymTitle: { fontSize: 13, fontWeight: '500', color: colors.cream, textTransform: 'capitalize' },
  overLimitText: { marginTop: spacing.sm, fontSize: 12, fontWeight: '600', color: colors.blood },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs, marginTop: spacing.sm },
  smokeReadRow: { flexDirection: 'row', alignItems: 'baseline', gap: spacing.sm },
  smokeReadNum: { fontSize: 26 },
  smokeReadLabel: { fontSize: 13, fontWeight: '600', color: colors.ash },
  callRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  callText: { flex: 1, minWidth: 0, fontSize: 13, color: colors.cream },
  callStatus: { flexShrink: 0, fontSize: 11, fontWeight: '600' },
});
