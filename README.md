# NARCO PROTOCOL — Mobile

Native iOS + Android app for the NARCO PROTOCOL habit / job-hunt discipline dashboard,
built with **Expo + React Native + TypeScript** (expo-router).

It is a **thin client** over the existing hosted backend — it shares the **same API and the
same MongoDB** as the web app, so your account and all your data are identical on web and mobile.

- **Backend:** `https://habit.ridhamgoyal.cloud` (the [narco-protocol](https://github.com/ridhamxdev/narco-protocol) Next.js app). No separate backend or database.
- **Auth:** JWT Bearer token stored in `expo-secure-store` (same credentials as the website).

## Features (parity with web)

- **Today** — day score, perfect-day streak, the protocol checklist (log-to-tick), applications,
  call-backs, quality time, food log (macros), gym, game leash, sleep, and the **quit-smoking** counter.
- **Optional time ranges** ("from → to") on Gym, Game and Targets — duration auto-computed, locked once saved.
- **Calendar** — month grid coloured by day score; today is editable, **past days are a read-only locked record**.
- **Progress** — score trend, conquest heatmap, applications, nutrition, gym, game, **cigarettes/day**, sleep & clean-eating strips, streaks, full data table + CSV share.
- **Pipeline** — job applications with status tracking.
- **Settings** — rules, habits, mail reminders, season, and the quit-smoking toggle (hides the tracker and its data everywhere).

## Run

```bash
npm install
npx expo start        # then press i (iOS) / a (Android), or scan with Expo Go
```

## Structure

- `app/` — expo-router routes: `login`, `(tabs)/{index,calendar,pipeline,progress,settings}`
- `theme/tokens.ts` — the design system (colors, spacing, text styles)
- `lib/api.ts` — API client, auth context, `useApi` hook
- `components/` — `ui` (primitives), `charts` (SVG), `logging` (time range), `editors` (loggers)

See `SPEC.md` for the full design + API contract.
