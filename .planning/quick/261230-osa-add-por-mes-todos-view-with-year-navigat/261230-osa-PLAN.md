---
quick_id: 261230-osa
phase: quick
plan: 261230-osa
type: execute
mode: quick
wave: 1
depends_on: []
files_modified:
  - src/domain/list.ts
  - src/domain/format.ts
  - tests/domain/ledger.test.ts
  - tests/domain/format.test.ts
  - src/features/expenses/FilteredExpenses.tsx
  - src/features/expenses/FilterBar.tsx
  - src/features/expenses/FilterBar.dom.test.tsx
  - src/features/expenses/ExpenseList.tsx
  - src/features/expenses/MonthGrid.tsx
  - src/features/expenses/MonthGrid.dom.test.tsx
  - src/ui/icons.tsx
  - src/i18n/es.ts
  - src/features/expenses/ExpenseList.dom.test.tsx
  - src/features/expenses/CategorySheet.dom.test.tsx
  - src/features/expenses/ReviewSheet.dom.test.tsx
autonomous: true
requirements: [EXP-01, EXP-02, EXP-03]

estimate:
  tokens: 90000
  raw_tokens: 90000
  tasks: 3
  confidence: low

must_haves:
  truths:
    - "The expenses screen opens on the Vista control 'Por mes | Todos' with Por mes selected; the suggestion strip (and its ReviewSheet) sits above that control in both views"
    - "Por mes shows one year between a chevron-left button 'Año anterior' and a chevron-right button 'Año siguiente'; it opens on today's year, or on the latest year with rows when today's year has none; the arrows jump only between years that have rows and are disabled at the first and last such year"
    - "Under the year, 12 month tiles January to December in a 3-column grid (each at least 44px tall): the Spanish month name and that month's total in es-ES euros, the same total the Todos month header shows (groupByMonth); a month without rows shows 'Sin gastos', is dimmed and is not a button"
    - "Tapping a month tile opens a full-height sheet titled '<mes> <año>' (monthLabel) that lists only that month's rows with ExpenseRow, with search, Categoría and Pagó filters and the Fecha | Importe sort, and no Período filter"
    - "Tagging from a row in the month sheet works exactly as in the list (Solo este, Todos \"<nombre>\" (N) over the whole tricount, Nueva categoría); the month sheet stays open and its pill updates"
    - "Todos shows today's list unchanged: search, Filtros with Categoría, Pagó and Período, Fecha | Importe, month headers with totals"
    - "No new effect hook; npm test, npm run typecheck, npm run lint and npm run build all pass"
  artifacts:
    - path: src/domain/list.ts
      provides: "dataYears, defaultYear, monthsOfYear (pure, built on groupByMonth)"
    - path: src/domain/format.ts
      provides: "monthName ('diciembre'); monthLabel reuses it"
    - path: src/features/expenses/FilteredExpenses.tsx
      provides: "Shared rows view: FilterBar + sort + list, used by Todos and the month sheet"
    - path: src/features/expenses/MonthGrid.tsx
      provides: "Year navigator and 12 month tiles"
    - path: src/features/expenses/ExpenseList.tsx
      provides: "View switch, year/month state, month Sheet, the one CategorySheet and ReviewSheet"
    - path: src/features/expenses/MonthGrid.dom.test.tsx
      provides: "DOM tests of Por mes, year bounds, empty months, month sheet and tagging from it"
  key_links:
    - from: src/features/expenses/ExpenseList.tsx
      to: src/domain/list.ts
      via: "useMemo over dataYears(ledger.rows) and monthsOfYear(rows, year)"
    - from: src/features/expenses/ExpenseList.tsx
      to: src/features/expenses/FilteredExpenses.tsx
      via: "Todos renders <FilteredExpenses rows={rows}>; the month Sheet renders <FilteredExpenses rows={group.rows} singleMonth>; both pass onTag={setTarget}"
    - from: src/features/expenses/FilteredExpenses.tsx
      to: src/features/expenses/FilterBar.tsx
      via: "showPeriod={!singleMonth}"
    - from: src/features/expenses/ExpenseList.tsx
      to: src/ui/Sheet.tsx
      via: "Sheet variant='full' titled monthLabel(month), rendered as a sibling before the CategorySheet"
---

<objective>
Add a "Por mes | Todos" view switch to the expenses screen. "Por mes" (default) shows a year navigator over 12 month tiles with totals; tapping a month opens a sheet with that month's rows, filters (no period) and sort, with tagging intact. "Todos" is today's full list, unchanged.

Purpose: let the couple see spending month by month at a glance on a phone, and drill into one month without the long list.
Output: pure domain helpers with unit tests, a shared FilteredExpenses component, MonthGrid, the reworked ExpenseList, new DOM tests, and the existing list DOM tests switched to "Todos" first.

Shape: three interface-first tasks, each leaving the full suite green (pure helpers, then a behavior-preserving extraction, then the new view). The architecture is already proven (Sheet, SegmentedControl, FilterBar, ExpenseRow, CategorySheet are reused as they are), so a separate tracer slice would add no information.

Locked decisions (from the user via the orchestrator) are cited as LD-1 to LD-7 in the order given: LD-1 SegmentedControl Por mes (default) | Todos; LD-2 Todos = today's list body; LD-3 year navigator + 12 tiles, Sin gastos months dimmed and not clickable; LD-4 month Sheet with ExpenseRow, tagging, search/category/payer filters + sort, no period, FilterBar hides period by prop; LD-5 month totals reuse groupByMonth/summarize; LD-6 mobile-first 3-column grid, 44px targets, Spanish UI, Temporal dates, integer minor units; LD-7 no unnecessary effects, useMemo for derived data, plain useState for view/year/month, SuggestionStrip + ReviewSheet above the switcher in both views.
</objective>

<execution_context>
@~/.claude/gsd-core/workflows/execute-plan.md
@~/.claude/gsd-core/templates/summary.md
</execution_context>

<context>
@.planning/STATE.md
@.claude/CLAUDE.md
@.planning/phases/02-categorize-expenses/02-UI-SPEC.md
@src/features/expenses/ExpenseList.tsx
@src/features/expenses/FilterBar.tsx
@src/domain/list.ts
@src/domain/filter.ts
@src/domain/format.ts
@src/ui/Sheet.tsx
@src/ui/SegmentedControl.tsx
@src/ui/icons.tsx
@src/i18n/es.ts
@src/features/expenses/ExpenseList.dom.test.tsx

Environment: every command needs Node 26, so prefix it with `export PATH=$HOME/.nvm/versions/node/v26.15.1/bin:$PATH;`. Baseline at HEAD d098639: 33 test files / 522 tests pass; typecheck, lint and build are clean. Scripts: `npm test` (vitest run), `npm run typecheck`, `npm run lint` (biome check .), `npm run build`.

Vitest projects (vite.config.ts): `tests/**/*.test.ts` runs in node, `src/**/*.dom.test.tsx` in jsdom. jsdom has no real showModal: src/test-setup.ts sets the `open` attribute, so two open dialogs are both in the tree; tests must query dialogs by name.

Interfaces the executor uses (already in the repo):
- `groupByMonth<T extends LedgerRow>(rows): MonthGroup<T>[]` and `type MonthGroup<T> = { month: string; totalMinor: number; rows: T[] }` in src/domain/list.ts. Newest month first; rows in date order; total = sum of `amountMinor` of rows with `counts` true.
- `LedgerRow.month` is 'YYYY-MM' (Temporal.PlainYearMonth#toString in src/domain/normalize.ts).
- `monthLabel('2026-12')` returns 'diciembre 2026'; `formatEur(minor)` returns '535,50\u00a0€'.
- `todayIso()` in shared/clock.ts; ExpenseList already reads it once into `todayValue` (the `today` prop overrides it in tests).
- `Sheet({ title, onClose, variant: 'bottom' | 'full' | 'dialog', footer?, children })` in src/ui/Sheet.tsx. The parent mounts it only while open.
- `SegmentedControl<T>({ legend, value, options, onChange, className? })`. The removed view toggle used `className="flex w-full"` right under the SuggestionStrip (commit 09bdfad).
</context>

<tasks>

<task type="auto" tdd="true">
  <name>Task 1: Pure helpers for years with rows, the default year, the 12 months of a year and the month name</name>
  <files>src/domain/list.ts, src/domain/format.ts, tests/domain/ledger.test.ts, tests/domain/format.test.ts</files>
  <behavior>
    - dataYears over rows in months 2024-09, 2026-12, 2026-11, 2026-01 returns [2024, 2026]: ascending, distinct, no 2025. Over no rows it returns [].
    - defaultYear([2024, 2026], '2026-12-30') returns 2026. defaultYear([2024, 2025], '2026-12-30') returns 2025 (today's year has no rows, so the latest year with rows). defaultYear([2024, 2026], '2025-06-01') returns 2026. defaultYear([], '2026-12-30') returns 2026.
    - monthsOfYear(rows, 2026) returns exactly 12 groups, months '2026-01' to '2026-12' in that order (January first).
    - A month that has rows is the same group groupByMonth returns for it: same totalMinor (counting rows only) and the same rows in the same order (assert with toEqual against the groupByMonth group).
    - A month without rows is { month, totalMinor: 0, rows: [] }.
    - A month whose only rows do not count (counts false) keeps those rows and has totalMinor 0.
    - Year boundaries: rows in 2025-12 and 2027-01 never appear in any month of 2026; for a year without rows all 12 groups are empty.
    - monthName('2026-12') is 'diciembre', monthName('2025-05') is 'mayo', monthName('2026-01') is 'enero', and it does not move with the process time zone. monthLabel keeps returning 'diciembre 2026'.
  </behavior>
  <action>
RED first: add the cases above to tests/domain/ledger.test.ts (new describe blocks 'dataYears', 'defaultYear', 'monthsOfYear' next to the existing 'groupByMonth' block, reusing that file's row() helper and adding dataYears/defaultYear/monthsOfYear to its import from ../../src/domain/list.ts). Add the monthName cases to tests/domain/format.test.ts: add a test to the 'monthLabel and dayLabel' describe and one monthName assertion inside the existing time-zone loop. Run them and see them fail.

GREEN, in src/domain/list.ts (LD-3, LD-5, LD-6), each with a one-line comment in the file's style:
- export function dataYears(rows: readonly { month: string }[]): number[]. It returns the distinct calendar years of the rows, ascending. Read the year with Temporal.PlainYearMonth.from(row.month).year, not by slicing text.
- export function defaultYear(years: readonly number[], today: string): number. Let current = Temporal.PlainDate.from(today).year. Return current when years includes it, else the last (largest) entry of years, else current when years is empty. The module never reads the clock: today is injected, as in filter.ts.
- export function monthsOfYear<T extends LedgerRow>(rows: readonly T[], year: number): MonthGroup<T>[]. Build a Map from groupByMonth(rows) keyed by month. For month 1 to 12 the key is Temporal.PlainYearMonth.from({ year, month }).toString(). Return the existing group for that key, or { month: key, totalMinor: 0, rows: [] }. Reusing groupByMonth is required (LD-5): the tile total must equal the Todos month header by construction, with no second summing rule.
"Has data" means "has at least one row of any kind", the same months groupByMonth groups. A month with only income or settle-up rows therefore has rows and a 0 total. This is the reading of LD-3/LD-5 chosen here: every row stays reachable from Por mes, consistent with the Todos headers.

In src/domain/format.ts: add export function monthName(yearMonth: string): string, returning the es-ES long month name alone ('diciembre'). Take the code from the first half of monthLabel: Temporal.PlainYearMonth.from, then a PlainDate on day 1 with toLocaleString('es-ES', { month: 'long' }). Rewrite monthLabel as monthName plus a space plus the year, so the two cannot drift; its output stays byte-identical. Money stays integer minor units throughout; nothing here formats amounts.
  </action>
  <verify>
    <automated>export PATH=$HOME/.nvm/versions/node/v26.15.1/bin:$PATH; npx vitest run tests/domain/ledger.test.ts tests/domain/format.test.ts && test "$(LC_ALL=C grep -cE '^export function (dataYears|defaultYear|monthsOfYear)\b' src/domain/list.ts)" -ge 3 && test "$(LC_ALL=C grep -cE '^export function monthName\(' src/domain/format.ts)" -ge 1 && npm run typecheck</automated>
    Gate baselines: dataYears/defaultYear/monthsOfYear export lines [HEAD=0 EXPECT>=3 @d098639]; monthName export lines [HEAD=0 EXPECT>=1 @d098639].
  </verify>
  <done>The three list helpers and monthName exist, are pure (no clock read), and every behavior case passes. The existing groupByMonth and monthLabel tests still pass unchanged, and typecheck is clean.</done>
</task>

<task type="auto" tdd="true">
  <name>Task 2: Extract the shared rows view (FilteredExpenses) and let FilterBar hide the period filter</name>
  <files>src/features/expenses/FilteredExpenses.tsx, src/features/expenses/FilterBar.tsx, src/features/expenses/FilterBar.dom.test.tsx, src/features/expenses/ExpenseList.tsx</files>
  <behavior>
    - FilterBar rendered directly with showPeriod={false}: after a click on 'Filtros', the panel has the 'Categoría' and 'Pagó' selects and no 'Período' (queryByLabelText('Período') is null), and the panel element has class sm:grid-cols-2.
    - FilterBar without the prop: unchanged. The panel has all three selects and class sm:grid-cols-3, which the existing tests already pin.
    - ExpenseList behaves exactly as before the extraction: every existing test in ExpenseList.dom.test.tsx, FilterBar.dom.test.tsx, CategorySheet.dom.test.tsx and ReviewSheet.dom.test.tsx passes without edits.
  </behavior>
  <action>
RED: in src/features/expenses/FilterBar.dom.test.tsx, add a describe that renders FilterBar directly (import FilterBar from ./FilterBar.tsx and EMPTY_FILTERS from ../../domain/filter.ts). Props: filters EMPTY_FILTERS, onChange a no-op, memberNames ['Persona A', 'Persona B'], months ['2026-12'], custom [], summary null, showPeriod false. Assert the hidden-period behavior above. It fails to typecheck/run until the prop exists.

GREEN, src/features/expenses/FilterBar.tsx (LD-4): add an optional prop showPeriod?: boolean, default true. When false, do not render the Período Field at all (no hidden select) and give the panel sm:grid-cols-2 instead of sm:grid-cols-3. Leave the rest of the component unchanged. activeFilterCount needs no change: the period stays 'all' where it is hidden.

New file src/features/expenses/FilteredExpenses.tsx: move the row-list body out of ExpenseList into export function FilteredExpenses. Props:
- rows: readonly CategorizedRow[]
- memberNames: readonly string[]
- custom: readonly Category[]
- today: string
- singleMonth?: boolean (default false)
- onTag(row: CategorizedRow): void

Move into it, with their existing comments (D-07 plain filter state, WR-02 deleted-category fallback, D-10/EXP-03 ordering):
- the SortBy type and sortBy useState('date')
- chosenFilters useState(EMPTY_FILTERS)
- the months memo (periodMonths(rows)), the known memo (resolveContext(custom).known) and the filters memo
- the visible memo (filterRows(rows, filters, today))
- filtering and shown
- the FilterBar with its Fecha | Importe SegmentedControl and the rowsSummary summary
- the 'Nada coincide' empty block with Limpiar filtros
- the list rendering, with every ExpenseRow getting custom and onTag

Wrap the output in a div with class space-y-3. Pass showPeriod={!singleMonth} to FilterBar.
List shape:
- singleMonth false: exactly today's shape. 'amount' gives one flat ul of sortExpenses(visible, 'amount'); 'date' gives the groupByMonth sections with the sticky h2 header '<monthLabel> · <formatEur(total)>'.
- singleMonth true: always one flat ul of sortExpenses(visible, sortBy) and no month header, because the sheet title already names the month.
No effect hooks: everything is useState or useMemo (CLAUDE.md React rule, LD-7).

src/features/expenses/ExpenseList.tsx keeps:
- todayValue
- the tags store hooks and the newCategory helper
- rows = categorizeRows(...) and pending
- reviewOpen, announcement and target
- the empty-ledger early return
- the SuggestionStrip
- the role="status" announcement paragraph
- ReviewSheet, and CategorySheet with its onPick/onCreate handlers and scopeCount(rows, target.nameKey) over ALL rows (D-06; unchanged)
Between the strip and the status paragraph it now renders FilteredExpenses with rows={rows}, memberNames={ledger.memberNames}, custom={tags.customCategories}, today={todayValue} and onTag={setTarget}. Remove the imports and memos this leaves unused in ExpenseList (filter.ts helpers, groupByMonth/sortExpenses, formatEur/monthLabel, FilterBar, ExpenseRow, SegmentedControl, resolveContext); Biome flags leftovers. Rendered output must be identical, since this task is behavior-preserving.
  </action>
  <verify>
    <automated>export PATH=$HOME/.nvm/versions/node/v26.15.1/bin:$PATH; npx vitest run src/features/expenses/FilterBar.dom.test.tsx src/features/expenses/ExpenseList.dom.test.tsx src/features/expenses/CategorySheet.dom.test.tsx src/features/expenses/ReviewSheet.dom.test.tsx && test -f src/features/expenses/FilteredExpenses.tsx && test "$(LC_ALL=C grep -cE '<FilteredExpenses\b' src/features/expenses/ExpenseList.tsx)" -ge 1 && test "$(LC_ALL=C grep -c 'showPeriod' src/features/expenses/FilterBar.tsx)" -ge 2 && npm run typecheck && npm run lint</automated>
    Gate baselines: FilteredExpenses usages in ExpenseList [HEAD=0 EXPECT>=1 @d098639]; showPeriod lines in FilterBar [HEAD=0 EXPECT>=2 @d098639].
  </verify>
  <done>FilteredExpenses owns search, filters, sort and the list. ExpenseList renders it, and all existing list DOM tests pass without edits. FilterBar hides Período with showPeriod={false}, pinned by a new test. Typecheck and lint are clean.</done>
</task>

<task type="auto" tdd="true">
  <name>Task 3: Por mes view (year navigator, month tiles, month sheet) behind the Por mes | Todos switch, with existing tests switched to Todos</name>
  <files>src/features/expenses/MonthGrid.tsx, src/features/expenses/ExpenseList.tsx, src/ui/icons.tsx, src/i18n/es.ts, src/features/expenses/MonthGrid.dom.test.tsx, src/features/expenses/ExpenseList.dom.test.tsx, src/features/expenses/CategorySheet.dom.test.tsx, src/features/expenses/FilterBar.dom.test.tsx, src/features/expenses/ReviewSheet.dom.test.tsx</files>
  <behavior>
    New file src/features/expenses/MonthGrid.dom.test.tsx renders ExpenseList with an injected today. Copy the store reset, cleanup, inline() and entry() helpers from ExpenseList.dom.test.tsx, with entry() taking an optional amount defaulting to '-10.00'. It tests the following:
    - Default view, synthetic ledger, today '2026-12-30': radio 'Por mes' checked and 'Todos' unchecked inside the group 'Vista'. A level-2 heading '2026'. Buttons 'Año anterior' and 'Año siguiente' both disabled. A button whose name starts with 'diciembre ' contains /535,50\s€/, and one starting with 'noviembre ' contains /395,00\s€/; these are the Todos header totals. Exactly 10 'Sin gastos'. The tiles' parent element has class grid-cols-3.
    - Fallback year: synthetic ledger, today '2027-03-01'. The heading reads '2026'.
    - Year bounds: inline rows on 2024-09-22, 2026-12-02 and 2026-11-15, today '2026-12-30'. It opens on 2026 with 'Año siguiente' disabled and 'Año anterior' enabled. Clicking 'Año anterior' shows '2024' (2025 skipped), with 'Año anterior' disabled, 'Año siguiente' enabled and the 'septiembre ' tile showing /10,00\s€/. Clicking 'Año siguiente' returns to '2026'.
    - Empty month: no button named /^enero/. getByText('enero').closest('.opacity-60') is not null and contains 'Sin gastos'.
    - Views: an inline ledger with a 'Mercadona' row shows the strip button 'Revisar sugerencias pendientes' before the 'Vista' group in document order (compareDocumentPosition), in both views. Clicking 'Todos' shows the searchbox 'Buscar por nombre', the group 'Ordenar por' and level-2 month headers starting 'diciembre 2026 · '. Clicking 'Por mes' shows the '2026' heading again.
    - Month sheet: inline rows are Lorem 2026-12-03 (x-1), Lorem 2026-12-02 (x-2), Ipsum 2026-12-01 (x-3) and Dolor 2026-11-15 (x-4). Clicking the 'diciembre ' tile opens the dialog named 'diciembre 2026'. In it: 3 listitems and no 'Dolor'; the only heading is the title (no month header); a searchbox; the group 'Ordenar por' with radios Fecha and Importe. After 'Filtros' it has selects 'Categoría' and 'Pagó' and queryByLabelText('Período') is null. Typing 'ips' leaves 1 listitem. Clicking 'Cerrar' removes the dialog and the '2026' heading is still there.
    - Tagging from the sheet: use the same rows and open 'diciembre 2026'.
      1. Click the first Lorem pill in that dialog (button name ending 'Cambiar categoría de Lorem'). The dialog 'Categoría de «Lorem»' shows the radio 'Todos "Lorem" (2)' checked. Pick 'Restaurantes'. The store has nameRules.lorem 'std:restaurantes', the 'diciembre 2026' dialog is still open, and both Lorem pills in it match /^Restaurantes, confirmada/.
      2. Open the Ipsum pill, choose 'Solo este' and pick 'Ocio'. The store has exceptions['x-3'] 'std:ocio'.
      3. Open the Ipsum pill again, click 'Nueva categoría', type 'Mascotas' into 'Nombre de la categoría' and click 'Crear y asignar categoría'. The store's customCategories has the label 'Mascotas' and the Ipsum pill in the month dialog matches /^Mascotas/.
    Existing tests: every ExpenseList.dom.test.tsx, CategorySheet.dom.test.tsx, FilterBar.dom.test.tsx and ReviewSheet.dom.test.tsx test passes after switching to Todos first, with its assertions unchanged.
  </behavior>
  <action>
RED: write src/features/expenses/MonthGrid.dom.test.tsx with the behaviors above. Query dialogs by name, since two can be open at once. Run it and see it fail.

src/i18n/es.ts (Spanish UI, LD-6): add these keys near sortBy:
- view: 'Vista'
- viewByMonth: 'Por mes'
- viewAll: 'Todos'
- prevYear: 'Año anterior'
- nextYear: 'Año siguiente'
- noExpenses: 'Sin gastos'
The existing allPayers 'Todos' key stays separate.

src/ui/icons.tsx: add export function ChevronLeftIcon in the same shape as ChevronRightIcon, with path 'm15 6-6 6 6 6'.

New file src/features/expenses/MonthGrid.tsx (LD-3, LD-6), export function MonthGrid. Props:
- year: number
- years: readonly number[]
- months: readonly MonthGroup<CategorizedRow>[]
- onYear(year: number): void
- onOpen(month: string): void
Logic: let i = years.indexOf(year), prev = years[i - 1] and next = years[i + 1]. These are number | undefined, so arrows reach only years with rows, skipping gaps.

Render a div with class space-y-3 that holds:
(a) The year navigator: a flex items-center justify-between gap-2 row. On the left, a type=button with aria-label es.prevYear holding ChevronLeftIcon. In the middle, an h2 with aria-live="polite" and class text-lg font-semibold tabular-nums showing the year. On the right, a button with aria-label es.nextYear holding ChevronRightIcon. Each arrow button:
- is disabled when its neighbour is undefined, and calls onYear(neighbour) on click
- has class inline-flex size-11 items-center justify-center rounded border border-gray-300 disabled:opacity-50 plus the focus-visible outline classes used by the Sheet close button
(b) A div with class grid grid-cols-3 gap-2 sm:grid-cols-4 holding one tile per group, keyed by group.month.
- A group with rows is a type=button tile with class flex min-h-11 flex-col items-start justify-center gap-1 rounded-lg border border-gray-300 bg-white px-2 py-2 text-left plus the focus-visible outline classes. Its onClick is onOpen(group.month). It contains a span (text-sm font-semibold capitalize) with monthName(group.month), then a literal space text node so the accessible name reads 'diciembre 535,50 €', then a span (whitespace-nowrap text-sm tabular-nums) with formatEur(group.totalMinor).
- A group without rows is a plain div, not a button, with the same box classes but border-gray-200 bg-gray-50 opacity-60. It holds the month-name span and a span (text-sm text-gray-600) with es.noExpenses.
No list elements for tiles: the existing tests count listitems as rows. No effect hooks.

src/features/expenses/ExpenseList.tsx (LD-1, LD-2, LD-4, LD-7). All hooks stay above the empty-ledger early return.
- Add type View = 'month' | 'all' and plain state: view useState<View>('month'), chosenYear useState<number | null>(null) and openMonth useState<string | null>(null).
- Derive years = useMemo(() => dataYears(ledger.rows), [ledger.rows]).
- Derive year inline: chosenYear when it is non-null and years includes it, else defaultYear(years, todayValue). A refresh that drops the chosen year falls back without syncing state.
- Derive months = useMemo(() => monthsOfYear(rows, year), [rows, year]).
- Derive openGroup = the months entry whose month equals openMonth and has rows (undefined otherwise). It is derived on every render from the categorized rows, so tagging inside the sheet updates its pills.
Render in this order inside the space-y-3 div:
1. SuggestionStrip, unchanged (LD-7).
2. SegmentedControl<View> with legend es.view, className 'flex w-full', options month/es.viewByMonth and all/es.viewAll, onChange setView.
3. When view is 'all', the FilteredExpenses from Task 2 exactly as it is (LD-2). Otherwise MonthGrid with year, years, months, onYear setChosenYear and onOpen setOpenMonth.
4. The status paragraph.
5. When openGroup is defined, Sheet with title monthLabel(openGroup.month), variant 'full' and onClose () => setOpenMonth(null). It contains FilteredExpenses with rows openGroup.rows, singleMonth, the same memberNames, custom and today, and onTag setTarget.
6. ReviewSheet, unchanged.
7. CategorySheet, unchanged, rendered after the month Sheet as its sibling (never inside it), so its native dialog opens on top of the month sheet and its onPick/onCreate keep D-06 semantics with scopeCount over all rows.
Filters inside the sheet reset each time it opens, and Todos filters reset when switching views. Both are plain unmounted state (D-07, never persisted).

Existing tests: the list now opens on Por mes. In each of ExpenseList.dom.test.tsx, CategorySheet.dom.test.tsx, FilterBar.dom.test.tsx and ReviewSheet.dom.test.tsx:
- Add a local helper renderAll(ui: ReactElement): RenderResult that calls render(ui), then fireEvent.click(screen.getByRole('radio', { name: 'Todos' })), then returns the result. Give it a one-line comment saying the list opens on Por mes and these tests read the full list. Import fireEvent and type RenderResult from @testing-library/react and type ReactElement from react.
- Replace render with renderAll in every render of an ExpenseList with a non-empty ledger. This includes the fragment with Probe and the re-render after a reload.
- Keep plain render for the two empty-ledger tests in ExpenseList.dom.test.tsx (no switcher is shown there) and for direct renders of ReviewSheet, CategorySheet or FilterBar.
- Do not change any assertion.
  </action>
  <verify>
    <automated>export PATH=$HOME/.nvm/versions/node/v26.15.1/bin:$PATH; npx vitest run src/features/expenses/MonthGrid.dom.test.tsx && npm test && npm run typecheck && npm run lint && npm run build && D=$(git diff d098639 -- src ':!*.test.*') && test "$(printf '%s\n' "$D" | LC_ALL=C grep -cE '^\+.*\b(useEffect|useLayoutEffect)\(')" -eq 0</automated>
    Gate baselines: added effect-hook lines in non-test src since d098639 [HEAD=0 EXPECT==0 @d098639 GUARD MUTATION: adding any effect-hook call line to src/features/expenses/MonthGrid.tsx makes the count 1 and the gate fail]. This is a regression guard for the CLAUDE.md React rule, not a deliverable proof. The deliverables are proven by MonthGrid.dom.test.tsx.
    <human-check>On `npm run dev` with an iPhone-width viewport (343px and 375px): the Por mes | Todos switch sits under the suggestion strip. The year row reads ‹ 2026 ›. The tiles form 3 columns, at least 44px tall, and a 4-digit total such as '1.234,50 €' stays on one line. Sin gastos tiles look dimmed. Tapping a month opens a full-height sheet titled 'diciembre 2026' with search, Filtros (Categoría, Pagó) and Fecha | Importe. Tapping a pill opens the category sheet on top, and closing it returns to the month sheet.</human-check>
  </verify>
  <done>Por mes is the default view with the year navigator (bounded to years with rows) and 12 tiles (totals equal to the Todos headers, Sin gastos dimmed and not clickable). A tile opens the month sheet with that month's rows, filters without Período, sort and full tagging. Todos is today's list. The SuggestionStrip and ReviewSheet sit above the switch in both views. The full suite, typecheck, lint and build pass, and no effect hook was added.</done>
</task>

</tasks>

<threat_model>
## Trust Boundaries

| Boundary | Description |
|----------|-------------|
| proxy snapshot -> browser render | Row names and payer names come from Tricount (untrusted text) and now also render inside the month sheet |
| localStorage (eb:tags) -> UI | Tags written from the month sheet go through the existing store actions and schema |

## STRIDE Threat Register

| Threat ID | Category | Component | Severity | Disposition | Mitigation Plan |
|-----------|----------|-----------|----------|-------------|-----------------|
| T-osa-01 | Tampering | Month sheet rows (ExpenseRow, FilteredExpenses) | low | mitigate | The sheet reuses ExpenseRow, which renders names as React text nodes only. Tile text is computed from Temporal month names and formatEur. No raw-HTML rendering is added, and the existing markup-as-text tests keep passing through renderAll |
| T-osa-02 | Tampering | Tag writes from the month sheet | low | mitigate | The sheet calls the same ExpenseList onPick/onCreate handlers (setException, assignName, createCategory) with store-side validation (validateCategoryLabel, tagsDataSchema). No new write path |
| T-osa-03 | Information disclosure | View, year and open month state | low | accept | Plain in-memory useState, never persisted or sent anywhere |
| T-osa-04 | Denial of service | monthsOfYear / dataYears over about 1,000 rows | low | accept | Linear and memoized on rows/year. The real tricount has 958 entries |
</threat_model>

<verification>
- `export PATH=$HOME/.nvm/versions/node/v26.15.1/bin:$PATH; npm test` passes: the 522 baseline tests plus the new domain, FilterBar and MonthGrid tests.
- `npm run typecheck`, `npm run lint` and `npm run build` are clean.
- `git diff d098639 -- src ':!*.test.*'` adds no effect-hook call. If any effect were added, it would need the react-tips:no-unnecessary-effects review and a one-line justification comment, listed in the SUMMARY.
- Locked decisions LD-1 to LD-7 are each traceable to Task 1 (LD-3, LD-5, LD-6), Task 2 (LD-4, LD-7) or Task 3 (LD-1, LD-2, LD-3, LD-4, LD-6, LD-7).
</verification>

<success_criteria>
- Opening a tricount shows Por mes on the current year (or the latest year with rows), 12 tiles with es-ES totals equal to the Todos month headers, and dimmed non-clickable Sin gastos months.
- The year arrows move only between years with rows and are disabled at the ends.
- A month tile opens a sheet with that month's rows, search, Categoría and Pagó filters, and Fecha | Importe sort, with no Período, where tagging (Solo este, Todos, Nueva categoría) works and the sheet stays open.
- Todos shows the unchanged full list. The suggestion strip is above the switch in both views.
- All automated gates pass, and the human check at 343/375px is recorded for end-of-phase verification.
</success_criteria>

<output>
Create `.planning/quick/261230-osa-add-por-mes-todos-view-with-year-navigat/261230-osa-SUMMARY.md` when done
</output>
