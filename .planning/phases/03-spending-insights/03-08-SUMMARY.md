---
phase: 03-spending-insights
plan: 08
subsystem: ui
tags: [react, resumen, payers, recharts, grouped-bars, reconcile, vitest]

requires:
  - phase: 03-spending-insights
    provides: "03-01/03-02: buildMonths, countedRows, categoryTotals, MonthlyCard; 03-07: share, formatShare"
provides:
  - "payerTotals(counted): payers largest first, ties by name ascending"
  - "MonthBucket.byPayer: payerName -> cents, summed in buildMonths"
  - "PayerCard: Pagado por split bar, one row per payer with «{share} · {importe}», and a grouped per-month chart"
  - "chartParts: TICK, monthTickFormatter, fadeOpacity, HatchPattern shared by both charts"
  - "Three-views-equal-the-Total tests on a fixture (five filter cases) and on the real tricount"
affects: [03-09, 03-10, 03-11]

actuals:
  tokens: 40000
  basis: touched
  tasks: 3
  commits: 3
plan_head_before: 8d7276e66315a10d3482013003b8b91fc791861a
plan_head_after: 85f4d98a5c077ab619a12d7d1074869dc055f0ad
commits: 3

tech-stack:
  added: []
  patterns:
    - "Payer styles by index % 4: solid gray-900, hatched gray-900, solid gray-500, hatched gray-500; hatch is a module-constant gradient (HTML) or a useId pattern (SVG), never a category color"
    - "Chart data keys are indexes (p0, p1), so no payer name becomes a dataKey; payer rects carry data-payer and data-payer-month so they never collide with the monthly chart's rect[data-month]"
    - "Two patterns per payer chart (ink and gray), ids derived from one useId() so they differ from the monthly card's"

key-files:
  created:
    - src/features/insights/PayerCard.tsx
    - src/features/insights/PayerCard.dom.test.tsx
    - src/features/insights/chartParts.tsx
    - tests/domain/insights.real.test.ts
  modified:
    - src/domain/insights.ts
    - src/features/insights/InsightsPage.tsx
    - src/features/insights/MonthlyCard.tsx
    - src/features/insights/MonthlyCard.dom.test.tsx
    - src/i18n/es.ts
    - tests/domain/insights.test.ts

key-decisions:
  - "Payers are grouped by payerName (the rows carry no payer id); two members with the same display name would merge, accepted for a two-person tricount"
  - "The payer grand total for shares is the sum of the received payer totals; D-08 makes it equal to the filtered Total, so no new prop"
  - "monthTickFormatter takes (month, index) rather than (months): the months list was never needed"

requirements-completed: [INS-03]

coverage:
  - id: D1
    description: "Pagado por lists one row per payer, largest first, each «{share} · {importe}» (58 % · 712,34 €), and the printed amounts add up to the Total tile"
    requirement: INS-03
    verification:
      - kind: unit
        ref: "src/features/insights/PayerCard.dom.test.tsx (lists the payers largest first with share and amount; prints amounts that add up to the Total tile)"
        status: pass
    human_judgment: false
  - id: D2
    description: "The split bar has one segment per payer in ink and gray styles (solid, hatched), never a category color; one payer reads 100 % with a single segment"
    requirement: INS-03
    verification:
      - kind: unit
        ref: "src/features/insights/PayerCard.dom.test.tsx (draws one split segment per payer in ink styles; reads 100 % on the payer row)"
        status: pass
    human_judgment: true
    rationale: "jsdom pins the class and the gradient style, not how the ink, gray and hatch read in light and dark; the visual pass is collected in 03-11."
  - id: D3
    description: "Under «Por mes» a grouped bar chart shows each payer per month: one rect per payer per non-zero month, side by side on one baseline, running and cut months at opacity 0.45, a role=img label naming both payers and the months covered"
    requirement: INS-03
    verification:
      - kind: unit
        ref: "src/features/insights/PayerCard.dom.test.tsx (Pagado por trend per month: label, rect per payer per non-zero month, grouped not stacked, fade)"
        status: pass
    human_judgment: true
    rationale: "Bar placement is asserted by attributes in jsdom; how the grouped bars and the fade look at real widths needs eyes (03-11)."
  - id: D4
    description: "Payer 2 is hatched with a pattern id different from the monthly card's, and MonthlyCard keeps its behaviour on the shared chart parts"
    requirement: INS-03
    verification:
      - kind: unit
        ref: "src/features/insights/PayerCard.dom.test.tsx (hatches payer 2 with a pattern id the monthly chart does not use); src/features/insights/MonthlyCard.dom.test.tsx"
        status: pass
    human_judgment: false
  - id: D5
    description: "Monthly buckets, category totals and payer totals each equal the Total of the same counted rows to the cent, for empty filters, a category, a date range cutting months, both, and a range that matches nothing"
    requirement: INS-03
    verification:
      - kind: unit
        ref: "tests/domain/insights.test.ts (three views against the Total: it.each over five filter cases; byPayer adds up to each month)"
        status: pass
    human_judgment: false
  - id: D6
    description: "On the real tricount the three sums equal ledger.totalSpentMinor for empty filters; skipped on a clean checkout and prints no values"
    requirement: INS-03
    verification:
      - kind: unit
        ref: "tests/domain/insights.real.test.ts (describe.skipIf without .private/snapshot.json; ran and passed against the local snapshot)"
        status: pass
    human_judgment: false

duration: 14min
completed: 2026-12-31
status: complete
---

# Phase 3 Plan 8: Pagado por card Summary

**Pagado por card with a split bar, one «{share} · {importe}» row per payer in ink and gray styles, and a grouped per-month chart on chart parts shared with the monthly chart; monthly, category and payer sums proven equal to the Total on a fixture and on the real tricount**

## Performance

- **Duration:** about 14 min
- **Completed:** 2026-12-31
- **Tasks:** 3 (3 commits: tracer, chart, tests)
- **Files modified:** 10 (4 created, 6 modified)

## Accomplishments
- `payerTotals(counted)` groups counted rows by payer name, largest first, ties by name in code-unit order. `buildMonths` buckets carry `byPayer` (empty map for a zero month).
- `PayerCard`: `h-4` split bar (one segment per payer, width from `share`, 1px surface dividers), one row per payer (swatch in the same style, truncated name as a text node, `es.payerShare(formatShare, formatEur)`), then «Por mes» and a `role="img"` Recharts `BarChart` (grouped, no `stackId`, `maxBarSize` 24, `domain={[0, 'auto']}`, same ticks as the monthly chart).
- `chartParts.tsx` holds `TICK`, `monthTickFormatter`, `fadeOpacity` and `HatchPattern`; `MonthlyCard` now imports them, so both charts fade, tick and hatch identically.
- Fixture tests cover five filter cases for the three-way equality; the real reconcile test ran against the local snapshot and passed.

## Task Commits

1. **Task 1: Tracer, Pagado por split bar and payer rows** - `71de6a2` (feat)
2. **Task 2: Per-month payer chart on shared chart parts** - `0b36c42` (feat)
3. **Task 3: Three views equal to the cent, fixture and real data** - `85f4d98` (test)

**Plan metadata:** committed in the docs(03-08) commit that follows this file.

## Files Created/Modified
- `src/domain/insights.ts` - `payerTotals`, `MonthBucket.byPayer`
- `src/features/insights/PayerCard.tsx` - split bar, rows, grouped chart (new)
- `src/features/insights/PayerCard.dom.test.tsx` - 9 DOM tests (new)
- `src/features/insights/chartParts.tsx` - shared chart pieces (new)
- `src/features/insights/MonthlyCard.tsx` - uses the shared parts
- `src/features/insights/MonthlyCard.dom.test.tsx` - tick and pattern-id tests scoped for a second chart on the page
- `src/features/insights/InsightsPage.tsx` - renders `PayerCard` after `CategoryList`
- `src/i18n/es.ts` - `payerTitle`, `payerShare`, `byMonth`, `payerChartLabel`
- `tests/domain/insights.test.ts` - byPayer, three-views and payer ordering cases
- `tests/domain/insights.real.test.ts` - real-data reconcile of the three views (new)

## Decisions Made
- Payer grand total for shares is the sum of the received payer totals (D-08), so `InsightsPage` passes only `payers` and `months`.
- `monthTickFormatter` is `(month, index)`, matching Recharts' `tickFormatter`; the plan's `(months)` parameter had no use.
- Payer rects use `data-payer` and `data-payer-month`, not `data-month`, so queries on the monthly chart's `rect[data-month]` keep returning only its bars.
- No `useEffect` or `useLayoutEffect` was added (grep over `src/features/insights` returns 0), so there is nothing to justify under the CLAUDE.md React rule. `useId` supplies the pattern ids.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 3 - Blocking] MonthlyCard tests assumed one chart on the page**
- **Found during:** Task 2
- **Issue:** with a second chart in `InsightsPage`, the X-tick test read the payer chart's ticks too and the two-cards pattern-id test counted 2 patterns per page instead of 6. The plan requires MonthlyCard's tests to keep passing.
- **Fix:** the tick helper reads only the «Gasto por mes» section; the pattern-id test asserts that no id repeats across all patterns of two pages. Behaviour and intent are unchanged.
- **Files modified:** `src/features/insights/MonthlyCard.dom.test.tsx`
- **Commit:** `0b36c42`

**Total deviations:** 1 auto-fixed (test scoping). **Impact:** none on production code.

Task 3 tests were green on first run, as the plan anticipated, so `src/domain/insights.ts` needed no fix in Task 3. The plan is `type: execute` (the tracer gate re-ran green), so there is no TDD gate compliance section.

## Issues Encountered
None. Full suite: 56 files, 1156 tests pass; typecheck and Biome clean.

## User Setup Required
None - no external service configuration required.

## Known Stubs
None.

## Threat Flags
None. T-03-12: payer names render only as text nodes and inside the `aria-label` string; chart `dataKey`s are `p0`, `p1`; pattern ids come from `useId()`; no name reaches a class, style or id. T-03-13: the real test asserts equality only and prints nothing; `.private/` stays gitignored and was not staged. No package installed (T-03-SC).

## Next Phase Readiness
- The look of the ink, gray and hatched payer styles, the grouped bars and the fade in both schemes, and the screen-reader reading of the chart label are collected in 03-11.
- `share`, `payerTotals` and `byPayer` are available to the month sheet (03-09/03-10).

## Self-Check: PASSED

- Files exist: `PayerCard.tsx`, `PayerCard.dom.test.tsx`, `chartParts.tsx`, `tests/domain/insights.real.test.ts`, this SUMMARY.
- Commits 71de6a2, 0b36c42 and 85f4d98 are ancestors of HEAD; `git rev-list --count` from the plan base is 3.
- Task acceptance greps pass; effect-hook guard returns no match; full vitest, typecheck and lint exit 0.

---
*Phase: 03-spending-insights*
*Completed: 2026-12-31*
