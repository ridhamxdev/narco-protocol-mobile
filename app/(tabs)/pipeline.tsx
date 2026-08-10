/**
 * Pipeline — applications list, add form, status updates, delete.
 * GET /api/applications, POST /api/applications, PATCH/DELETE /api/applications/:id.
 * See SPEC.md "Pipeline".
 */
import React, { useMemo, useRef, useState } from 'react';
import { Animated, Pressable, StyleSheet, Text, View } from 'react-native';
import { Briefcase, Plus } from 'lucide-react-native';
import {
  ScreenHeader,
  ScreenScroll,
  Card,
  SectionHead,
  Button,
  Input,
  Chip,
  StatRow,
  Sheet,
  TwoTap,
  EmptyState,
  Skeleton,
  useToast,
} from '../../components/ui';
import { Reveal, Ring } from '../../components/motion';
import { apiSend, useApi } from '../../lib/api';
import { colors, spacing, textStyles } from '../../theme/tokens';

type AppStatus = 'applied' | 'replied' | 'interview' | 'offer' | 'rejected';

type Application = {
  _id: string;
  company: string;
  role?: string;
  status: AppStatus;
  date?: string;
  link?: string;
  source?: string;
  notes?: string;
};

type ApplicationsPayload = Application[] | { apps: Application[] };

const STATUSES: AppStatus[] = ['applied', 'replied', 'interview', 'offer', 'rejected'];

const STATUS_LABEL: Record<AppStatus, string> = {
  applied: 'Applied',
  replied: 'Replied',
  interview: 'Interview',
  offer: 'Offer',
  rejected: 'Rejected',
};

const STATUS_COLOR: Record<AppStatus, { bg: string; text: string; border: string }> = {
  applied: { bg: colors.panel, text: colors.ash, border: colors.line },
  replied: { bg: colors.panel, text: colors.goldhi, border: colors.gold },
  interview: { bg: colors.goldSoft, text: colors.goldhi, border: colors.gold },
  offer: { bg: colors.gold, text: '#211d15', border: colors.gold },
  rejected: { bg: colors.panel, text: colors.blood, border: colors.blood },
};

function fmtDay(d?: string): string {
  if (!d) return '';
  const dt = new Date(`${d}T00:00:00`);
  if (Number.isNaN(dt.getTime())) return d;
  return dt.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

export default function PipelineScreen() {
  const { data, error, loading, refreshing, refresh } = useApi<ApplicationsPayload>('/api/applications');
  const [filter, setFilter] = useState<'all' | AppStatus>('all');
  const [adding, setAdding] = useState(false);
  const [editingApp, setEditingApp] = useState<Application | null>(null);
  const scrollY = useRef(new Animated.Value(0)).current;

  const apps = useMemo(() => {
    if (!data) return [];
    return Array.isArray(data) ? data : data.apps ?? [];
  }, [data]);

  const counts = useMemo(() => {
    const c: Record<string, number> = { all: apps.length };
    for (const s of STATUSES) c[s] = apps.filter((a) => a.status === s).length;
    return c;
  }, [apps]);

  const sorted = useMemo(() => [...apps].sort((a, b) => (b.date ?? '').localeCompare(a.date ?? '')), [apps]);
  const shown = filter === 'all' ? sorted : sorted.filter((a) => a.status === filter);

  return (
    <View style={styles.screenRoot}>
    <ScreenHeader
      title="Pipeline"
      eyebrow={`${counts.interview ?? 0} interviewing · ${counts.offer ?? 0} offers`}
      scrollY={scrollY}
      right={
        <Ring pct={apps.length ? Math.round((100 * ((counts.replied ?? 0) + (counts.interview ?? 0) + (counts.offer ?? 0))) / apps.length) : 0} size={38}>
          <Text style={styles.ringLabel}>{apps.length}</Text>
        </Ring>
      }
    />
    <ScreenScroll refreshing={refreshing} onRefresh={refresh} scrollY={scrollY} edges={[]}>
      <Reveal index={0}>
      <Card>
        <SectionHead
          icon={<Briefcase size={14} color={colors.golddeep} />}
          title="Pipeline"
          aside={<Text style={styles.totalText}>{apps.length} total</Text>}
        />
        {/* Six tiles so the 3-column grid fills two even rows instead of leaving a ragged one. */}
        <StatRow
          columns={3}
          items={[
            { label: 'Applied', value: counts.applied ?? 0 },
            { label: 'Replied', value: counts.replied ?? 0 },
            { label: 'Interview', value: counts.interview ?? 0, accent: 'gold' },
            { label: 'Offers', value: counts.offer ?? 0, accent: 'gold' },
            { label: 'Rejected', value: counts.rejected ?? 0, accent: 'blood' },
            { label: 'Total', value: apps.length },
          ]}
        />
        <Button
          variant="gold"
          onPress={() => setAdding(true)}
          icon={<Plus size={16} color={colors.inkbtnText} />}
          style={{ marginTop: spacing.lg }}
        >
          Log application
        </Button>
      </Card>
      </Reveal>

      <Reveal index={1}>
      <View style={styles.filterRow}>
        {(['all', ...STATUSES] as const).map((s) => (
          <Chip key={s} active={filter === s} onPress={() => setFilter(s)}>
            {s === 'all' ? 'All' : STATUS_LABEL[s]} <Text style={styles.filterCount}>{counts[s] ?? 0}</Text>
          </Chip>
        ))}
      </View>
      </Reveal>

      <Reveal index={2}>
      <Card>
        {loading ? (
          <View style={{ gap: spacing.md }}>
            <Skeleton height={48} />
            <Skeleton height={48} />
            <Skeleton height={48} />
          </View>
        ) : error && apps.length === 0 ? (
          <EmptyState icon={<Briefcase size={28} color={colors.golddeep} />} title="Couldn't load the pipeline" subtitle={error} />
        ) : shown.length === 0 ? (
          <EmptyState
            icon={<Briefcase size={28} color={colors.golddeep} />}
            title={apps.length === 0 ? 'The pipeline is empty' : 'Nothing matches'}
            subtitle={
              apps.length === 0 ? 'Ten a day. Log the first one and the empire starts moving.' : 'Pick another status.'
            }
          />
        ) : (
          <View>
            {shown.map((a, i) => (
              <View key={a._id} style={i < shown.length - 1 ? styles.rowBorder : undefined}>
                <AppRow app={a} onPress={() => setEditingApp(a)} />
              </View>
            ))}
          </View>
        )}
      </Card>
      </Reveal>

    </ScreenScroll>

    {/*
      Sheets are siblings of the ScrollView, not children — as content-container
      children their zero-height modal hosts still consumed a `gap` each, adding
      phantom space under the list.
    */}
    <AppSheet
      visible={adding}
      onClose={() => setAdding(false)}
      onSaved={() => {
        setAdding(false);
        refresh();
      }}
    />
    <StatusSheet
      app={editingApp}
      visible={!!editingApp}
      onClose={() => setEditingApp(null)}
      onSaved={() => {
        setEditingApp(null);
        refresh();
      }}
    />
    </View>
  );
}

function AppRow({ app, onPress }: { app: Application; onPress: () => void }) {
  const tone = STATUS_COLOR[app.status] ?? STATUS_COLOR.applied;
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [styles.row, pressed && { opacity: 0.7 }]}>
      <View style={{ flex: 1, paddingRight: spacing.md }}>
        <Text style={styles.company} numberOfLines={1}>
          {app.company}
        </Text>
        <Text style={styles.meta} numberOfLines={1}>
          {app.role || '—'}
          {app.date ? `  ·  ${fmtDay(app.date)}` : ''}
        </Text>
      </View>
      <View style={[styles.statusPill, { backgroundColor: tone.bg, borderColor: tone.border }]}>
        <Text style={[styles.statusPillText, { color: tone.text }]}>{STATUS_LABEL[app.status] ?? app.status}</Text>
      </View>
    </Pressable>
  );
}

function AppSheet({ visible, onClose, onSaved }: { visible: boolean; onClose: () => void; onSaved: () => void }) {
  const { show } = useToast();
  const [company, setCompany] = useState('');
  const [role, setRole] = useState('');
  const [busy, setBusy] = useState(false);

  React.useEffect(() => {
    if (visible) {
      setCompany('');
      setRole('');
    }
  }, [visible]);

  async function save() {
    setBusy(true);
    try {
      await apiSend('/api/applications', 'POST', { company: company.trim(), role: role.trim() || undefined });
      show(`${company.trim()} logged`, 'success');
      onSaved();
    } catch (e) {
      show(e instanceof Error ? e.message : 'Something went wrong', 'error');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Sheet visible={visible} onClose={onClose} title="Log application">
      <View style={styles.sheetBody}>
        <Input label="Company" value={company} onChangeText={setCompany} placeholder="Company" />
        <Input label="Role" value={role} onChangeText={setRole} placeholder="SDE-1, Full-stack…" />
        <Button variant="gold" onPress={save} loading={busy} disabled={!company.trim()}>
          Log it
        </Button>
      </View>
    </Sheet>
  );
}

function StatusSheet({
  app,
  visible,
  onClose,
  onSaved,
}: {
  app: Application | null;
  visible: boolean;
  onClose: () => void;
  onSaved: () => void;
}) {
  const { show } = useToast();
  const [busy, setBusy] = useState<AppStatus | null>(null);
  const [deleting, setDeleting] = useState(false);

  async function setStatus(status: AppStatus) {
    if (!app || status === app.status) return;
    setBusy(status);
    try {
      await apiSend(`/api/applications/${app._id}`, 'PATCH', { status });
      show(`${app.company} → ${STATUS_LABEL[status]}`, 'success');
      onSaved();
    } catch (e) {
      show(e instanceof Error ? e.message : 'Something went wrong', 'error');
    } finally {
      setBusy(null);
    }
  }

  async function del() {
    if (!app) return;
    setDeleting(true);
    try {
      await apiSend(`/api/applications/${app._id}`, 'DELETE');
      show('Application removed', 'default');
      onSaved();
    } catch (e) {
      show(e instanceof Error ? e.message : 'Something went wrong', 'error');
    } finally {
      setDeleting(false);
    }
  }

  return (
    <Sheet visible={visible && !!app} onClose={onClose} title={app?.company ?? 'Application'}>
      {app && (
        <View style={styles.sheetBody}>
          <Text style={styles.sheetSubtitle}>
            {app.role || '—'}
            {app.date ? `  ·  ${fmtDay(app.date)}` : ''}
          </Text>
          <View>
            <Text style={[textStyles.fieldLabel, styles.fieldLabelGap]}>Status</Text>
            <View style={styles.statusChipRow}>
              {STATUSES.map((s) => (
                <Chip key={s} active={app.status === s} onPress={() => setStatus(s)} disabled={busy !== null}>
                  {STATUS_LABEL[s]}
                </Chip>
              ))}
            </View>
          </View>
          <TwoTap
            label={deleting ? 'Deleting…' : 'Delete application'}
            confirmLabel="Tap again to delete"
            onConfirm={del}
            disabled={deleting}
          />
        </View>
      )}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  screenRoot: { flex: 1, backgroundColor: colors.void },
  ringLabel: { fontSize: 11, fontWeight: '800', color: colors.cream, ...textStyles.monoData },
  totalText: { fontSize: 12.5, color: colors.faint, fontWeight: '600' },
  filterRow: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  filterCount: { color: colors.faint },
  rowBorder: { borderBottomWidth: 1, borderBottomColor: colors.line },
  row: { flexDirection: 'row', alignItems: 'center', paddingVertical: spacing.md, minHeight: 44 },
  company: { fontSize: 14.5, fontWeight: '700', color: colors.cream },
  meta: { fontSize: 12, color: colors.ash, marginTop: 2 },
  statusPill: {
    flexShrink: 0,
    paddingHorizontal: spacing.md,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
  },
  statusPillText: { fontSize: 12, fontWeight: '700' },
  sheetBody: { gap: spacing.md, paddingBottom: spacing.md },
  sheetSubtitle: { fontSize: 13, color: colors.ash },
  fieldLabelGap: { marginBottom: spacing.xs },
  statusChipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
});
