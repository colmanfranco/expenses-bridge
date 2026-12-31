# Phase 3: Spending Insights - Context

**Gathered:** 2026-12-31
**Status:** Ready for planning

<domain>
## Phase Boundary

A "Resumen" tab next to the existing expense list (renamed to "Gastos") shows the categorized spending in different forms: by month (stacked by category), by category, by who paid, top months, top expense names and the biggest single expenses. It has period and category filters, average/median, month-over-month and year-over-year figures, and drill-down from a chart into the Gastos tab, filtered. The phase also adds a system-following dark mode across the whole app (INS-10).

Per-expense exclusion from charts (EXP-05, ROADMAP success criterion 4) is **removed from this phase** by user decision (D-01).

</domain>

<decisions>
## Implementation Decisions

### Exclusions
- **D-01:** No per-expense "excluir de los gráficos" and no automatic outlier hiding in Phase 3. The user wants to look at all the data first, in different forms; excluding is a later concern. EXP-05 is dropped from Phase 3 and deferred. Planning must update REQUIREMENTS.md (EXP-05 traceability → Deferred), ROADMAP.md (Phase 3 requirements list and success criterion 4) and the ROADMAP note about device-only exclusions (it is answered: there are none). The existing `excluded: string[]` field in the tags schema stays unused and untouched.
- **D-02:** Outliers are a view, not a filter: they show as the "biggest single expenses" list (INS-08) and a "top months" list (D-13). Nothing is ever hidden from a chart.

### Navigation & drill-down
- **D-03:** Top tabs "Gastos | Resumen" under the shared header (title, refresh, Categorías stay shared). Tab state is plain component state, with no router (stack decision). The app opens on Gastos.
- **D-04:** Tapping a category bar, a month (via its breakdown's "Ver gastos", D-10) or a top-list row switches to the Gastos tab with matching filters set (category, period/month, or name search). The existing Gastos filter UI shows what is applied and clears it; there is no separate back stack.
- **D-05:** One shared period model for both tabs: a start date and an end date ("Desde" / "Hasta", native date inputs with the browser calendar; either may be empty, meaning no bound). Bounds are inclusive days compared with each row's 'YYYY-MM-DD' date as text, never through a time zone; a start after the end matches nothing. This replaces the period presets in both Gastos and Resumen (user decision 2026-12-31); the Gastos side shipped in quick 261231-qjx as `Period = { from, to }` in `src/domain/filter.ts`. A drill-down carries exact dates: a month drill-down sets the first and last day of that month, narrowed to Resumen's applied Desde/Hasta when that range cuts the month, so the Gastos rows add up to the tapped figure (amended 2026-12-31 by user ruling; matches UI-SPEC "Drill-down into Gastos"). Each tab keeps its own filter values; a drill-down overwrites the Gastos filters. — **Reversibility:** reversible — the shape change already happened in quick 261231-qjx and Resumen reuses Period as it is; quick presets could come back later as shortcuts that fill the two dates, with no shape change.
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

### Scope rulings (from plan check, 2026-12-31)
- **D-18:** Resumen analyses spending only. There is no refund or net-negative case to design for: no refund fixtures, no refund-specific rendering or share rules, and no held-out refund test. This supersedes the UI-SPEC UI Considerations row "Sign and share rules" (net-negative category or month) and answers 03-RESEARCH Open Question 2. (User ruling.)
- **D-19:** Recharts and the Resumen code load up front with the rest of the app; no lazy-loading in v1. `npm run check:bundle` (a credentials/upstream-marker scan of the build, not a size limit) stays in the phase gate; no bundle size limit is added. Answers 03-RESEARCH Open Question 3. (User ruling.)

### Claude's Discretion
- Exact Spanish copy beyond the strings above, card styling, chart dimensions and tooltip content.
- Where the "N ingresos excluidos" count and the suggestion note sit within Resumen.
- Resumen's period picker is the same Desde/Hasta pair as Gastos (D-05). Bounds are days while chart buckets stay months: how a month only partly inside the range is labeled, and whether it counts toward the average and median (D-14), is open for Phase 3 planning.
- Payer colors in Pagado por (must not clash with category colors).
- How empty states read: no data for the filters, or a single month only (no MoM/average).

</decisions>

<canonical_refs>
## Canonical References

**Downstream agents MUST read these before planning or implementing.**

### Scope and requirements
- `.planning/ROADMAP.md` §"Phase 3: Spending Insights" — goal and success criteria (criterion 4 is removed per D-01)
- `.planning/REQUIREMENTS.md` §"Insights tab" (INS-01..INS-10), EXP-05 (deferred per D-01), CAT-05 (suggestions count in insights), v2 list
- `.planning/PROJECT.md` — constraints (Spanish UI, integer cents, Temporal dates, no router, Recharts + shadcn chart wrapper per the stack)
- `.claude/CLAUDE.md` — tech stack (Recharts 3.11.3 + `react-is` 19.3.1, not installed yet), React useEffect rule

### Prior decisions
- `.planning/phases/02-categorize-expenses/02-CONTEXT.md` — D-13 (pill states; suggestions count in insights), D-16 (Sin categoría id `none`), D-17 (SETTLED rows excluded from totals)
- `.planning/phases/02.1-sync-tags-to-tricount/02.1-CONTEXT.md` — D-12 (palette color from label), D-22 (Tricount built-in categories 1-to-1)

</canonical_refs>

<code_context>
## Existing Code Insights

### Reusable Assets
- `src/domain/filter.ts`: `Period`, `Filters`, `filterRows`, `summarize` (integer cents). The shared period model (D-05) is already here: `Period = { from, to }`, inclusive 'YYYY-MM-DD' days or null (quick 261231-qjx).
- `src/domain/categorize.ts`: `CategorizedRow` (category id, suggestion state, `counts`, `month`, `amountMinor`, payer), `pendingSuggestions`. These are the inputs to every aggregation.
- `src/domain/list.ts`: `groupByMonth`. `src/domain/format.ts`: `formatEur`, `monthName` (es-ES formatting, INS-10).
- `src/domain/tricountCategory.ts`: `paletteFor` and `src/index.css` `[data-cat]` color variables, reused for chart series (D-17).
- `src/features/expenses/ReviewSheet.tsx`: the review sheet opened by the suggestion note (D-09). `src/ui/Sheet.tsx`: bottom sheet for the month breakdown (D-10). `src/ui/SegmentedControl.tsx`: can serve as the tab control.
- `src/features/expenses/FilterBar.tsx`: the Gastos filter UI (Desde/Hasta date inputs since quick 261231-qjx) that drill-down must be able to set programmatically.

### Established Patterns
- Pure domain modules take an injected `today` and never read the clock; dates are `Temporal`, months are `YYYY-MM` text. Aggregations should follow this and be unit-tested in `src/domain`.
- Money is integer cents end to end; it is formatted once at display.
- No useEffect unless syncing with an external system (CLAUDE.md React rule); derived chart data is computed with `useMemo`.
- No dark styles exist yet (no `dark:` classes): D-16 touches every existing screen.

### Integration Points
- `src/App.tsx`: renders `Header` + `ExpenseList` inside `CategoryWritesProvider`. The tabs and the Resumen view go here, and the Gastos filter state must be liftable or settable so drill-down can write it.
- `src/features/expenses/ExpenseList.tsx`: owns the Gastos filters and the "Por mes | Todos" view today.

</code_context>

<specifics>
## Specific Ideas

- The user's framing: "First we want to look at the data we have in different forms: by month, by category, by month and category, outliers, higher months expenses."
- Visual and behavioral reference: the old "Pagos y gastos" artifact's Gastos tab (monthly stacked bars, per-category breakdown with monthly average, top places, biggest expenses).

</specifics>

<deferred>
## Deferred Ideas

- Per-expense "excluir de los gráficos" (EXP-05): dropped from Phase 3 by user decision. Revisit once the insights have been used.
- Outlier-hiding toggle (the user's idea: hide expenses above about 2–3× their category's average or median, computed from shared data so both phones agree). Conflicts with the current Out of Scope entry "Auto-detected outliers"; revisit with exclusions.
- Category × month table/heatmap: not chosen; the month breakdown sheet covers it.
- Per-year overlay line chart for YoY: not chosen; the YoY stat covers it.
- A header menu that holds the Categorías button (user, 2026-12-31: keep the button for now).
- Editing an expense's title, amount and date — its own Phase 4 with a spike (the proxy is category-only, D-15/SYNC-07).

</deferred>

---

*Phase: 03-spending-insights*
*Context gathered: 2026-12-31*
