---
phase: 01-live-tricount-expenses
plan: 09
subsystem: ui
tags: [react, error-boundary, temporal-polyfill, vite, error-recovery, gap-closure]

requires:
  - phase: 01-live-tricount-expenses
    provides: "App shell, persisted appStore and the non-throwing browserStorage port (plans 01-06 to 01-08)"
provides:
  - "ErrorScreen: last-resort screen with fixed Spanish copy and one action button"
  - "main.tsx that survives a failed Temporal polyfill download (Recargar only, D-22)"
  - "AppErrorBoundary: render crash fallback whose Volver al inicio returns to the paste box"
  - "main.dom.test.tsx boot tests"
affects: [phase-01-verification]

actuals:
  tokens: 14000
  basis: touched
  tasks: 2
  commits: 2

tech-stack:
  added: []
  patterns:
    - "Fallback screens render fixed es.ts copy only, never the caught error's text"
    - "Boot tests import main.tsx fresh (vi.resetModules) into a new #root, with and without a Temporal global"

key-files:
  created:
    - src/features/setup/ErrorScreen.tsx
    - src/AppErrorBoundary.tsx
    - src/main.dom.test.tsx
  modified:
    - src/main.tsx
    - src/i18n/es.ts

key-decisions:
  - "The polyfill-failure screen offers Recargar only (D-22, user decision 2026-12-30): the paste box needs Temporal, so a back-to-start button would land on the same screen."
  - "The boundary is a hand-written React class component; no error-boundary package was added (package.json and package-lock.json are unchanged from d7b2c09)."
  - "The boundary adds no componentDidCatch or logging: React 19 already reports caught errors to the console, and the fallback never shows the error text."

patterns-established:
  - "main.tsx static imports must evaluate without a Temporal global, enforced by importing main.tsx in a test with the global stubbed to undefined"

requirements-completed: [DATA-06]

coverage:
  - id: D1
    description: "On a browser without native Temporal, a failed polyfill download shows the Spanish message with a Recargar button (no paste box, no automatic reload) instead of a blank page"
    requirement: "DATA-06"
    verification:
      - kind: automated_ui
        ref: "src/main.dom.test.tsx#shows a Spanish reload screen, not a blank page, when the polyfill chunk fails to download"
        status: pass
    human_judgment: false
  - id: D2
    description: "With native Temporal the app boots to the paste box, and the polyfill remains a separate lazily loaded build chunk (global.esm-*.js)"
    requirement: "DATA-06"
    verification:
      - kind: automated_ui
        ref: "src/main.dom.test.tsx#boots to the paste box when Temporal is native"
        status: pass
      - kind: other
        ref: "npm run build && ls dist/assets | grep -c global.esm"
        status: pass
    human_judgment: false
  - id: D3
    description: "A render error that escapes App shows a Spanish fallback with Volver al inicio; pressing it clears the remembered token, shows the paste box and keeps every stored snapshot byte for byte; the thrown message never appears on screen"
    requirement: "DATA-06"
    verification:
      - kind: automated_ui
        ref: "src/main.dom.test.tsx#shows a Spanish fallback on a render crash and Volver al inicio returns to the paste box"
        status: pass
    human_judgment: false

duration: 10min
completed: 2026-12-30
status: complete
commits: 2
plan_head_before: a6e232ca14369adc36e09631a2056729dc5fd6da
plan_head_after: f3797ced43b5944a69401e307de8d2bdda52e82c
---

# Phase 01 Plan 09: Blank-page failure paths Summary

**A failed Temporal polyfill download now shows a Spanish Recargar screen, and a render crash shows a Spanish "Volver al inicio" fallback, so the app never renders a blank page (closes G-01-8 with plan 01-08).**

## Performance

- **Duration:** about 10 min
- **Tasks:** 2
- **Files modified:** 5 (3 created, 2 modified)

## Accomplishments
- main.tsx wraps the lazy polyfill import in try/catch. On a rejection it renders ErrorScreen with `es.startupFailed` and a Recargar button; only the user's press reloads (D-08). The import stays a separate build chunk.
- A comment in main.tsx states the hoisted-import invariant (no static import may touch Temporal at module top level), and the boot test enforces it by importing main.tsx with no Temporal global.
- AppErrorBoundary wraps App inside QueryClientProvider. "Volver al inicio" clears only the remembered token (D-03) and remounts App, which shows the paste box (D-01).
- Fallbacks render fixed copy from es.ts; a test asserts the thrown message is absent from the page.

## Task Commits

1. **Task 1: Tracer, a failed Temporal polyfill download shows a Spanish reload screen instead of a blank page** - `cbc6ed6` (fix)
2. **Task 2: Top-level error boundary, a render crash shows a Spanish fallback that returns to the paste box** - `f3797ce` (fix)

**Plan metadata:** recorded in the final docs commit.

## Files Created/Modified
- `src/features/setup/ErrorScreen.tsx` - presentational alert plus one button
- `src/AppErrorBoundary.tsx` - class boundary; `backToStart` calls `setActiveToken(null)` then resets
- `src/main.tsx` - `temporalReady` flag, try/catch around the polyfill import, boundary around App
- `src/i18n/es.ts` - `startupFailed`, `reload`, `crashed`, `backToStart`
- `src/main.dom.test.tsx` - three boot cases (polyfill failure, native boot, crash and recovery)

## Decisions Made
- Recargar only on the polyfill-failure screen (D-22), as the plan and the user decided.
- No logging in the boundary and no new package (React's class boundary API is enough).

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 3 - Blocking] Biome `noComponentHookFactories` rejected the mock App**
- **Found during:** Task 2 (lint)
- **Issue:** The test's `vi.doMock` factory returned an `App` arrow component defined inside a function, which `npm run lint` reports as an error.
- **Fix:** Moved the stand-in to a module-level `FlakyApp` that reads a small `app` state object (`crash` flag and the real App set by the factory). Behavior is unchanged.
- **Files modified:** src/main.dom.test.tsx
- **Commit:** f3797ce

**2. Commit attribution trailer**
- The orchestrator prompt asked for `Co-Authored-By: Claude Opus 5.5`; the harness attribution reminder for this session names `Claude Sonnet 5.5`, which is the model actually running. Commits use the Sonnet 5.5 trailer.

## Issues Encountered
None. TDD red phase confirmed before each implementation: the polyfill-failure import rejected on the unchanged main.tsx, and the crash case left an empty root with no boundary.

## Verification
- `npx vitest run`: 17 files, 241 tests passed (Node 26); 3 new tests in src/main.dom.test.tsx
- `npm run typecheck`, `npm run lint`, `npm run build`, `npm run check:bundle` (clean, 4 files, 9 needles): all pass
- `dist/assets/global.esm-*.js` is still emitted as its own chunk
- `git diff --quiet d7b2c09 -- package.json package-lock.json` exits 0

## Self-Check: PASSED
