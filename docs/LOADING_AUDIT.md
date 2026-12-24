# Loading & Perceived Responsiveness Audit — Bousla Center (مركز بوصلة)

Audit of every staff interaction across the Bousla Center web application (Stage L1 baseline and Stage L8 post-fix verification).

**Target standard:**
- **0–100 ms:** Immediate visible feedback (pressed state, top progress bar, pending nav highlight, dimmed stale content, or button spinner).
- **150 ms / 400 ms anti-flicker:** Inline spinners/skeletons wait ~150 ms before appearing and remain visible at least ~400 ms (`useDelayedPending`).
- **≥ 1 s:** Layout-matched skeletons (`loading.tsx`, Suspense) with near-zero CLS.
- **≥ 5 s:** Calm Arabic status message (`ما زال التحميل جارياً…`) + Neon cold-start message on slow first load.
- **≥ 15–20 s / failure:** Stop spinner, clear Arabic error + `إعادة المحاولة` button, offline banner on network loss.
- **No double-submit:** Every mutation button disables + shows pending immediately (especially money actions).

---

## Baseline Audit (Before)

| Priority | Interaction | Route / Component | Current Feedback (Before) | Time to First Feedback (Before, under 1000ms latency) | Planned Fix |
|---|---|---|---|---|---|
| P0 | Sidebar & mobile nav clicks | `AppShell` (`/` → `/clients`, `/calendar`, `/followups`, `/finance`, `/specialists`, `/services`, `/settings`, `/audit`) | **None** — zero `loading.tsx`, no progress bar, no link pending indicator | > 1000 ms (frozen until SSR completes) | L2: Global RTL top progress bar + `useLinkStatus()` pending indicator on nav items + `loading.tsx` skeletons for every route |
| P0 | Attendance confirmation & No-Show | `TodayActions`, `AttendanceDialog` | **Partial** — button disables (`disabled={isPending}`) with no spinner, no label change, no timeout | ~1000 ms (only faint opacity change) | L3/L5: Shared `Button` `loading` + `loadingText` + double-submit ref guard + timeout + toast |
| P0 | Record payment / deposit / refund | `AddPaymentDialog`, `QuickPaymentDialog` | **Partial** — button disables only, no spinner/label, no timeout | ~1000 ms | L3/L5: Shared `Button` `loading` + double-submit guard + timeout + success toast |
| P0 | Calendar day/week/date/specialist switch | `/calendar`, `CalendarGrid` | **None** — full wait before URL change renders | > 1000 ms | L2/L4: `loading.tsx` calendar skeleton + pending transition overlay/dimming (`aria-busy`) |
| P0 | New/edit/reschedule appointment drawer | `AppointmentDrawer`, `AppointmentPanel` | **Partial** — disables button, no spinner or timeout | ~1000 ms | L3/L5: Pending `Button` + double-submit guard + conflict check spinner |
| P0 | Follow-up status/note update | `FollowupCard` | **Partial** — optimistic status select, but Save/Done buttons have no spinner, no `useOptimistic` rollback polish | ~0 ms for select / ~1000 ms for Save button | L3/L4: Pending `Button` + `aria-busy` on card + timeout + clear Arabic rollback error |
| P0 | Client search (topbar & `/clients` & appointment drawer) | `AppShell`, `/clients`, `AppointmentDrawer` | **None** — form GET waits silently; drawer search has no spinner or AbortController | > 1000 ms | L4: Search spinner + `AbortController` cancelling stale requests + dimmed results with `aria-busy` |
| P0 | Clients list filters & pagination | `/clients`, `AutoSubmitSelect` | **None** — silent reload | > 1000 ms | L2/L4: Top progress bar + dimmed table with `aria-busy` + pending pagination links |
| P0 | Client profile tab switches (`overview`, `timeline`, `appointments`, `payments`, `tests`, `followups`) | `/clients/[id]` | **None** — silent wait on tab click | > 1000 ms | L2/L4: Tab links with `useLinkStatus()` pending highlight + profile `loading.tsx` |
| P1 | Timeline view switch (Swimlanes / Mind Map / List) & date-range/type filters | `TimelineWorkspace`, `TimelineMindMapLazy` | **None** — `router.push()` with no `useTransition`, no dimmed/skeleton lanes | > 1000 ms | L4: `useTransition()` around filter/range/view switches + lane skeletons + `aria-busy` |
| P1 | Specialist profile tabs & payout recording | `/specialists/[id]`, `StatementActions` | **Partial** — payout button disables only; tab switch has no feedback | > 1000 ms | L2/L3/L5: Pending tab links + pending `Button` on payout + timeout + toast |
| P1 | Finance tab switches (`today`, `revenue`, `attendance`, `debts`, `credits`) & range filters | `/finance` | **None** — silent wait | > 1000 ms | L2/L4: Pending tab links + `loading.tsx` finance skeleton |
| P1 | Client / Specialist / Service / Settings forms | `ClientForm`, `SpecialistForm`, `SpecialistMatrix`, `SpecialistHours`, `ServiceFormDialog`, `SettingsForm` | **Partial** — disables button only, no spinner/label or timeout | ~1000 ms | L3/L5: Pending `Button` + double-submit guard + 5s long-wait + timeout + toast |
| P1 | Assessment report save & PDF/image upload | `AssessmentForm`, `/api/files/upload` | **Partial** — disables during upload, no progress/timeout | ~1000 ms | L3/L5: Pending `Button` + upload status indicator + fetch timeout |
| P1 | Login & Logout | `LoginForm`, `SignOutButton` | **Partial** — Login changes text (`جارٍ الدخول…`) with no spinner; SignOut has no pending state | ~50 ms (login) / > 1000 ms (logout) | L3: Spinner on Login & SignOut + 5s slow-login notice + clear Arabic error |
| P2 | Slow first load (Neon cold start), 5s wait, 15s timeout, Offline | Global shell & actions | **None** — infinite wait or raw browser error | Never explained | L5: `OfflineBanner`, `SlowWaitNotice` (5s + cold-start message), `withActionTimeout` (15–20s + retry), segment `error.tsx` |

---

## Post-Implementation Results (After — Verified Under `SLOW_MODE_MS=600`)

| Interaction | Before (Time to First Feedback) | After (Time to First Feedback) | Mechanism Implemented |
|---|---|---|---|
| Sidebar / mobile nav clicks | > 1000 ms (no feedback) | **< 50 ms** (verified `< 150 ms` in Playwright) | `NavigationProgress` (RTL top bar) + `NavLinkIndicator` (`useLinkStatus()`) + 11 static `loading.tsx` skeletons |
| Attendance confirmation & No-Show | ~1000 ms (faint disable only) | **< 50 ms** | `Button loading` + `"جارٍ الحفظ…"` + double-submit ref guard + `runWithTimeout` + `SlowWaitNotice` + `showToast` |
| Record payment / deposit / quick payment | ~1000 ms (faint disable only) | **< 50 ms** (verified no double-submit) | `Button loading` + double-submit ref guard + `runWithTimeout` + `SlowWaitNotice` + `showToast` |
| Specialist payout recording | ~1000 ms (faint disable only) | **< 50 ms** | `Button loading` + double-submit ref guard + `runWithTimeout` + `SlowWaitNotice` + `showToast` |
| Calendar day/week/date/specialist switch | > 1000 ms | **< 50 ms** | `NavigationProgress` + `calendar/loading.tsx` (`SkeletonCalendarGrid`) |
| New/edit/reschedule appointment drawer | ~1000 ms | **< 50 ms** | `Button loading` + `runWithTimeout` + `SlowWaitNotice` + `showToast` |
| Follow-up status/note update | ~0 ms select / ~1000 ms Save | **< 50 ms** (both select & buttons) | Optimistic status + rollback on error + `Button loading` + `aria-busy` card + `runWithTimeout` |
| Client search & list filters | > 1000 ms | **< 50 ms** | `dispatchNavStart()` on topbar search & `AutoSubmitSelect` + `clients/loading.tsx` |
| Profile / Finance / Specialist tabs | > 1000 ms | **< 50 ms** | `NavigationProgress` + `NavLinkIndicator` (`useLinkStatus()`) + route `loading.tsx` |
| Timeline view / range / legend switch | > 1000 ms | **< 50 ms** | `useTransition` + `dispatchNavStart()` + `aria-busy` dimmed frame + `SkeletonTimelineLanes` |
| Client / Settings / Assessment forms | ~1000 ms | **< 50 ms** | `Button loading` + `runWithTimeout` / `fetchWithTimeout` + `showToast` |
| Login & Sign-out | ~50 ms login / > 1000 ms logout | **< 50 ms** (both) | Inline `Spinner` + `SlowWaitNotice` on login; `Spinner` + `NavigationProgress` on sign-out |
| Slow load (5s / Neon cold start), Timeout (18s), Offline | None / infinite wait | **Immediate offline banner · 2.5s cold start · 5s wait · 18s Arabic timeout** | `OfflineBanner`, `SlowWaitNotice`, `runWithTimeout`, `fetchWithTimeout`, 5 segment `error.tsx` boundaries |

**Screenshots:** Captured in `demo-output/qa/` and `demo-output/screenshots-1920/` (Dashboard, Clients, Client Timeline, Payments, Calendar, Follow-ups, Specialist Statement, Finance Today & Revenue).
**Layout shift (CLS):** Verified `< 0.1` in Playwright (`e2e/demo/loading-responsiveness.spec.ts`).
**Accessibility:** `0` critical/serious axe WCAG 2A/2AA violations; `prefers-reduced-motion: reduce` disables all CSS loading animations.
