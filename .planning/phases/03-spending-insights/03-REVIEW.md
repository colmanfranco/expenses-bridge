---
phase: 03-spending-insights
reviewed: 2026-12-31T00:00:00Z
depth: standard
files_reviewed: 56
files_reviewed_list:
  - biome.json
  - index.html
  - package.json
  - src/App.tsx
  - src/domain/format.ts
  - src/domain/insights.ts
  - src/features/categories/CategoriesScreen.tsx
  - src/features/categories/CategoryForm.tsx
  - src/features/expenses/CategoryPill.tsx
  - src/features/expenses/CategorySheet.tsx
  - src/features/expenses/ExpenseList.tsx
  - src/features/expenses/FilterBar.tsx
  - src/features/expenses/FilteredExpenses.tsx
  - src/features/expenses/Header.tsx
  - src/features/expenses/MonthGrid.tsx
  - src/features/expenses/PushPreview.tsx
  - src/features/expenses/ReviewHost.tsx
  - src/features/expenses/ReviewSheet.tsx
  - src/features/expenses/SuggestionStrip.tsx
  - src/features/insights/CategoryList.tsx
  - src/features/insights/FilterBlock.tsx
  - src/features/insights/InsightsPage.tsx
  - src/features/insights/MonthSheet.tsx
  - src/features/insights/MonthlyCard.tsx
  - src/features/insights/PayerCard.tsx
  - src/features/insights/StatsRow.tsx
  - src/features/insights/TopLists.tsx
  - src/features/insights/chartParts.tsx
  - src/features/setup/ErrorScreen.tsx
  - src/features/setup/PasteBox.tsx
  - src/features/shell/Shell.tsx
  - src/features/shell/useCategorized.ts
  - src/features/writes/ProgressSheet.tsx
  - src/i18n/es.ts
  - src/index.css
  - src/test-setup.ts
  - src/ui/DateRangeFields.tsx
  - src/ui/SegmentedControl.tsx
  - src/ui/Sheet.tsx
  - src/features/expenses/CategorySheet.dom.test.tsx
  - src/features/expenses/ExpenseList.dom.test.tsx
  - src/features/expenses/FilterBar.dom.test.tsx
  - src/features/insights/CategoryList.dom.test.tsx
  - src/features/insights/FilterBlock.dom.test.tsx
  - src/features/insights/MonthSheet.dom.test.tsx
  - src/features/insights/MonthlyCard.dom.test.tsx
  - src/features/insights/PayerCard.dom.test.tsx
  - src/features/insights/StatsRow.dom.test.tsx
  - src/features/insights/SuggestionNote.dom.test.tsx
  - src/features/insights/TopLists.dom.test.tsx
  - src/features/shell/Shell.dom.test.tsx
  - src/ui/Sheet.dom.test.tsx
  - tests/domain/format.test.ts
  - tests/domain/insights.real.test.ts
  - tests/domain/insights.test.ts
  - tests/ui/theme.test.ts
findings:
  critical: 0
  warning: 3
  info: 6
  total: 9
  necessity: 0
status: issues_found
---

# Phase 3: Code Review Report

**Reviewed:** 2026-12-31
**Depth:** standard
**Files Reviewed:** 56
**Status:** issues_found

## Summary

Reviewed the Resumen aggregation (`insights.ts`), the Resumen UI, the Shell and tab wiring, the drill-down into Gastos, the dark-theme CSS, and the restyled screens. The money math holds up: integer cents throughout, and one counted row set feeds the monthly, category and payer views. Names and labels render only as React text nodes. No class name, `dataKey` or style string is built from data. No security issues were found (no HTML injection, no secret, no dynamic selector).

The git diff against `0d2ffac` adds no new `useEffect` or `useLayoutEffect`. The `FilterBar` focus handoff uses a callback ref and a one-shot ref flag, as the project rule asks. I did not read `necessity-review.md` and raised no necessity findings.

The issues are in edge behaviour: the clock is frozen at mount, a future-dated month is labelled "en curso", and drill-down counts can disagree with Resumen. The rest is duplication and small copy or comment inaccuracies. The already-fixed `MAX_AXIS_MONTHS` cap is not re-reported.

## Warnings

### WR-01: A drill-down from Resumen can show a different count than the figure that was tapped

**File:** `src/features/expenses/FilteredExpenses.tsx:56` (also `src/domain/filter.ts:57`, `src/domain/insights.ts:256`)
**Issue:** `monthDrill`, `nameDrill` and `categoryDrill` set a filter, but Gastos lists every row that matches it. When no category is applied, that includes income, transfer and not-counted-status rows, which render dimmed with a badge. `summarize` returns `count: rows.length`, so the Gastos summary reads "N gastos · total". The total is correct because it sums only rows with `counts`. N includes the excluded rows. A month with 12 counted expenses and 1 income row says "12 gastos" in the month sheet (`StatsRow`, `MonthSheet`) and "13 …" after "Ver gastos". D-05 (amended) says the drilled rows "add up to the tapped figure". The euros do, the count does not.
**Fix:** Make the drilled summary count only counted rows, or label the two numbers differently:
```ts
// filter.ts summarize
const counted = rows.filter((row) => row.counts);
return { count: counted.length, totalMinor: counted.reduce((s, r) => s + r.amountMinor, 0) };
```
Check the existing Gastos tests that assert `rowsSummary` before changing it. Otherwise record the divergence in the UI copy.

### WR-02: A month in the future is labelled "en curso" and gets the running treatment

**File:** `src/domain/insights.ts:134`
**Issue:** `if (key >= currentMonth) return 'running'` treats every month at or after today as running. An expense dated next month, or a mistyped date such as 2027-03, enters the axis as `running`. The caption reads "marzo está en curso", the month sheet title gets "(en curso)", and the tooltip says "en curso". The month is not running, it has not started. A bar for a month that has not begun is a data-quality signal worth showing as such, not as a normal in-progress month. The month is also excluded from the average and median.
**Fix:** Separate the two cases:
```ts
if (key === currentMonth) return 'running';
if (key > currentMonth) return 'future'; // or reuse 'cut' with its own copy
```
At minimum, fall through to the cut/full check for `key > currentMonth` and document that a future month is an upstream anomaly.

### WR-03: "Today" is frozen at mount, so the month status goes stale in a long-lived tab

**File:** `src/features/shell/Shell.tsx:19` (also `src/features/expenses/ExpenseList.tsx:65`)
**Issue:** `const [todayValue] = useState(() => today ?? todayIso())` reads the clock once. This is a phone web app that people leave open. After midnight on the 1st, the month that just ended stays `running`, which is wrong in these ways:
- It is excluded from the average, median and top months.
- Month-over-month compares the wrong pair.
- The faded note keeps saying it is running.

Nothing re-reads the clock until a full reload. A refetch of the snapshot does not update it either.
**Fix:** Recompute the injected `today` per render, since the call is cheap and the domain stays pure. Keep the test override:
```ts
const todayValue = today ?? todayIso();
```
If a stable value is wanted for memoization, derive `currentMonth` at render and let the `useMemo` deps carry it.

## Info

### IN-01: The `HATCH_STYLE` constant is copy-pasted in three files

**File:** `src/features/insights/MonthlyCard.tsx:93`, `src/features/insights/MonthSheet.tsx:14`, `src/features/insights/CategoryList.tsx:9`
**Issue:** The same object literal is declared three times with the same comment. The category-or-null swatch logic (`category === null ? 'bg-gray-100' : 'bg-(--cat-chart)'` plus `data-cat`) is also repeated in the legend, the month sheet and the category list. A future palette tweak has to be made in several places.
**Fix:** Export `HATCH_STYLE` from `chartParts.tsx` (it already hosts `HatchPattern`) and consider a small `CategorySwatch` component.

### IN-02: The period sentence is built twice

**File:** `src/features/insights/InsightsPage.tsx:43` and `src/features/expenses/FilterBar.tsx:26`
**Issue:** `periodText` and the period branch of `filterParts` are the same three-way `periodBetween/periodSince/periodUntil` choice. They differ only in what they return when both bounds are null.
**Fix:** Move one `periodText(period): string | null` next to `numericDay` in `format.ts` and let each caller choose its "all" fallback.

### IN-03: `payerChartLabel` assumes exactly two payers

**File:** `src/i18n/es.ts` (`payerChartLabel`: `names.join(' y ')`)
**Issue:** With three or more members the label reads "A y B y C". `payers` is built from the counted rows, so the number is data-driven. The project is for two people, but the join is not a list-formatter and gives screen-reader text that is slightly off. `Intl.ListFormat('es', { type: 'conjunction' })` produces "A, B y C".
**Fix:** `new Intl.ListFormat('es').format(names)`.

### IN-04: The `categoryDrill` comment says the result "never aliases the Resumen state", but `period` is shared

**File:** `src/domain/insights.ts:186`
**Issue:** `categoryDrill` returns `period: applied.period`, so the Gastos filter holds the same (frozen for the empty case) object as Resumen's applied state. This is safe today because every update spreads a new object. The comment still promises a guarantee the code does not give. If Gastos code ever mutated `period`, the Resumen state would change.
**Fix:** Either copy (`period: { ...applied.period }`), or correct the comment to say that sharing is safe because state is immutable.

### IN-05: `focusSummary` is a one-shot flag that can outlive the drill that set it

**File:** `src/features/shell/Shell.tsx:32` and `src/features/expenses/FilterBar.tsx:91`
**Issue:** The flag is consumed only when the summary block exists (`summary !== null`, so only when a filter is applied). `drill` always sets filters, so the normal path is fine. If a drill produced a filter set that `isFiltering` reads as empty (for example a label whose `nameKey` normalizes to `''`), the flag would stay `true` and the summary would take focus later, when the user next applies a filter inside Gastos. This is a very unlikely input.
**Fix:** Clear the flag when the drill's filters are non-filtering, or clear it in `FilterBar` on the first render regardless of `summary`.

### IN-06: One refund row would break Resumen's invariants, with no guard (D-18)

**File:** `src/domain/normalize.ts:139` (`amountMinor = -parsedAmount`) and `src/domain/insights.ts:179`
**Issue:** D-18 rules that Resumen analyses spending only. Normalization still produces a negative `amountMinor` for a counted `NORMAL` row with a positive upstream value. Such a row enters every bucket as a negative amount. `domain={[0,'auto']}` then clips it, shares can go negative, `MonthSheet` hides the category row by `amount > 0`, and the sum of the visible rows no longer equals the bucket total. This is a user ruling and real data has none today, so it is Info. A one-line diagnostic would at least make the first refund visible instead of silently skewing the charts.
**Fix:** Surface a count of negative counted rows in `ledger.diagnostics` and show it in the existing Header warnings, or filter them in `countedRows` and document the choice.

---

_Reviewed: 2026-12-31_
_Reviewer: Claude (gsd-code-reviewer)_
_Depth: standard_
