/**
 * NARCO PROTOCOL — shared logging editors.
 *
 * Self-contained editor components used by both the Today screen (date
 * omitted → writes today) and the Calendar screen's editable-today stack
 * (date passed through explicitly). Each editor owns its own local form
 * state and calls `refresh()` after a successful write; callers are
 * responsible for wrapping each editor in a `Card`/`SectionHead`.
 *
 * Behavior mirrors the web app's components/editors.jsx 1:1, rebuilt on
 * top of components/ui.tsx + components/logging.tsx.
 */
import React, { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import {
  Briefcase,
  ChevronDown,
  CircleCheck,
  Circle,
  Cigarette,
  CigaretteOff,
  Clock,
  Dumbbell,
  Gamepad2,
  HandHeart,
  Heart,
  ListChecks,
  Minus,
  MoonStar,
  Pencil,
  Plus,
  Utensils,
  Wheat,
  X,
} from 'lucide-react-native';
import { colors, radii, spacing, textStyles } from '../theme/tokens';
import { apiSend } from '../lib/api';
import {
  Button,
  Chip,
  EmptyState,
  Input,
  Stamp,
  StampGold,
  Stepper,
  TickBox,
  TwoTap,
  VaultRow,
  useToast,
} from './ui';
import { TimeRange, TimeRangeTag, TimeRangeValue, fmtMin, rangeMin } from './logging';

// ---------------------------------------------------------------------------
// Shared types (mirror SPEC.md's /api/today + /api/day payload shapes)
// ---------------------------------------------------------------------------

export type ProtocolItemKind =
  | 'apps'
  | 'check'
  | 'gym'
  | 'oats'
  | 'clean'
  | 'game'
  | 'sleep'
  | 'person'
  | 'tasks'
  | 'calls';

export type ProtocolItem = {
  key: string;
  kind: ProtocolItemKind;
  name: string;
  emoji?: string;
  done: boolean;
  value?: number | string;
  target?: number | string;
  habitId?: string;
  detail?: string;
  logged?: boolean;
};

export type Task = { _id: string; title: string; done: boolean; start?: string; end?: string };

export type Application = { _id: string; company: string; role?: string; status: string };

export type Meal = 'breakfast' | 'lunch' | 'snacks' | 'dinner';

export type FoodLog = {
  _id?: string;
  items?: string;
  clean: boolean;
  oats?: boolean;
  kcal?: number;
  protein?: number;
  carbs?: number;
  fat?: number;
};

export type GymType = 'push' | 'pull' | 'legs' | 'cardio' | 'full' | 'sport' | 'rest';

export type GymLog = {
  _id?: string;
  type: GymType;
  minutes: number;
  start?: string;
  end?: string;
  note?: string;
};

export type GameEntry = { _id: string; minutes: number; start?: string; end?: string; game?: string };
export type GameData = { minutes: number; limit: number; entries: GameEntry[] };

export type SleepLog = { time: string; onTime: boolean };

export type PersonEntry = { _id: string; person: string; minutes: number };

// ---------------------------------------------------------------------------
// Small shared helpers
// ---------------------------------------------------------------------------

function withDate<T extends object>(body: T, date?: string): T & { date?: string } {
  return date ? { ...body, date } : body;
}

function qsDate(date?: string): string {
  return date ? `&date=${date}` : '';
}

function errMsg(e: unknown): string {
  return e instanceof Error ? e.message : 'Something went wrong';
}

const HHMM_RE = /^([01]\d|2[0-3]):([0-5]\d)$/;

function sanitizeTimeInput(raw: string): string {
  let v = raw.replace(/[^0-9:]/g, '');
  if (v.length === 2 && !v.includes(':')) v = `${v}:`;
  return v.slice(0, 5);
}

function sanitizeDigits(raw: string): string {
  return raw.replace(/\D/g, '');
}

/** Chip that requires a second tap within `resetMs` to fire — used for compact removable-entry chips. */
function RemovableChip({
  children,
  icon,
  onConfirm,
  confirmLabel = 'Remove?',
}: {
  children: React.ReactNode;
  icon?: React.ReactNode;
  onConfirm: () => void;
  confirmLabel?: string;
}) {
  const [armed, setArmed] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    []
  );

  const handlePress = () => {
    if (armed) {
      if (timer.current) clearTimeout(timer.current);
      setArmed(false);
      onConfirm();
      return;
    }
    setArmed(true);
    timer.current = setTimeout(() => setArmed(false), 2500);
  };

  return (
    <Chip active={armed} icon={armed ? <X size={12} color={colors.blood} /> : icon} onPress={handlePress}>
      {armed ? confirmLabel : children}
    </Chip>
  );
}

// ---------------------------------------------------------------------------
// ChecklistEditor — the protocol list
// ---------------------------------------------------------------------------

const KIND_ICON: Partial<Record<ProtocolItemKind, React.ComponentType<{ size?: number; color?: string }>>> = {
  apps: Briefcase,
  gym: Dumbbell,
  oats: Wheat,
  clean: Utensils,
  game: Gamepad2,
  sleep: MoonStar,
  person: Heart,
  calls: ListChecks,
  tasks: ListChecks,
  check: HandHeart,
};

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
    case 'gym':
      return item.done ? String(item.detail ?? '') : '';
    case 'tasks':
      return item.target ? `${item.value ?? 0}/${item.target}` : '';
    case 'person':
      return Number(item.value) > 0 ? fmtMin(Number(item.value)) : '';
    default:
      return '';
  }
}

export type ChecklistEditorProps = {
  items: ProtocolItem[];
  refresh: () => void | Promise<void>;
  date?: string;
};

/** The protocol checklist — check-kind items toggle; computed items are read-only value/target rows. */
export function ChecklistEditor({ items, refresh, date }: ChecklistEditorProps) {
  const { show } = useToast();
  const [busyId, setBusyId] = useState<string | null>(null);

  async function toggle(item: ProtocolItem) {
    if (!item.habitId) return;
    setBusyId(item.habitId);
    try {
      const r = await apiSend<{ done?: boolean }>(`/api/habits/${item.habitId}/log`, 'POST', withDate({ toggle: true }, date));
      if (r?.done) show(`${item.name} — closed`, 'success');
      await refresh();
    } catch (e) {
      show(errMsg(e), 'error');
    } finally {
      setBusyId(null);
    }
  }

  return (
    <View>
      {items.map((item, i) => {
        const Icon = KIND_ICON[item.kind] ?? CircleCheck;
        const interactive = item.kind === 'check';
        const label = itemValueLabel(item);
        return (
          <View key={item.key} style={[styles.row, i === items.length - 1 && styles.rowLast]}>
            {interactive ? (
              <TickBox checked={item.done} disabled={busyId === item.habitId} onPress={() => toggle(item)} />
            ) : (
              <View style={[styles.staticBadge, item.done && styles.staticBadgeDone]}>
                {item.done ? <CircleCheck size={16} color={colors.goldhi} /> : <Circle size={14} color={colors.faint} />}
              </View>
            )}
            <Icon size={16} color={item.done ? colors.golddeep : colors.ash} />
            <Text style={[styles.rowLabel, item.done && styles.struck]} numberOfLines={1}>
              {item.name}
            </Text>
            {!!label && <Text style={styles.rowValue}>{label}</Text>}
          </View>
        );
      })}
    </View>
  );
}

// ---------------------------------------------------------------------------
// TargetsEditor
// ---------------------------------------------------------------------------

export type TargetsEditorProps = {
  tasks: Task[];
  refresh: () => void | Promise<void>;
  date?: string;
};

/** Targets list (tick / delete / time tag) + add form with an optional locked-once-saved time range. */
export function TargetsEditor({ tasks, refresh, date }: TargetsEditorProps) {
  const { show } = useToast();
  const [title, setTitle] = useState('');
  const [range, setRange] = useState<TimeRangeValue>({ start: '', end: '' });
  const [showTime, setShowTime] = useState(false);
  const [busy, setBusy] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const usingRange = Boolean(range.start && range.end);

  async function toggleDone(t: Task) {
    setBusyId(t._id);
    try {
      await apiSend(`/api/tasks/${t._id}`, 'PATCH', { done: !t.done });
      await refresh();
    } catch (e) {
      show(errMsg(e), 'error');
    } finally {
      setBusyId(null);
    }
  }

  async function remove(t: Task) {
    try {
      await apiSend(`/api/tasks/${t._id}`, 'DELETE');
      await refresh();
    } catch (e) {
      show(errMsg(e), 'error');
    }
  }

  async function add() {
    if (!title.trim()) return;
    setBusy(true);
    try {
      const body: { title: string; start?: string; end?: string } = { title: title.trim() };
      if (usingRange) {
        body.start = range.start;
        body.end = range.end;
      }
      await apiSend('/api/tasks', 'POST', withDate(body, date));
      setTitle('');
      setRange({ start: '', end: '' });
      setShowTime(false);
      await refresh();
    } catch (e) {
      show(errMsg(e), 'error');
    } finally {
      setBusy(false);
    }
  }

  return (
    <View>
      {tasks.length === 0 ? (
        <EmptyState icon={<ListChecks size={24} color={colors.golddeep} />} title="No targets set" subtitle="Add one below." />
      ) : (
        <View>
          {tasks.map((t, i) => (
            <View key={t._id} style={[styles.row, i === tasks.length - 1 && styles.rowLast]}>
              <TickBox checked={t.done} disabled={busyId === t._id} onPress={() => toggleDone(t)} />
              <View style={styles.taskBody}>
                <Text style={[styles.rowLabel, t.done && styles.struck]} numberOfLines={1}>
                  {t.title}
                </Text>
                {!!t.start && !!t.end && <TimeRangeTag start={t.start} end={t.end} style={styles.taskTag} />}
              </View>
              <TwoTap label="Delete" confirmLabel="Confirm?" onConfirm={() => remove(t)} style={styles.rowDelete} />
            </View>
          ))}
        </View>
      )}

      <View style={styles.addRow}>
        <Input
          placeholder="Add a target"
          value={title}
          onChangeText={setTitle}
          containerStyle={styles.addField}
          returnKeyType="done"
          onSubmitEditing={add}
        />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Add a time window"
          onPress={() => setShowTime((v) => !v)}
          style={[styles.iconBtn, (showTime || usingRange) && styles.iconBtnActive]}
        >
          <Clock size={18} color={showTime || usingRange ? colors.goldhi : colors.ash} />
        </Pressable>
        <Button variant="line" onPress={add} disabled={busy || !title.trim()} style={styles.addBtn}>
          <Plus size={18} color={colors.cream} />
        </Button>
      </View>
      {(showTime || usingRange) && (
        <View style={styles.rangeBlock}>
          <TimeRange value={range} onChange={setRange} />
          <Text style={styles.hint}>worked from → to (optional, locked once saved)</Text>
        </View>
      )}
    </View>
  );
}

// ---------------------------------------------------------------------------
// AppsQuickAdd
// ---------------------------------------------------------------------------

export type AppsQuickAddProps = {
  count: number;
  target: number;
  recent?: Application[];
  refresh: () => void | Promise<void>;
  date?: string;
  showMeter?: boolean;
};

/** Company/role quick-add form + count-vs-target VaultRow meter + recent list. */
export function AppsQuickAdd({ count, target, recent = [], refresh, date, showMeter = true }: AppsQuickAddProps) {
  const { show } = useToast();
  const [company, setCompany] = useState('');
  const [role, setRole] = useState('');
  const [busy, setBusy] = useState(false);

  async function add() {
    if (!company.trim()) return;
    setBusy(true);
    try {
      await apiSend('/api/applications', 'POST', withDate({ company: company.trim(), role: role.trim() || undefined }, date));
      show(`${company.trim()} logged`, 'success');
      setCompany('');
      setRole('');
      await refresh();
    } catch (e) {
      show(errMsg(e), 'error');
    } finally {
      setBusy(false);
    }
  }

  return (
    <View>
      {showMeter && (
        <View>
          <View style={styles.metricRow}>
            <View style={styles.metricNumRow}>
              <Text style={[textStyles.displayNum, styles.metricNum]}>{count}</Text>
              <Text style={styles.metricTarget}>/{target}</Text>
            </View>
            {count >= target && <StampGold>Quota met</StampGold>}
          </View>
          <VaultRow
            style={styles.meter}
            segments={Array.from({ length: Math.max(target, 1) }, (_, i) => ({ done: i < count }))}
          />
        </View>
      )}
      <View style={styles.addRow}>
        <Input placeholder="Company" value={company} onChangeText={setCompany} containerStyle={styles.addField} />
        <Input placeholder="Role" value={role} onChangeText={setRole} containerStyle={styles.addField} />
      </View>
      <Button
        variant="gold"
        onPress={add}
        disabled={busy || !company.trim()}
        icon={<Plus size={16} color={colors.inkbtnText} />}
        style={styles.fullBtn}
      >
        Log application
      </Button>
      {recent.length > 0 && (
        <View style={styles.recentList}>
          {recent.slice(0, 3).map((a) => (
            <View key={a._id} style={styles.recentRow}>
              <View style={styles.recentDot} />
              <Text style={styles.recentCompany} numberOfLines={1}>
                {a.company}
              </Text>
              {!!a.role && (
                <Text style={styles.recentRole} numberOfLines={1}>
                  · {a.role}
                </Text>
              )}
              <Text style={styles.recentStatus}>{a.status}</Text>
            </View>
          ))}
        </View>
      )}
    </View>
  );
}

// ---------------------------------------------------------------------------
// MealEditor
// ---------------------------------------------------------------------------

const MEAL_LABELS: Record<Meal, string> = {
  breakfast: 'Breakfast',
  lunch: 'Lunch',
  snacks: 'Snacks',
  dinner: 'Dinner',
};

export type MealEditorProps = {
  meal: Meal;
  log?: FoodLog;
  refresh: () => void | Promise<void>;
  date?: string;
};

/** Collapsible meal row: items text, clean/oily, oats (breakfast), kcal/P/C/F, save/clear. */
export function MealEditor({ meal, log, refresh, date }: MealEditorProps) {
  const { show } = useToast();
  const logged = Boolean(log);
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState(log?.items ?? '');
  const [clean, setClean] = useState(log ? log.clean : true);
  const [oats, setOats] = useState(log?.oats ?? false);
  const [kcal, setKcal] = useState(log?.kcal ? String(log.kcal) : '');
  const [protein, setProtein] = useState(log?.protein ? String(log.protein) : '');
  const [carbs, setCarbs] = useState(log?.carbs ? String(log.carbs) : '');
  const [fat, setFat] = useState(log?.fat ? String(log.fat) : '');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setItems(log?.items ?? '');
    setClean(log ? log.clean : true);
    setOats(log?.oats ?? false);
    setKcal(log?.kcal ? String(log.kcal) : '');
    setProtein(log?.protein ? String(log.protein) : '');
    setCarbs(log?.carbs ? String(log.carbs) : '');
    setFat(log?.fat ? String(log.fat) : '');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [log?._id, log?.items, log?.clean, log?.oats, log?.kcal, log?.protein, log?.carbs, log?.fat, date]);

  async function save() {
    setBusy(true);
    try {
      await apiSend(
        '/api/food',
        'POST',
        withDate(
          {
            meal,
            items,
            clean,
            oats,
            kcal: Number(kcal) || 0,
            protein: Number(protein) || 0,
            carbs: Number(carbs) || 0,
            fat: Number(fat) || 0,
          },
          date
        )
      );
      show(`${MEAL_LABELS[meal]} logged`, 'success');
      await refresh();
    } catch (e) {
      show(errMsg(e), 'error');
    } finally {
      setBusy(false);
    }
  }

  async function clear() {
    setBusy(true);
    try {
      await apiSend(`/api/food?meal=${meal}${qsDate(date)}`, 'DELETE');
      show(`${MEAL_LABELS[meal]} cleared`, 'success');
      setOpen(false);
      await refresh();
    } catch (e) {
      show(errMsg(e), 'error');
    } finally {
      setBusy(false);
    }
  }

  return (
    <View style={[styles.mealBox, logged && styles.mealBoxLogged]}>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        onPress={() => setOpen((v) => !v)}
        style={styles.mealHeader}
      >
        <Text style={styles.mealName} numberOfLines={1}>
          {MEAL_LABELS[meal]}
        </Text>
        <Text style={[styles.mealSummary, !logged && styles.mealSummaryEmpty]} numberOfLines={1}>
          {logged ? log?.items || 'logged' : 'not logged'}
        </Text>
        {/* Right-hand meta is a non-shrinking group so it can't ride over the summary text. */}
        {logged && (
          <View style={styles.mealMeta}>
            {!!log?.kcal && <Text style={styles.mealMacro}>{log.kcal} kcal</Text>}
            <Text style={[styles.mealTag, log?.clean ? styles.mealTagClean : styles.mealTagOily]}>
              {log?.clean ? 'clean' : 'oily'}
              {log?.oats ? ' · oats' : ''}
            </Text>
          </View>
        )}
        <ChevronDown size={16} color={colors.faint} style={open ? styles.chevronOpen : undefined} />
      </Pressable>
      {open && (
        <View style={styles.mealBody}>
          <View style={styles.chipRow}>
            {meal === 'breakfast' && (
              <Chip active={oats} icon={<Wheat size={12} color={oats ? colors.goldhi : '#4a4438'} />} onPress={() => setOats((v) => !v)}>
                Oats
              </Chip>
            )}
            <Chip active={clean} onPress={() => setClean(true)}>
              Clean
            </Chip>
            <Chip active={!clean} onPress={() => setClean(false)} style={!clean ? styles.chipDanger : undefined}>
              Oily
            </Chip>
          </View>
          <Input
            placeholder={meal === 'breakfast' ? 'Oats, banana, black coffee…' : 'What did you eat?'}
            value={items}
            onChangeText={setItems}
            containerStyle={styles.mealItemsInput}
          />
          <View style={styles.macroRow}>
            <Input
              label="kcal"
              value={kcal}
              onChangeText={(v) => setKcal(sanitizeDigits(v))}
              keyboardType="number-pad"
              containerStyle={styles.macroField}
            />
            <Input
              label="protein g"
              value={protein}
              onChangeText={(v) => setProtein(sanitizeDigits(v))}
              keyboardType="number-pad"
              containerStyle={styles.macroField}
            />
            <Input
              label="carbs g"
              value={carbs}
              onChangeText={(v) => setCarbs(sanitizeDigits(v))}
              keyboardType="number-pad"
              containerStyle={styles.macroField}
            />
            <Input
              label="fat g"
              value={fat}
              onChangeText={(v) => setFat(sanitizeDigits(v))}
              keyboardType="number-pad"
              containerStyle={styles.macroField}
            />
          </View>
          <View style={styles.mealActions}>
            <Button variant="gold" onPress={save} disabled={busy} style={styles.mealSaveBtn}>
              {logged ? 'Update' : 'Log'}
            </Button>
            {logged && <TwoTap label="Clear" confirmLabel="Confirm?" onConfirm={clear} style={styles.mealClearBtn} />}
          </View>
        </View>
      )}
    </View>
  );
}

// ---------------------------------------------------------------------------
// GymEditor
// ---------------------------------------------------------------------------

const GYM_TYPES: GymType[] = ['push', 'pull', 'legs', 'cardio', 'full', 'sport', 'rest'];

export type GymEditorProps = {
  log?: GymLog | null;
  refresh: () => void | Promise<void>;
  date?: string;
};

/** Type chips + minutes stepper OR a locked time-range window; collapsed summary once logged. */
export function GymEditor({ log, refresh, date }: GymEditorProps) {
  const { show } = useToast();
  const [open, setOpen] = useState(!log);
  const [type, setType] = useState<GymType>(log?.type ?? 'full');
  const [minutes, setMinutes] = useState<number>(log?.minutes ?? 60);
  const [range, setRange] = useState<TimeRangeValue>({ start: '', end: '' });
  const [busy, setBusy] = useState(false);

  const locked = Boolean(log?.start && log?.end);
  const usingRange = Boolean(range.start && range.end);
  const rangeMinutes = rangeMin(range.start, range.end);

  useEffect(() => {
    if (log) {
      setType(log.type);
      setMinutes(log.minutes);
      setOpen(false);
    } else {
      setOpen(true);
    }
    setRange({ start: '', end: '' });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [log?._id, log?.type, log?.minutes, log?.start, log?.end, date]);

  async function save() {
    setBusy(true);
    try {
      const body: { type: GymType; minutes: number; start?: string; end?: string } = {
        type,
        minutes: usingRange ? rangeMinutes ?? minutes : minutes,
      };
      if (usingRange) {
        body.start = range.start;
        body.end = range.end;
      }
      await apiSend('/api/gym', 'POST', withDate(body, date));
      show(type === 'rest' ? 'Recovery logged' : `${type} · ${fmtMin(usingRange ? rangeMinutes ?? minutes : minutes)} logged`, 'success');
      await refresh();
    } catch (e) {
      show(errMsg(e), 'error');
    } finally {
      setBusy(false);
    }
  }

  async function clear() {
    setBusy(true);
    try {
      await apiSend(`/api/gym?x=1${qsDate(date)}`, 'DELETE');
      show('Session removed', 'success');
      await refresh();
    } catch (e) {
      show(errMsg(e), 'error');
    } finally {
      setBusy(false);
    }
  }

  if (log && !open) {
    return (
      <View style={styles.gymSummary}>
        <View style={styles.gymSummaryBody}>
          <Text style={styles.gymSummaryTitle}>
            {log.type} · {fmtMin(log.minutes)}
          </Text>
          {locked && <TimeRangeTag start={log.start!} end={log.end!} style={styles.taskTag} />}
        </View>
        <View style={styles.gymSummaryActions}>
          <Pressable accessibilityRole="button" accessibilityLabel="Edit session" onPress={() => setOpen(true)} style={styles.iconBtn}>
            <Pencil size={15} color={colors.ash} />
          </Pressable>
          <TwoTap label="Delete" confirmLabel="Confirm?" onConfirm={clear} style={styles.rowDelete} disabled={busy} />
        </View>
      </View>
    );
  }

  return (
    <View>
      <View style={styles.chipRow}>
        {GYM_TYPES.map((t) => (
          <Chip key={t} active={type === t} onPress={() => setType(t)}>
            {t.charAt(0).toUpperCase() + t.slice(1)}
          </Chip>
        ))}
      </View>
      {locked ? (
        <View style={styles.lockedRow}>
          <TimeRangeTag start={log!.start!} end={log!.end!} />
          <Text style={styles.hint}>· locked</Text>
        </View>
      ) : (
        <View style={styles.gymStepperBlock}>
          <View style={styles.gymStepperRow}>
            <Stepper
              value={usingRange ? rangeMinutes ?? 0 : minutes}
              onChange={setMinutes}
              min={0}
              step={15}
              formatValue={fmtMin}
              disabled={usingRange}
            />
            <Text style={[styles.hint, styles.gymStepperHint]}>or log a time window ↓</Text>
          </View>
          <TimeRange value={range} onChange={setRange} style={styles.rangeBlock} />
        </View>
      )}
      <Button variant="gold" onPress={save} disabled={busy || (usingRange && !(rangeMinutes && rangeMinutes > 0))} style={styles.fullBtn}>
        {log ? 'Update session' : 'Log session'}
      </Button>
    </View>
  );
}

// ---------------------------------------------------------------------------
// GameEditor
// ---------------------------------------------------------------------------

export type GameEditorProps = {
  game: GameData;
  refresh: () => void | Promise<void>;
  date?: string;
};

/** VaultRow meter vs limit + quick-add chips/custom/window + removable entry chips. */
export function GameEditor({ game, refresh, date }: GameEditorProps) {
  const { show } = useToast();
  const [custom, setCustom] = useState('');
  const [range, setRange] = useState<TimeRangeValue>({ start: '', end: '' });
  const { minutes, limit, entries } = game;
  const over = minutes > limit;
  const slots = Math.max(4, Math.ceil(limit / 15));
  const filled = Math.ceil(Math.min(minutes, limit) / 15);
  const rangeMinutes = rangeMin(range.start, range.end);

  async function add(body: { minutes: number } | { start: string; end: string }, label: string) {
    try {
      await apiSend('/api/game', 'POST', withDate(body, date));
      show(`${label} of play logged`, 'success');
      await refresh();
    } catch (e) {
      show(errMsg(e), 'error');
    }
  }

  async function remove(id: string) {
    try {
      await apiSend(`/api/game?id=${id}`, 'DELETE');
      await refresh();
    } catch (e) {
      show(errMsg(e), 'error');
    }
  }

  return (
    <View>
      <VaultRow segments={Array.from({ length: slots }, (_, i) => ({ done: i < filled && !over, danger: over }))} />
      {over && <Text style={styles.overLimitText}>{fmtMin(minutes - limit)} past the limit.</Text>}
      <View style={styles.chipRow}>
        {[15, 30, 60].map((m) => (
          <Chip key={m} onPress={() => add({ minutes: m }, fmtMin(m))}>
            +{fmtMin(m)}
          </Chip>
        ))}
        <Input
          placeholder="min"
          value={custom}
          onChangeText={(v) => setCustom(sanitizeDigits(v))}
          keyboardType="number-pad"
          containerStyle={styles.customMinInput}
        />
        <Chip
          onPress={() => {
            const v = Number(custom);
            if (v > 0) {
              add({ minutes: v }, fmtMin(v));
              setCustom('');
            }
          }}
        >
          add
        </Chip>
      </View>
      {/*
        The two HH:MM fields are `flex: 1`, so they need a block that owns the
        full card width. Sitting them in a row next to the chip made the chip
        overflow the card edge and collide with the inputs.
      */}
      <View style={styles.gameRangeBlock}>
        <TimeRange value={range} onChange={setRange} />
        <Chip
          disabled={!(rangeMinutes && rangeMinutes > 0)}
          style={styles.gameRangeAddChip}
          onPress={() => {
            if (rangeMinutes && rangeMinutes > 0) {
              add({ start: range.start, end: range.end }, fmtMin(rangeMinutes));
              setRange({ start: '', end: '' });
            }
          }}
        >
          add window
        </Chip>
      </View>
      {entries.length > 0 && (
        <View style={styles.chipRow}>
          {entries.map((g) => (
            <RemovableChip key={g._id} onConfirm={() => remove(g._id)}>
              {g.start && g.end ? `${g.start}–${g.end} · ${fmtMin(g.minutes)}` : fmtMin(g.minutes)}
            </RemovableChip>
          ))}
        </View>
      )}
    </View>
  );
}

// ---------------------------------------------------------------------------
// SleepEditor
// ---------------------------------------------------------------------------

export type SleepEditorProps = {
  log?: SleepLog | null;
  target: string;
  refresh: () => void | Promise<void>;
  date?: string;
};

/** Bedtime input, on-time/late stamp once logged, clear. */
export function SleepEditor({ log, target, refresh, date }: SleepEditorProps) {
  const { show } = useToast();
  const [time, setTime] = useState('23:45');
  const [busy, setBusy] = useState(false);

  async function save() {
    if (!HHMM_RE.test(time)) {
      show('Enter a valid time (HH:MM)', 'error');
      return;
    }
    setBusy(true);
    try {
      const r = await apiSend<{ ok: boolean; onTime: boolean }>('/api/sleep', 'POST', withDate({ time }, date));
      show(r.onTime ? 'Down on time. Discipline.' : 'Logged — late night.', r.onTime ? 'success' : 'error');
      await refresh();
    } catch (e) {
      show(errMsg(e), 'error');
    } finally {
      setBusy(false);
    }
  }

  async function clear() {
    try {
      await apiSend(`/api/sleep?x=1${qsDate(date)}`, 'DELETE');
      show('Bedtime cleared', 'success');
      await refresh();
    } catch (e) {
      show(errMsg(e), 'error');
    }
  }

  if (log) {
    return (
      <View style={styles.sleepRow}>
        <Text style={styles.sleepTime}>In bed at {log.time}</Text>
        <View style={styles.sleepActions}>
          {log.onTime ? <StampGold>On time</StampGold> : <Stamp>Late</Stamp>}
          <TwoTap label="Delete" confirmLabel="Confirm?" onConfirm={clear} style={styles.rowDelete} />
        </View>
      </View>
    );
  }

  return (
    <View style={styles.sleepRow}>
      <Input
        value={time}
        onChangeText={(v) => setTime(sanitizeTimeInput(v))}
        placeholder="HH:MM"
        keyboardType="number-pad"
        maxLength={5}
        containerStyle={styles.sleepInput}
      />
      {/* Target time already sits in the section title — repeating it here overflowed the button. */}
      <Button variant="gold" onPress={save} disabled={busy} style={styles.sleepBtn}>
        Log bedtime
      </Button>
    </View>
  );
}

// ---------------------------------------------------------------------------
// PeopleEditor
// ---------------------------------------------------------------------------

export type PeopleEditorProps = {
  entries: PersonEntry[];
  defaultPerson?: string;
  refresh: () => void | Promise<void>;
  date?: string;
};

/** Person input + 15/30/60 chips, removable entry chips. */
export function PeopleEditor({ entries, defaultPerson, refresh, date }: PeopleEditorProps) {
  const { show } = useToast();
  const [person, setPerson] = useState(defaultPerson ?? '');
  const [minutes, setMinutes] = useState(30);
  const [busy, setBusy] = useState(false);

  async function add() {
    if (!person.trim()) return;
    setBusy(true);
    try {
      await apiSend('/api/person', 'POST', withDate({ person: person.trim(), minutes }, date));
      show(`${fmtMin(minutes)} with ${person.trim()} — logged`, 'success');
      await refresh();
    } catch (e) {
      show(errMsg(e), 'error');
    } finally {
      setBusy(false);
    }
  }

  async function remove(id: string) {
    try {
      await apiSend(`/api/person?id=${id}`, 'DELETE');
      await refresh();
    } catch (e) {
      show(errMsg(e), 'error');
    }
  }

  return (
    <View>
      {entries.length > 0 && (
        <View style={styles.chipRow}>
          {entries.map((p) => (
            <RemovableChip key={p._id} icon={<Heart size={12} color={colors.goldhi} />} onConfirm={() => remove(p._id)}>
              {p.person} · {fmtMin(p.minutes)}
            </RemovableChip>
          ))}
        </View>
      )}
      <Input
        placeholder={defaultPerson || 'Who matters today?'}
        value={person}
        onChangeText={setPerson}
        containerStyle={styles.mealItemsInput}
      />
      <View style={styles.peopleBottomRow}>
        {[15, 30, 60].map((m) => (
          <Chip key={m} active={minutes === m} onPress={() => setMinutes(m)}>
            {fmtMin(m)}
          </Chip>
        ))}
        <Button
          variant="line"
          onPress={add}
          disabled={busy || !person.trim()}
          icon={<Plus size={16} color={colors.cream} />}
          style={styles.peopleLogBtn}
        >
          Log
        </Button>
      </View>
    </View>
  );
}

// ---------------------------------------------------------------------------
// SmokingEditor
// ---------------------------------------------------------------------------

export type SmokingEditorProps = {
  count: number;
  refresh: () => void | Promise<void>;
  date?: string;
};

/** Cigarette counter: −/+Smoked buttons, big display number, smoke-free vs in-blood copy. */
export function SmokingEditor({ count, refresh, date }: SmokingEditorProps) {
  const { show } = useToast();
  const [busy, setBusy] = useState(false);
  const clean = count === 0;

  async function bump(delta: number) {
    setBusy(true);
    try {
      const r = await apiSend<{ ok: boolean; count: number }>('/api/smoke', 'POST', withDate({ delta }, date));
      if (delta > 0) show(r.count === 1 ? '1 logged — reset the clock' : `${r.count} today`, 'error');
      else show(r.count === 0 ? 'Back to zero — hold it' : `${r.count} today`, 'success');
      await refresh();
    } catch (e) {
      show(errMsg(e), 'error');
    } finally {
      setBusy(false);
    }
  }

  return (
    <View style={styles.smokeRow}>
      <View style={styles.smokeLeft}>
        <View style={[styles.smokeIcon, clean ? styles.smokeIconClean : styles.smokeIconDirty]}>
          {clean ? <CigaretteOff size={20} color={colors.goldhi} /> : <Cigarette size={20} color={colors.blood} />}
        </View>
        <View style={styles.smokeText}>
          <View style={styles.smokeNumRow}>
            <Text style={[textStyles.displayNum, styles.smokeNum, { color: clean ? colors.cream : colors.blood }]}>{count}</Text>
            <Text style={styles.smokeToday}> today</Text>
          </View>
          <Text style={[styles.smokeCopy, { color: clean ? colors.goldhi : colors.ash }]} numberOfLines={2}>
            {clean ? 'Smoke-free — keep the streak' : 'every one resets the clock'}
          </Text>
        </View>
      </View>
      <View style={styles.smokeActions}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="One fewer"
          onPress={() => bump(-1)}
          disabled={busy || count <= 0}
          style={[styles.smokeBtn, (busy || count <= 0) && styles.btnDisabledLike]}
        >
          <Minus size={16} color={colors.cream} />
        </Pressable>
        <Button variant="line" onPress={() => bump(1)} disabled={busy} icon={<Plus size={16} color={colors.blood} />} textStyle={{ color: colors.blood }}>
          Smoked
        </Button>
      </View>
    </View>
  );
}

// ---------------------------------------------------------------------------
// Styles
// ---------------------------------------------------------------------------

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    minHeight: 44,
    borderBottomWidth: 1,
    borderBottomColor: colors.line,
    paddingVertical: spacing.xs,
  },
  rowLast: { borderBottomWidth: 0 },
  staticBadge: {
    width: 26,
    height: 26,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: colors.linehi,
    alignItems: 'center',
    justifyContent: 'center',
  },
  staticBadgeDone: { borderColor: colors.gold, backgroundColor: colors.goldSoft },
  rowLabel: { flex: 1, fontSize: 14, fontWeight: '500', color: colors.cream },
  struck: { color: colors.faint, textDecorationLine: 'line-through' },
  rowValue: { fontSize: 12, color: colors.ash, ...textStyles.monoData },
  taskBody: { flex: 1, minWidth: 0 },
  taskTag: { marginTop: 4 },
  rowDelete: { minHeight: 36, paddingHorizontal: spacing.md },
  addRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginTop: spacing.md },
  addField: { flex: 1 },
  addBtn: { paddingHorizontal: spacing.md },
  iconBtn: {
    width: 40,
    height: 40,
    borderRadius: radii.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconBtnActive: { backgroundColor: colors.goldSoft },
  rangeBlock: { marginTop: spacing.sm },
  hint: { fontSize: 11.5, color: colors.faint },
  metricRow: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between' },
  metricNumRow: { flexDirection: 'row', alignItems: 'baseline' },
  metricNum: { fontSize: 34, color: colors.cream },
  metricTarget: { fontSize: 16, fontWeight: '600', color: colors.ash },
  meter: { marginTop: spacing.md },
  fullBtn: { marginTop: spacing.md, width: '100%' },
  recentList: { marginTop: spacing.md, gap: spacing.sm },
  recentRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  recentDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: colors.gold },
  recentCompany: { fontSize: 12.5, fontWeight: '600', color: colors.cream, flexShrink: 1 },
  recentRole: { fontSize: 12.5, color: colors.faint, flexShrink: 1 },
  recentStatus: {
    marginLeft: 'auto',
    flexShrink: 0,
    paddingLeft: spacing.sm,
    fontSize: 11,
    fontWeight: '600',
    color: colors.ash,
    textTransform: 'capitalize',
  },
  mealBox: { borderRadius: radii.card, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.well, overflow: 'hidden' },
  mealBoxLogged: { borderColor: 'rgba(217,164,65,0.5)', backgroundColor: 'rgba(217,164,65,0.05)' },
  mealHeader: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, minHeight: 44, paddingHorizontal: spacing.md },
  mealName: { width: 66, flexShrink: 0, fontSize: 13, fontWeight: '600', color: colors.cream },
  mealSummary: { flex: 1, minWidth: 0, fontSize: 12.5, color: colors.ash },
  mealSummaryEmpty: { color: colors.faint },
  mealMeta: { flexShrink: 0, flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  mealMacro: { fontSize: 11, color: colors.ash, ...textStyles.monoData },
  mealTag: { fontSize: 11, fontWeight: '600' },
  mealTagClean: { color: colors.goldhi },
  mealTagOily: { color: colors.blood },
  chevronOpen: { transform: [{ rotate: '180deg' }] },
  mealBody: { borderTopWidth: 1, borderTopColor: colors.line, paddingHorizontal: spacing.md, paddingVertical: spacing.md, gap: spacing.sm },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs, alignItems: 'center' },
  chipDanger: { borderColor: colors.blood, backgroundColor: 'rgba(179,54,42,0.1)' },
  mealItemsInput: { marginTop: 0 },
  macroRow: { flexDirection: 'row', gap: spacing.xs },
  macroField: { flex: 1 },
  mealActions: { flexDirection: 'row', gap: spacing.sm },
  mealSaveBtn: { flex: 1 },
  mealClearBtn: { flexShrink: 0 },
  gymSummary: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
    borderRadius: radii.card,
    borderWidth: 1,
    borderColor: 'rgba(217,164,65,0.5)',
    backgroundColor: 'rgba(217,164,65,0.05)',
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm + 2,
  },
  gymSummaryBody: { flex: 1, minWidth: 0 },
  gymSummaryTitle: { fontSize: 13, fontWeight: '500', color: colors.cream, textTransform: 'capitalize' },
  gymSummaryActions: { flexDirection: 'row', gap: spacing.xs, flexShrink: 0 },
  lockedRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, marginTop: spacing.md, flexWrap: 'wrap' },
  gymStepperBlock: { marginTop: spacing.md, gap: spacing.sm },
  gymStepperRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  gymStepperHint: { flexShrink: 1 },
  overLimitText: { marginTop: spacing.sm, fontSize: 12, fontWeight: '600', color: colors.blood },
  customMinInput: { width: 72 },
  gameRangeBlock: { marginTop: spacing.sm, gap: spacing.sm },
  gameRangeAddChip: { alignSelf: 'flex-start' },
  sleepRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  sleepInput: { width: 104, flexShrink: 0 },
  sleepBtn: { flex: 1, minWidth: 0, paddingHorizontal: spacing.md },
  sleepTime: { flex: 1, minWidth: 0, fontSize: 13.5, fontWeight: '500', color: colors.cream, ...textStyles.monoData },
  sleepActions: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, flexShrink: 0 },
  peopleBottomRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: spacing.sm,
    marginTop: spacing.sm,
  },
  peopleLogBtn: { marginLeft: 'auto' },
  smokeRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.md },
  smokeLeft: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, flex: 1, minWidth: 0 },
  smokeText: { flex: 1, minWidth: 0 },
  smokeIcon: { width: 44, height: 44, borderRadius: radii.sm + 4, alignItems: 'center', justifyContent: 'center', borderWidth: 1 },
  smokeIconClean: { borderColor: 'rgba(217,164,65,0.5)', backgroundColor: 'rgba(217,164,65,0.07)' },
  smokeIconDirty: { borderColor: 'rgba(179,54,42,0.4)', backgroundColor: 'rgba(179,54,42,0.07)' },
  smokeNumRow: { flexDirection: 'row', alignItems: 'baseline' },
  smokeNum: { fontSize: 26 },
  smokeToday: { fontSize: 13, fontWeight: '600', color: colors.ash },
  smokeCopy: { marginTop: 2, fontSize: 11.5, fontWeight: '500' },
  smokeActions: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, flexShrink: 0 },
  smokeBtn: {
    width: 36,
    height: 36,
    borderRadius: radii.sm,
    borderWidth: 1,
    borderColor: colors.linehi,
    backgroundColor: colors.well,
    alignItems: 'center',
    justifyContent: 'center',
  },
  btnDisabledLike: { opacity: 0.45 },
});
