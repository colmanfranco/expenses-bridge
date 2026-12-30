---
phase: 01-live-tricount-expenses
plan: 08
subsystem: ui
tags: [react, zustand, persist, localStorage, error-recovery, gap-closure]

requires:
  - phase: 01-live-tricount-expenses
    provides: "App shell, useSnapshot hook, snapshotCache and persisted appStore (plans 01-06, 01-07)"
provides:
  - "Cambiar button on the remembered-tricount error screen"
  - "Validated remembered token on load (persist merge with isValidToken)"
  - "browserStorage port that never throws, used by the store and the snapshot hook"
affects: [01-09, phase-01-verification]

actuals:
  tokens: 38000
  tasks: 2
  commits: 2

tech-stack:
  added: []
  patterns:
    - "Browser storage is reached only through the non-throwing browserStorage port"
    - "persist merge (not migrate) validates hydrated state, tolerating undefined on first visit"

key-files:
  created:
    - src/storage/browserStorage.ts
  modified:
    - src/App.tsx
    - src/state/appStore.ts
    - src/data/useSnapshot.ts
    - src/App.dom.test.tsx

key-decisions:
  - "src/storage/snapshotCache.ts was deliberately left unchanged. Storage errors are guarded at the browserStorage port, which readSnapshot, writeSnapshot and the store all receive. This satisfies the G-01-8 artifact entry 'getItem/removeItem not wrapped in try/catch' for snapshotCache.ts. The plan checker accepted this approach on 2026-12-30."
  - "persist uses merge, not migrate: zustand runs migrate only on a version mismatch, and a corrupted token still carries version 1."
  - "setActiveToken stays inside queryFn behind its signal.aborted guard; it is safe now because its write goes through the port. No React effect was added to useSnapshot.ts."

patterns-established:
  - "browserStorage port: resolve the storage global inside each call in try/catch, degrade to 'nothing stored'"

requirements-completed: [DATA-01, DATA-06]

coverage:
  - id: D1
    description: "A remembered tricount that fails to load with nothing saved shows Cambiar next to Actualizar; Cambiar returns to the paste box, clears only the remembered token and keeps every eb:snap entry"
    requirement: "DATA-01"
    verification:
      - kind: automated_ui
        ref: "src/App.dom.test.tsx#lets the user leave a remembered tricount that cannot load, keeping stored snapshots"
        status: pass
    human_judgment: false
  - id: D2
    description: "A corrupt remembered token (bad text, too short, not a string) is dropped on load and the paste box opens with no request; empty storage on a first visit rehydrates cleanly"
    requirement: "DATA-01"
    verification:
      - kind: automated_ui
        ref: "src/App.dom.test.tsx#drops a remembered token that is %s and opens on the paste box without a request"
        status: pass
      - kind: automated_ui
        ref: "src/App.dom.test.tsx#rehydrates empty storage on the first visit and opens on the paste box without a request"
        status: pass
    human_judgment: false
  - id: D3
    description: "Blocked browser storage (SecurityError) never blanks the page: a remembered token in memory still loads and a pasted link still loads"
    requirement: "DATA-06"
    verification:
      - kind: automated_ui
        ref: "src/App.dom.test.tsx#still loads a remembered token held in memory when storage is blocked"
        status: pass
      - kind: automated_ui
        ref: "src/App.dom.test.tsx#shows the paste box and loads a pasted link when storage is blocked from the start"
        status: pass
    human_judgment: false
  - id: D4
    description: "Full browser storage (QuotaExceededError) no longer turns a load Tricount answered into an error, and Cambiar still works"
    requirement: "DATA-06"
    verification:
      - kind: automated_ui
        ref: "src/App.dom.test.tsx#shows the expenses when storage is full and Cambiar still leaves the tricount"
        status: pass
    human_judgment: false

duration: 20min
completed: 2026-12-30
status: complete
commits: 2
plan_head_before: 99c14cbf83f5bc59f919d7557852b749132a3de8
plan_head_after: 78cf8f548b6850e03e048d89e7af897e52b1ff89
---

# Phase 01 Plan 08: Storage and remembered-token failure paths Summary

**Cambiar on the remembered-token error screen, a persist merge that drops invalid tokens, and a non-throwing browserStorage port so blocked or full storage can no longer blank the page or fail a good load.**

## Performance

- **Duration:** about 20 min
- **Tasks:** 2
- **Files modified:** 5 (1 created, 4 modified)

## Accomplishments
- A user whose remembered tricount fails permanently (for example TOKEN_NOT_ALLOWED) with nothing saved can press Cambiar and return to the paste box; stored snapshots are kept (D-03).
- A corrupted or hand-edited eb:app token is discarded on load, so the app opens on the paste box with no request instead of failing as INVALID_TOKEN on every visit.
- Blocked storage (getter throws SecurityError) and full storage (setItem throws QuotaExceededError) degrade to "nothing stored": the expenses still load and Cambiar still works.
- Seven new DOM tests cover each failure path; the first-visit path (merge called with undefined) is covered too.

## Task Commits

1. **Task 1: Tracer, a remembered tricount that fails or is corrupt always leads back to the paste box** - `7455e11` (fix)
2. **Task 2: Blocked or full browser storage never blanks the page or fails a good load** - `78cf8f5` (fix)

**Plan metadata:** recorded in the final docs commit.

## Files Created/Modified
- `src/storage/browserStorage.ts` - StoragePort resolving the storage global per call inside try/catch; getItem returns null, writes and removals are no-ops on error
- `src/App.tsx` - shared `change` handler used by the Header and by a new Cambiar button beside Actualizar on the error screen
- `src/state/appStore.ts` - persist `merge` validating `activeToken` with `isValidToken`; storage is `createJSONStorage(() => browserStorage)`
- `src/data/useSnapshot.ts` - `readSnapshot` and `writeSnapshot` receive `browserStorage`
- `src/App.dom.test.tsx` - seven new failure-path cases

## Decisions Made
- `src/storage/snapshotCache.ts` was deliberately left unchanged (byte-identical to d7b2c09, verified with `git diff --quiet`). Storage errors are guarded at the `browserStorage` port, which `readSnapshot`, `writeSnapshot` and the store all receive. This satisfies the G-01-8 artifact entry "getItem/removeItem not wrapped in try/catch" for snapshotCache.ts. The plan checker accepted this approach on 2026-12-30. The existing tests that inject in-memory ports keep their meaning.
- `merge` rather than `migrate` for token validation, because the corrupt value carries version 1 and `migrate` would not run.
- The `setActiveToken` call and its `signal.aborted` guard stay in `queryFn`; with the port, the persist write can no longer throw, which meets the UAT item "move setActiveToken out of queryFn or guard it" without adding an effect.

## Deviations from Plan

None - plan executed exactly as written. A Biome format pass reflowed the new `it.each` test signature; no behavior change.

## Issues Encountered
None. TDD red phase confirmed before each implementation: 4 failures for Task 1 (Cambiar plus three corrupt tokens; the empty-storage case already passed and guards the new merge) and 3 failures for Task 2.

## Verification
- `npx vitest run`: 16 files, 238 tests passed (Node 26)
- `npm run typecheck`, `npm run lint`, `npm run build`: clean
- `src/data/useSnapshot.ts`: no useEffect, `signal.aborted` guard retained, no `localStorage` passed to the cache functions

## Known Stubs
None.

## Threat Flags
None. T-01-32, T-01-33 and T-01-34 are mitigated as planned.

## User Setup Required
None.

## Next Phase Readiness
Plan 01-09 (polyfill failure screen, render-crash boundary) can proceed; it touches none of this plan's files except through the shared test file conventions.

## Self-Check: PASSED
- FOUND: src/storage/browserStorage.ts
- FOUND commits 7455e11 and 78cf8f5 (ancestors of HEAD)
- Coverage block validated below.
