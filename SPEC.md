# NARCO PROTOCOL — Mobile (React Native / Expo)

A native iOS + Android app that mirrors the existing Next.js web app 1:1 in look, feel and
features. It is a **thin client** over the already-hosted backend — no new backend.

- **API base URL:** `https://habit.ridhamgoyal.cloud`
- **Auth:** JWT Bearer. `POST /api/auth/login {email,password}` → `{ token, user:{id,name,email} }`.
  Store `token` in `expo-secure-store`. Send `Authorization: Bearer <token>` on every request.
  A `401` anywhere → wipe token, return to Login. (Register exists but signups are closed on
  this instance — Login is the real entry point.)
- **Stack:** Expo (SDK 52+), expo-router (file routes), TypeScript, react-native-svg for charts,
  @expo/vector-icons (Lucide via `lucide-react-native` preferred for parity), expo-secure-store,
  react-native-safe-area-context. NO external UI kit — rebuild the primitives to match tokens.
- **Design language:** clean, light, calm, "ledger" aesthetic. Amber gold accents on paper-white
  cards. Tabular numerals for all data. Generous spacing. Smooth spring animations
  (react-native `Animated`/`reanimated`) for ticks, number counters, the segmented meter.

## Design tokens (match exactly)

```
void     #f7f5f1   page background
panel    #ffffff   card background
panel2   #f2efe9
well      #f5f2ec   input / inset background
line      #e7e3da   hairline border
linehi   #d6d0c2   stronger border
gold     #d9a441   amber fill (meters, active)
goldhi   #8a5f1b   amber text / strong accent
golddeep #8a6a2f   amber text subtle (icons)
cream    #211d15   primary ink (text)
ash      #6e675a   secondary ink
faint    #6f6857   minor ink
blood    #b3362a   danger text
blooddim #c6453a   danger fill
moss     #5f7a4a
inkbtn   #211d15   primary button bg (dark), text #fbf9f5
```

- **Card:** bg panel, 1px line border, radius 14, padding 16, subtle shadow `0 1px 2px rgba(28,25,18,0.04)`.
- **Primary button (`btn-gold`):** dark `#211d15` bg, `#fbf9f5` text, radius 10, min-height 44 (native).
- **Line button:** panel bg, 1px linehi border, cream text.
- **Chip:** pill (radius 999), 1px line border, panel bg, text `#4a4438`, min-height 32. Active
  (`data-on`): bg `rgba(217,164,65,0.14)`, border gold, text goldhi.
- **Input:** well bg, 1px line border, radius 10, min-height 44, font-size 16, focus border gold
  + gold glow ring.
- **Section head:** small uppercase-ish label row, 13.5px weight 650 color `#4a4438`, gold icon 14px.
- **display-num:** weight 800, letter-spacing -0.02em, tabular-nums (big numerals: %, counts).
- **stamp:** small pill; `stamp-gold` = goldhi text on faint gold bg (e.g. "Day complete").
- **struck:** completed item — faint color + strikethrough line.
- Typeface: use a clean grotesque. System font is acceptable; if bundling, use "Archivo"
  (the web uses Archivo). All numbers tabular.

## Navigation (bottom tab bar, 5 tabs — match web sidebar order)

1. **Today** (Crosshair/target icon) — the dashboard, default tab
2. **Calendar** (calendar icon)
3. **Pipeline** (briefcase) — applications list (can be a lighter screen; reuse `/api/applications`)
4. **Progress** (bar-chart / book icon)
5. **Settings** (settings icon)

(Calls can live inside Today like the web, or as a 6th item — keep to 5 tabs; surface calls on Today.)

## The core concepts (IMPORTANT — these are new/changed features)

1. **Protocol day flips at 05:00 local**, not midnight. The server handles this; the client just
   shows what the API returns. "Today" = server's `date`.
2. **Log-to-tick:** an item is only "done" when logged. Game especially: it is NOT ticked by
   default — only once at least one session is logged AND total ≤ limit.
3. **Optional time ranges** ("from → to") on **Gym, Game, Targets**. Two time inputs; duration is
   auto-computed and shown. Once saved a range is **locked / immutable** (delete-and-relog to
   change). Show a small clock tag `18:00 → 19:00 · 1h`.
4. **Read-only history:** the Calendar lets you tap any day. **Today is editable**; **past days are
   a locked, read-only record** (show everything, no edit controls, a small lock note).
5. **Quit-smoking tracker:** per-day cigarette count. `+ Smoked` / `−` stepper on Today; shown in
   the calendar day view; trend + stats on Progress. Entirely gated by `settings.trackSmoking`
   (a toggle in Settings) — when off, hide the card and all its data everywhere.

## API endpoints (all JSON; all authed except login/register)

- `POST /api/auth/login` `{email,password}` → `{token, user}`
- `GET /api/today` → dashboard payload (see shape below)
- `GET /api/day?date=YYYY-MM-DD` → one day's full ledger (see shape)
- `GET /api/stats?days=90` → charts/table payload (see shape)
- `GET /api/settings` → `{ user:{id,name,email}, settings:{...}, habits:[...], mail:{configured} }`
- `PUT /api/settings` `{ name?, settings:{ appsTarget?, gameLimit?, bedTime?, tz?, trackSmoking?, personName?, startDate?, emailEnabled?, remindEmail?, morningTime?, eveningTime?, nagMin? } }`
- `POST /api/applications` `{ company, role?, date? }`  · list via `GET /api/applications`
- `POST /api/tasks` `{ title, start?, end?, date? }` · `PATCH /api/tasks/:id` `{done?|title?}` · `DELETE /api/tasks/:id`
- `POST /api/food` `{ meal, items, clean, oats, kcal, protein, carbs, fat, date? }` · `DELETE /api/food?meal=<m>&date=<d>`
- `POST /api/gym` `{ type, minutes, start?, end?, note?, date? }` · `DELETE /api/gym?date=<d>`
  (times are set only on first insert and locked; sending start/end later is ignored)
- `POST /api/game` `{ minutes }` OR `{ start, end }` (+ `game?`, `date?`) · `DELETE /api/game?id=<id>`
- `POST /api/sleep` `{ time, date? }` → `{ok, onTime}` · `DELETE /api/sleep?date=<d>`
- `POST /api/person` `{ person, minutes, date? }` · `DELETE /api/person?id=<id>`
- `POST /api/smoke` `{ delta }` (e.g. +1 / -1) OR `{ count }` (+`date?`) → `{ ok, count }` · `DELETE /api/smoke?date=<d>`
  (403 if trackSmoking is off)
- `POST /api/habits/:id/log` `{ toggle:true }` (check habits) OR `{ delta:1 }` (counter habits) (+`date?`)
- `POST /api/calls` `{ person, time, about? }` · `PATCH /api/calls/:id` `{done:true}`
- `POST /api/settings/reset` (erase all logs)

`date?` is an optional `YYYY-MM-DD`; omit to write to today. Past writes should never be issued by
the app (past days are read-only in the UI).

### `GET /api/today` payload shape
```jsonc
{
  "date":"2026-08-10","realDate":"2026-08-10","hhmm":"14:03","dayNo":1,
  "preStart":false,"startsOn":"2026-08-10","quote":"...","user":{"name":"Ridham"},
  "score":{"pct":0,"done":0,"total":8},
  "streak":{"current":0,"best":0},
  "items":[ // the protocol checklist (order matters)
    {"key":"apps","kind":"apps","name":"Applications","emoji":"🎯","done":false,"value":0,"target":10},
    {"key":"<id>","kind":"check","name":"Worship","emoji":"🙏","habitId":"<id>","done":false},
    {"key":"gym","kind":"gym","name":"Gym","done":false,"value":0,"detail":""},
    {"key":"oats","kind":"oats","name":"Oats breakfast","done":false},
    {"key":"clean","kind":"clean","name":"Clean fuel","done":false,"value":0,"target":2},
    {"key":"game","kind":"game","name":"Game discipline","done":false,"value":0,"target":120,"logged":false},
    {"key":"sleep","kind":"sleep","name":"Lights out","done":false,"value":"","target":"00:30"},
    {"key":"person","kind":"person","name":"Quality time","done":false,"value":0},
    {"key":"tasks","kind":"tasks","name":"Targets","done":false,"value":0,"target":0} // only if any target set
  ],
  "apps":{"count":0,"target":10,"recent":[{"_id","company","role","status"}]},
  "calls":{"overdue":[],"dueLater":[],"upcoming":[]}, // each {_id,person,phone,about,date,time,status}
  "tasks":[{"_id","title","done","start","end"}],
  "food":{"breakfast":{...}|undefined,...}, // FoodLog: {_id,items,clean,oats,kcal,protein,carbs,fat}
  "nutrition":{"kcal":0,"protein":0,"carbs":0,"fat":0},
  "gym":{"today":{"_id","type","minutes","start","end","note"}|null,"streak":0,"week":0},
  "game":{"minutes":0,"limit":120,"entries":[{"_id","minutes","start","end","game"}]},
  "sleep":{"target":"00:30","today":{"time","onTime"}|null,"last":{"date","time","onTime"}|null},
  "person":{"default":"","entries":[{"_id","person","minutes"}]},
  "smoking":{"track":true,"count":0},
  "settings":{"bedTime","gameLimit","appsTarget","personName","tz"}
}
```

### `GET /api/day?date=` payload shape
```jsonc
{
  "date":"2026-08-09","isToday":false,"pct":50,"done":4,"total":8,
  "items":[ /* same item shape as today, already scored for that day */ ],
  "sleepTarget":"00:30","personDefault":"","appsTarget":10,
  "detail":{
    "apps":[{"_id","company","role","status"}],
    "tasks":[{"_id","title","done","start","end"}],
    "food":{"breakfast":{...},...},
    "gym":{"_id","type","minutes","start","end","note"}|null,
    "game":{"entries":[{"_id","minutes","start","end"}],"minutes":0,"limit":120},
    "smoking":{"track":true,"count":0},
    "sleep":{"time","onTime"}|null,
    "persons":[{"_id","person","minutes"}],
    "calls":[{"_id","person","time","status"}],
    "nutrition":{"kcal","protein","carbs","fat"}
  }
}
```

### `GET /api/stats?days=` payload shape
```jsonc
{
  "days":[{"date","pct","done","total","apps","gymMin","gymType","gameMin","cigs",
           "sleep":-1|0|1,"sleepTime","clean":-1|0|1,"meals","tasksDone","tasksTotal",
           "kcal","protein","carbs","fat"}],
  "apps":{"total","byStatus":{"applied","replied","interview","offer","rejected"},"bestDay","thisWeek"},
  "streaks":[{"key","name","emoji","current","best"}], // includes {key:"perfect",name:"Perfect days"}
  "gym":{"weeks":[{"label","sessions","minutes"}]},
  "game":{"limit":120},
  "smoking":{"track":true,"total","thisWeek","smokeFreeDays","worstDay","perDay","cleanStreak"} // or {track:false}
}
```

## Screens — required content

**Login:** email + password, big "Enter the protocol" button, error toast. On success store token,
route to Today. Match the calm light aesthetic.

**Today:** Day header (Day N, big % ring/number, perfect-day streak chip, "Day complete" stamp at
100%, warm-up note if preStart). Segmented "vault" meter (one segment per protocol item; gold=done,
grey=not, red=danger e.g. game over limit / overdue call). Then cards:
- The protocol checklist (tap check-habits to toggle; computed items show value/target and deep-link
  to their editor card). Log-to-tick semantics.
- Targets today (add with optional time range; tick; delete; show time tag).
- Applications quick-add (company/role, count vs target meter, recent list).
- Call-backs (overdue pulse red, mark done, schedule a call).
- Quality time (person + 15/30/60 min chips).
- Food log (4 collapsible meals: items, clean/oily, oats chip, kcal/P/C/F).
- Gym (type chips push/pull/legs/cardio/full/sport/rest, minutes stepper OR from→to range, log/update, delete).
- Game time (segmented meter vs limit, +15/+30/+60 & custom & from→to window, entries as removable chips).
- Sleep (time picker, "by 00:30" target, on-time/late stamp).
- **Quit smoking** (only if `smoking.track`): count, `−` and `+ Smoked`, "smoke-free"/goal copy.

**Calendar:** month grid, each in-season day shows number + a color bar by `pct` (amber ramp:
0%→#EFE6D2, 26→#EFD49A, 51→#E4B45D, 76→#CE9231, 100→#7D5A1A). Prev/next month. Tap a day:
- Today → the editable stack (reuse Today's editors).
- Past day → **read-only history**: header with %, done/total, locked note; a stat-tile grid
  (Applications, Gym, Game, Sleep, Targets, Cigarettes); the protocol result list; and read-only
  detail sections (apps, targets w/ time tags, food, gym w/ time tag, game entries w/ times,
  quality time, smoking count, calls). No edit controls.

**Pipeline:** applications list (company, role, status), add form. (Lighter screen.)

**Progress:** range chips 30/90/180 + CSV/share. Charts (react-native-svg):
- Day score trend (line+area, target line 100%).
- Conquest heatmap (7-row week grid, amber ramp).
- Applications per day/week (bars).
- Nutrition (metric chips kcal/protein/carbs/fat → line).
- Gym sessions/week (bars, target 7).
- Game time/day (bars, red when over limit).
- **Cigarettes per day** (only if `smoking.track`): line + stat tiles (this week, avg/smoking day,
  worst day, smoke-free days, total) + clean streak.
- Sleep on-time + clean-eating dot strips.
- Streak tiles. Full data table (with Cigs column if tracking).

**Settings:** Identity (name, quality-time default person). The Rules (apps/day stepper, game leash
stepper, lights-out time, timezone, **Quit-smoking tracker toggle** with "hides it and its data
everywhere" note). Habits list (toggle active). Mail line (enabled, address, morning/evening times,
nag interval, test). The season (start date, erase-all-data two-tap confirm). Sign out.

## Chart marks (dataviz parity)
Thin marks, rounded ends, recessive dashed reference lines, text uses ink tokens (never the series
color), touch readout line above the chart instead of hover tooltips, shape+color for status
(don't rely on color alone). Amber line `#C98E2E`, area fill `rgba(217,164,65,0.14)`.

## Deliverable
- Runnable `npx expo start` app, iOS + Android. `npx tsc --noEmit` clean.
- Smooth, native-feeling interactions; safe-area aware; pull-to-refresh on data screens.
- Its own git repo (separate from the web app).
