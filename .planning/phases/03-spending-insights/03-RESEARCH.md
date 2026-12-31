# Phase 3: Spending Insights - Research

**Researched:** 2026-12-31
**Domain:** Client-side aggregation (integer cents, Temporal) + Recharts 3 charts + system dark mode on a Vite 8 / React 19 / Tailwind 4 SPA
**Confidence:** HIGH for the codebase and Recharts behavior (read and probed this session); MEDIUM for real-touch-device behavior (not testable here)

<user_constraints>
## User Constraints (from CONTEXT.md)

### Locked Decisions

### Exclusions
- **D-01:** No per-expense "excluir de los gráficos" and no automatic outlier hiding in Phase 3. The user wants to look at all the data first, in different forms; excluding is a later concern. EXP-05 is dropped from Phase 3 and deferred. Planning must update REQUIREMENTS.md (EXP-05 traceability → Deferred), ROADMAP.md (Phase 3 requirements list and success criterion 4) and the ROADMAP note about device-only exclusions (it is answered: there are none). The existing `excluded: string[]` field in the tags schema stays unused and untouched.
- **D-02:** Outliers are a view, not a filter: they show as the "biggest single expenses" list (INS-08) and a "top months" list (D-13). Nothing is ever hidden from a chart.

### Navigation & drill-down
- **D-03:** Top tabs "Gastos | Resumen" under the shared header (title, refresh, Categorías stay shared). Tab state is plain component state, with no router (stack decision). The app opens on Gastos.
- **D-04:** Tapping a category bar, a month (via its breakdown's "Ver gastos", D-10) or a top-list row switches to the Gastos tab with matching filters set (category, period/month, or name search). The existing Gastos filter UI shows what is applied and clears it; there is no separate back stack.
- **D-05:** One shared period model for both tabs: a start date and an end date ("Desde" / "Hasta", native date inputs with the browser calendar; either may be empty, meaning no bound). Bounds are inclusive days compared with each row's 'YYYY-MM-DD' date as text, never through a time zone; a start after the end matches nothing. This replaces the period presets in both Gastos and Resumen (user decision 2026-12-31); the Gastos side shipped in quick 261231-qjx as `Period = { from, to }` in `src/domain/filter.ts`. A drill-down carries exact dates: a month drill-down sets the first and last day of that month. Each tab keeps its own filter values; a drill-down overwrites the Gastos filters. — **Reversibility:** reversible — the shape change already happened in quick 261231-qjx and Resumen reuses Period as it is; quick presets could come back later as shortcuts that fill the two dates, with no shape change.
- **D-06:** Nothing new is persisted: the selected tab and the Insights filters reset on reload. No new localStorage keys and no tags schema change.

### Insights layout & figures
- **D-07:** Resumen is one scrolling page, phone-first: filters at the top (period + category), then a stats row (total, monthly average, median, MoM, YoY), then cards in this order: monthly stacked bars → spending by category (ranked bars with total and share) → Pagado por → top months → top names → biggest expenses.
- **D-08:** All three views (monthly, by category, by payer) add up to the same total for the current filters (ROADMAP criterion 1). Empty months show as zero bars. Legend items toggle a category's visibility in the monthly bars (INS-01).
- **D-09:** Suggested (unconfirmed) spending counts under its suggested category (CAT-05), and untagged spending is a grey "Sin categoría" category like any other. A small note shows when suggestions are included, e.g. "Incluye 1.234,50 € en sugerencias sin confirmar · Revisar", and "Revisar" opens the existing review sheet.
- **D-10:** Tapping a month in the stacked bars opens a breakdown of that month by category (amount and share) with a "Ver gastos" action that drills into Gastos for that month (D-04). There is no category × month table or heatmap.
- **D-11:** Top lists (top months, top names, biggest expenses) show 5 rows with "Ver más" up to 10. Biggest-expense rows show date, name, category pill and amount. Top-name rows show count × and total. Top-month rows show total and the gap from the monthly average. Tapping a row drills into Gastos (name search, or that month).
- **D-12:** Pagado por: one horizontal bar split by payer with each person's total and share (e.g. "58 % · 7.123,40 €"), plus a small per-month two-series bar chart for the trend.
- **D-13:** "Top months" (highest-spending full months for the current filters) is part of the page. The user asked for "higher months expenses"; it presents the INS-01 data ranked, not a new capability.

### Period rules
- **D-14:** The current, still-running month appears in the bars, visually faded and labeled "en curso". It is excluded from the monthly average, the median, MoM and the top-months list. Average and median use full months only (INS-05). MoM compares the latest full month with the previous month (INS-06).
- **D-15:** YoY (INS-07) compares the selected period's months with the same calendar months one year earlier, e.g. "+12 % vs mismo periodo 2025". When the earlier months have no data (the tricount starts Sept 2024) it shows "sin datos del año anterior" instead of a number. It is a stat in the stats row; there is no per-year overlay chart.

### Theme & colors
- **D-16:** The whole app follows the system color scheme (`prefers-color-scheme`), with no in-app toggle: existing screens gain dark styles, and charts take their colors from CSS variables so they work in both themes.
- **D-17:** Chart series reuse each category's pill palette color (`paletteFor` / `[data-cat]` ids), so a category looks the same everywhere; Sin categoría is grey. Each palette id gets a light and a dark shade tuned for contrast.

### Claude's Discretion
- Exact Spanish copy beyond the strings above, card styling, chart dimensions and tooltip content.
- Where the "N ingresos excluidos" count and the suggestion note sit within Resumen.
- Resumen's period picker is the same Desde/Hasta pair as Gastos (D-05). Bounds are days while chart buckets stay months: how a month only partly inside the range is labeled, and whether it counts toward the average and median (D-14), is open for Phase 3 planning.
- Payer colors in Pagado por (must not clash with category colors).
- How empty states read: no data for the filters, or a single month only (no MoM/average).

### Deferred Ideas (OUT OF SCOPE)
- Per-expense "excluir de los gráficos" (EXP-05): dropped from Phase 3 by user decision. Revisit once the insights have been used.
- Outlier-hiding toggle (the user's idea: hide expenses above about 2–3× their category's average or median, computed from shared data so both phones agree). Conflicts with the current Out of Scope entry "Auto-detected outliers"; revisit with exclusions.
- Category × month table/heatmap: not chosen; the month breakdown sheet covers it.
- Per-year overlay line chart for YoY: not chosen; the YoY stat covers it.
- A header menu that holds the Categorías button (user, 2026-12-31: keep the button for now).
- Editing an expense's title, amount and date — its own Phase 4 with a spike (the proxy is category-only, D-15/SYNC-07).
</user_constraints>

<phase_requirements>
## Phase Requirements

| ID | Description | Research Support |
|----|-------------|------------------|
| INS-01 | Monthly stacked bars by category, legend toggle, empty months as zero | Recharts `BarChart` + one `Bar` per category with shared `stackId`; custom legend chips (not Recharts `Legend`); zero-filled month axis from a pure domain function (Architecture Patterns 1-3) |
| INS-02 | Spending by category as ranked bars with totals and share | Plain HTML/CSS rows from `categoryTotals()` domain output (UI-SPEC); no chart library |
| INS-03 | Spending by who paid | Plain split bar + a small Recharts grouped `BarChart` for the monthly trend; payer grouping by `payerName` |
| INS-04 | Filter by start/end date and category | Reuse `Period` and `filterRows` in `src/domain/filter.ts`; shared `DateRangeFields`; draft + Aplicar (U1) |
| INS-05 | Monthly average (full months only) and median | `fullMonthStats()` pure function; full-month rule in "Figures" (Pattern 2) |
| INS-06 | Month-over-month for the latest full month | `monthOverMonth()` with the "—" reasons from UI-SPEC |
| INS-07 | Year-over-year of the same months | `yearOverYear()` over the whole ledger with the category filter only; Temporal `PlainYearMonth.subtract({ years: 1 })` |
| INS-08 | Top expense names and biggest single expenses | `topNames()` (group by `nameKey`, label by `displayLabel`) and `biggestExpenses()` |
| INS-09 | Click category or month to jump to matching Gastos | Lifted Gastos filter + view state in a shell component; pure drill-down builders (Pattern 5) |
| INS-10 | es-ES amounts/dates, Spanish UI, readable in light and dark | `formatEur`/`monthName` already es-ES; Intl percent/whole-euro formats verified; Tailwind 4 theme-variable override under `prefers-color-scheme` verified (Pattern 6, Pitfalls 4-5) |
| EXP-05 | Per-expense exclusion | **Deferral bookkeeping only (D-01):** update REQUIREMENTS.md traceability to Deferred, ROADMAP.md requirement list, success criterion 4 and the device-only-exclusion note; no code |
</phase_requirements>

## Summary

Phase 3 needs one new runtime dependency (Recharts 3.11.3, with `react-is` pinned to 19.3.1) and three kinds of work: (1) a pure, unit-testable aggregation module over the existing `CategorizedRow[]` (monthly buckets, full-month stats, MoM, YoY, shares, top lists, drill-down builders); (2) a Resumen page plus a tab shell that lifts the Gastos filter, view and review-sheet state out of `ExpenseList`/`FilteredExpenses` so a drill-down can write it; (3) a system-following dark mode, which is a mechanical class migration across 11 source files plus CSS variables. The codebase already has everything the aggregations need: `CategorizedRow` carries `categoryId`, `source`, `counts`, `month`, `amountMinor`, `payerName`, `nameKey`; `filterRows` already applies the shared `Period`; `formatEur`, `monthName`, `monthLabel`, `displayLabel`, `paletteFor`, `Sheet`, `SegmentedControl`, `CategoryPill` and `ReviewSheet` are reusable as they are.

Recharts 3.11.3 installs cleanly, bundles under Vite 8, and does what the UI-SPEC needs, with four findings that change how it must be used (all probed in a scratch project this session): the chart-level `onClick` is unreliable for taps (its active index is a string and goes stale without a preceding mouse move), so month taps should use transparent per-month hit rectangles rendered inside the chart with `usePlotArea`/`useXAxisScale`; tick text colors must be passed as `fill: 'var(--color-gray-600)'` (Recharts mirrors `fill` into an inline `style`, which beats a Tailwind `fill-*` class); `Cell` is deprecated, so per-month fade uses a custom `shape`; and `accessibilityLayer` defaults to `true` and must be turned off to match the UI-SPEC. jsdom 31 has no `ResizeObserver`, so Wave 0 must stub it in `src/test-setup.ts`.

Quick task 261231-scp (filter icon button with count badge, draft + Aplicar) landed on main in commits 32c3db2 and b213f36 [VERIFIED: git log], so `FilterBar.tsx` is at the state the UI-SPEC assumes for Gastos and the Phase 3 plans start from it. Baseline verified today: `npx vitest run` 47 files / 1006 tests passed, `npm run typecheck` and `npm run lint` clean.

**Primary recommendation:** Build `src/domain/insights.ts` first (pure, TDD, integer cents, injected `today`), then the tab shell with lifted state, then Resumen cards with Recharts for the two time-series charts only (overlay hit-rects for month taps), then the dark-mode migration last as its own plan; install `recharts@3.11.3` and `react-is@19.3.1` together as pinned direct dependencies in the first plan.

## Architectural Responsibility Map

This is a browser-only phase (no database, no new proxy routes; Resumen has no writes, UI-SPEC "Interaction Contract").

| Capability | Primary Tier | Secondary Tier | Rationale |
|------------|-------------|----------------|-----------|
| Aggregation (monthly buckets, averages, MoM, YoY, top lists) | Browser / Client (`src/domain`, pure) | — | Data is already in the browser as the normalized ledger (~958 rows); no server round trip; pure functions are unit-testable with an injected `today` |
| Filtering (Desde/Hasta/Categoría) | Browser / Client | — | Reuses `filterRows`; bounds compare 'YYYY-MM-DD' text, never a time zone |
| Charts and legend toggles | Browser / Client | — | Recharts SVG for two time-series charts; ranked bars and split bar are HTML/CSS |
| Cross-tab drill-down state | Browser / Client (shell component state) | — | Plain `useState` in the shell; no router, nothing persisted (D-03, D-06) |
| Suggestion confirmation from Resumen | Browser / Client → API / Backend (existing paced write path) | — | Reuses `useCategoryWrites`; Resumen adds no request of its own |
| Dark mode and chart theming | Browser / Client (CSS variables, `prefers-color-scheme`) | — | Pure CSS: repaints on scheme change without JavaScript (D-16) |
| Data load, stale banner, refresh | API / Backend + Browser (Phase 1, unchanged) | — | Resumen mounts only after the snapshot is loaded |

## Standard Stack

### Core

| Library | Version | Purpose | Why Standard |
|---------|---------|---------|--------------|
| recharts | 3.11.3 | Monthly stacked bars, per-month payer bars | Fixed by the project stack (`.claude/CLAUDE.md`) and UI-SPEC "Chart library". `npm view recharts version` returned `3.11.3`, modified 2026-11-29 [VERIFIED: npm registry] |
| react-is | 19.3.1 | Recharts peer; must match React | `peerDependencies` of recharts 3.11.3 list `'react-is': '^16.8.0 || ^17.0.0 || ^18.0.0 || ^19.0.0'` [VERIFIED: npm registry]. The installed copy today is 17.0.2, pulled transitively by `@testing-library/jest-dom > @testing-library/dom > pretty-format` [VERIFIED: `npm ls react-is`]. Add `react-is@19.3.1` as a direct dependency (CLAUDE.md and UI-SPEC pin it) |

Already installed and reused: react 19.3.1, zustand 5.1.1 (not touched: nothing new persisted), @tanstack/react-query 5.109.0 (data load, unchanged), zod 4.6.7 (unchanged), Tailwind 4.3.5 via `@tailwindcss/vite`, Temporal (native, Node 26 and browsers) [VERIFIED: package.json, tsconfig.app.json `"lib": ["ES2023", "ESNext.Temporal", ...]`].

### Supporting

| Library | Version | Purpose | When to Use |
|---------|---------|---------|-------------|
| `Intl.NumberFormat` / `Temporal` (built in) | n/a | es-ES percent ("58 %"), signed deltas ("+12 %"), whole-euro axis ticks ("1.500 €"), month math | Always; no date or money library (project rule "Dates / money: `Intl` + integer cents") |

### Alternatives Considered

| Instead of | Could Use | Tradeoff |
|------------|-----------|----------|
| Recharts for ranked category bars and payer split bar | Recharts `BarChart layout="vertical"` | UI-SPEC decided plain HTML/CSS: lighter, rows are real `<button>`s (accessible, 44px hit area), no chart dependency for them. Keep as decided |
| Chart-level `onClick` for month taps | Per-month transparent hit rectangles (recommended, below) | Chart `onClick` is unreliable on touch (Pitfall 1); overlay is deterministic and testable |
| shadcn chart wrapper (CLAUDE.md/CONTEXT mention) | Plain Tailwind + CSS variables | UI-SPEC records the user ruling "plain Tailwind, no shadcn" (`components.json` absent, `npx shadcn info` checked 2026-12-31). Follow UI-SPEC: no shadcn |

**Installation:**
```bash
# run inside the project: its .npmrc sets registry=https://registry.npmjs.org/
npm install --save-exact recharts@3.11.3 react-is@19.3.1
```

**Version verification:** `npm view recharts version` gave `3.11.3`; `npm view react-is version` gave `19.3.1` (2026-12-31) [VERIFIED: npm registry]. `npm view recharts scripts.postinstall` printed nothing (no postinstall) [VERIFIED].

## Package Legitimacy Audit

| Package | Registry | Age | Downloads | Source Repo | Verdict | Disposition |
|---------|----------|-----|-----------|-------------|---------|-------------|
| recharts | npm | multi-year (v3.11.3 published 2026-11-29) | ~66.1M/wk | github.com/recharts/recharts | OK | Approved |
| react-is | npm | multi-year (19.3.1 published 2026-10-14) | ~439M/wk | github.com/react/react (per seam `repoUrl`) | OK | Approved |

Seam output: `gsd_run query package-legitimacy check --ecosystem npm recharts react-is` returned verdict `OK` for both, `postinstall: null`, `deprecated: false` [VERIFIED: package-legitimacy seam]. Both names come from `.claude/CLAUDE.md` (user-approved stack), so they are not name-provenance risks.

**Packages removed due to [SLOP] verdict:** none
**Packages flagged as suspicious [SUS]:** none

Note for the planner: recharts brings about ten transitive packages (`@reduxjs/toolkit`, `react-redux`, `immer`, `reselect`, `es-toolkit`, `victory-vendor`, `decimal.js-light`, `eventemitter3`, `tiny-invariant`, `use-sync-external-store`) [VERIFIED: npm view recharts dependencies]. The Phase 1 gate (`check:staged`, `package-lock.json` review) applies at install time.

## Architecture Patterns

### System Architecture Diagram

```
 Snapshot (react-query, Phase 1) ──► normalize() ──► Ledger.rows (LedgerRow[])
                                                        │
                       ┌────────────────────────────────┘
                       ▼
        useCategorized(ledger, token)  [extract the 3 useMemos now in ExpenseList]
        custom categories ─► categorizeRows ─► rows: CategorizedRow[]  ─► pending suggestions
                       │
        ┌──────────────┴───────────────────────────────┐
        ▼                                              ▼
   Shell (new, owns plain state; resets on reload, D-06)
   tab: 'gastos'|'resumen'   gastos: { view, filters(applied) }   resumen: { draft, applied }
        │                         ▲                          │
        │                         │ drill-down writes        │ applied filters only
        ▼                         │ (replace, never merge)   ▼
   ExpenseList / FilteredExpenses ◄──────────── InsightsPage (new)
   (optionally controlled)                         │
                                                   ├─ insights.ts (pure): countedRows → buildMonths(today)
                                                   │     → monthStats / MoM / YoY / shares / topMonths /
                                                   │       topNames / biggestExpenses
                                                   ├─ Stats row, Suggestion note ──► ReviewHost ──► useCategoryWrites
                                                   ├─ Monthly card: Recharts BarChart (stacked, shape fade)
                                                   │     + MonthHits overlay (tap ► MonthSheet ► "Ver gastos")
                                                   ├─ Category list / Pagado por split bar / top lists (HTML)
                                                   └─ Pagado por trend: Recharts BarChart (grouped)
   Dark mode: index.css theme variables under prefers-color-scheme; charts read var(--cat-chart), var(--color-gray-*)
```

### Recommended Project Structure

```
src/
├── domain/
│   └── insights.ts            # NEW pure aggregation + drill-down builders (injected today)
├── features/
│   ├── shell/                 # NEW: Shell.tsx (tabs + lifted state), useCategorized.ts
│   ├── insights/              # NEW: InsightsPage, MonthlyCard, MonthHits, MonthSheet,
│   │                          #      CategoryList, PayerCard, TopLists, StatsRow, FilterBlock
│   └── expenses/              # EDIT: ExpenseList (optionally controlled), FilteredExpenses,
│                              #       FilterBar summary, ReviewHost (extracted)
├── ui/
│   ├── DateRangeFields.tsx    # NEW shared Desde/Hasta (extracted from FilterBar)
│   └── Hatch.tsx / chartTheme # NEW small SVG pattern + hatch helpers (optional)
└── index.css                  # EDIT: theme tokens, dark overrides, --cat-chart per palette id
tests/domain/insights.test.ts          # NEW node-project unit tests
tests/domain/insights.real.test.ts     # NEW, skipped without .private/snapshot.json
src/features/insights/*.dom.test.tsx   # NEW jsdom tests
```

Existing layout facts: pure-domain tests live in `tests/domain/*.test.ts` (Vitest project `node`, `include: ['tests/**/*.test.ts']`); component tests are `src/**/*.dom.test.tsx` (project `dom`, jsdom, `setupFiles: ['src/test-setup.ts']`) [VERIFIED: vite.config.ts:126-145].

### Pattern 1: Pure aggregation with injected `today`

**What:** One module turns `CategorizedRow[]` + applied filters + `today` into a plain data object. No component computes a total.
**Rules (all from UI-SPEC "Figures and period rules", checked against the code):**
- Counted rows: `filterRows(rows, { query: '', categoryId, period })` then keep `row.counts`. `filterRows` with `categoryId === null` keeps income and transfer rows, so the `counts` filter is mandatory; `counts` is already `false` for income, transfer, unknown kind, SETTLED and foreign-currency rows [VERIFIED: src/domain/normalize.ts:86-98 `excludedReasonFor`]. The "Sin categoría" filter value is `UNCATEGORIZED_ID = 'none'` and `filterRows` already handles it (`row.categoryId === f.categoryId`).
- Month key is `row.month` (`'YYYY-MM'` text). Money stays integer cents: `amountMinor` is "Money out is positive" [VERIFIED: normalize.ts:29].
- Month axis: every month from `max(Desde month, first month with counted spending in the whole ledger)` to `min(Hasta month, last month with counted spending in the whole ledger)`. Generate with `Temporal.PlainYearMonth.from(m).add({ months: 1 })` and `PlainYearMonth.compare`. Use the ledger-wide first/last month (not category-filtered) so the axis does not jump when the category changes.
- Month status: `running` when `month === today.slice(0, 7)` (or later); `cut` when Desde is after the month's first day or Hasta is before its last day; else `full`. First/last day: `PlainYearMonth.toPlainDate({ day: 1 })` and `daysInMonth` [VERIFIED by running Temporal on Node 26: `2026-12` → `2026-12-01`, `2024-02` daysInMonth `29`].
- Average = sum of full-month totals / number of full months, rounded once (`Math.round`) to cents; median = middle (or mean of middle two, rounded) of full-month totals. A full month with zero spending counts (it is a real month), as the UI-SPEC states for the first tricount month.
- MoM: latest full month L vs the calendar month P just before it; P must itself be a full month on the axis and have a total above 0; else `{ kind: 'na', reason }` with the UI-SPEC reason strings. Value `(L - P) / P`; display with one decimal below 10 %, none above.
- YoY: over the whole ledger with only the category filter; compare only months whose counterpart `m.subtract({ years: 1 })` is on or after the first month with spending, on both sides.
- Shares and the three views: compute every view from the same `counted` array so totals match to the cent (D-08); share is `total <= 0 ? null : part / total` and the UI prints "—".
- Top names: group by `nameKey`, label `displayLabel(group)`, rank by total; biggest expenses: sort by `amountMinor` desc, ties by `sortKey` desc then `id` asc. Both operate on the filtered counted rows.

**Example:**
```typescript
// Source: this repo (src/domain/filter.ts, src/domain/list.ts); signatures are the proposal for insights.ts
import { type Period, filterRows } from './filter.ts';
import type { CategorizedRow } from './categorize.ts';

export type InsightFilters = { categoryId: string | null; period: Period };
export type MonthStatus = 'full' | 'running' | 'cut';
export type MonthBucket = {
  month: string; // 'YYYY-MM'
  status: MonthStatus;
  totalMinor: number;
  count: number;
  byCategory: ReadonlyMap<string, number>; // categoryId -> cents
  byPayer: ReadonlyMap<string, number>; // payerName -> cents
};

export function countedRows<T extends CategorizedRow>(rows: readonly T[], f: InsightFilters): T[] {
  return filterRows(rows, { query: '', ...f }).filter((row) => row.kind === 'expense' && row.counts);
}
export function buildMonths(
  all: readonly CategorizedRow[], // whole ledger, for the axis ends
  f: InsightFilters,
  today: string, // injected: the module never reads the clock
): MonthBucket[] { /* ... */ return []; }
```

### Pattern 2: Optionally controlled Gastos state (keep existing tests green)

**What:** Seven dom test files render `ExpenseList` directly with `ledger`, `token`, `today` props (`FilterBar.dom.test.tsx`, `ExpenseList.dom.test.tsx`, `MonthGrid`, `ReviewSheet`, `CategorySheet`, `CategoryForm`, `main`) [VERIFIED: grep]. Make `view`, `filters` and their setters **optional props**; when absent the component falls back to its own `useState` exactly as today. The shell passes them. The month sheet's inner `FilteredExpenses` (`singleMonth`) keeps local state.
**Why:** a drill-down must write Gastos' `view` (`'month' | 'all'`, today in `ExpenseList`) and applied filters (today `chosenFilters` in `FilteredExpenses`) from outside; changing the required signature would force edits in all those test files.
**Also lift:** the three `useMemo`s (`custom`, `rows`, `pending`) and `confirmReview` + `ReviewSheet` mounting, because Resumen's suggestion note must open the same review flow. Extract `useCategorized(ledger, token)` and a `ReviewHost` component; `ExpenseList` and `InsightsPage` both use them.

### Pattern 3: Monthly stacked chart with per-month fade, theme colors and a deterministic tap layer

**What:** `BarChart` (`responsive`, `accessibilityLayer={false}`), one `Bar` per visible category with the same `stackId`, each drawn by a custom `shape` that renders a `<rect>` carrying `data-cat` and `className="fill-(--cat-chart) stroke-surface"` and `opacity` from the month status. Hit layer is a child component using `usePlotArea` and `useXAxisScale`. Legend is HTML chips (not `Legend`); hidden categories are simply not rendered as `<Bar>`. Use index-based data keys (`c0`, `c1`, ...) mapped to category ids, never raw ids or payer names as `dataKey`.
**Verified in a scratch project against recharts 3.11.3 + React 19.3.1 + jsdom 31:** `responsive` + `width="100%"` renders in jsdom (width falls back to 100px since jsdom has no layout); a custom `shape` rendered one `<rect>` per datum; the overlay `<rect>` got `width` 8.67 and `x` 77.67 for 3 months in a 100px plot and `fireEvent`-style `click` reached its handler.
**Example:**
```tsx
// Source: probed against recharts@3.11.3 (types/hooks.d.ts, types/cartesian/Bar.d.ts) in a scratch project
import { Bar, BarChart, CartesianGrid, usePlotArea, XAxis, YAxis } from 'recharts';

function MonthHits({ months, onPick }: { months: string[]; onPick(month: string): void }) {
  const area = usePlotArea();
  if (!area || months.length === 0) return null;
  const band = area.width / months.length; // category axis: equal bands
  return (
    <g>
      {months.map((month, i) => (
        <rect
          key={month}
          x={area.x + i * band}
          y={area.y}
          width={band}
          height={area.height}
          className="cursor-pointer fill-transparent hover:fill-gray-500/10 active:fill-gray-500/20"
          onClick={() => onPick(month)}
        />
      ))}
    </g>
  );
}

// <BarChart responsive width="100%" height={240} data={data} accessibilityLayer={false}>
//   <CartesianGrid vertical={false} stroke="var(--color-gray-200)" />
//   <XAxis dataKey="month" tick={{ className: 'text-sm', fill: 'var(--color-gray-600)' }} tickLine={false} />
//   <YAxis width={64} domain={[0, 'auto']} tick={{ className: 'text-sm', fill: 'var(--color-gray-600)' }} />
//   {visible.map((c, i) => <Bar key={c.id} dataKey={`c${i}`} stackId="m" shape={segment(c)} isAnimationActive={false} />)}
//   <MonthHits months={months} onPick={openSheet} />
// </BarChart>
```
`cursor-pointer` on the rects also matters on iOS Safari (clicks on non-interactive SVG without a pointer cursor can be dropped) [ASSUMED: known iOS Safari delegation quirk; the UI-SPEC already requires `cursor-pointer` on every control].

### Pattern 4: Hatch for "Sin categoría" and payer styles

An SVG `<pattern>` inside the chart (`<defs>` is accepted as a `BarChart` child and was rendered in the probe), `patternTransform="rotate(45)"`, stripe `className="stroke-gray-500"` on a `fill-gray-100` background rect. Use `useId()` for the pattern id (React 19 ids look like `_r_3_`, valid in `url(#…)`); two charts on one page must not share an id. HTML bars and swatches use `repeating-linear-gradient(45deg, <stripe> 0 2px, transparent 2px 6px)` per UI-SPEC.

### Pattern 5: Drill-down as pure builders + one handler

Pure functions return the Gastos `Filters` to apply (category, `period`, `query`); one shell handler does the three things from UI-SPEC "Drill-down": set `tab = 'gastos'`, set Gastos `view = 'all'`, replace Gastos applied filters, then `window.scrollTo({ top: 0 })` and request focus on the Gastos summary line. Month drill-down: `from = max(firstDay, period.from)`, `to = min(lastDay, period.to)` using plain text comparison of `'YYYY-MM-DD'` (same rule as `filterRows`). Name drill-down passes the group label as `query`; Gastos matches `row.nameKey.includes(nameKey(query))`, which always matches the group it came from [VERIFIED: filter.ts:27-37].
Focus without an effect: a callback ref on the summary line that calls `focus()` when a "pending focus" flag set by the handler is true (same pattern as `Sheet`'s ref callback that calls `showModal()`); DOM focus is the external system, so this satisfies the React rule.

### Pattern 6: Dark mode via Tailwind 4 theme variables

Verified with the repo's own Vite 8.4.6 + `@tailwindcss/vite` 4.3.5 in a scratch build: Tailwind emits theme variables inside `@layer theme { :root,:host { --color-gray-100: … } }`, utilities reference them (`.bg-gray-100{background-color:var(--color-gray-100)}`), and an **unlayered** `@media (prefers-color-scheme: dark) { :root { --color-gray-100: #1f2937 … } }` placed in `index.css` overrides them, so every existing `gray-*` class re-themes without edit. `fill-(--cat-chart)` and `stroke-surface` utilities both compile (`fill:var(--cat-chart)`, `stroke:var(--color-surface)`), `dark:` is the media-query variant (existing `StaleBanner` uses it). Theme variables that no utility references are not emitted in `@layer theme` (the unused `--color-accent` was absent in the probe), so declare the new tokens in `@theme static { … }` as the UI-SPEC says, because JavaScript/SVG `var(--color-gray-600)` references are invisible to Tailwind's scanner.

### Anti-Patterns to Avoid

- **Chart `onClick` for month taps** (stale index, string index; Pitfall 1).
- **`Cell` for per-month opacity** (deprecated, removed in Recharts 4.0; use `shape`).
- **Raw category ids, payer names or labels as `dataKey`, CSS class or pattern id.** Untrusted text; labels can contain spaces and symbols. Use index keys and `data-cat` from `PALETTE_IDS` only.
- **Computing totals in components.** Every number comes from `insights.ts` so the three views cannot drift.
- **`useEffect` for derived chart data, drill-down focus or tab scroll.** Derive with `useMemo`, act in handlers, use a callback ref for focus (CLAUDE.md React Rules; invoke `react-tips:no-unnecessary-effects` before any effect).
- **Mounting Recharts in a hidden tab.** A hidden container measures 0px; unmount the inactive panel (UI-SPEC "Tab bar").

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| Month iteration and arithmetic | String slicing/`Date` math | `Temporal.PlainYearMonth` (`add`, `subtract({ years: 1 })`, `compare`, `daysInMonth`, `toPlainDate`) | Project rule: all date code uses Temporal; verified results above |
| es-ES percent, signed deltas, whole-euro ticks | Manual separators/NBSP | `Intl.NumberFormat('es-ES', { style: 'percent' })` → "58 %"; `{ signDisplay: 'exceptZero' }` → "+12 %", "0 %"; currency with `maximumFractionDigits: 0, useGrouping: 'always'` → "1.500 €" | All three verified on Node 26; UI-SPEC forbids hard-coded separators |
| Money formatting | New formatter | `formatEur(minor)` in `src/domain/format.ts` | Exact integer-cents path already tested |
| Per-name display label | New "most common spelling" logic | `displayLabel(rows)` in `src/domain/list.ts` | Deterministic tie-breaks both phones agree on |
| Category color/palette | New color mapping | `Category.color` (palette id) + `[data-cat]` rules in `index.css` | D-17: a category looks the same everywhere |
| Median/average | A stats library | ~10 lines on sorted integer arrays | Needs exact cent rounding rules from the UI-SPEC |
| Bottom sheet, tab control, review flow | New dialog/tab components | `Sheet`, `SegmentedControl`, `ReviewSheet` (+ extracted `ReviewHost`) | Already accessible and tested (focus return, Escape, exit animation) |
| Chart hit-testing for taps | Pixel math from raw pointer events | Recharts `usePlotArea` + `useXAxisScale` hooks in one overlay component | Recharts owns layout and margins |

**Key insight:** the risky parts are not charting but the period rules (partial months, YoY comparability) and keeping three views equal to the cent; both belong in one pure, exhaustively tested module.

## Common Pitfalls

### Pitfall 1: Chart `onClick` reports the wrong month on touch
**What goes wrong:** `BarChart onClick` receives `activeTooltipIndex`/`activeLabel` from tooltip state, not from the click point.
**Why it happens:** Probe on 3.11.3: with a `mousemove` first, clicks at three x positions returned indices `"0"`, `"1"`, `"2"` (correct); with **no** prior `mousemove`, clicks at two different x positions both returned `"0"` (stale). The index is a **string** at runtime even though the type is `number | TooltipIndex`. Events are rAF-throttled by default (`throttleDelay: 'raf'`).
**How to avoid:** use the overlay hit rectangles (Pattern 3); keep the month `<select>` as the keyboard path (UI-SPEC). If the chart-level handler is used anywhere, coerce with `Number()` and never trust it without a preceding hover.
**Warning signs:** tapping the last column opens the first month on a phone.

### Pitfall 2: Tick colors ignore Tailwind `fill-*` classes
**What goes wrong:** `tick={{ className: 'fill-gray-600 text-sm' }}` renders `<text fill="#666" style="fill: rgb(102, 102, 102)" class="… fill-gray-600 text-sm">`; the inline style wins, ticks stay `#666` in dark mode.
**How to avoid:** `tick={{ className: 'text-sm', fill: 'var(--color-gray-600)' }}` renders `fill="var(--color-gray-600)" style="fill: var(--color-gray-600);"` (verified). `text-sm` (font-size) is not overridden. Same for `CartesianGrid stroke`. Declare the referenced variables with `@theme static`. This refines UI-SPEC "Chart SVG text uses … utility classes (`fill-gray-600 text-sm`)": the fill must be passed as a variable, the size can stay a class.

### Pitfall 3: `accessibilityLayer` defaults to true
**What goes wrong:** Recharts 3 adds keyboard/ARIA behavior to the SVG by default (`defaultCartesianChartProps.accessibilityLayer: true`) [VERIFIED: types/chart/CartesianChart.d.ts]. The UI-SPEC wants the chart to be `role="img"` with a summary label.
**How to avoid:** pass `accessibilityLayer={false}` (probe: the SVG then has no `role` and no `tabindex`) and wrap the chart in `<div role="img" aria-label="…">`.

### Pitfall 4: Page canvas stays the browser's dark default, not `#111827`
**What goes wrong:** `color-scheme: light dark` makes the canvas dark automatically, but cards are `bg-surface` (`#111827`); the page behind them is the UA `Canvas` color, a visibly different grey. The UI-SPEC migration table does not list a body rule.
**How to avoid:** add `body { background-color: var(--color-surface); color: var(--color-gray-900); }` (or `bg-surface text-gray-900` on `<main>` and the early-return screens) in the dark-mode plan [ASSUMED: browser canvas colors differ from `#111827`; confirm in the iPhone/desktop dark pass].

### Pitfall 5: Theme variables not emitted or class migration breaks tests
**What goes wrong:** (a) A variable only referenced from JS/SVG (`var(--color-gray-600)`) is tree-shaken from `@layer theme`; (b) existing tests assert migrated classes.
**How to avoid:** `@theme static`; update the four assertions found by grep: `src/ui/Sheet.dom.test.tsx:214` (`'bg-white'`), `FilterBar.dom.test.tsx:178` (`'text-xs'`) and `:286` (`'bg-black'`), `ExpenseList.dom.test.tsx:241` (`.bg-white` null check) [VERIFIED: grep]. Migration size today: `bg-white` 10 hits/5 files, `bg-black` 13/11, `outline-black` 19/10, `text-white` 14/11, `text-black` 1, `ring-black` 1, `accent-black` 1, `bg-red-700` 1, `backdrop:bg-black` 1, `text-xs` 3/2 files, `font-medium` 5/4, `font-bold` 2/2 [VERIFIED: grep counts, non-test `.tsx`].

### Pitfall 6: jsdom lacks `ResizeObserver` (and `scrollTo` is a stub that logs)
**What goes wrong:** `responsive` charts call `ResizeObserver`; jsdom 31 reports `typeof ResizeObserver === 'undefined'` [VERIFIED: probe]. `window.scrollTo` exists but is "not implemented" noise.
**How to avoid:** Wave 0: add a no-op `ResizeObserver` class and `window.scrollTo = () => {}` to `src/test-setup.ts` (it already polyfills `HTMLDialogElement.showModal` and `AnimationEvent` the same way). With the stub, charts render at a fallback width; assert structure (segments, `data-cat`, opacity, overlay clicks), not pixel geometry.

### Pitfall 7: Month fade and 0-height segments
Per-month fade is a `shape` prop concern: `shape` receives `index` and `payload`; opacity from `bucket.status !== 'full'` → `0.45`. Zero-value segments still call `shape` (height 0): render nothing for `height <= 0` to avoid stray 1px separator lines.

### Pitfall 8: Net-negative months/categories (refunds)
A refund row that counts makes a category or month net negative; `domain={[0, 'auto']}` would clip it and shares go negative. Real data has no such row today (all 958 entries are negative upstream values, i.e. spending) [VERIFIED: local scan of `.private/snapshot.json`, no values printed]. Follow the UI-SPEC backstop: shares and deltas show "—" when the denominator is ≤ 0; Y domain starts at 0; the held-out domain test asserts the three views still sum to the same Total. Superseded by D-18 (user ruling): Resumen analyses spending only, so there is no refund case, refund fixture or held-out refund test (see Open Question 2).

### Pitfall 9: Payer identity is by name
`LedgerRow` has `payerName` only (no payer id) [VERIFIED: normalize.ts:33]; two members with the same display name would merge, and the unknown payer is the literal `'—'`. Acceptable for a two-person tricount; group by `payerName` and keep names as text nodes. Do not use names as chart keys (index keys).

### Pitfall 10: Gastos filter files are shared with quick 261231-scp
Quick 261231-scp landed on main in 32c3db2 (draft Gastos panel filters applied with Aplicar) and b213f36 (filter icon button with count badge) [VERIFIED: git log], so `FilterBar.tsx` now has the icon toggle with a count badge and a draft applied with Aplicar. Phase 3 edits the same files (summary line, `DateRangeFields` extraction, drill-down overwrite, dark classes) and starts from that post-scp state. See Open Question 1.

### Pitfall 11: Time-based tests need an injected `today`
Fake timers do not move `Temporal.Now` (project note in STATE.md); never read the clock inside `insights.ts`; `InsightsPage` takes an optional `today` prop (like `ExpenseList`) and reads `todayIso()` once.

## Code Examples

### es-ES figures (verified on Node 26.15.1)
```typescript
// Source: probe run this session
const pct = new Intl.NumberFormat('es-ES', { style: 'percent' });                      // 0.58  -> "58 %"
const delta0 = new Intl.NumberFormat('es-ES', { style: 'percent', signDisplay: 'exceptZero', maximumFractionDigits: 0 }); // +12 %, -3 %, 0 %
const delta1 = new Intl.NumberFormat('es-ES', { style: 'percent', signDisplay: 'exceptZero', maximumFractionDigits: 1 }); // +3,4 %, -3,5 %
const axisEur = new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0, useGrouping: 'always' }); // 1.500 €, 10.000 €
// "<1 %" is custom: 0.004 formats as "0 %", so branch on share > 0 && share < 0.01 before formatting.
// Axis ticks: chart data stays in cents, so tickFormatter={(v) => axisEur.format(v / 100)}.
// Short month with year on January/first tick: Temporal.PlainDate.from('2026-01-15')
//   .toLocaleString('es-ES', { month: 'short', year: '2-digit' }) -> "ene 26"
```

### Pure test row factory (existing convention)
```typescript
// Source: tests/domain/filter.test.ts:12-30 (reuse this shape for insights tests)
function row(name: string, overrides: Partial<CategorizedRow> = {}): CategorizedRow {
  return { id: name, sortKey: '2026-12-01T10:00:00.000000', date: '2026-12-01', month: '2026-12',
    name, nameKey: nameKey(name), amountMinor: 100, kind: 'expense', status: 'ACTIVE',
    payerName: 'Persona A', counts: true, excludedReason: null,
    tricount: { standard: '', custom: '' }, categoryId: 'none', source: 'none', ...overrides };
}
```

### Overlay + stacked bars skeleton
See Pattern 3.

## State of the Art

| Old Approach | Current Approach | When Changed | Impact |
|--------------|------------------|--------------|--------|
| `<ResponsiveContainer>` wrapper | `responsive` prop on the chart (`width="100%"`, standard CSS sizing) | Recharts 3.x | One less wrapper; verified rendering in jsdom [VERIFIED: types/util/types.d.ts, probe] |
| `<Cell>` per-datum styling | `shape` / `content` props | `Cell` deprecated, removal in Recharts 4.0 [VERIFIED: types/component/Cell.d.ts] | Use `shape` for the month fade |
| Recharts 2 `accessibilityLayer` opt-in | Default `true` in 3.x | Recharts 3.0 | Pass `false` to get `role="img"` semantics |
| Chart state read via `onClick(activeLabel)` | Public hooks (`usePlotArea`, `useXAxisScale`, `useXAxisTicks`) | 3.1 / 3.8 per `@since` tags | Deterministic overlays |

**Deprecated/outdated:** `Cell` (above); the CLAUDE.md/CONTEXT mention of a "shadcn chart wrapper" is superseded for this phase by the UI-SPEC ruling (no shadcn).

## Assumptions Log

| # | Claim | Section | Risk if Wrong |
|---|-------|---------|---------------|
| A1 | iOS Safari can drop `click` on SVG elements without `cursor: pointer`, so the overlay rects need it | Pattern 3 | Low: `cursor-pointer` is already required by the UI-SPEC; real-phone pass (UI-SPEC backstop) catches it |
| A2 | The browser's default dark `Canvas` color differs enough from `#111827` to need a `body` background rule | Pitfall 4 | Low: worst case the rule is redundant |
| A3 | Real-device touch taps reach the overlay rects' `onClick` the same way as the jsdom `click` (not testable here) | Pattern 3 | Medium: covered by the UI-SPEC end-of-phase iPhone Safari pass; the month `<select>` is the fallback path |
| A4 | Month axis ends use the whole ledger (not the category-filtered rows) | Pattern 1 | Low: UI-SPEC says "first month with spending in the ledger"; wording is ambiguous but the ledger-wide reading keeps the axis stable across category changes |
| A5 | Not lazy-loading the Resumen chunk is acceptable (adds about 117 KiB gzip to the single bundle) | Environment / Bundle | Confirmed by D-19 (user ruling): load up front, no lazy-loading in v1 |

## Open Questions

1. **Does quick task 261231-scp land before Phase 3 execution?**
   - Settled by source [VERIFIED: git log on main]: scp landed in commits 32c3db2 (draft Gastos panel filters applied with Aplicar) and b213f36 (filter icon button with count badge), with its docs in d25d44f, all before this research commit. Phase 3 plans start from the post-scp `FilterBar`; no Phase 3 plan does scp's work.

2. **Rendering of net-negative categories/months (refunds)**
   - What we know: UI-SPEC fixes "Y domain starts at 0" and "—" for non-positive denominators; real data has no refunds.
   - What's unclear: whether a negative stack segment should be clipped (default with `domain [0, 'auto']`) or clamped to 0 in chart data (which would make the chart disagree with the Total).
   - Recommendation: keep data exact and let the domain clip; add the held-out test from the UI-SPEC. Needs a user ruling only if refunds start to appear.
   - RESOLVED (D-18): Resumen analyses spending only; there is no refund or net-negative case to design for: no refund fixtures, no refund-specific rendering or share rules and no held-out refund test.

3. **Lazy-load the Resumen chunk?**
   - What we know: Recharts adds about 421 KB minified / 120 KB gzip to the bundle (measured, below); the app opens on Gastos (D-03).
   - What's unclear: whether load time matters to the user.
   - Recommendation: no lazy loading in v1 (simplicity); revisit if the phone load time bothers the user.
   - RESOLVED (D-19): Recharts and the Resumen code load up front with the rest of the app; no lazy-loading in v1; the bundle check stays in the phase gate.

## Environment Availability

| Dependency | Required By | Available | Version | Fallback |
|------------|------------|-----------|---------|----------|
| Node.js | build, tests | ✓ | v26.15.1 (`engines: 26.x`) | — |
| npm + public registry | `npm install recharts react-is` | ✓ inside the project (`.npmrc`: `registry=https://registry.npmjs.org/`) | — | The global npm config in this environment points elsewhere and returns `E401` outside the project; install from the project root only |
| vitest / jsdom / Testing Library | tests | ✓ | vitest 5.1.2, jsdom 31.3.0, @testing-library/react 16.3.3 | — |
| Native `Temporal` | all date code | ✓ (Node 26; browsers per CLAUDE.md) | — | none by design (no polyfill, D-23) |
| `.private/snapshot.json` (real tricount, 958 entries, 28 months) | optional real-data reconcile test | ✓ locally, git-ignored | — | Skip the test on a clean checkout (`describe.skipIf`, pattern of `reconcile.real.test.ts`) |
| Context7 / ctx7 CLI | docs lookup | ✗ | — | Verified Recharts directly from the installed package types and runtime probes |

**Missing dependencies with no fallback:** none.

Measured (scratch Vite 8.4.6 builds): React-only app 218,271 B minified / 67,615 B gzip; same app with Recharts (`BarChart`, `Tooltip`, hooks) 639,146 B / 187,850 B, so Recharts adds about 420,900 B minified / 120,200 B gzip. Current production bundle: `dist/assets/index-*.js` 416,106 B / 125,009 B gzip [VERIFIED: builds and `gzip -c | wc -c` this session]. `npm run check:bundle` (credential/upstream-marker scan) must still pass after the install.

## Validation Architecture

(`workflow.nyquist_validation` is `false` in `.planning/config.json`; included because the orchestrator asked for it explicitly.)

### Test Framework

| Property | Value |
|----------|-------|
| Framework | Vitest 5.1.2, two projects: `node` (`tests/**/*.test.ts`) and `dom` (`src/**/*.dom.test.tsx`, jsdom 31.3.0, `src/test-setup.ts`) [VERIFIED: vite.config.ts:126-145] |
| Config file | `vite.config.ts` (`test.projects`) |
| Quick run command | `npx vitest run tests/domain/insights.test.ts` (domain) / `npx vitest run src/features/insights` (components) |
| Full suite command | `npm test` (`vitest run`); baseline today 47 files / 1006 tests, 0 failures, about 4 s |
| Other gates | `npm run typecheck` (`tsc --noEmit -p tsconfig.json && tsc --noEmit -p tsconfig.app.json`), `npm run lint` (`biome check .`), `npm run build` (`vite build`), `npm run check:bundle` [VERIFIED: package.json scripts] |

### Phase Requirements → Test Map

| Req ID | Behavior | Test Type | Automated Command | File Exists? |
|--------|----------|-----------|-------------------|-------------|
| INS-01 | Zero-filled month axis; stacked segments per category; legend chip hides a category's `<Bar>` only; incomplete months at 0.45 opacity | unit + dom | `npx vitest run tests/domain/insights.test.ts src/features/insights/MonthlyCard.dom.test.tsx` | ❌ Wave 0 |
| INS-02 | Category totals, shares ("<1 %"), ranked by amount, row drills down | unit + dom | `npx vitest run tests/domain/insights.test.ts src/features/insights/CategoryList.dom.test.tsx` | ❌ Wave 0 |
| INS-03 | Payer totals/shares equal the Total; trend chart series per payer | unit + dom | same pattern | ❌ Wave 0 |
| INS-04 | Applied vs draft filters; Desde after Hasta shows dedicated empty copy; bounds as text | unit + dom | `npx vitest run src/features/insights/FilterBlock.dom.test.tsx tests/domain/filter.test.ts` | partial (filter.test.ts ✅) |
| INS-05 | Average and median over full months only; running and cut months excluded | unit | `npx vitest run tests/domain/insights.test.ts` | ❌ Wave 0 |
| INS-06 | MoM value and each "—" reason | unit | same | ❌ Wave 0 |
| INS-07 | YoY comparable months, sub-line variants, no-data case | unit | same | ❌ Wave 0 |
| INS-08 | Top names (grouped by nameKey) and biggest expenses (ties newest first); 5 rows, "Ver más" to 10 | unit + dom | `npx vitest run tests/domain/insights.test.ts src/features/insights/TopLists.dom.test.tsx` | ❌ Wave 0 |
| INS-09 | Each tap target overwrites Gastos filters, switches tab and view, focuses the summary line | dom | `npx vitest run src/features/shell/Shell.dom.test.tsx` | ❌ Wave 0 |
| INS-10 | es-ES formats; Spanish copy in `es.ts`; dark tokens present in `index.css` | unit + manual | `npx vitest run tests/i18n/es.test.ts`; visual pass in both schemes (UI-SPEC backstop) | partial |
| EXP-05 | Deferral bookkeeping: REQUIREMENTS/ROADMAP edits | review | `grep -n "EXP-05" .planning/REQUIREMENTS.md .planning/ROADMAP.md` | n/a |

Cross-cutting held-out tests the UI-SPEC already requires (its refund-row test is dropped by D-18, spending only): a 1.234.567,89 € Total does not overflow the tiles at 343px; the real-data reconcile (`tests/domain/insights.real.test.ts`, skipped without `.private/snapshot.json`): sum of monthly buckets = sum of category totals = sum of payer totals = `ledger.totalSpentMinor` for the null filter.

### Sampling Rate
- **Per task commit:** the single touched test file, plus `npm run lint`
- **Per wave merge:** `npm test && npm run typecheck && npm run lint`
- **Phase gate:** full suite green, `npm run build` and `npm run check:bundle` clean, then the iPhone Safari pass for chart taps, dialog focus and the dark-mode visual checks (UI-SPEC backstops)

### Wave 0 Gaps
- [ ] `src/test-setup.ts`: no-op `ResizeObserver` class and `window.scrollTo` stub
- [ ] `tests/domain/insights.test.ts`, `tests/domain/insights.real.test.ts`
- [ ] `src/features/insights/*.dom.test.tsx` and `src/features/shell/Shell.dom.test.tsx`
- [ ] Fixture: the synthetic snapshot has only 12 entries in 2026-11/12, so DOM and domain tests need inline entries across more than 13 months for YoY and several full months (pattern: `inline(entries)` in `FilterBar.dom.test.tsx`)
- [ ] Framework install: `npm install --save-exact recharts@3.11.3 react-is@19.3.1`

## Security Domain

`security_enforcement` is on (ASVS level 1). This phase adds no authentication, session, network route or storage.

### Applicable ASVS Categories

| ASVS Category | Applies | Standard Control |
|---------------|---------|-----------------|
| V2 Authentication | no | unchanged (allowlisted proxy) |
| V3 Session Management | no | unchanged |
| V4 Access Control | no | Resumen performs no writes and no new request (UI-SPEC) |
| V5 Input Validation | yes | Untrusted expense, payer and category text rendered only as React text nodes or attribute strings; dates compared as text (never parsed from user input); palette ids come from `PALETTE_IDS`, never from data; index-based chart keys |
| V6 Cryptography | no | none |
| V14 Config / supply chain | yes | One new dependency set (recharts + transitive); legitimacy seam `OK`; exact-pinned versions; lockfile review; `check:bundle` after build |

### Known Threat Patterns for this stack

| Pattern | STRIDE | Standard Mitigation |
|---------|--------|---------------------|
| Markup/script via expense, payer or category names reaching SVG/HTML | Tampering | Text nodes only; no `dangerouslySetInnerHTML`; names never in class names, `dataKey`, pattern ids or style strings |
| CSS/class injection through palette id | Tampering | `data-cat` values only from the closed `PaletteId` union; literal class names (02-UI-SPEC rule) |
| Drill-down search text from a name | Tampering | `filterRows` treats the query as plain text after `nameKey` (T-02-10); never a RegExp |
| Typosquatted or malicious dependency | Supply chain | Package legitimacy gate passed; install from the project's public-registry `.npmrc`; review `package-lock.json` diff |
| Credentials in the new bundle | Info disclosure | No new env access; `npm run check:bundle` stays in the phase gate |

## Project Constraints (from CLAUDE.md)

- UI in Spanish, code in English; every string in `src/i18n/es.ts`.
- Money as integer cents, formatted once at display; no floats for money; all date code via Temporal (native, no polyfill); dates bucketed from the date string, never a time zone.
- Recharts 3 per the stack (the shadcn chart wrapper is superseded by the UI-SPEC "no shadcn" ruling); `react-is` pinned to 19.3.1.
- Biome for lint/format (single quotes, 2 spaces, line width 100); TypeScript 7 typecheck only (`tsc --noEmit`); Vitest for tests.
- React rule: `useEffect`/`useLayoutEffect` only to sync with an external system; load `react-tips:no-unnecessary-effects` before writing one; derive with `useMemo`; list and justify any kept effect in SUMMARY.md; reviewers treat an unjustified new effect as a finding.
- No router; tab state is plain component state.
- Proxy scope unchanged; no new env vars; nothing new persisted (D-06).
- Before file edits use a GSD workflow entry point (`/gsd-execute-phase` for planned phase work).

## Sources

### Primary (HIGH confidence)
- Installed `recharts@3.11.3` package (types and runtime), probed in a scratch project with React 19.3.1, react-is 19.3.1, jsdom 31.3.0: `types/chart/CartesianChart.d.ts` (`accessibilityLayer: true` default, `responsive: false` default), `types/util/types.d.ts` (`responsive`, `accessibilityLayer` docs), `types/component/Cell.d.ts` (deprecated), `types/cartesian/Bar.d.ts` (`shape`, `BarShapeProps`, `stackId`, `maxBarSize`), `types/hooks.d.ts` (`usePlotArea`, `useXAxisScale`), `types/synchronisation/types.d.ts` (`MouseHandlerDataParam`), `es6/state/externalEventsMiddleware.js` and `mouseEventsMiddleware.js` (rAF throttling, click handling).
- Runtime probes this session: chart click index behavior, tick `fill` inline style, custom `shape`, `<defs><pattern>`, overlay hit-rects, `role`/`tabindex` with `accessibilityLayer={false}`.
- Tailwind 4.3.5 + Vite 8.4.6 scratch build using the repo's own `node_modules` (theme variable override under `prefers-color-scheme`, `fill-(--var)`, `stroke-surface`, tree-shaking of unused variables).
- Repository files read: `src/domain/{filter,categorize,list,format,normalize,categories,tricountCategory,names}.ts`, `src/App.tsx`, `src/features/expenses/{ExpenseList,FilteredExpenses,FilterBar,CategoryPill,SuggestionStrip,ReviewSheet}.tsx`, `src/ui/{Sheet,SegmentedControl,icons}.tsx`, `src/index.css`, `index.html`, `vite.config.ts`, `package.json`, `tsconfig*.json`, `biome.json`, `tests/domain/{filter,reconcile.real}.test.ts`, `.planning/quick/261231-scp-*/261231-scp-PLAN.md`, 03-CONTEXT.md, 03-UI-SPEC.md, REQUIREMENTS.md, ROADMAP.md, STATE.md.
- npm registry (`npm view`), package-legitimacy seam, `npm ls react-is`, baseline `vitest run` / `typecheck` / `lint`.

### Secondary (MEDIUM confidence)
- None used.

### Tertiary (LOW confidence)
- iOS Safari SVG click delegation (A1), browser default dark canvas color (A2): training knowledge, flagged as assumptions.

## Metadata

**Confidence breakdown:**
- Standard stack: HIGH, versions and legitimacy verified; the only new dependency is fixed by the project stack.
- Architecture: HIGH for domain/state lifting (code read end to end); MEDIUM for real-touch chart taps (jsdom-verified only).
- Pitfalls: HIGH for Recharts and Tailwind items (reproduced); MEDIUM for iOS and dark-canvas items (assumed).

**Research date:** 2026-12-31
**Valid until:** 2027-01-30 (Recharts and Vite are fast-moving; recheck `npm view recharts version` before install)
