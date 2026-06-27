# ZenFocus — Product Requirements

## Overview
A calm, minimalist student productivity mobile app (Expo + FastAPI + MongoDB)
that combines a configurable Pomodoro timer, an in-app distraction blocker,
a to-do list, focus-session tracking, and motivational quotes — all behind a
simple email/password account that syncs everything to the cloud.

## Core Features
- **Auth**: email + password signup/login with JWT, secure token storage
  (Expo SecureStore on native, AsyncStorage on web).
- **Pomodoro timer**: focus / short break / long break modes with user-set
  durations and a configurable "sessions before long break" cycle. Motivational
  quote rendered in the timer place (rotates each session) — 50 bundled curated
  quotes, offline.
- **Distraction blocker (in-app focus mode)**: per-user list of blocked apps
  (Instagram, YouTube, TikTok, Facebook, Twitter/X, Snapchat, Reddit by default)
  with toggle on/off, add custom apps, delete. A "Deep Focus" toggle in the
  Focus tab signals intent for upcoming native blocking.
- **Tasks**: add / toggle complete / delete to-do items, ordered by created_at.
- **Stats**: total focus minutes, total sessions, current streak, last 7-day
  bar chart.
- **Buddy (virtual pet)**: every completed focus session feeds the pet
  `duration_minutes` XP and one treat. Spend treats with the Feed button for
  +5 bonus XP. Pet levels up on a 50·n curve (Baby → Kid → Teen → Wise) and
  unlocks new coat colours (Lavender L2, Peach L4) and accessories (Glasses
  L3, Crown L7). Pet has a mood derived from recent focus + tokens and shows
  a contextual speech bubble. Renameable.
- **Settings**: change Pomodoro durations, view account, log out.

## Tech Stack
- Backend: FastAPI, Motor (MongoDB async), JWT (python-jose), bcrypt (passlib).
- Frontend: Expo SDK 54, expo-router file-based tabs, react-native-safe-area-context,
  expo-haptics, expo-linear-gradient, Feather icons.
- Design: calm pastels (lavender / mint / peach on cream) per `design_guidelines.json`.

## Key API Endpoints (all under `/api`)
- `POST /auth/signup`, `POST /auth/login`, `GET /auth/me`
- `GET/POST/PATCH/DELETE /tasks`
- `GET/POST /sessions`, `GET /sessions/stats`
- `GET/POST/PATCH/DELETE /blocked-apps`
- `GET/PUT /settings`
- `GET /pet`, `POST /pet/feed`, `PATCH /pet`

## Smart Enhancement Idea
**Shareable focus journey**: weekly "your quiet wins" summary card the user can
screenshot and share — turns a private routine into gentle social proof without
turning the app into a feed.

## Notes
- **In-app Focus Lock** (`/focus-lock` full-screen modal) handles deep-focus sessions:
  takes over the entire app, runs its own countdown anchored to a wall-clock
  timestamp (resilient to backgrounding), shows a calm breathing ring, the
  current motivation quote, and the list of "Quietly locked" apps. Optional
  **Strict mode** disables a one-tap exit — user must hold a button for 3 s.
- **`src/lib/nativeBlocker.ts`** is a graceful bridge to a future Android
  AccessibilityService. In Expo Go and on iOS it returns `available = false`
  and silently no-ops; on a custom Android build that registers an
  `AppBlocker` native module, it forwards `setBlockedPackages` / `startBlocking`
  / `stopBlocking` calls. `PACKAGE_HINTS` maps default icon_keys → real
  Android package names.
- Real system-level blocking still requires a custom Android dev build:
  needs an `AccessibilityService` (Kotlin) + manifest entry + config plugin,
  shipped via Emergent Publish. iOS equivalent is Apple's Screen Time
  entitlement (not realistic for indie apps); fallback is deep-linking to
  iOS Focus Mode.
- All MongoDB documents use UUID `id` strings; `_id` is always excluded from
  responses to avoid ObjectId serialization issues.
