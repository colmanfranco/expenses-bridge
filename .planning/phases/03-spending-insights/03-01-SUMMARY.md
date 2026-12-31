---
phase: 03-spending-insights
plan: 01
subsystem: ui
tags: [recharts, react, tailwind, temporal, insights, vitest]

requires:
  - phase: 02-categories
    provides: "CategorizedRow, filterRows/Period, SegmentedControl, category palette ([data-cat])"
provides:
  - "Gastos | Resumen tab shell (plain state, app opens on Gastos)"
  - "Pure insights.ts: countedRows, zero-filled month axis with full/running/cut status, categoryTotals"
  - "Resumen page root and the Gasto por mes stacked chart (Recharts, loaded up front)"
  - "--cat-chart variable and light surface/accent/danger tokens (@theme static)"
affects: [03-02, 03-03, 03-04, 03-05, 03-06, 03-07, 03-08, 03-09, 03-10, 03-11]

actuals:
  tokens: 41000
  basis: touched
  tasks: 3
  commits: 5
plan_head_before: 0d2ffac5741bb24a9bcbf7cc41aec5e93809f88c
plan_head_after: ce4044f05bade20247df45487c3f508771ed37c3
commits: 5

tech-stack:
  added: [recharts 3.11.3, react-is 19.3.1]
  patterns:
    - "Segments drawn by a module-level SegmentRect through the Bar shape prop; chart dataKeys are index keys (c0, c1)"
    - "Pure aggregation module with injected today; every Resumen figure comes from one counted row set"
    - "Tab switch scrolls from the click handler, inactive panel unmounted"

key-files:
  created:
    - src/domain/insights.ts
    - src/features/shell/Shell.tsx
    - src/features/shell/useCategorized.ts
    - src/features/insights/InsightsPage.tsx
    - src/features/insights/MonthlyCard.tsx
    - tests/domain/insights.test.ts
    - src/features/shell/Shell.dom.test.tsx
    - src/features/insights/MonthlyCard.dom.test.tsx
  modified:
    - package.json
    - package-lock.json
    - src/App.tsx
    - src/test-setup.ts
    - src/i18n/es.ts
    - src/index.css
    - biome.json

key-decisions:
  - "Month axis ends come from the whole ledger, not the category-filtered rows, so the axis does not jump when the category changes"
  - "Running status wins over cut: a month on or after today's month is running whatever the bounds say"
  - "Resumen guards an empty axis in MonthlyCard (returns null) and shows the no-spending copy from InsightsPage when the whole ledger has no counted spending"
  - "Biome css parser enabled for Tailwind directives so @theme static in index.css lints"

patterns-established:
  - "Recharts shape callbacks render a module-level component (Biome forbids components defined inside functions)"
  - "Per-card SVG pattern ids from useId() so two charts never share a hatch"

requirements-completed: [INS-01, INS-10]

coverage:
  - id: D1
    description: "Resumen tab (under the Gastos | Resumen tab bar) shows the Gasto por mes stacked bars, one bar per month and one segment per category, the empty month included on the axis"
    requirement: INS-01
    verification:
      - kind: automated_ui
        ref: "src/features/shell/Shell.dom.test.tsx#opens on Gastos and draws one bar per month, the empty month included, on Resumen"
        status: pass
    human_judgment: false
  - id: D2
    description: "Pure insights.ts: counted rows, zero-filled axis, running/cut/full status, Desde/Hasta clamp, idempotency and cent-exact reconcile"
    requirement: INS-01
    verification:
      - kind: unit
        ref: "tests/domain/insights.test.ts (15 cases)"
        status: pass
    human_judgment: false
  - id: D3
    description: "Monthly card fades running and cut months to 0.45 and names them in a caption, hatches Sin categoria, caps a lone bar at 48px and shows the no-spending copy for an empty tricount"
    requirement: INS-01
    verification:
      - kind: automated_ui
        ref: "src/features/insights/MonthlyCard.dom.test.tsx (7 cases)"
        status: pass
    human_judgment: false
  - id: D4
    description: "Opening and closing Resumen issues no proxy call and records no category write"
    verification:
      - kind: integration
        ref: "src/features/shell/Shell.dom.test.tsx#makes no proxy call and no write when Resumen is opened and closed again"
        status: pass
    human_judgment: false
  - id: D5
    description: "Chart colors come from CSS variables (--cat-chart on data-cat, light surface tokens) and render the same as the category pills"
    requirement: INS-10
    verification:
      - kind: other
        ref: "npm run check:bundle (built CSS contains fill:var(--cat-chart) and --color-surface)"
        status: pass
    human_judgment: true
    rationale: "Whether the colors, the hatch and the 0.45 fade read well on a real screen is visual; jsdom only checks structure. The UI-SPEC iPhone Safari and dark-mode pass covers it."

duration: 5min
completed: 2026-12-31
status: complete
---

# Phase 3 Plan 1: Spending Insights tracer Summary

**Gastos | Resumen tabs and a Recharts "Gasto por mes" stacked chart fed by a new pure `insights.ts` (counted rows, zero-filled month axis with running/cut/full status, category totals), with faded incomplete months, a Sin categoria hatch and no request or write from Resumen**

## Performance

- **Duration:** about 5 min (start not recorded at the moment; taken from STATE's execution start, 21:05Z)
- **Started:** 2026-12-31T21:05Z (approx.)
- **Completed:** 2026-12-31T21:11Z
- **Tasks:** 3 (5 commits: Task 2 and Task 3 each have a RED test commit and a feat commit)
- **Files modified:** 15 (14 planned plus biome.json)

## Accomplishments
- Tracer path proven end to end: ledger rows -> `useCategorized` -> `insights.ts` -> Recharts SVG, behind a Gastos | Resumen tab bar; the app opens on Gastos and Recharts ships in the main bundle (no lazy import, D-19).
- `insights.ts` is the single source of the monthly figures: counted rows only (`kind === 'expense' && counts`), every calendar month between the first and last month with spending (zero months drawn), month status `running` / `cut` / `full`, Desde/Hasta clamp, and bucket totals that equal the counted rows' total and the category totals to the cent.
- Monthly card: per-month 0.45 fade with a caption that names each running or cut month, hatch pattern (per-card `useId` id) for Sin categoria, `maxBarSize={48}`, and the "Todavia no hay gastos que resumir" state instead of an empty chart frame.
- Resumen makes no network request and no write (asserted against the in-memory Tricount API call log).

## Task Commits

1. **Task 1: Tracer: Resumen draws one stacked bar per month** - `89aa09d` (feat)
2. **Task 2: Period rules** - `bc12c79` (test, RED) then `92c0506` (feat, GREEN)
3. **Task 3: Monthly card fade, caption, hatch, width, empty state** - `6816c92` (test, RED) then `ce4044f` (feat, GREEN)

**Plan metadata:** committed in the docs(03-01) commit that follows this file.

## Files Created/Modified
- `src/domain/insights.ts` - pure aggregation: `countedRows`, `buildMonths`, `categoryTotals`, `EMPTY_INSIGHT_FILTERS`, `MonthStatus`, `MonthBucket`
- `src/features/shell/Shell.tsx` - Gastos | Resumen tab bar, one mounted panel at a time, scroll to top from the handler
- `src/features/shell/useCategorized.ts` - the custom-category, categorized-row and pending-suggestion memos as one hook (ExpenseList keeps its own copy until 03-06)
- `src/features/insights/InsightsPage.tsx` - Resumen root, no-spending copy
- `src/features/insights/MonthlyCard.tsx` - stacked `BarChart`, `SegmentRect`, hatch, caption
- `src/App.tsx` - renders `<Shell>` in place of `<ExpenseList>`
- `src/test-setup.ts` - no-op `ResizeObserver`, `window.scrollTo` stub
- `src/i18n/es.ts` - Resumen strings
- `src/index.css` - `[data-cat] { --cat-chart: var(--cat) }`, `@theme static` light tokens
- `biome.json` - css parser accepts Tailwind directives
- `package.json`, `package-lock.json` - `recharts` 3.11.3, `react-is` 19.3.1 (exact)
- `tests/domain/insights.test.ts`, `src/features/shell/Shell.dom.test.tsx`, `src/features/insights/MonthlyCard.dom.test.tsx` - tests

## Decisions Made
- Axis ends use the whole ledger (RESEARCH A4); running status takes precedence over cut.
- `MonthlyCard` returns null for an empty axis, as a guard for a period that matches nothing (03-04 owns that empty copy).
- No `useEffect` or `useLayoutEffect` was added anywhere (tab scroll runs in the click handler, derived data is `useMemo`), so there is nothing to justify under the CLAUDE.md React rule.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 3 - Blocking] Biome could not parse `@theme static`**
- **Found during:** Task 3 (index.css tokens)
- **Issue:** `npm run lint` failed with "Tailwind-specific syntax is disabled" on the plan's `@theme static` block.
- **Fix:** Added `"css": { "parser": { "tailwindDirectives": true } }` to `biome.json`.
- **Files modified:** biome.json
- **Verification:** `npm run lint` clean
- **Committed in:** ce4044f

**2. [Rule 3 - Blocking] Segment shape factory rejected by Biome**
- **Found during:** Task 1
- **Issue:** The planned shape factory returned a component defined inside a function (`lint/correctness/noComponentHookFactories`).
- **Fix:** `SegmentRect` is a module-level component and each `Bar` passes an inline `shape` callback that renders it. Rects also carry a `data-month` attribute (added in Task 3) so tests can tell a month's segments apart; it holds a `YYYY-MM` axis key, never user text.
- **Files modified:** src/features/insights/MonthlyCard.tsx
- **Committed in:** 89aa09d, ce4044f

**3. [Rule 3 - Blocking] `countedRows` not generic**
- **Found during:** Task 1 acceptance check
- **Issue:** The criterion `grep -cE '^export function (countedRows|...)\('` does not match `countedRows<T ...>(`; it counted 2, not 3.
- **Fix:** `countedRows` takes and returns `CategorizedRow` instead of a generic `T` (no caller needs the wider type).
- **Files modified:** src/domain/insights.ts
- **Committed in:** 89aa09d

**4. Sentence capitalization in JS, not by class**
- **Found during:** Task 3
- **Issue:** The plan says the month name is capitalized "by the capitalize class", but `capitalize` would also upper-case "Está" and "En Curso" in the same sentence.
- **Fix:** A small `sentence()` helper upper-cases the first letter of each caption sentence; the `es.ts` strings keep the lowercase month name.
- **Files modified:** src/features/insights/MonthlyCard.tsx
- **Committed in:** ce4044f

---

**Total deviations:** 4 auto-fixed (all Rule 3, blocking or mechanical)
**Impact on plan:** No scope change; all four serve the plan's own acceptance and lint gates.

## Issues Encountered
- The jsdom width fallback (100px) leaves a one-month plot narrower than 48px, so the "no wider than 48px" test cannot fail without `maxBarSize`; `maxBarSize={48}` is covered by the acceptance grep and the real-width check belongs to the phone pass.
- `npm install` added 38 packages: recharts and its transitive set (d3-*, redux toolkit, immer, es-toolkit, victory-vendor, etc.) and a nested `react-is@17` under pretty-format; `npm audit` reported 0 vulnerabilities. The `fsevents` install-script warning is pre-existing.

## User Setup Required
None - no external service configuration required.

## Known Stubs
None.

## Threat Flags
None. Names reach the DOM only as React text or attribute strings, chart keys are index keys, `data-cat` takes the closed palette union, and `check:bundle` reports clean after adding Recharts (T-03-01, T-03-02, T-03-03, T-03-SC).

## Next Phase Readiness
- `insights.ts`, `Shell`, `InsightsPage` and `MonthlyCard` are ready for 03-02 (es-ES axis formatters) and the later cards.
- `Shell` passes `EMPTY_INSIGHT_FILTERS`; 03-04 lifts the filter state.
- Bundle is 788 kB (233.7 kB gzip) with Recharts, as accepted in D-19.

## Self-Check: PASSED

- Files exist: insights.ts, Shell.tsx, useCategorized.ts, InsightsPage.tsx, MonthlyCard.tsx, the three test files, this SUMMARY.
- Commits 89aa09d, bc12c79, 92c0506, 6816c92, ce4044f are ancestors of HEAD.
- Full suite 50 files / 1040 tests pass; typecheck, lint and `check:bundle` clean; all Task 1-3 acceptance greps pass; the CORS grep over `api server` finds nothing.

---
*Phase: 03-spending-insights*
*Completed: 2026-12-31*
