---
phase: 03-spending-insights
plan: 02
subsystem: ui
tags: [insights, stats, temporal, intl, es-ES, recharts, vitest]

requires:
  - phase: 03-spending-insights
    provides: "buildMonths month axis with full/running/cut status, countedRows, InsightsPage, MonthlyCard (plan 03-01)"
provides:
  - "monthStats, monthOverMonth, yearOverYear and the Unavailable reasons in insights.ts"
  - "formatDelta (signed es-ES percent), formatAxisEur and shortMonth in format.ts"
  - "StatsRow: Total, Promedio mensual, Mediana mensual, Último mes vs anterior, Año anterior tiles"
  - "es-ES month and whole-euro tick labels on the monthly chart"
affects: [03-03, 03-04, 03-05, 03-06, 03-11]

actuals:
  tokens: 28000
  basis: touched
  tasks: 3
  commits: 5
plan_head_before: bf3a197d9b43f333068c32d8c82acd4e105c0f9e
plan_head_after: 91f14b81f7350bbe052f79392947545b0d7d43be
commits: 5

tech-stack:
  added: []
  patterns:
    - "Stat functions return a tagged union ({ kind: 'value' } | Unavailable) so a zero denominator is a reason, never NaN or Infinity"
    - "Non-interactive stat tile: min-w-0 tile, tabular-nums wrap-break-word value, plain ink, no color class"

key-files:
  created:
    - src/features/insights/StatsRow.tsx
    - src/features/insights/StatsRow.dom.test.tsx
  modified:
    - src/domain/insights.ts
    - src/domain/format.ts
    - src/features/insights/InsightsPage.tsx
    - src/features/insights/MonthlyCard.tsx
    - src/features/insights/MonthlyCard.dom.test.tsx
    - src/i18n/es.ts
    - tests/domain/insights.test.ts
    - tests/domain/format.test.ts

key-decisions:
  - "Month over month with no full month on the axis returns needTwoMonths (not noFullMonth): the tile's own sentence is «hacen falta 2 meses completos»; noFullMonth stays the reason for the average and median tiles"
  - "yearOverYear reads the earlier side from buildMonths over the whole ledger with only the category filter, passing a today one month past the latest period month so no earlier month is running"
  - "The year in «vs mismo periodo {año}» is the earlier counterpart's year (from), since the tile says what it is compared against"

patterns-established:
  - "Recharts draws axis tick labels in a layer apart from the axis group, so DOM tests tell the axes apart by label text, not by an axis class"

requirements-completed: [INS-05, INS-06, INS-07, INS-10]

coverage:
  - id: D1
    description: "Resumen stats row shows Total (24px, with «{N} gastos»), Promedio mensual and Mediana mensual from full months only, with a dash and reason when no month is full"
    requirement: INS-05
    verification:
      - kind: unit
        ref: "tests/domain/insights.test.ts#monthStats"
        status: pass
      - kind: automated_ui
        ref: "src/features/insights/StatsRow.dom.test.tsx#Total, Promedio mensual and Mediana mensual"
        status: pass
    human_judgment: false
  - id: D2
    description: "Último mes vs anterior compares the latest full month with the month just before it, signed in es-ES, with a dash and its own reason when it cannot be computed"
    requirement: INS-06
    verification:
      - kind: unit
        ref: "tests/domain/insights.test.ts#monthOverMonth"
        status: pass
      - kind: automated_ui
        ref: "src/features/insights/StatsRow.dom.test.tsx#Último mes vs anterior"
        status: pass
    human_judgment: false
  - id: D3
    description: "Año anterior compares the period's full months with the same months a year earlier (whole ledger, same category), counts only comparable months and says so, and shows a dash with «sin datos del año anterior» otherwise"
    requirement: INS-07
    verification:
      - kind: unit
        ref: "tests/domain/insights.test.ts#yearOverYear"
        status: pass
      - kind: automated_ui
        ref: "src/features/insights/StatsRow.dom.test.tsx#Año anterior"
        status: pass
    human_judgment: false
  - id: D4
    description: "Monthly chart ticks read es-ES: short month names with a two-digit year on the first tick and on January, whole euros on the Y axis"
    requirement: INS-10
    verification:
      - kind: unit
        ref: "tests/domain/format.test.ts#chart axis formats"
        status: pass
      - kind: automated_ui
        ref: "src/features/insights/MonthlyCard.dom.test.tsx#es-ES axis ticks (INS-10)"
        status: pass
    human_judgment: false
  - id: D5
    description: "Deltas are signed plain ink with no green, red or arrow; a Total of 1.234.567,89 € wraps inside its tile at 343px"
    requirement: INS-10
    verification:
      - kind: automated_ui
        ref: "src/features/insights/StatsRow.dom.test.tsx#plain ink deltas (prohibition)"
        status: pass
      - kind: automated_ui
        ref: "src/features/insights/StatsRow.dom.test.tsx#long figures (held out)"
        status: pass
    human_judgment: true
    rationale: "jsdom has no layout, so the test asserts the wrapping classes only; whether the long Total really fits a 343px tile is confirmed by the 03-11 375px human check."

duration: 4min
completed: 2026-12-31
status: complete
---

# Phase 3 Plan 2: Stats row and es-ES axis formats Summary

**Resumen stats row (Total, Promedio and Mediana mensual over full months, Último mes vs anterior, Año anterior) from new pure `monthStats` / `monthOverMonth` / `yearOverYear`, with signed es-ES deltas, a dash plus its own reason per stat, and es-ES month and whole-euro ticks on the monthly chart**

## Performance

- **Duration:** about 4 min
- **Started:** 2026-12-31T21:13:23Z
- **Completed:** 2026-12-31T21:16:58Z (SUMMARY written after)
- **Tasks:** 3 (5 commits: Task 2 and Task 3 each have a RED test commit and a feat commit)
- **Files modified:** 10 (2 created, 8 modified)

## Accomplishments
- `monthStats` averages (one rounding) and takes the median (mean of the middle two for an even count) over full months only; a full month with no spending counts as a real month.
- `monthOverMonth` and `yearOverYear` return a tagged value or an `Unavailable` reason (`needTwoMonths`, `previousZero`, `noPriorYear`); a zero denominator never reaches the screen as NaN or Infinity (T-03-04).
- Year over year reads the earlier side from the whole ledger under the same category filter, ignores Desde/Hasta there, compares only months whose counterpart is on or after the first spending month, and appends « · solo {k} meses comparables» when fewer months compare.
- `StatsRow` renders the five non-interactive tiles above the monthly card: full-width 24px Total, then four tiles (two columns, four from `sm`), each with its own reason sub-line; delta values are plain ink with an explicit sign.
- `formatDelta` (es-ES `signDisplay: 'exceptZero'`, one decimal below 10 %), `formatAxisEur` and `shortMonth` feed the monthly chart's X and Y `tickFormatter`s.

## Task Commits

1. **Task 1: Tracer: Total, Promedio mensual and Mediana mensual** - `3b39002` (feat)
2. **Task 2: MoM, YoY, signed delta, axis formats** - `d95d69c` (test, RED) then `056b949` (feat, GREEN)
3. **Task 3: MoM and YoY tiles, reasons, long-total check** - `e5fc1bb` (test, RED) then `91f14b8` (feat, GREEN)

**Plan metadata:** committed in the docs(03-02) commit that follows this file.

## Files Created/Modified
- `src/domain/insights.ts` - `Unavailable`, `monthStats`, `monthOverMonth`, `yearOverYear` (the 03-01 `MAX_AXIS_MONTHS` cap in `buildMonths` is untouched)
- `src/domain/format.ts` - `formatDelta`, `formatAxisEur`, `shortMonth`
- `src/features/insights/StatsRow.tsx` - the five tiles
- `src/features/insights/InsightsPage.tsx` - `stats`, `mom`, `yoy`, `shown` memos; renders `StatsRow` before `MonthlyCard`
- `src/features/insights/MonthlyCard.tsx` - X and Y `tickFormatter`s
- `src/i18n/es.ts` - stat labels, sub-lines and reason sentences
- `tests/domain/insights.test.ts`, `tests/domain/format.test.ts`, `src/features/insights/StatsRow.dom.test.tsx`, `src/features/insights/MonthlyCard.dom.test.tsx` - tests

## Decisions Made
- Month over month with no full month at all returns `needTwoMonths`; the plan left this case open and the tile's own sentence is «hacen falta 2 meses completos». `noFullMonth` remains the reason for the average and median (null stats) and is mapped in `StatsRow` for completeness.
- The year printed in «vs mismo periodo {año}» is the earlier counterpart's year (the year compared against).
- No `useEffect` or `useLayoutEffect` was added (all derived values are `useMemo`), so there is nothing to justify under the CLAUDE.md React rule.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 3 - Blocking] Tick-label test selector**
- **Found during:** Task 2 (RED run)
- **Issue:** The planned DOM check for X and Y ticks could not scope to an axis group: Recharts 3 draws the tick labels in a separate zIndex layer outside `.recharts-xAxis` / `.recharts-yAxis`, so the scoped selector found nothing even with the formatters in place.
- **Fix:** The test collects `.recharts-cartesian-axis-tick-value` and tells the axes apart by label (Y labels end in €, X labels are months). It asserts `1.200 €` because the auto domain for a 1.500 € month ticks at 0/400/800/1.200/1.600.
- **Files modified:** src/features/insights/MonthlyCard.dom.test.tsx
- **Committed in:** d95d69c

**2. [Rule 1 - Bug] Long-total test matched three tiles**
- **Found during:** Task 3 (GREEN run)
- **Issue:** With one full month, Total, Promedio and Mediana all show 1.234.567,89 €, so an unscoped `getByText` found several elements.
- **Fix:** The held-out test reads the value from the Total tile.
- **Files modified:** src/features/insights/StatsRow.dom.test.tsx
- **Committed in:** 91f14b8

---

**Total deviations:** 2 auto-fixed (1 Rule 3, 1 Rule 1, both in test code)
**Impact on plan:** No scope change; production code follows the plan as written.

## Issues Encountered
- The RED tests of Task 2 were run red before any production code, but the test and feat commits were made after the implementation was green (test files staged first, so history still shows test then feat); the RED run output was not captured as its own commit state.

## User Setup Required
None - no external service configuration required.

## Known Stubs
None.

## Threat Flags
None. T-03-04 is mitigated: every denominator of 0 returns an `Unavailable` reason and prints a dash with a sentence (node tests for `previousZero` and `noPriorYear`, DOM tests for the printed sentences). T-03-SC: no package was installed.

## Next Phase Readiness
- `InsightsPage` still receives `EMPTY_INSIGHT_FILTERS` from `Shell`; 03-04 lifts the filter state and the stats follow it unchanged (they read `months`, `rows` and `filters`).
- The 343px wrapping of a very long Total is asserted by class only; the 03-11 375px human check owns the real-width confirmation.

## Self-Check: PASSED

- Files exist: StatsRow.tsx, StatsRow.dom.test.tsx, and the modified domain, format, i18n, page and chart files.
- Commits 3b39002, d95d69c, 056b949, e5fc1bb, 91f14b8 are ancestors of HEAD; `git rev-list --count bf3a197..HEAD` is 5.
- Full suite 51 files / 1077 tests pass; typecheck and lint clean; all Task 1-3 acceptance greps pass, including the no-green/red guard on StatsRow.tsx.

---
*Phase: 03-spending-insights*
*Completed: 2026-12-31*
