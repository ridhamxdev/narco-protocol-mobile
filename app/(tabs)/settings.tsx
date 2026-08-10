/**
 * Settings — Identity, The Rules, Habits, Mail, The season, Session.
 * GET/PUT /api/settings, PATCH/POST/DELETE /api/habits, POST /api/settings/reset,
 * POST /api/settings/test-email, useAuth().signOut(). See SPEC.md "Settings".
 */
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Pressable, StyleSheet, Text, View } from 'react-native';
import {
  UserRound,
  Scale,
  ListChecks,
  Mail as MailIcon,
  LogOut,
  Plus,
  PencilLine,
  Send,
  ShieldCheck,
  ShieldAlert,
  CalendarDays,
  Settings2,
  ChevronDown,
  Check,
  DownloadCloud,
  RefreshCw,
} from 'lucide-react-native';
import {
  ScreenHeader,
  ScreenScroll,
  Card,
  SectionHead,
  Button,
  Input,
  Chip,
  Stepper,
  Toggle,
  Sheet,
  TwoTap,
  EmptyState,
  Skeleton,
  useToast,
} from '../../components/ui';
import * as Updates from 'expo-updates';
import { Reveal } from '../../components/motion';
import { apiSend, useApi, useAuth } from '../../lib/api';
import { colors, spacing, textStyles } from '../../theme/tokens';

const TZS = [
  'Asia/Kolkata',
  'Asia/Dubai',
  'Asia/Singapore',
  'Europe/London',
  'Europe/Berlin',
  'America/New_York',
  'America/Chicago',
  'America/Los_Angeles',
  'Australia/Sydney',
];

const DAY_LETTERS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];

type Habit = {
  _id: string;
  name: string;
  kind: 'check' | 'counter';
  target?: number;
  unit?: string;
  reminder?: string;
  days: string;
  active: boolean;
  isSystem?: boolean;
};

type SettingsPayload = {
  user: { id: string; name: string; email: string };
  settings: {
    appsTarget: number;
    gameLimit: number;
    bedTime: string;
    tz: string;
    trackSmoking?: boolean;
    personName?: string;
    startDate?: string;
    emailEnabled: boolean;
    remindEmail?: string;
    morningTime: string;
    eveningTime: string;
    nagMin: number;
  };
  habits: Habit[];
  mail: { configured: boolean };
};

function sanitizeTime(raw: string): string {
  let v = raw.replace(/[^0-9:]/g, '');
  if (v.length === 2 && !v.includes(':')) v = `${v}:`;
  return v.slice(0, 5);
}

function useSettingsSaver(refresh: () => Promise<void>) {
  const { show } = useToast();
  const [busy, setBusy] = useState(false);
  const save = async (body: unknown, msg = 'Saved') => {
    setBusy(true);
    try {
      await apiSend('/api/settings', 'PUT', body);
      show(msg, 'success');
      await refresh();
    } catch (e) {
      show(e instanceof Error ? e.message : 'Something went wrong', 'error');
    } finally {
      setBusy(false);
    }
  };
  return { save, busy };
}

export default function SettingsScreen() {
  const { data, error, loading, refreshing, refresh } = useApi<SettingsPayload>('/api/settings');
  const scrollY = useRef(new Animated.Value(0)).current;

  return (
    <View style={styles.screenRoot}>
      <ScreenHeader
        title="Settings"
        eyebrow={data?.user?.name ? data.user.name : 'The rules'}
        scrollY={scrollY}
      />
      <ScreenScroll refreshing={refreshing} onRefresh={refresh} scrollY={scrollY} edges={[]}>
        {loading ? (
          <>
            <Skeleton height={180} />
            <Skeleton height={280} />
            <Skeleton height={200} />
          </>
        ) : !data ? (
          <Card>
            <EmptyState
              icon={<Settings2 size={28} color={colors.golddeep} />}
              title="Couldn't load settings"
              subtitle={error ?? undefined}
            />
          </Card>
        ) : (
          [
            <IdentityCard key="identity" data={data} refresh={refresh} />,
            <RulesCard key="rules" data={data} refresh={refresh} />,
            <HabitsCard key="habits" data={data} refresh={refresh} />,
            <MailCard key="mail" data={data} refresh={refresh} />,
            <SeasonCard key="season" data={data} refresh={refresh} />,
            <UpdatesCard key="updates" />,
            <SessionCard key="session" data={data} />,
          ].map((card, i) => (
            <Reveal key={card.key} index={i}>
              {card}
            </Reveal>
          ))
        )}
      </ScreenScroll>
    </View>
  );
}

// ---------------------------------------------------------------------------
// Identity
// ---------------------------------------------------------------------------

function IdentityCard({ data, refresh }: { data: SettingsPayload; refresh: () => Promise<void> }) {
  const { save, busy } = useSettingsSaver(refresh);
  const [name, setName] = useState(data.user.name);
  const [person, setPerson] = useState(data.settings.personName ?? '');

  return (
    <Card>
      <SectionHead icon={<UserRound size={14} color={colors.golddeep} />} title="Identity" />
      <View style={{ gap: spacing.md }}>
        <Input label="Your name" value={name} onChangeText={setName} />
        <Input
          label="Quality-time default person"
          value={person}
          onChangeText={setPerson}
          placeholder="Maa, best friend, her…"
        />
        <Button
          variant="gold"
          loading={busy}
          disabled={!name.trim()}
          onPress={() => save({ name, settings: { personName: person } }, 'Identity updated')}
        >
          Save identity
        </Button>
      </View>
    </Card>
  );
}

// ---------------------------------------------------------------------------
// The Rules
// ---------------------------------------------------------------------------

function RuleRow({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <View style={styles.rowBetween}>
      <View style={{ flex: 1, paddingRight: spacing.md }}>
        <Text style={styles.ruleLabel}>{label}</Text>
        {!!hint && <Text style={styles.ruleHint}>{hint}</Text>}
      </View>
      {children}
    </View>
  );
}

function RulesCard({ data, refresh }: { data: SettingsPayload; refresh: () => Promise<void> }) {
  const { save, busy } = useSettingsSaver(refresh);
  const s = data.settings;
  const [apps, setApps] = useState(s.appsTarget);
  const [game, setGame] = useState(s.gameLimit);
  const [bed, setBed] = useState(s.bedTime);
  const [tz, setTz] = useState(s.tz);
  const [smoke, setSmoke] = useState(s.trackSmoking !== false);
  const [tzOpen, setTzOpen] = useState(false);
  const tzList = useMemo(() => (TZS.includes(tz) ? TZS : [tz, ...TZS]), [tz]);

  return (
    <Card>
      <SectionHead icon={<Scale size={14} color={colors.golddeep} />} title="The Rules" />
      <View style={{ gap: spacing.lg }}>
        <RuleRow label="Applications per day" hint="The daily quota. No negotiations.">
          <Stepper value={apps} onChange={setApps} min={1} />
        </RuleRow>
        <RuleRow label="Game leash" hint="Play past this and the day marks red.">
          <Stepper value={game} onChange={setGame} min={0} step={15} formatValue={(v) => `${v} min`} />
        </RuleRow>
        <RuleRow label="Lights out" hint="Bed by this time counts as on-time.">
          <Input
            value={bed}
            onChangeText={(t) => setBed(sanitizeTime(t))}
            placeholder="HH:MM"
            keyboardType="number-pad"
            maxLength={5}
            containerStyle={styles.timeField}
            style={styles.timeInput}
          />
        </RuleRow>
        <View>
          <Text style={[textStyles.fieldLabel, styles.fieldLabelGap]}>Timezone</Text>
          <Pressable onPress={() => setTzOpen(true)} style={styles.selectField} accessibilityRole="button">
            <Text style={styles.selectValue}>{tz}</Text>
            <ChevronDown size={16} color={colors.faint} />
          </Pressable>
        </View>
        <View style={styles.divider} />
        <RuleRow
          label="Quit-smoking tracker"
          hint="Turn off to hide the cigarette counter and all its data from Today, the calendar and reports."
        >
          <Toggle value={smoke} onValueChange={setSmoke} />
        </RuleRow>
        <Button
          variant="gold"
          loading={busy}
          onPress={() =>
            save(
              { settings: { appsTarget: apps, gameLimit: game, bedTime: bed, tz, trackSmoking: smoke } },
              'Rules updated'
            )
          }
        >
          Save rules
        </Button>
      </View>

      <Sheet visible={tzOpen} onClose={() => setTzOpen(false)} title="Timezone">
        <View style={styles.tzList}>
          {tzList.map((z) => (
            <Pressable
              key={z}
              onPress={() => {
                setTz(z);
                setTzOpen(false);
              }}
              style={styles.tzRow}
              accessibilityRole="button"
            >
              <Text style={[styles.tzRowText, z === tz && styles.tzRowTextActive]}>{z}</Text>
              {z === tz && <Check size={16} color={colors.gold} />}
            </Pressable>
          ))}
        </View>
      </Sheet>
    </Card>
  );
}

// ---------------------------------------------------------------------------
// Habits
// ---------------------------------------------------------------------------

function habitMeta(h: Habit): string {
  const parts: string[] = [];
  parts.push(h.kind === 'counter' ? `counter · target ${h.target ?? 1}${h.unit ? ` ${h.unit}` : ''}` : 'check');
  parts.push(h.reminder ? `mail at ${h.reminder}` : 'no reminder');
  if (h.days && h.days !== '1111111') {
    const letters = h.days
      .split('')
      .map((d, i) => (d === '1' ? DAY_LETTERS[i] : ''))
      .join('');
    parts.push(letters || 'off');
  }
  return parts.join(' · ');
}

function HabitsCard({ data, refresh }: { data: SettingsPayload; refresh: () => Promise<void> }) {
  const { show } = useToast();
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState<Habit | null>(null);

  async function toggleActive(h: Habit) {
    try {
      await apiSend(`/api/habits/${h._id}`, 'PATCH', { active: !h.active });
      show(h.active ? `${h.name} switched off` : `${h.name} back on the ledger`, 'default');
      await refresh();
    } catch (e) {
      show(e instanceof Error ? e.message : 'Something went wrong', 'error');
    }
  }

  return (
    <Card>
      <SectionHead
        icon={<ListChecks size={14} color={colors.golddeep} />}
        title="Habits on the ledger"
        aside={
          <Button variant="gold" onPress={() => setAdding(true)} icon={<Plus size={14} color={colors.inkbtnText} />}>
            New
          </Button>
        }
      />
      {data.habits.length === 0 ? (
        <EmptyState
          icon={<ListChecks size={28} color={colors.golddeep} />}
          title="No habits yet"
          subtitle="Add one to start tracking it daily."
        />
      ) : (
        <View>
          {data.habits.map((h, i) => (
            <View
              key={h._id}
              style={[
                styles.habitRow,
                i === data.habits.length - 1 && styles.habitRowLast,
                !h.active && styles.habitRowInactive,
              ]}
            >
              <View style={{ flex: 1, paddingRight: spacing.sm }}>
                <Text style={styles.habitName} numberOfLines={1}>
                  {h.name}
                  {h.isSystem ? '  ·  system' : ''}
                </Text>
                <Text style={styles.habitMeta} numberOfLines={1}>
                  {habitMeta(h)}
                </Text>
              </View>
              <Pressable
                onPress={() => setEditing(h)}
                hitSlop={8}
                style={styles.iconBtn}
                accessibilityRole="button"
                accessibilityLabel={`Edit ${h.name}`}
              >
                <PencilLine size={16} color={colors.ash} />
              </Pressable>
              <Toggle value={h.active} onValueChange={() => toggleActive(h)} />
            </View>
          ))}
        </View>
      )}

      <HabitSheet
        habit={null}
        visible={adding}
        onClose={() => setAdding(false)}
        onSaved={() => {
          setAdding(false);
          refresh();
        }}
      />
      <HabitSheet
        habit={editing}
        visible={!!editing}
        onClose={() => setEditing(null)}
        onSaved={() => {
          setEditing(null);
          refresh();
        }}
      />
    </Card>
  );
}

function HabitSheet({
  habit,
  visible,
  onClose,
  onSaved,
}: {
  habit: Habit | null;
  visible: boolean;
  onClose: () => void;
  onSaved: () => void;
}) {
  const { show } = useToast();
  const isEdit = !!habit;
  const [name, setName] = useState('');
  const [kind, setKind] = useState<'check' | 'counter'>('check');
  const [target, setTarget] = useState(1);
  const [unit, setUnit] = useState('');
  const [reminder, setReminder] = useState('');
  const [days, setDays] = useState('1111111');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (visible) {
      setName(habit?.name ?? '');
      setKind((habit?.kind as 'check' | 'counter') ?? 'check');
      setTarget(habit?.target ?? 1);
      setUnit(habit?.unit ?? '');
      setReminder(habit?.reminder ?? '');
      setDays(habit?.days ?? '1111111');
    }
  }, [visible, habit]);

  async function save() {
    setBusy(true);
    try {
      const body: Record<string, unknown> = { name: name.trim(), reminder, days, kind };
      if (kind === 'counter') {
        body.target = target;
        body.unit = unit;
      }
      if (isEdit && habit) await apiSend(`/api/habits/${habit._id}`, 'PATCH', body);
      else await apiSend('/api/habits', 'POST', body);
      show(isEdit ? 'Habit updated' : `${name.trim()} added to the ledger`, 'success');
      onSaved();
    } catch (e) {
      show(e instanceof Error ? e.message : 'Something went wrong', 'error');
    } finally {
      setBusy(false);
    }
  }

  async function del() {
    if (!habit) return;
    try {
      await apiSend(`/api/habits/${habit._id}`, 'DELETE');
      show('Habit removed', 'default');
      onSaved();
    } catch (e) {
      show(e instanceof Error ? e.message : 'Something went wrong', 'error');
    }
  }

  const isSystem = !!habit?.isSystem;

  return (
    <Sheet visible={visible} onClose={onClose} title={isEdit ? 'Edit habit' : 'New habit'}>
      <View style={styles.sheetBody}>
        <Input label="Name" value={name} onChangeText={setName} placeholder="Read 20 pages, LeetCode, water…" />
        {!isEdit && (
          <View>
            <Text style={[textStyles.fieldLabel, styles.fieldLabelGap]}>Type</Text>
            <View style={styles.kindRow}>
              <Chip active={kind === 'check'} onPress={() => setKind('check')} style={styles.kindChip}>
                Tick once
              </Chip>
              <Chip active={kind === 'counter'} onPress={() => setKind('counter')} style={styles.kindChip}>
                Count up
              </Chip>
            </View>
          </View>
        )}
        {kind === 'counter' && (
          <>
            <RuleRow label="Daily target">
              <Stepper value={target} onChange={setTarget} min={1} />
            </RuleRow>
            <Input label="Unit" value={unit} onChangeText={setUnit} placeholder="glasses, pages…" />
          </>
        )}
        <Input
          label="Reminder mail (leave empty for none)"
          value={reminder}
          onChangeText={(t) => setReminder(sanitizeTime(t))}
          placeholder="HH:MM"
          keyboardType="number-pad"
          maxLength={5}
        />
        <View>
          <Text style={[textStyles.fieldLabel, styles.fieldLabelGap]}>Days on duty</Text>
          <View style={styles.daysRow}>
            {DAY_LETTERS.map((L, i) => {
              const on = days[i] === '1';
              return (
                <Pressable
                  key={i}
                  onPress={() => setDays((d) => d.slice(0, i) + (on ? '0' : '1') + d.slice(i + 1))}
                  style={[styles.dayDot, on && styles.dayDotActive]}
                  accessibilityRole="button"
                  accessibilityLabel={`Day ${i + 1}`}
                  accessibilityState={{ selected: on }}
                >
                  <Text style={[styles.dayDotText, on && styles.dayDotTextActive]}>{L}</Text>
                </Pressable>
              );
            })}
          </View>
        </View>
        <View style={styles.sheetActions}>
          {isEdit && !isSystem && (
            <TwoTap label="Delete" confirmLabel="Delete + logs?" onConfirm={del} style={styles.deleteBtn} />
          )}
          <Button variant="gold" style={{ flex: 1 }} loading={busy} disabled={!name.trim()} onPress={save}>
            {isEdit ? 'Save habit' : 'Add to the ledger'}
          </Button>
        </View>
        {isSystem && (
          <Text style={styles.systemNote}>
            System habits track themselves from their own logs — you can rename them, change reminders and days, or
            switch them off, but not delete them.
          </Text>
        )}
      </View>
    </Sheet>
  );
}

// ---------------------------------------------------------------------------
// Mail
// ---------------------------------------------------------------------------

function MailCard({ data, refresh }: { data: SettingsPayload; refresh: () => Promise<void> }) {
  const { save, busy } = useSettingsSaver(refresh);
  const { show } = useToast();
  const s = data.settings;
  const [enabled, setEnabled] = useState(s.emailEnabled);
  const [email, setEmail] = useState(s.remindEmail || data.user.email);
  const [morning, setMorning] = useState(s.morningTime);
  const [evening, setEvening] = useState(s.eveningTime);
  const [nag, setNag] = useState(s.nagMin);
  const [testing, setTesting] = useState(false);
  const configured = data.mail.configured;

  async function test() {
    setTesting(true);
    try {
      const r = await apiSend<{ to?: string }>('/api/settings/test-email', 'POST');
      show(`Test mail sent${r?.to ? ` to ${r.to}` : ''}`, 'success');
    } catch (e) {
      show(e instanceof Error ? e.message : 'Something went wrong', 'error');
    } finally {
      setTesting(false);
    }
  }

  return (
    <Card>
      <SectionHead
        icon={<MailIcon size={14} color={colors.golddeep} />}
        title="The mail line"
        aside={
          configured ? (
            <View style={styles.configuredBadge}>
              <ShieldCheck size={13} color={colors.goldhi} />
              <Text style={styles.configuredText}>armed</Text>
            </View>
          ) : (
            <View style={styles.configuredBadge}>
              <ShieldAlert size={13} color={colors.blood} />
              <Text style={[styles.configuredText, { color: colors.blood }]}>not configured</Text>
            </View>
          )
        }
      />
      {!configured && (
        <View style={styles.warnBox}>
          <Text style={styles.warnText}>
            Mail isn't configured on the server yet. Reminders and test sends won't go out until it is.
          </Text>
        </View>
      )}
      <View style={{ gap: spacing.lg }}>
        <RuleRow label="Reminder mails" hint="Briefs, nags and the evening summary.">
          <Toggle value={enabled} onValueChange={setEnabled} />
        </RuleRow>
        <Input label="Send to" value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" />
        <View style={styles.twoCol}>
          <Input
            label="Morning brief"
            value={morning}
            onChangeText={(t) => setMorning(sanitizeTime(t))}
            placeholder="HH:MM"
            keyboardType="number-pad"
            maxLength={5}
            containerStyle={{ flex: 1 }}
          />
          <Input
            label="Evening summary"
            value={evening}
            onChangeText={(t) => setEvening(sanitizeTime(t))}
            placeholder="HH:MM"
            keyboardType="number-pad"
            maxLength={5}
            containerStyle={{ flex: 1 }}
          />
        </View>
        <RuleRow label="Missed-call nag interval" hint="Repeats until the call is marked done.">
          <Stepper value={nag} onChange={setNag} min={5} step={5} formatValue={(v) => `${v} min`} />
        </RuleRow>
        <View style={styles.twoCol}>
          <Button
            variant="gold"
            style={{ flex: 1 }}
            loading={busy}
            onPress={() =>
              save(
                { settings: { emailEnabled: enabled, remindEmail: email, morningTime: morning, eveningTime: evening, nagMin: nag } },
                'Mail line updated'
              )
            }
          >
            Save mail settings
          </Button>
          <Button variant="line" onPress={test} loading={testing} disabled={!configured} icon={<Send size={15} color={colors.cream} />}>
            Test
          </Button>
        </View>
      </View>
    </Card>
  );
}

// ---------------------------------------------------------------------------
// The season
// ---------------------------------------------------------------------------

function SeasonCard({ data, refresh }: { data: SettingsPayload; refresh: () => Promise<void> }) {
  const { save, busy } = useSettingsSaver(refresh);
  const { show } = useToast();
  const [startDate, setStartDate] = useState(data.settings.startDate ?? '');
  const [erasing, setErasing] = useState(false);

  async function erase() {
    setErasing(true);
    try {
      const r = await apiSend<{ removed?: number }>('/api/settings/reset', 'POST');
      show(`Erased${r?.removed != null ? ` ${r.removed} log entries` : ''} — clean slate`, 'success');
      await refresh();
    } catch (e) {
      show(e instanceof Error ? e.message : 'Something went wrong', 'error');
    } finally {
      setErasing(false);
    }
  }

  return (
    <Card>
      <SectionHead icon={<CalendarDays size={14} color={colors.golddeep} />} title="The season" />
      <View style={{ gap: spacing.lg }}>
        <View>
          <Input label="Day 1 of the protocol" value={startDate} onChangeText={setStartDate} placeholder="YYYY-MM-DD" />
          <Text style={styles.hintBelowInput}>
            Days before this don't count toward scores, streaks or the calendar. Leave empty to count from the day you
            signed up.
          </Text>
        </View>
        <Button variant="gold" loading={busy} onPress={() => save({ settings: { startDate } }, 'Season updated')}>
          Save season
        </Button>
        <View style={styles.divider} />
        <View>
          <Text style={styles.ruleLabel}>Erase all logged data</Text>
          <Text style={styles.ruleHint}>
            Deletes every log — applications, habits, food, gym, game, sleep, calls, targets. Your account, habit
            definitions and settings stay. This cannot be undone.
          </Text>
          <TwoTap
            label={erasing ? 'Erasing…' : 'Erase all data'}
            confirmLabel="Tap again to erase everything"
            onConfirm={erase}
            disabled={erasing}
            style={{ marginTop: spacing.md }}
          />
        </View>
      </View>
    </Card>
  );
}

// ---------------------------------------------------------------------------
// Session
// ---------------------------------------------------------------------------

function SessionCard({ data }: { data: SettingsPayload }) {
  const { signOut } = useAuth();
  return (
    <Card>
      <SectionHead icon={<Settings2 size={14} color={colors.golddeep} />} title="Session" />
      <Text style={styles.sessionText}>
        Signed in as <Text style={styles.sessionEmail}>{data.user.email}</Text>
      </Text>
      <Button
        variant="line"
        onPress={() => signOut()}
        icon={<LogOut size={16} color={colors.blood} />}
        textStyle={{ color: colors.blood }}
        style={{ marginTop: spacing.lg }}
      >
        Sign out
      </Button>
    </Card>
  );
}

// ---------------------------------------------------------------------------
// UpdatesCard — EAS Update status + manual apply
// ---------------------------------------------------------------------------

/**
 * Over-the-air updates.
 *
 * expo-updates already checks on every cold start and applies on the *next*
 * launch, so this card isn't required for updates to work — it exists so you
 * can tell whether one actually landed, and skip the wait for a second launch.
 *
 * `Updates.isEnabled` is false in Expo Go and in dev builds, where the bundle
 * comes from Metro instead. The card says so rather than offering dead buttons.
 */
function UpdatesCard() {
  const { show } = useToast();
  const { currentlyRunning, isUpdateAvailable, isUpdatePending, isChecking, isDownloading } = Updates.useUpdates();
  const [busy, setBusy] = useState(false);

  const enabled = Updates.isEnabled;
  const running = currentlyRunning.isEmbeddedLaunch
    ? 'the build itself'
    : `update ${(currentlyRunning.updateId ?? '').slice(0, 8) || 'unknown'}`;

  async function check() {
    setBusy(true);
    try {
      const res = await Updates.checkForUpdateAsync();
      if (!res.isAvailable) {
        show('Already on the latest — nothing to fetch.', 'success');
        return;
      }
      await Updates.fetchUpdateAsync();
      show('Update downloaded. Restart to apply.', 'success');
    } catch (e) {
      show(e instanceof Error ? e.message : 'Could not check for updates', 'error');
    } finally {
      setBusy(false);
    }
  }

  async function applyNow() {
    try {
      await Updates.reloadAsync();
    } catch (e) {
      show(e instanceof Error ? e.message : 'Could not restart', 'error');
    }
  }

  return (
    <Card>
      <SectionHead
        icon={<DownloadCloud size={14} color={colors.golddeep} />}
        title="App updates"
        aside={<Text style={styles.ruleHint}>{currentlyRunning.channel ?? 'no channel'}</Text>}
      />

      {!enabled ? (
        <Text style={styles.ruleHint}>
          Over-the-air updates are off in Expo Go and development builds — the bundle is served by Metro. They apply
          to preview and production builds.
        </Text>
      ) : (
        <>
          <Text style={styles.sessionText}>
            Running <Text style={styles.sessionEmail}>{running}</Text>
          </Text>
          <Text style={styles.ruleHint}>
            Runtime {currentlyRunning.runtimeVersion ?? '—'} · checks automatically on every cold start.
          </Text>

          {isUpdatePending ? (
            <Button variant="gold" onPress={applyNow} style={{ marginTop: spacing.lg }}>
              Restart to apply update
            </Button>
          ) : (
            <Button
              variant="line"
              onPress={check}
              loading={busy || isChecking || isDownloading}
              icon={<RefreshCw size={16} color={colors.cream} />}
              style={{ marginTop: spacing.lg }}
            >
              {isUpdateAvailable ? 'Download update' : 'Check for updates'}
            </Button>
          )}
        </>
      )}
    </Card>
  );
}

// ---------------------------------------------------------------------------
// Styles
// ---------------------------------------------------------------------------

const styles = StyleSheet.create({
  screenRoot: { flex: 1, backgroundColor: colors.void },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  ruleLabel: { fontSize: 13.5, fontWeight: '600', color: colors.cream },
  ruleHint: { fontSize: 11.5, color: colors.faint, marginTop: 2, lineHeight: 16 },
  hintBelowInput: { fontSize: 11.5, color: colors.faint, marginTop: spacing.xs, lineHeight: 16 },
  fieldLabelGap: { marginBottom: spacing.xs },
  divider: { height: 1, backgroundColor: colors.line },
  timeField: { width: 104 },
  timeInput: { textAlign: 'center' },
  selectField: {
    minHeight: 44,
    backgroundColor: colors.well,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: 10,
    paddingHorizontal: spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  selectValue: { fontSize: 15, color: colors.cream },
  tzList: { gap: spacing.xs, paddingBottom: spacing.md },
  tzRow: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.md,
    borderRadius: 10,
  },
  tzRowText: { fontSize: 15, color: colors.cream },
  tzRowTextActive: { color: colors.goldhi, fontWeight: '700' },
  habitRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: colors.line,
    paddingVertical: spacing.md,
  },
  habitRowLast: { borderBottomWidth: 0 },
  habitRowInactive: { opacity: 0.5 },
  habitName: { fontSize: 13.5, fontWeight: '600', color: colors.cream },
  habitMeta: { fontSize: 11.5, color: colors.ash, marginTop: 2 },
  iconBtn: { width: 32, height: 32, alignItems: 'center', justifyContent: 'center' },
  sheetBody: { gap: spacing.md, paddingBottom: spacing.md },
  kindRow: { flexDirection: 'row', gap: spacing.sm },
  kindChip: { flex: 1, justifyContent: 'center' },
  daysRow: { flexDirection: 'row', gap: spacing.sm },
  dayDot: {
    width: 36,
    height: 36,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: colors.line,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dayDotActive: { borderColor: colors.gold, backgroundColor: colors.goldSoft },
  dayDotText: { fontSize: 12, fontWeight: '700', color: colors.faint },
  dayDotTextActive: { color: colors.goldhi },
  sheetActions: { flexDirection: 'row', gap: spacing.sm },
  deleteBtn: { flex: 0 },
  systemNote: { fontSize: 11.5, color: colors.faint, lineHeight: 16 },
  configuredBadge: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  configuredText: { fontSize: 12, fontWeight: '600', color: colors.goldhi },
  warnBox: {
    borderWidth: 1,
    borderColor: 'rgba(179,54,42,0.3)',
    backgroundColor: 'rgba(179,54,42,0.06)',
    borderRadius: 10,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm + 2,
    marginBottom: spacing.lg,
  },
  warnText: { fontSize: 12.5, color: colors.blood, lineHeight: 17 },
  twoCol: { flexDirection: 'row', gap: spacing.md },
  sessionText: { fontSize: 13, color: colors.ash },
  sessionEmail: { fontWeight: '700', color: colors.cream },
});
