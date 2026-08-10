/**
 * Today — the dashboard. Day header (Day N, big %, streak chip, day-complete
 * stamp), the full-width protocol "vault" meter, then a single-column stack
 * of cards built on the shared editors from components/editors.tsx.
 */
import React, { useEffect, useRef, useState } from 'react';
import {
  AccessibilityInfo,
  Animated,
  Easing,
  LayoutChangeEvent,
  Linking,
  Pressable,
  ScrollView,
  StyleProp,
  StyleSheet,
  Text,
  View,
  ViewStyle,
} from 'react-native';
import { Link } from 'expo-router';
import {
  Briefcase,
  Cigarette,
  CircleCheck,
  Dumbbell,
  Flame,
  Gamepad2,
  Heart,
  ListChecks,
  MoonStar,
  Phone,
  PhoneCall,
  PhoneMissed,
  Plus,
  Utensils,
  Zap,
} from 'lucide-react-native';
import {
  ActionDrawer,
  Button,
  Card,
  DrawerAction,
  EmptyState,
  Fab,
  Input,
  NumberTicker,
  ScreenHeader,
  ScreenScroll,
  SectionHead,
  Skeleton,
  Stamp,
  StampGold,
  VaultRow,
  useSectionJump,
  useToast,
} from '../../components/ui';
import { Reveal, Ring } from '../../components/motion';
import { MomentumCard } from '../../components/momentum';
import { fmtMin } from '../../components/logging';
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
import { apiSend, useApi } from '../../lib/api';
import { colors, radii, spacing, textStyles } from '../../theme/tokens';

const MEALS: Meal[] = ['breakfast', 'lunch', 'snacks', 'dinner'];

// ---------------------------------------------------------------------------
// Payload shape (GET /api/today) — see SPEC.md
// ---------------------------------------------------------------------------

type Call = { _id: string; person: string; phone?: string; about?: string; date: string; time: string; status: string };

type TodayPayload = {
  date: string;
  realDate: string;
  hhmm: string;
  dayNo: number;
  preStart: boolean;
  startsOn: string;
  quote?: string;
  user: { name: string };
  score: { pct: number; done: number; total: number };
  streak: { current: number; best: number };
  items: ProtocolItem[];
  apps: { count: number; target: number; recent: Application[] };
  calls: { overdue: Call[]; dueLater: Call[]; upcoming: Call[] };
  tasks: Task[];
  food: Partial<Record<Meal, FoodLog>>;
  nutrition: { kcal: number; protein: number; carbs: number; fat: number };
  gym: { today: GymLog | null; streak: number; week: number };
  game: GameData;
  sleep: { target: string; today: SleepLog | null; last: { date: string; time: string; onTime: boolean } | null };
  person: { default: string; entries: PersonEntry[] };
  smoking: { track: boolean; count: number };
  settings: { bedTime: string; gameLimit: number; appsTarget: number; personName: string; tz: string };
};

// ---------------------------------------------------------------------------
// Small local helpers
// ---------------------------------------------------------------------------

function errMsg(e: unknown): string {
  return e instanceof Error ? e.message : 'Something went wrong';
}

function sanitizeTime(raw: string): string {
  let v = raw.replace(/[^0-9:]/g, '');
  if (v.length === 2 && !v.includes(':')) v = `${v}:`;
  return v.slice(0, 5);
}

function fmtDay(date: string): string {
  const d = new Date(`${date}T00:00:00`);
  if (Number.isNaN(d.getTime())) return date;
  return d.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });
}

// ---------------------------------------------------------------------------
// Screen
// ---------------------------------------------------------------------------

export default function TodayScreen() {
  const { data, error, loading, refreshing, refresh } = useApi<TodayPayload>('/api/today');
  const scrollRef = useRef<ScrollView>(null);
  const scrollY = useRef(new Animated.Value(0)).current;
  const [drawerOpen, setDrawerOpen] = useState(false);
  const sections = useSectionJump(scrollRef);

  const actions: DrawerAction[] = data
    ? [
        { key: 'momentum', label: 'What today is worth', hint: `${data.score.pct}% · ${data.score.total - data.score.done} open`, icon: <Zap size={17} color={colors.golddeep} /> },
        { key: 'protocol', label: 'The protocol', hint: `${data.score.done}/${data.score.total} closed`, icon: <CircleCheck size={17} color={colors.golddeep} /> },
        { key: 'targets', label: 'Targets today', hint: `${data.tasks.filter((t) => t.done).length}/${data.tasks.length} done`, icon: <ListChecks size={17} color={colors.golddeep} /> },
        { key: 'apps', label: 'Log an application', hint: `${data.apps.count}/${data.apps.target} today`, icon: <Briefcase size={17} color={colors.golddeep} /> },
        { key: 'calls', label: 'Schedule a call', hint: data.calls.overdue.length ? `${data.calls.overdue.length} overdue` : 'call-backs', icon: <Phone size={17} color={colors.golddeep} /> },
        { key: 'person', label: 'Log quality time', hint: data.person.default || 'who matters today', icon: <Heart size={17} color={colors.golddeep} /> },
        { key: 'food', label: 'Log a meal', hint: `${MEALS.filter((m) => data.food[m]).length}/4 logged`, icon: <Utensils size={17} color={colors.golddeep} /> },
        { key: 'gym', label: 'Log a gym session', hint: `${data.gym.week}/7 this week`, icon: <Dumbbell size={17} color={colors.golddeep} /> },
        { key: 'game', label: 'Log game time', hint: `${fmtMin(data.game.minutes)} / ${fmtMin(data.game.limit)}`, icon: <Gamepad2 size={17} color={colors.golddeep} /> },
        { key: 'sleep', label: 'Log bedtime', hint: `in bed by ${data.sleep.target}`, icon: <MoonStar size={17} color={colors.golddeep} /> },
        ...(data.smoking?.track
          ? [{ key: 'smoking', label: 'Quit smoking', hint: data.smoking.count === 0 ? 'clean today' : `${data.smoking.count} today`, icon: <Cigarette size={17} color={colors.golddeep} /> }]
          : []),
      ].map((a) => ({ ...a, onPress: () => sections.jumpTo(a.key) }))
    : [];

  return (
    <View style={styles.screenRoot}>
      <ScreenHeader
        title="Today"
        eyebrow={data ? `${data.preStart ? 'Day 0' : `Day ${data.dayNo}`} · ${fmtDay(data.date)}` : 'The protocol'}
        scrollY={scrollY}
        right={
          data ? (
            <Ring pct={data.score.pct} size={38} color={data.score.pct === 100 ? colors.goldhi : colors.gold}>
              <Text style={styles.ringLabel}>{data.score.pct}</Text>
            </Ring>
          ) : undefined
        }
      />
      <ScreenScroll
        refreshing={refreshing}
        onRefresh={refresh}
        scrollRef={scrollRef}
        hasFab={!!data}
        scrollY={scrollY}
        edges={[]}
      >
        {loading ? (
          <LoadingSkeleton />
        ) : error ? (
          <Card>
            <Text style={styles.errorText}>{error}</Text>
            <Button variant="line" onPress={refresh} style={styles.retryBtn}>
              Try again
            </Button>
          </Card>
        ) : data ? (
          <TodayBody data={data} refresh={refresh} register={sections.register} />
        ) : (
          <Card>
            <EmptyState title="No data" />
          </Card>
        )}
      </ScreenScroll>

      {!!data && (
        <>
          <Fab active={drawerOpen} onPress={() => setDrawerOpen(true)} accessibilityLabel="Quick log" />
          <ActionDrawer
            visible={drawerOpen}
            onClose={() => setDrawerOpen(false)}
            title="Quick log"
            actions={actions}
          />
        </>
      )}
    </View>
  );
}

function LoadingSkeleton() {
  return (
    <>
      <Card>
        <Skeleton width="40%" height={34} />
        <Skeleton width="70%" height={14} style={{ marginTop: spacing.sm }} />
        <Skeleton height={10} radius={5} style={{ marginTop: spacing.lg }} />
      </Card>
      {[0, 1, 2, 3].map((i) => (
        <Card key={i}>
          <Skeleton width="50%" height={16} />
          <Skeleton height={40} style={{ marginTop: spacing.md }} />
          <Skeleton height={40} style={{ marginTop: spacing.sm }} />
        </Card>
      ))}
    </>
  );
}

// ---------------------------------------------------------------------------
// Body
// ---------------------------------------------------------------------------

function TodayBody({
  data,
  refresh,
  register,
}: {
  data: TodayPayload;
  refresh: () => void | Promise<void>;
  register: (key: string) => (e: LayoutChangeEvent) => void;
}) {
  const loggedMeals = MEALS.filter((m) => data.food[m]).length;
  const personTotal = data.person.entries.reduce((s, p) => s + p.minutes, 0);

  return (
    <>
      <Reveal index={0}>
        <DayHeader data={data} />
      </Reveal>

      <Section id="momentum" i={1} register={register}>
        <MomentumCard items={data.items} score={data.score} streak={data.streak} preStart={data.preStart} />
      </Section>

      <Section id="protocol" i={2} register={register}>
        <Card>
          <SectionHead
            icon={<CircleCheck size={14} color={colors.golddeep} />}
            title="The protocol"
            aside={
              <Text style={styles.asideText}>
                {data.score.done}/{data.score.total}
              </Text>
            }
          />
          <ChecklistEditor items={data.items} refresh={refresh} />
        </Card>
      </Section>

      <Section id="targets" i={2} register={register}>
        <Card>
          <SectionHead
            icon={<ListChecks size={14} color={colors.golddeep} />}
            title="Targets today"
            aside={
              data.tasks.length ? (
                <Text style={styles.asideText}>
                  {data.tasks.filter((t) => t.done).length}/{data.tasks.length}
                </Text>
              ) : undefined
            }
          />
          <TargetsEditor tasks={data.tasks} refresh={refresh} />
        </Card>
      </Section>

      <Section id="apps" i={3} register={register}>
        <Card>
          <SectionHead
            icon={<Briefcase size={14} color={colors.golddeep} />}
            title="Applications"
            aside={
              <Link href="/pipeline" asChild>
                <Pressable hitSlop={8}>
                  <Text style={styles.linkText}>pipeline →</Text>
                </Pressable>
              </Link>
            }
          />
          <AppsQuickAdd count={data.apps.count} target={data.apps.target} recent={data.apps.recent} refresh={refresh} />
        </Card>
      </Section>

      <Section id="calls" i={4} register={register}>
        <CallsCard data={data} refresh={refresh} />
      </Section>

      <Section id="person" i={5} register={register}>
        <Card>
          <SectionHead
            icon={<Heart size={14} color={colors.golddeep} />}
            title="Quality time"
            aside={personTotal > 0 ? <Text style={styles.asideText}>{fmtMin(personTotal)} today</Text> : undefined}
          />
          <PeopleEditor entries={data.person.entries} defaultPerson={data.person.default} refresh={refresh} />
        </Card>
      </Section>

      <Section id="food" i={6} register={register}>
        <Card>
          <SectionHead
            icon={<Utensils size={14} color={colors.golddeep} />}
            title="Food log"
            aside={
              <Text style={styles.asideText}>
                {data.nutrition.kcal > 0 ? `${data.nutrition.kcal} kcal · ${data.nutrition.protein}g P` : `${loggedMeals}/4 meals`}
              </Text>
            }
          />
          <View style={styles.mealStack}>
            {MEALS.map((m) => (
              <MealEditor key={m} meal={m} log={data.food[m]} refresh={refresh} />
            ))}
          </View>
          {data.nutrition.kcal > 0 && (
            <Text style={styles.nutritionSummary}>
              Today: {data.nutrition.kcal} kcal · P {data.nutrition.protein}g · C {data.nutrition.carbs}g · F {data.nutrition.fat}g
            </Text>
          )}
        </Card>
      </Section>

      <Section id="gym" i={7} register={register}>
        <Card>
          <SectionHead
            icon={<Dumbbell size={14} color={colors.golddeep} />}
            title="Gym"
            aside={
              <Text style={styles.asideText}>
                {data.gym.streak}d · {data.gym.week}/7
              </Text>
            }
          />
          <GymEditor log={data.gym.today} refresh={refresh} />
        </Card>
      </Section>

      <Section id="game" i={8} register={register}>
        <Card>
          <SectionHead
            icon={<Gamepad2 size={14} color={colors.golddeep} />}
            title="Game time"
            aside={
              data.game.minutes > data.game.limit ? (
                <Stamp>Over limit</Stamp>
              ) : (
                <Text style={styles.asideText}>
                  {fmtMin(data.game.minutes)} / {fmtMin(data.game.limit)}
                </Text>
              )
            }
          />
          <GameEditor game={data.game} refresh={refresh} />
        </Card>
      </Section>

      <Section id="sleep" i={9} register={register}>
        <Card>
          <SectionHead
            icon={<MoonStar size={14} color={colors.golddeep} />}
            title={`Sleep · by ${data.sleep.target}`}
            aside={data.sleep.last ? <Text style={styles.asideText}>last {data.sleep.last.time}</Text> : undefined}
          />
          <SleepEditor log={data.sleep.today} target={data.sleep.target} refresh={refresh} />
          <Text style={styles.sleepFootnote}>Logging after midnight still counts for tonight — the day flips at 05:00.</Text>
        </Card>
      </Section>

      {data.smoking?.track && (
        <Section id="smoking" i={10} register={register}>
          <Card>
            <SectionHead
              icon={<Cigarette size={14} color={colors.golddeep} />}
              title="Quit smoking"
              aside={
                data.smoking.count === 0 ? (
                  <Text style={styles.cleanAside}>clean</Text>
                ) : (
                  <Text style={styles.asideText}>{data.smoking.count} today</Text>
                )
              }
            />
            <SmokingEditor count={data.smoking.count} refresh={refresh} />
          </Card>
        </Section>
      )}
    </>
  );
}

/**
 * One card slot: registers its scroll offset for the FAB drawer and plays the
 * staggered entrance.
 *
 * Order matters — the registering View must stay the direct child of the scroll
 * content, because `onLayout.y` is measured against the immediate parent. Reveal
 * lives *inside* it and only ever applies a transform, which never shifts layout.
 */
function Section({
  id,
  i,
  register,
  children,
}: {
  id: string;
  i: number;
  register: (key: string) => (e: LayoutChangeEvent) => void;
  children: React.ReactNode;
}) {
  return (
    <View onLayout={register(id)}>
      <Reveal index={i}>{children}</Reveal>
    </View>
  );
}

// ---------------------------------------------------------------------------
// Day header
// ---------------------------------------------------------------------------

function DayHeader({ data }: { data: TodayPayload }) {
  const { score, items, streak, dayNo } = data;
  const conquered = score.total > 0 && score.pct === 100 && !data.preStart;

  return (
    <Card style={styles.headerCard}>
      <View style={styles.headerTop}>
        <View style={styles.headerLeft}>
          <View style={styles.headerTitleRow}>
            <Text style={[textStyles.displayNum, styles.headerDay]}>{data.preStart ? 'Day 0' : `Day ${dayNo}`}</Text>
            {streak.current > 0 && (
              <View style={styles.streakChip}>
                <Flame size={13} color={colors.goldhi} />
                <Text style={styles.streakChipText}>
                  {streak.current} day{streak.current > 1 ? 's' : ''}
                </Text>
              </View>
            )}
            {conquered && <StampGold>Day complete</StampGold>}
          </View>
          <Text style={styles.headerSub}>
            {fmtDay(data.date)} · {score.done} of {score.total} closed · best streak {streak.best}
          </Text>
        </View>
        <NumberTicker
          value={score.pct}
          formatValue={(v) => `${v}%`}
          style={[styles.headerPct, conquered && { color: colors.goldhi }]}
        />
      </View>

      <VaultRow
        style={styles.headerVault}
        height={10}
        segments={items.map((i) => ({
          done: i.done,
          danger:
            !i.done &&
            ((i.kind === 'calls' && data.calls.overdue.length > 0) || (i.kind === 'game' && Number(i.value) > Number(i.target))),
        }))}
      />

      {data.preStart && (
        <Text style={styles.warmupNote}>
          The protocol begins {fmtDay(data.startsOn)} — today is a warm-up, nothing counts yet.
        </Text>
      )}
    </Card>
  );
}

// ---------------------------------------------------------------------------
// Call-backs card (page-specific — not part of the shared editor kit)
// ---------------------------------------------------------------------------

function CallsCard({ data, refresh }: { data: TodayPayload; refresh: () => void | Promise<void> }) {
  const { show } = useToast();
  const [adding, setAdding] = useState(false);
  const [person, setPerson] = useState('');
  const [time, setTime] = useState('18:00');
  const [about, setAbout] = useState('');
  const [busy, setBusy] = useState(false);
  const { overdue, dueLater, upcoming } = data.calls;
  const count = overdue.length + dueLater.length + upcoming.length;

  async function add() {
    if (!person.trim()) return;
    setBusy(true);
    try {
      await apiSend('/api/calls', 'POST', { person: person.trim(), time, about: about.trim() || undefined });
      show(`Call to ${person.trim()} scheduled ${time}`, 'success');
      setPerson('');
      setAbout('');
      setAdding(false);
      await refresh();
    } catch (e) {
      show(errMsg(e), 'error');
    } finally {
      setBusy(false);
    }
  }

  async function done(c: Call) {
    try {
      await apiSend(`/api/calls/${c._id}`, 'PATCH', { done: true });
      show(`Call to ${c.person} — closed`, 'success');
      await refresh();
    } catch (e) {
      show(errMsg(e), 'error');
    }
  }

  return (
    <Card>
      <SectionHead
        icon={<Phone size={14} color={colors.golddeep} />}
        title="Call-backs"
        aside={
          overdue.length > 0 ? (
            <Text style={styles.overdueAside}>{overdue.length} overdue</Text>
          ) : count ? (
            <Text style={styles.asideText}>{count} lined up</Text>
          ) : undefined
        }
      />
      {count === 0 ? (
        <EmptyState
          icon={<Phone size={22} color={colors.golddeep} />}
          title="No calls owed"
          subtitle="Miss one and the mails won't let you forget."
        />
      ) : (
        <View style={styles.callList}>
          {overdue.map((c) => (
            <CallRow key={c._id} c={c} tone="overdue" onDone={() => done(c)} />
          ))}
          {dueLater.map((c) => (
            <CallRow key={c._id} c={c} tone="today" onDone={() => done(c)} />
          ))}
          {upcoming.map((c) => (
            <CallRow key={c._id} c={c} tone="upcoming" onDone={() => done(c)} />
          ))}
        </View>
      )}
      {adding ? (
        <View style={styles.callAddForm}>
          <View style={styles.addRow}>
            <Input placeholder="Who to call" value={person} onChangeText={setPerson} containerStyle={styles.addField} />
            <Input
              value={time}
              onChangeText={(v) => setTime(sanitizeTime(v))}
              placeholder="HH:MM"
              keyboardType="number-pad"
              maxLength={5}
              containerStyle={styles.callTimeInput}
            />
          </View>
          <View style={styles.addRow}>
            <Input placeholder="About (HR follow-up, referral…)" value={about} onChangeText={setAbout} containerStyle={styles.addField} />
            <Button variant="gold" onPress={add} disabled={busy || !person.trim()} style={styles.callAddBtn}>
              Add
            </Button>
          </View>
        </View>
      ) : (
        <Button variant="line" onPress={() => setAdding(true)} icon={<Plus size={16} color={colors.cream} />} style={styles.fullBtn}>
          Schedule a call
        </Button>
      )}
    </Card>
  );
}

function CallRow({ c, tone, onDone }: { c: Call; tone: 'overdue' | 'today' | 'upcoming'; onDone: () => void }) {
  const content = (
    <View style={[styles.callRow, tone === 'overdue' ? styles.callRowOverdue : styles.callRowNormal]}>
      {tone === 'overdue' ? <PhoneMissed size={16} color={colors.blood} /> : <PhoneCall size={16} color={colors.goldhi} />}
      <View style={styles.callBody}>
        <Text style={styles.callPerson} numberOfLines={1}>
          {c.person}
        </Text>
        <Text style={styles.callMeta} numberOfLines={1}>
          {tone === 'upcoming' ? `${fmtDay(c.date)} · ` : ''}
          {c.time}
          {c.about ? ` · ${c.about}` : ''}
        </Text>
      </View>
      {!!c.phone && (
        <Pressable
          accessibilityRole="button"
          onPress={() => Linking.openURL(`tel:${c.phone}`)}
          style={[styles.callBtn, tone === 'overdue' && styles.callBtnRed]}
        >
          <Text style={[styles.callBtnText, tone === 'overdue' && styles.callBtnTextRed]}>Call</Text>
        </Pressable>
      )}
      <Pressable accessibilityRole="button" onPress={onDone} style={styles.callBtn}>
        <Text style={styles.callBtnText}>Done</Text>
      </Pressable>
    </View>
  );
  return tone === 'overdue' ? <OverduePulse>{content}</OverduePulse> : content;
}

/** Gentle looping opacity pulse for overdue call rows — respects Reduce Motion. */
function OverduePulse({ children, style }: { children: React.ReactNode; style?: StyleProp<ViewStyle> }) {
  const [reduceMotion, setReduceMotion] = useState(false);
  const pulse = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    let mounted = true;
    AccessibilityInfo.isReduceMotionEnabled?.()
      .then((v) => mounted && setReduceMotion(!!v))
      .catch(() => {});
    return () => {
      mounted = false;
    };
  }, []);

  useEffect(() => {
    if (reduceMotion) return;
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 0.55, duration: 900, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
        Animated.timing(pulse, { toValue: 1, duration: 900, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [reduceMotion, pulse]);

  return <Animated.View style={[style, { opacity: reduceMotion ? 1 : pulse }]}>{children}</Animated.View>;
}

// ---------------------------------------------------------------------------
// Styles
// ---------------------------------------------------------------------------

const styles = StyleSheet.create({
  screenRoot: { flex: 1, backgroundColor: colors.void },
  ringLabel: { fontSize: 11, fontWeight: '800', color: colors.cream, ...textStyles.monoData },
  errorText: { fontSize: 13, color: colors.blood, textAlign: 'center', ...textStyles.monoData },
  retryBtn: { marginTop: spacing.md },
  headerCard: { paddingVertical: spacing.xl },
  headerTop: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: spacing.md },
  headerLeft: { flex: 1, minWidth: 0 },
  headerTitleRow: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: spacing.sm },
  headerDay: { fontSize: 32, color: colors.cream },
  headerSub: { marginTop: spacing.sm, fontSize: 13, color: colors.ash },
  headerPct: { fontSize: 40, color: colors.cream },
  streakChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: colors.gold,
    backgroundColor: colors.goldSoft,
    paddingHorizontal: spacing.sm,
    paddingVertical: 3,
  },
  streakChipText: { fontSize: 12, fontWeight: '700', color: colors.goldhi },
  headerVault: { marginTop: spacing.lg },
  warmupNote: { marginTop: spacing.md, fontSize: 13, fontWeight: '600', color: colors.goldhi },
  asideText: { fontSize: 12.5, fontWeight: '600', color: colors.ash, ...textStyles.monoData },
  cleanAside: { fontSize: 12.5, fontWeight: '700', color: colors.goldhi },
  overdueAside: { fontSize: 12.5, fontWeight: '700', color: colors.blood },
  linkText: { fontSize: 12.5, fontWeight: '700', color: colors.goldhi },
  mealStack: { gap: spacing.sm },
  nutritionSummary: { marginTop: spacing.md, fontSize: 11.5, color: colors.ash, ...textStyles.monoData },
  sleepFootnote: { marginTop: spacing.md, fontSize: 11.5, lineHeight: 16, color: colors.faint },
  callList: { gap: spacing.sm },
  callRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm + 2,
  },
  callRowOverdue: { borderColor: 'rgba(179,54,42,0.5)', backgroundColor: 'rgba(179,54,42,0.1)' },
  callRowNormal: { borderColor: colors.line, backgroundColor: colors.well },
  callBody: { flex: 1, minWidth: 0 },
  callPerson: { fontSize: 13.5, fontWeight: '700', color: colors.cream },
  callMeta: { fontSize: 11.5, color: colors.ash, ...textStyles.monoData },
  callBtn: {
    flexShrink: 0,
    minHeight: 32,
    borderRadius: radii.button,
    borderWidth: 1,
    borderColor: colors.linehi,
    backgroundColor: colors.panel,
    paddingHorizontal: spacing.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  callBtnRed: { borderColor: colors.blooddim, backgroundColor: colors.blooddim },
  callBtnText: { fontSize: 11.5, fontWeight: '700', color: colors.cream },
  callBtnTextRed: { color: '#fbf9f5' },
  callAddForm: { marginTop: spacing.md, gap: spacing.sm },
  addRow: { flexDirection: 'row', gap: spacing.sm },
  addField: { flex: 1 },
  callTimeInput: { width: 92 },
  callAddBtn: { flexShrink: 0 },
  fullBtn: { marginTop: spacing.md, width: '100%' },
});
