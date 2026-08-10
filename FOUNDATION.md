# FOUNDATION.md — NARCO PROTOCOL Mobile

Contract for everything the foundation agent built. Other agents build the
Today / Calendar / Pipeline / Progress / Settings screen **bodies** on top of
this — do not change the exported prop shapes below without updating this
file and grepping for existing usages first.

Scaffold: Expo SDK 57, expo-router (file routes), TypeScript strict mode,
`npx tsc --noEmit` is clean. App name **NARCO PROTOCOL**, slug
`narco-protocol-mobile`. Entry is `expo-router/entry` (there is no
`App.tsx`/`index.ts` — routes live under `app/`).

```
app/
  _layout.tsx          root layout: providers + auth gate (Stack.Protected)
  login.tsx             fully built Login screen
  (tabs)/
    _layout.tsx          bottom Tabs: Today, Calendar, Pipeline, Progress, Settings
    index.tsx             Today — PLACEHOLDER (renders <Text>Today</Text> in ScreenScroll)
    calendar.tsx           Calendar — PLACEHOLDER ("coming soon" Card)
    pipeline.tsx           Pipeline — PLACEHOLDER ("coming soon" Card)
    progress.tsx           Progress — PLACEHOLDER ("coming soon" Card)
    settings.tsx           Settings — PLACEHOLDER ("coming soon" Card)
theme/tokens.ts          colors, spacing, radii, rampStops, textStyles, cardShadow, MIN_TAP
lib/api.ts                API client, AuthContext/useAuth, useApi<T>
components/ui.tsx         shared primitive kit (Card, Button, Chip, ...)
components/charts.tsx     SVG chart primitives (react-native-svg)
components/logging.tsx    TimeRange / TimeRangeTag helpers for Gym/Game/Targets
babel.config.js           babel-preset-expo + react-native-worklets/plugin (reanimated 4 needs this)
```

Installed but not required for the foundation itself: `react-native-svg`,
`expo-secure-store`, `lucide-react-native`, `react-native-safe-area-context`,
`react-native-reanimated` + `react-native-worklets` + `react-native-gesture-
handler` (pulled in transitively by expo-router's native-stack/bottom-tabs —
not used directly by any component here, which sticks to RN's built-in
`Animated` API so screens don't have to think about worklets).

---

## theme/tokens.ts

```ts
import { colors, spacing, radii, rampStops, textStyles, cardShadow, MIN_TAP, tokens } from '../theme/tokens';
```

- `colors` — exact hex values from SPEC.md (`void, panel, panel2, well, line,
  linehi, gold, goldhi, golddeep, cream, ash, faint, blood, blooddim, moss,
  inkbtn, inkbtnText`) plus three derived composites used by the primitives:
  `goldSoft` (`rgba(217,164,65,0.14)`, active chip bg / area fill), `goldGlow`
  (focus ring), `shadow`. **Never hard-code a hex value in a screen — import
  from here.**
- `spacing` — `{ xs:4, sm:8, md:12, lg:16, xl:20, xxl:24, xxxl:32, huge:40 }`.
- `radii` — `{ sm:8, input:10, button:10, card:14, pill:999 }`.
- `rampStops` — `{ pct, color }[]` amber ramp (0→#EFE6D2 … 100→#7D5A1A), the
  raw data behind `rampColor()` in charts.tsx and the Calendar month grid.
- `textStyles.displayNum` / `.monoData` / `.ledgerHead` / `.fieldLabel` —
  spread onto a `<Text style={[textStyles.X, {color: ...}]}>`. All numeric
  presets use `fontVariant:['tabular-nums']`.
- `cardShadow` — platform-correct shadow object, already applied inside
  `Card`; only import it directly if you're building a custom container.
- `MIN_TAP = 44` — native minimum tap target height.

## lib/api.ts

```ts
import { apiGet, apiSend, login, logout, getToken, AuthProvider, useAuth, useApi, ApiError, API_BASE } from '../lib/api';
```

- `API_BASE = 'https://habit.ridhamgoyal.cloud'`.
- `getToken(): Promise<string|null>` — reads the persisted bearer token.
  Callable outside React.
- `apiGet<T>(path: string): Promise<T>` — authed GET, JSON-parsed, throws
  `ApiError` (has `.status`) on non-2xx or network failure.
  Example: `const today = await apiGet<TodayPayload>('/api/today');`
- `apiSend<T>(path: string, method: 'POST'|'PUT'|'PATCH'|'DELETE', body?: unknown): Promise<T>`
  — authed write, JSON-stringifies `body`.
  Example: `await apiSend('/api/gym', 'POST', { type: 'push', minutes: 45 });`
- `login(email, password): Promise<User>` / `logout(): Promise<void>` —
  low-level actions (persist/clear token+user in SecureStore). Prefer
  `useAuth().signIn/signOut` from components; these exist for the provider
  itself and for non-component call sites.
- Any `401` from `apiGet`/`apiSend` clears the stored token and
  invokes the AuthProvider's internal unauthorized handler, which flips
  `useAuth().token` to `null` — the root layout's `Stack.Protected` guard
  then swaps to the Login screen automatically. Screens don't need to handle
  401 themselves beyond catching the thrown `ApiError` to show a toast.
- The public auth endpoints (`/api/auth/login`, `/api/auth/register`) are
  exempt: the server returns `401 {"error":"Wrong email or password"}` for
  bad credentials, so a 401 there throws an `ApiError` carrying the server's
  own message and leaves any stored token alone.

**AuthContext** — `AuthProvider` wraps the app root (already done in
`app/_layout.tsx`; do not wrap again).

```ts
const { token, user, ready, signIn, signOut } = useAuth();
```
- `token: string | null`
- `user: { id, name, email } | null` — cached from the last login.
- `ready: boolean` — true once the initial SecureStore read finished; the
  root layout already gates all rendering on this, so screens generally
  don't need to check it again.
- `signIn(email, password): Promise<void>` — throws `ApiError` on failure
  (catch it and show a toast; see `app/login.tsx` for the pattern).
- `signOut(): Promise<void>` — clears token/user. Use this for the Settings
  "Sign out" button.

**useApi** — GET + cache + pull-to-refresh, mirrors the web app's useApi:

```ts
const { data, error, loading, refreshing, refresh } = useApi<TodayPayload>('/api/today');
// or useApi<T>(null) to skip fetching (e.g. id not known yet)
```
- `data: T | null`
- `error: string | null` — human-readable message from a failed `ApiError`.
- `loading: boolean` — true only on first load / when `path` changes. Drive a
  full-screen `Skeleton` off this.
- `refreshing: boolean` — true while a `refresh()` call (e.g. from
  pull-to-refresh) is in flight, without clearing existing `data`.
- `refresh(): Promise<void>` — pass directly as `ScreenScroll`'s `onRefresh`.

Typical screen wiring:
```tsx
const { data, error, loading, refreshing, refresh } = useApi<TodayPayload>('/api/today');
return (
  <ScreenScroll refreshing={refreshing} onRefresh={refresh}>
    {loading ? <Skeleton height={120} /> : data ? <TodayBody data={data} /> : <EmptyState title={error ?? 'No data'} />}
  </ScreenScroll>
);
```

## components/ui.tsx

All components import from `'../components/ui'` (or `'../../components/ui'`
from inside `app/(tabs)/`).

- **`Card`** — `{ children, ...ViewProps }`. Paper-white bordered container
  (panel bg, 1px `line` border, radius 14, padding 16, subtle shadow).
  `<Card><Text>...</Text></Card>`
- **`Button`** — `{ children, variant?: 'gold'|'line'|'red'|'ghost', loading?, icon?, style?, textStyle?, ...PressableProps }`.
  `variant="gold"` is the dark primary CTA (default). `<Button onPress={submit}>Save</Button>`
- **`Chip`** — `{ children, active?: boolean, icon?, style?, ...PressableProps }`.
  Pill filter/toggle. `<Chip active={type==='push'} onPress={() => setType('push')}>Push</Chip>`
- **`Input`** — `TextInputProps & { label?: string, error?: string, containerStyle? }`.
  Well-bg text field with a gold focus glow. `<Input label="Company" value={v} onChangeText={setV} />`
- **`SectionHead`** — `{ icon?, title: string, aside?, style? }`. Card-top
  label row. `<SectionHead icon={<Target size={14} color={colors.golddeep} />} title="Targets today" aside={<Text>3/5</Text>} />`
- **`TickBox`** — `{ checked: boolean, onPress?, disabled?, size?=26, style? }`.
  Animated (spring) checkbox for check-habits and item completion.
  `<TickBox checked={item.done} onPress={() => toggleHabit(item.habitId)} />`
- **`Stepper`** — `{ value: number, onChange: (v:number)=>void, min?, max?, step?=1, formatValue?: (v:number)=>string, disabled?, style? }`.
  `−  value  +`. `<Stepper value={minutes} onChange={setMinutes} min={0} step={5} formatValue={(v) => `${v}m`} />`
- **`Toggle`** — `{ value: boolean, onValueChange: (v:boolean)=>void, disabled? }`.
  Gold-tinted `Switch` wrapper, e.g. the Settings "track smoking" toggle.
- **`StatRow`** — `{ items: { label, value, accent?: 'gold'|'blood'|'moss'|'default' }[], columns?=3, style? }`.
  Tile grid. `<StatRow items={[{label:'Gym', value: '45m', accent:'gold'}]} />`
- **`VaultRow`** — `{ segments: { done?: boolean, danger?: boolean }[], height?=8, style? }`.
  The Today "vault" segmented meter — one segment per protocol item, each
  animates its own fill (gold=done, well=pending, blooddim=danger) on mount
  / prop change. `<VaultRow segments={items.map(i => ({ done: i.done, danger: isDanger(i) }))} />`
- **`NumberTicker`** — `{ value: number, formatValue?: (n:number)=>string, duration?=500, style? }`.
  Animated numeral (tweens old→new value). `<NumberTicker value={score.pct} formatValue={(v) => `${v}%`} style={textStyles.displayNum} />`
- **`Stamp`** / **`StampGold`** — `{ children, style?, textStyle? }`. Small
  pill badge; `StampGold` is the amber "Day complete" variant.
- **`Sheet`** — `{ visible: boolean, onClose: () => void, title?: string, children? }`.
  Bottom-sheet modal (slide up, dim backdrop, tap-outside-to-close). Wrap
  form content, e.g. "Log a call".
- **`TwoTap`** — `{ label: string, confirmLabel?='Tap again to confirm', onConfirm: () => void, resetMs?=2500, disabled?, style? }`.
  Destructive two-tap confirm (erase-all-data in Settings).
  `<TwoTap label="Erase all data" confirmLabel="Tap again to erase" onConfirm={resetAll} />`
- **`EmptyState`** — `{ icon?, title: string, subtitle?, style? }`. Used by
  every placeholder screen; reuse for empty lists too.
- **`Skeleton`** — `{ width?=(number|'N%'), height?=16, radius?=6, style? }`.
  Pulsing placeholder box for first-load states.
- **`ToastProvider`** / **`useToast`** — mount `ToastProvider` once (already
  done in `app/_layout.tsx`, inside `AuthProvider`). `const { show } = useToast(); show('Saved', 'success')`
  — `type` is `'default'|'success'|'error'`, auto-dismisses after 3s.
- **`ScreenScroll`** — `{ children, refreshing?, onRefresh?, contentContainerStyle?, edges?=['top'], scrollRef?, hasFab? }`.
  `SafeAreaView` + `ScrollView` shell with `RefreshControl` wired up when
  `onRefresh` is passed. Use this as the outermost element of every tab
  screen body (see `app/(tabs)/index.tsx` for the reference wiring with
  `useApi`). Pass `hasFab` to reserve bottom padding so the last card clears
  a floating action button, and `scrollRef` to drive `useSectionJump`.
- **`ScreenHeader`** — `{ title, eyebrow?, right?, scrollY? }`. The fixed header
  every tab screen opens with. It owns the **top safe-area inset**, so the
  screen's `ScreenScroll` must be given `edges={[]}` or the inset is applied
  twice. Pass the same `scrollY` you gave `ScreenScroll` and the bottom hairline
  fades in as content slides underneath.
  ```tsx
  const scrollY = useRef(new Animated.Value(0)).current;
  <ScreenHeader title="Today" eyebrow={`Day ${dayNo} · ${fmtDay(date)}`} scrollY={scrollY}
    right={<Ring pct={score.pct} size={38}><Text>{score.pct}</Text></Ring>} />
  <ScreenScroll scrollY={scrollY} edges={[]}>…</ScreenScroll>
  ```
- **`Fab`** — `{ onPress, icon?, accessibilityLabel?, active?, style? }`.
  Circular floating action button pinned bottom-right. Render it as a
  **sibling** of `ScreenScroll` inside a `flex: 1` `View`, never as a child —
  otherwise it scrolls with the content:
  ```tsx
  <View style={{ flex: 1 }}>
    <ScreenScroll scrollRef={scrollRef} hasFab>…</ScreenScroll>
    <Fab active={open} onPress={() => setOpen(true)} />
    <ActionDrawer visible={open} onClose={() => setOpen(false)} actions={actions} />
  </View>
  ```
  `active` rotates the default Plus icon 45° so it reads as a close affordance.
- **`ActionDrawer`** — `{ visible, onClose, title?='Quick log', actions: DrawerAction[] }`.
  Bottom drawer of quick actions opened by the `Fab`. Each
  `DrawerAction` is `{ key, label, hint?, icon?, onPress }`; rows close the
  drawer before running `onPress`, so a scroll lands on a settled layout.
- **`useSectionJump(scrollRef)`** — returns `{ register, jumpTo }`. Wrap each
  jumpable card in `<View onLayout={register('game')}>` and call
  `jumpTo('game')` from a drawer action. Offsets are re-read on every layout
  pass, so they stay right as cards grow and shrink with the day's data.

All animated primitives (`TickBox`, `VaultRow`, `NumberTicker`, `Skeleton`,
`Sheet`, `Fab`) check `AccessibilityInfo.isReduceMotionEnabled()` internally
and jump straight to the end state when Reduce Motion is on — no extra work
needed in screens.

### Layout rules (learned the hard way)

React Native defaults every flex child to **`flexShrink: 0`** — unlike the web.
A row of `<Text>` siblings therefore does not shrink to fit; the overflowing
child is pushed past its parent's edge and reads as two elements overlapping.
When building a row:

- give the flexible element `flex: 1` **and** `minWidth: 0`;
- give every fixed element `flexShrink: 0`;
- add `numberOfLines` to any text that must stay on one line.

Never nest a **larger** `fontSize` inside a smaller `<Text>` — it inflates the
parent's line box and shifts the baseline on Android (the text visibly rides
upward). Use two siblings in a `flexDirection: 'row', alignItems: 'baseline'`
view instead; `SectionHead` and the Calendar percentage aside both do this.

## components/motion.tsx

Everything that moves, so timing and easing stay coherent. Only `transform` and
`opacity` are animated on the native driver (`Ring` is the one exception — SVG
stroke, single small node). Entrances use ease-out; nothing animates in from
`scale: 0`. Every component honours Reduce Motion.

- **`hap`** — fire-and-forget haptics, safe on web/simulator. Four verbs, kept
  deliberately narrow so taps don't all feel alike: `hap.tap()` (chips, drawer
  rows, FAB), `hap.tick()` (closing a protocol item — firmer, it's a real
  commit), `hap.success()` (perfect day only — reserved), `hap.warn()`.
  `TickBox`, `Chip`, `Fab` and `ActionDrawer` already call these; screens
  rarely need to.
- **`Reveal`** — `{ children, index?, step?=45, style? }`. Fades and lifts its
  child in on mount, offset by `index * step`. Runs **once per mount**, so a
  pull-to-refresh never re-plays it. `<Reveal index={3}><Card>…</Card></Reveal>`
- **`Ring`** — `{ pct, size?=34, stroke?=3.5, color?, trackColor?, children? }`.
  Circular meter that sweeps from 12 o'clock. `children` renders centred.
- **`Burst`** — `{ trigger: number }`. Radial particle burst anchored to its
  parent's centre; increment `trigger` to fire. Reserved for 100% days — a rare
  event is the one case that earns pure delight.
- **`usePressScale()`** — returns `{ style, onPressIn, onPressOut }` for an
  `Animated.View` that dips to 0.97 while pressed (spring, so an interrupted
  press keeps its velocity).
- **`useReduceMotion()`** — also re-exported from `components/ui`.

## components/momentum.tsx

- **`MomentumCard`** — `{ items, score, streak, preStart? }`. The "what is today
  worth" card on Today. Tapping the open protocol items simulates closing them
  and the projected score, meter and verdict update live.

  Its stakes mirror `perfectStreak()` in the web app's `lib/logic.js` exactly —
  **the streak counts perfect days only** (`total > 0 && pct === 100`), so a 99%
  day is worth precisely as much to it as a 0% day, and a day in progress
  doesn't break the chain until it rolls over below 100%. If that rule ever
  changes server-side, change `Verdict` here too or the card starts lying.

## components/charts.tsx

- **`rampColor(pct: number): string`** — maps 0–100 to the amber ramp from
  `theme/tokens.ts` (`rampStops`), interpolated. Used by `Heatmap` and
  should also back the Calendar month grid's day color bar.
- **`LineArea`** — `{ data: {label?, value}[], height?=140, target?: number, max?, min?=0, color?='#C98E2E', areaColor?='rgba(217,164,65,0.14)', formatValue?, style? }`.
  Line + area chart with optional dashed `target` line; touch-drag shows a
  readout label above the plot and a dashed vertical marker + dot at the
  nearest point. `<LineArea data={days.map(d => ({ label: d.date, value: d.pct }))} target={100} />`
- **`Bars`** — `{ data: {label?, value, over?}[], height?=120, target?, color?, overColor?='#c6453a', max?, gap?=4, formatValue?, style? }`.
  Thin rounded bars; `over: true` bars render in `overColor` (e.g. game
  minutes over the daily limit). Same touch-readout behavior as `LineArea`.
- **`Heatmap`** — `{ data: {date: string, pct: number}[], cellSize?=12, gap?=3, style? }`.
  Chronological (oldest first) data, auto-chunked into a 7-row (Sun–Sat)
  week grid aligned to the weekday of the first entry, colored via
  `rampColor(pct)`.
- **`DotStrip`** — `{ data: ('on'|'off'|'none')[], size?=12, gap?=6, style? }`.
  Row of status marks — filled square = on (gold), ✕ = off (red), dash =
  none (grey) — shape differs as well as color for accessibility. Used for
  sleep-on-time / clean-eating strips on Progress.

## components/logging.tsx

For the "optional time range" feature on Gym / Game / Targets (SPEC §3):

- **`rangeMin(start: string, end: string): number | null`** — pure helper,
  minutes between two `"HH:MM"` times, wrapping past midnight. Returns
  `null` if either is missing/malformed (not `HH:MM`).
- **`fmtMin(min: number): string`** — `"1h 30m"` / `"45m"` / `"2h"`.
- **`TimeRange`** — `{ value: { start: string, end: string }, onChange: (v) => void, disabled?, style? }`.
  Two `HH:MM` inputs ("From"/"To") with an auto-computed "Duration: 1h 30m"
  readout below once both are valid. Pass `disabled` once a range has been
  saved — SPEC says a saved range is **locked/immutable** (delete-and-relog
  to change), so the editor should stop rendering `TimeRange` (or render it
  disabled) after the first successful save and show `TimeRangeTag` instead.
- **`TimeRangeTag`** — `{ start: string, end: string, style? }`. Static
  read-only chip: clock icon + `"18:00 → 19:00 · 1h"`. Use this in the
  protocol checklist, Calendar day view, and anywhere a saved range is
  displayed but not edited.

## Auth flow summary

1. `app/_layout.tsx` wraps everything in `SafeAreaProvider` → `AuthProvider`
   → `ToastProvider`, then renders `RootNavigator`.
2. `RootNavigator` reads `useAuth()`. While `!ready` it shows a bare spinner
   (avoids flashing Login before the SecureStore read resolves). Once ready,
   a `Stack` with two `Stack.Protected` blocks shows either `login` (no
   token) or the `(tabs)` group (token present) — flipping `token` (via
   `signIn`/`signOut`/an internal 401) automatically swaps the visible
   screen, no manual `router.replace` needed.
3. `app/login.tsx` is fully built: email + password `Input`s, a password
   visibility toggle, a gold "Enter the protocol" `Button` (disabled until
   both fields are non-empty, shows a spinner while submitting), and
   `useToast().show(message, 'error')` on failed sign-in.
4. Every other authed request goes through `apiGet`/`apiSend`/`useApi`,
   which all attach `Authorization: Bearer <token>` automatically — screens
   never touch the token directly.

## What's intentionally left as placeholders

`app/(tabs)/index.tsx` (Today), `calendar.tsx`, `pipeline.tsx`,
`progress.tsx`, `settings.tsx` — bodies only, per the task split. The tab
bar, routing, auth gate, and every primitive/helper above are complete and
type-checked; build screen bodies directly on top of `ScreenScroll` +
`useApi` + `components/ui.tsx` + `components/charts.tsx` +
`components/logging.tsx`.
