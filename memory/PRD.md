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

## Smart Enhancement Idea
**Shareable focus journey**: weekly "your quiet wins" summary card the user can
screenshot and share — turns a private routine into gentle social proof without
turning the app into a feed.

## Notes
- Distraction blocker is in-app (visual lock + reminders). True system-level
  blocking requires a custom dev build (not Expo Go) and was deferred.
- All MongoDB documents use UUID `id` strings; `_id` is always excluded from
  responses to avoid ObjectId serialization issues.
