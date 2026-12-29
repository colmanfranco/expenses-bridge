---
phase: 01-live-tricount-expenses
plan: 06
subsystem: ui
tags: [react, zustand, tanstack-query, localstorage, stale-while-revalidate, vitest, intl]

requires:
  - phase: 01-live-tricount-expenses
    provides: "Plan 01-02: fetchSnapshot/ApiError, errorMessage copy, PasteBox, App shell, in-process proxy dom test harness"
provides:
  - "src/state/appStore.ts: Zustand persist store eb:app (version 1) holding only activeToken"
  - "src/storage/snapshotCache.ts: disposable eb:snap:<token> cache behind a StoragePort, zod-validated, invalid entries dropped"
  - "src/data/useSnapshot.ts: TanStack Query hook with cache initialData, background refetch, no retry, token remembered only after a successful load"
  - "StaleBanner (D-07), Header with title, members, refresh cooldown, last-updated age and Cambiar (D-02, D-03, D-06, D-21)"
  - "src/domain/format.ts formatAge and src/hooks/useNow.ts"
affects: [01-05, 01-07, phase-02]

actuals:
  tokens: 30000
  tasks: 3
  commits: 5
plan_head_before: 2071a53cc2c04d5911df5468e6eb202bab686ead
plan_head_after: 7fae5ce7a98fe889b6726093fd31529674592d5e

tech-stack:
  added: []
  patterns:
    - "Remembered token and cache write happen inside queryFn, never in an effect"
    - "Cooldown re-enable is a setTimeout scheduled at the press, independent of the 1 s clock tick"
    - "Reading queryFn's signal makes TanStack abort a load whose token was left; the aborted load skips remembering"
    - "Dom tests under Vitest fake timers need a stubbed global jest.advanceTimersByTime so Testing Library's async wrapper drains"

key-files:
  created:
    - src/state/appStore.ts
    - src/storage/snapshotCache.ts
    - src/data/useSnapshot.ts
    - src/domain/format.ts
    - src/hooks/useNow.ts
    - src/features/expenses/StaleBanner.tsx
    - src/features/expenses/Header.tsx
    - src/features/expenses/Header.dom.test.tsx
    - tests/storage/snapshotCache.test.ts
    - tests/domain/format.test.ts
  modified:
    - src/App.tsx
    - src/App.dom.test.tsx
    - src/i18n/es.ts

key-decisions:
  - "A refresh that finishes after Cambiar must not re-remember the dropped token: queryFn reads its signal and skips setActiveToken when aborted"
  - "formatAge treats an unparseable or future fetchedAt as 'hace unos segundos' (NaN fails the >= 60 s test, so Intl never receives NaN)"
  - "snapshotKey builds from a SNAPSHOT_PREFIX constant ('eb:snap:') to satisfy both the plan's literal grep and Biome's template-literal rule"

requirements-completed: [DATA-01, DATA-06, DATA-08]

coverage:
  - id: D1
    description: "Opening the app with a remembered tricount shows the saved data immediately, refetches in the background and swaps in fresh data quietly; fresh data is written back to eb:snap:<token>"
    requirement: DATA-01
    verification:
      - kind: integration
        ref: "src/App.dom.test.tsx#(d) shows the remembered tricount at once and swaps in fresh data quietly"
        status: pass
    human_judgment: false
  - id: D2
    description: "A tricount is remembered in eb:app only after a successful load and reopens without the paste box; a token the proxy rejects is never remembered"
    requirement: DATA-01
    verification:
      - kind: integration
        ref: "src/App.dom.test.tsx#(e) remembers a token after a successful load and reopens without the paste box"
        status: pass
      - kind: integration
        ref: "src/App.dom.test.tsx#(f) never remembers a token the proxy rejects"
        status: pass
    human_judgment: false
  - id: D3
    description: "The snapshot cache is keyed by the token verbatim, case-sensitive, and discards unparseable, wrong-version and schema-invalid entries; a failing setItem returns false without throwing"
    requirement: DATA-01
    verification:
      - kind: unit
        ref: "tests/storage/snapshotCache.test.ts"
        status: pass
    human_judgment: false
  - id: D4
    description: "No Tricount credential (app UUID, device token, session token) is stored in localStorage"
    requirement: DATA-01
    verification:
      - kind: integration
        ref: "src/App.dom.test.tsx#(g) stores no Tricount credential in localStorage"
        status: pass
    human_judgment: false
  - id: D5
    description: "When a refresh fails with data on screen, a yellow banner states the Spanish reason and the data age and the data stays usable; a 429 is never retried automatically"
    requirement: DATA-06
    verification:
      - kind: integration
        ref: "src/App.dom.test.tsx#when Tricount fails > keeps cached data and explains a 429 with the data age, without retrying"
        status: pass
      - kind: integration
        ref: "src/App.dom.test.tsx#when Tricount fails > names TRICOUNT_USER_AGENT when Tricount rejects the app version"
        status: pass
    human_judgment: false
  - id: D6
    description: "With nothing saved, the same message replaces the data with a retry button that makes exactly one more request; first load shows 'Cargando gastos…'"
    requirement: DATA-06
    verification:
      - kind: integration
        ref: "src/App.dom.test.tsx#when Tricount fails > replaces the data with the message and a retry button when nothing is saved"
        status: pass
      - kind: integration
        ref: "src/App.dom.test.tsx#when Tricount fails > shows a loading state while the remembered tricount loads for the first time"
        status: pass
    human_judgment: false
  - id: D7
    description: "formatAge floors with Intl.RelativeTimeFormat('es', short): under 60 s or future gives 'hace unos segundos', 60 s 'hace 1 min', 1 h 59 min 'hace 1 h', 26 h 'ayer', never 'hace 0 min'"
    requirement: DATA-06
    verification:
      - kind: unit
        ref: "tests/domain/format.test.ts"
        status: pass
    human_judgment: false
  - id: D8
    description: "Header shows title, both member names, 'Actualizado hace X' from fetchedAt; refresh is disabled while fetching and for exactly 30 000 ms after a press, including an off-tick press"
    requirement: DATA-08
    verification:
      - kind: unit
        ref: "src/features/expenses/Header.dom.test.tsx#Header"
        status: pass
    human_judgment: false
  - id: D9
    description: "Cambiar returns to the paste box, sets activeToken to null and leaves eb:snap:<token> in localStorage; a refresh finishing after Cambiar does not re-remember the token"
    requirement: DATA-01
    verification:
      - kind: integration
        ref: "src/features/expenses/Header.dom.test.tsx#Cambiar in the app"
        status: pass
    human_judgment: false
  - id: D10
    description: "Perceived instant load and the feel of the refresh button and header on a phone-width screen"
    requirement: DATA-08
    verification: []
    human_judgment: true
    rationale: "Plan task 3 marks this as a human check (npm run dev, reload, press refresh twice, Cambiar); no automated test asserts perceived speed or layout"

duration: 4min
completed: 2026-12-29
status: complete
---

# Phase 1 Plan 06: Remembered tricount, stale banner and header Summary

**Remembered tricount with stale-while-revalidate (eb:app token plus zod-validated eb:snap cache), a D-07 yellow banner with reason and data age, and a header with a timeout-scheduled 30 s refresh cooldown, "Actualizado hace X" and Cambiar**

## Performance

- **Duration:** 4 min
- **Started:** 2026-12-29T16:12:19Z
- **Completed:** 2026-12-29T16:16Z
- **Tasks:** 3 (1 tracer, 2 TDD)
- **Files modified:** 13 (10 created, 3 modified, plus the plan's test files)

## Accomplishments
- Reopening the app with a remembered tricount shows the saved snapshot at once and refreshes it quietly in the background; the token is remembered only after a successful load and a rejected token never is.
- The snapshot cache is separate from app state, keyed by the token verbatim, and any unreadable or invalid entry is dropped instead of breaking the app.
- A failed refresh keeps the last data on screen under a yellow Spanish banner stating the reason and the data age; with no saved data the message replaces the data and offers a retry. A 429 is never retried automatically.
- Header with title, both member names, a refresh button disabled while fetching and for exactly 30 s after a press (re-enable is a timeout scheduled at the press), "Actualizado hace X" and Cambiar, which leaves every stored key of the previous token.

## Task Commits

1. **Task 1: Tracer, remembered tricount with instant cached open** - `2605aa5` (feat)
   - Tracer feedback gate: `blocking-human` not declared, `<verify>` automated-only, so it was re-run end to end (dom, node, typecheck, lint all exit 0) before expansion. Logged: tracer verified end-to-end, expanding.
2. **Task 2: Failure banner, no-data message, first-load state (TDD)**
   - RED - `564fdf2` (test)
   - GREEN - `1684af6` (feat)
3. **Task 3: Header with cooldown and Cambiar (TDD)**
   - RED - `b8a7f9b` (test)
   - GREEN - `7fae5ce` (feat)

**Plan metadata:** committed separately (docs: complete plan)

## Files Created/Modified
- `src/state/appStore.ts` - persisted `activeToken` only (eb:app, version 1)
- `src/storage/snapshotCache.ts` - StoragePort, snapshotKey, readSnapshot, writeSnapshot
- `src/data/useSnapshot.ts` - query hook, cache write and token remembering inside queryFn
- `src/domain/format.ts` - `formatAge`
- `src/hooks/useNow.ts` - interval clock for the age label
- `src/features/expenses/StaleBanner.tsx`, `Header.tsx` - D-07 banner and D-02/D-06 header
- `src/App.tsx` - wires remembered token, loading, no-data panel, banner and header
- `src/i18n/es.ts` - banner, no-data, refresh, updated, change and cooldown copy
- `tests/storage/snapshotCache.test.ts`, `tests/domain/format.test.ts`, `src/App.dom.test.tsx`, `src/features/expenses/Header.dom.test.tsx` - tests

## Decisions Made
- Dropped-token race: `queryFn` reads `signal` and skips `setActiveToken` when aborted, so a background refresh that finishes after Cambiar cannot re-remember the token (verified: removing the guard fails the new test).
- `formatAge` uses `!(elapsed >= 60 000)` so NaN and future timestamps map to the seconds label and `Intl` never receives NaN.
- `snapshotKey` uses a `SNAPSHOT_PREFIX` constant so the plan's literal `'eb:snap:'` grep holds while Biome's template-literal rule passes.

## TDD record
- **Task 2 RED:** four new `App.dom.test.tsx` cases failed on their planned assertions (`expected '' to contain 'No se pudo actualizar'`, and so on); `format.test.ts` failed because `format.ts` did not exist yet. **GREEN:** all pass. REFACTOR: none.
- **Task 3 RED:** with a stub `Header` returning null, the 7 new cases failed on missing heading/button/text. **GREEN:** 18/18 dom tests pass. REFACTOR: none.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] A refresh finishing after Cambiar re-remembered the dropped token**
- **Found during:** Task 3 (reviewing the Cambiar flow against D-03)
- **Issue:** `queryFn` always called `setActiveToken(token)` after a successful fetch, so a background refresh still in flight when the user pressed Cambiar would restore the remembered token and undo it.
- **Fix:** `queryFn` takes `{ signal }` and only remembers the token when the signal is not aborted (TanStack aborts it when the token is left). Added a test that resolves the fetch after Cambiar.
- **Files modified:** `src/data/useSnapshot.ts`, `src/features/expenses/Header.dom.test.tsx`
- **Verification:** the new test fails without the guard and passes with it.
- **Committed in:** `7fae5ce`

**2. [Rule 3 - Blocking] User-event hung under Vitest fake timers**
- **Found during:** Task 3 (GREEN run)
- **Issue:** two Header tests using `userEvent.setup({ advanceTimers })` timed out: Testing Library's async wrapper only drains under fake timers when it detects a global `jest`.
- **Fix:** `vi.stubGlobal('jest', { advanceTimersByTime: vi.advanceTimersByTime })` in the Header tests (unstubbed in `afterEach`).
- **Files modified:** `src/features/expenses/Header.dom.test.tsx`
- **Committed in:** `7fae5ce`

**3. [Rule 3 - Blocking] Typecheck error in the RED test commit**
- **Found during:** Task 3 (RED commit)
- **Issue:** `vi.fn()` mocks were typed `Mock<Constructable | Procedure>`, not assignable to `() => void`, so `b8a7f9b` does not typecheck (lint and the RED failures were fine).
- **Fix:** typed the mocks `Mock<() => void>` in the GREEN commit.
- **Files modified:** `src/features/expenses/Header.dom.test.tsx`
- **Committed in:** `7fae5ce`

---

**Total deviations:** 3 auto-fixed (1 bug, 2 blocking)
**Impact on plan:** one small correctness fix inside this plan's own hook, two test-harness fixes. No scope creep.

## Issues Encountered
- The RED commit for Task 3 includes a stub `Header` (returns null) so the test file imports and fails on assertions rather than on a missing module; it is replaced in the GREEN commit and is not a shipped stub.
- Orchestrator-owned `.planning/config.json` and untracked `.planning/state.json` were left out of every commit.

## Authentication Gates
None.

## Known Stubs
None. The Task 3 RED `Header` stub was replaced by the real component in the next commit.

## Threat Flags
None beyond the plan's threat model. T-01-21 (only token and slim snapshot persisted, credential strings asserted absent), T-01-22 (zod validation on read, invalid entries removed), T-01-23 (banner states reason and age, header shows 'Actualizado hace X'), T-01-24 (`retry: false`, no focus/reconnect refetch, 30 s cooldown) are covered by tests.

## User Setup Required
None - no external service configuration required.

## Next Phase Readiness
- Plan 01-05 (human-gated, deployment with real credentials) runs next; the human check in this plan's task 3 (`npm run dev`, reload, refresh twice, Cambiar) is still open and belongs to end-of-phase verification.
- Plan 01-07 and Phase 2 can build the expenses list under `Header`; tags will persist under their own key, separate from `eb:app` and `eb:snap:*`.
- Carried assumption (flagged in the plan): one remembered tricount at a time; other tokens' snapshots stay in localStorage after Cambiar and are reused if pasted again. "Actualizado hace X" reflects the proxy's `fetchedAt`, so a response from the proxy's 30 s cache shows its real age.

## Self-Check: PASSED

- All created files exist on disk; commits `2605aa5`, `564fdf2`, `1684af6`, `b8a7f9b`, `7fae5ce` are ancestors of HEAD (measured count from the plan ledger: 5).
- Plan verification: `npx vitest run` (12 files, 142 tests), `npm run typecheck`, `npm run lint` all exit 0; `src/data/useSnapshot.ts` contains no `useEffect`; the only effects added are the interval in `useNow.ts` and the unmount cleanup in `Header.tsx`.
- Acceptance greps for all three tasks pass.

---
*Phase: 01-live-tricount-expenses*
*Completed: 2026-12-29*
