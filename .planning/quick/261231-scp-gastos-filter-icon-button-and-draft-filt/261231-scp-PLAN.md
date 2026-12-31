---
quick_id: 261231-scp
phase: quick
plan: 261231-scp
type: execute
mode: quick
wave: 1
depends_on: []
files_modified:
  - src/features/expenses/FilterBar.tsx
  - src/features/expenses/FilterBar.dom.test.tsx
  - src/features/expenses/ExpenseList.dom.test.tsx
  - src/i18n/es.ts
  - src/ui/icons.tsx
autonomous: true
requirements: [EXP-02]

estimate:
  tokens: 55000
  raw_tokens: 55000
  tasks: 2
  confidence: low

must_haves:
  truths:
    - "In Gastos (Todos and the month sheet), changing Categoría, Desde or Hasta inside the open panel does not change the list, the summary line or the button's count until Aplicar is pressed (U-2)"
    - "Aplicar is a filled black button at the bottom of the panel, full width on phones. It applies the panel values together with the current search text, closes the panel and moves focus back to the filter button (U-2)"
    - "Closing the panel with the filter button throws the draft away. Reopening the panel shows the applied values, because the draft is seeded from them in the click handler (U-2)"
    - "Pressing Limpiar filtros (in the summary line or the empty state) while the panel is open resets the applied filters, and the panel then shows the cleared values. Pressing Aplicar after that does not bring the cleared filters back. A category deleted while the panel is open also drops out of the draft (U-2)"
    - "The search box stays live and outside the draft. Typing while panel edits are pending filters the list at once and keeps the pending panel edits (U-2)"
    - "The filter toggle is a 44px icon-only button with a funnel outline icon. Its accessible name is 'Filtros', or 'Filtros (N)' when N>0. It keeps aria-expanded, aria-controls and the hover, pressed and focus-visible classes. When N>0 it shows N in a small visible badge, which screen readers skip (aria-hidden) (U-1)"
    - "No effect hook, no package and no shared component were added. npm test, npm run typecheck, npm run lint and npm run build pass (U-3)"
  artifacts:
    - path: src/features/expenses/FilterBar.tsx
      provides: "Icon-only filter toggle with a count badge. Draft state { base, value } | null where null means closed. The shown panel values are derived in render. An Aplicar button calls onChange once"
    - path: src/ui/icons.tsx
      provides: "FilterIcon (funnel outline), drawn the same way as the other inline 16px icons"
    - path: src/i18n/es.ts
      provides: "applyFilters: 'Aplicar'. filtersButton(n) is unchanged and is now used as the button's aria-label"
    - path: src/features/expenses/FilterBar.dom.test.tsx
      provides: "Tests: no list change before Aplicar, Aplicar applies and closes, closing with the toggle discards, reopen seeds from the applied filters, Limpiar with the panel open, live search with a pending draft, badge, accessible name"
  key_links:
    - from: src/features/expenses/FilterBar.tsx
      to: src/features/expenses/FilteredExpenses.tsx
      via: "Aplicar calls onChange({ ...filters, categoryId: shown.categoryId, period: shown.period }), which is FilteredExpenses' setFilters. FilteredExpenses then recomputes filterRows. The panel inputs never call onChange"
    - from: src/features/expenses/FilteredExpenses.tsx
      to: src/features/expenses/FilterBar.tsx
      via: "The `filters` prop (FilteredExpenses' derived value: a deleted category reads as null) is the applied state. FilterBar compares it with draft.base to decide whether a draft is stale"
---

<objective>
Make the Gastos filter panel a draft that Aplicar applies, and turn the "Filtros (N)" text button into a filter icon button with a count badge.

User decisions (locked, from the orchestrator and the question answers), cited as U-1 to U-3:
- U-1: In src/features/expenses/FilterBar.tsx, replace the "Filtros (N)" text button with a filter icon button. Add a new `FilterIcon` to src/ui/icons.tsx in the style of the existing icons. The accessible name is "Filtros", plus the active count when N>0 (reusing es.filtersButton). Keep aria-expanded and aria-controls. Show the count as a small visible badge when N>0. Keep the hover, pressed and focus classes and a 44px minimum size.
- U-2 (answer "Draft + Aplicar"): Categoría, Desde and Hasta become a draft. Nothing changes in the list until the user presses a new "Aplicar" button at the bottom of the panel: filled, primary, full width on phones. Aplicar calls onChange with the draft and closes the panel. Closing the panel with the toggle throws the draft away. The draft is seeded from the applied filters when the panel opens, in the click handler. No effect hook (.claude/CLAUDE.md React Rules). The search box stays live, outside the draft. "Limpiar filtros" in the summary line keeps resetting the applied filters. If the panel is open during a clear, the draft must not bring old values back.
- U-3: Update FilterBar.dom.test.tsx and the list tests that change a filter and expect it to apply at once. Add tests for: no list change before Aplicar, Aplicar applies and closes, closing with the toggle discards, badge count, accessible name. Keep the change surgical. Phase 3 will reuse the same Aplicar pattern for Resumen, but do NOT extract shared components now.

Purpose: it is clear when filters take effect (only on Aplicar), and the search row gets more room on phones.
Output: the reworked FilterBar, a FilterIcon, one new es key, and updated plus new DOM tests.

Shape: two sequential tasks in one plan, and both edit FilterBar.tsx and its test file. Task 1 is the hardest constraint (draft state without an effect). It is checked end to end through the real ExpenseList: draft, then Aplicar, then FilteredExpenses, then the list. Task 2 is a local change to the toggle's looks. There is no separate tracer slice: every component already exists, as in 261231-qjx and 261231-rlg.

Choices made (Claude's discretion, record them in SUMMARY):
- Draft model. One state `draft: { base: PanelValues; value: PanelValues } | null`, with `PanelValues = Pick<Filters, 'categoryId' | 'period'>`. `null` means the panel is closed, so the old `open` boolean goes away. `base` holds the applied panel values the draft was last written against. During render, `shown = draft !== null && samePanel(draft.base, applied) ? draft.value : applied`. This one derivation covers every way the applied filters change while the panel is open: the summary "Limpiar filtros", the empty-state "Limpiar filtros" (which lives in FilteredExpenses, outside FilterBar) and a category deleted on the Categorías screen. In each case the draft restarts from the new applied values, so Aplicar cannot bring old values back. samePanel compares categoryId and period.from/period.to by value and ignores the search query, so typing in the search box keeps pending panel edits. The summary "Limpiar filtros" handler stays `onChange(EMPTY_FILTERS)` as before.
- Limitation, stated: a pending panel edit made while the applied panel values were already empty survives a Limpiar that only clears the search text. Nothing was applied in that case, so no old value comes back, and the user's unapplied picks stay unapplied.
- Aplicar moves focus back to the filter toggle (a ref, focused in the click handler). Without that, closing the panel removes the focused Aplicar button and keyboard focus falls to the document body.
- Accessible name: es.filtersButton is kept as it is ('Filtros' / 'Filtros (N)') and used as the button's aria-label. The existing tests already look the button up by these names, and the badge is aria-hidden, so the number is not read twice.
- Aplicar layout: last child of the panel grid, spanning every column (`sm:col-span-full`). It is full width on phones and auto width, aligned right, from sm (`sm:w-auto sm:justify-self-end`). The month sheet panel (showPeriod false) gets the same button.
- Icon: a funnel outline. The panel stays a plain div and Aplicar a `type="button"` with onClick. Making it a form, so Enter submits, was not asked for.

Out of scope: Resumen and any component shared with it (U-3), changes to the search box or the clear-search button, Escape to close the panel, and changes to FilteredExpenses.tsx (its empty-state Limpiar is handled by the derivation in FilterBar).
</objective>

<execution_context>
@~/.claude/gsd-core/workflows/execute-plan.md
@~/.claude/gsd-core/templates/summary.md
</execution_context>

<context>
@.planning/STATE.md
@.claude/CLAUDE.md
@src/features/expenses/FilterBar.tsx
@src/features/expenses/FilteredExpenses.tsx
@src/domain/filter.ts
@src/ui/icons.tsx

Environment: Node 26 is needed. If `node -v` is not v26, prefix commands with `export PATH=$HOME/.nvm/versions/node/v26.15.1/bin:$PATH;`. Plan base: HEAD 7eb1965. At that commit `npm test` passed 47 files / 1006 tests, the three filter DOM files passed 46 tests, and `npm run typecheck` and `npm run lint` were clean (all checked while planning). Vitest runs `src/**/*.dom.test.tsx` in jsdom with src/test-setup.ts.

Interfaces the executor uses (already in the repo):
- src/domain/filter.ts: `Filters = { query: string; categoryId: string | null; period: Period }`, `Period = { from: string | null; to: string | null }`, frozen `EMPTY_FILTERS`, `activeFilterCount(f)` (counts category and period, not the query), `isFiltering(f)`. Do not change this file.
- FilterBar props: `{ filters, onChange(filters), custom, summary: string | null, showPeriod = true }`. Today its only local state is `const [open, setOpen] = useState(false)`. Every select and date input calls `onChange({ ...filters, ... })` on each change. The toggle button's className is `min-h-11 shrink-0 cursor-pointer rounded border border-gray-300 px-3 text-sm font-semibold motion-safe:transition-colors hover:bg-gray-100 active:bg-gray-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-black` (commit 2dd5fea conventions), and its text is `es.filtersButton(activeFilterCount(filters))`. The panel is `<div id={panelId} className="grid gap-4 rounded border border-gray-300 bg-gray-50 p-4 ...">`.
- FilteredExpenses holds `chosenFilters` and passes FilterBar a derived `filters`: a category that no longer exists becomes null. Its `onChange` is `setFilters`. Its empty state has its own "Limpiar filtros" button that calls `setFilters(EMPTY_FILTERS)`.
- es.ts: `clearFilters: 'Limpiar filtros'`, `filtersButton: (n) => n === 0 ? 'Filtros' : \`Filtros (${n})\``, `filterCategory: 'Categoría'`, `filterPeriod: 'Período'`, `periodFrom: 'Desde'`, `periodTo: 'Hasta'`. There is no `applyFilters` key yet. `scopeLegend: 'Aplicar a'` belongs to CategorySheet, so leave it alone.
- icons.tsx: a private `Icon` wrapper (16px, viewBox 0 0 24 24, stroke currentColor, strokeWidth 2, round caps and joins, aria-hidden). Each icon is `export function XIcon({ className }: IconProps)` returning `<Icon className={className}>…paths…</Icon>`.
- The primary button class in this repo (CategoriesScreen, CategoryForm) is `min-h-11 rounded bg-black px-4 font-semibold text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-black`.
</context>

<tasks>

<task type="auto" tdd="true">
  <name>Task 1: Draft panel filters with an Aplicar button, end to end through the list (U-2, U-3)</name>
  <files>src/features/expenses/FilterBar.tsx, src/i18n/es.ts, src/features/expenses/FilterBar.dom.test.tsx, src/features/expenses/ExpenseList.dom.test.tsx</files>
  <read_first>src/features/expenses/FilterBar.tsx, src/features/expenses/FilteredExpenses.tsx, src/features/expenses/FilterBar.dom.test.tsx (describe blocks 'filter panel (EXP-02)' and 'period range and search row'), src/features/expenses/ExpenseList.dom.test.tsx (describe 'a category filter whose category was deleted (WR-02)', around lines 409-438)</read_first>
  <behavior>
    New describe 'draft filters and Aplicar (quick 261231-scp)' in FilterBar.dom.test.tsx. Use renderAll(ExpenseList) unless a line says otherwise:
    - Open the panel and select 'GROCERIES'. The listitem count is unchanged, the toggle is still named 'Filtros', and there is no summary (queryByText(/movimientos? · /) is null). Click the button named 'Aplicar'. Now there are fewer listitems, the toggle is named 'Filtros (1)' with aria-expanded 'false', queryByLabelText('Categoría') is null, and the toggle has focus (per U-2).
    - Open, select 'GROCERIES', set Desde to '2026-11-01' (fireEvent.change), then click the toggle. aria-expanded is 'false', every row is back, the name is 'Filtros'. Reopen: Categoría has value '' and Desde has value '' (the toggle discarded the draft).
    - Apply 'GROCERIES', then reopen: Categoría has value 'GROCERIES' (seeded from the applied filters).
    - Limpiar from the summary with the panel open: apply 'GROCERIES', reopen, click the summary 'Limpiar filtros'. Categoría shows '', every row is back and the name is 'Filtros'. Click 'Aplicar': still every row and still 'Filtros'.
    - Limpiar from the empty state with the panel open: apply Desde '2026-12-01' and Hasta '2026-11-01' ('Nada coincide con tu búsqueda' shows), reopen, then click the last 'Limpiar filtros' button (the empty-state one). Desde and Hasta show ''. After 'Aplicar', there is more than one listitem and the name is 'Filtros'.
    - Isolated `<FilterBar filters={EMPTY_FILTERS} onChange={spy} custom={[]} summary={null} />` with spy = vi.fn(). Open, select 'GROCERIES', set Desde '2026-11-01': spy was not called. rerender with `filters={{ ...EMPTY_FILTERS, query: 'alq' }}`: Categoría still shows 'GROCERIES' (the live search kept the draft). Click 'Aplicar': spy was called exactly once with `{ query: 'alq', categoryId: 'GROCERIES', period: { from: '2026-11-01', to: null } }`, and the panel is closed.
    - The 'Aplicar' button has classes 'min-h-11', 'w-full', 'bg-black', 'text-white', 'cursor-pointer', 'hover:bg-gray-800', 'active:bg-gray-700' and 'focus-visible:outline-2'.
    Migrated existing tests (same intent, now with Aplicar):
    - 'filters by category, counts it on the button, shows the summary and resets with Limpiar filtros': click 'Aplicar' after selectOptions. After 'Limpiar filtros', check 'Filtros' and the full list, then reopen the panel and check that Categoría is ''.
    - 'filters by period and by category': press 'Aplicar' after each step and reopen the panel between steps. Expected results are unchanged: one 'Supermercado' row and 'Filtros (1)'; after clearing both dates, more than one row and 'Filtros'; GROCERIES gives one row and 'Filtros (1)'; 'Sin categoría' has no 'Nómina compartida' or 'Liquidación' row.
    - 'shows the empty state when Desde is after Hasta…': check Hasta min='2026-12-01' and Desde max='2026-11-01' on the draft inputs before Aplicar (the limits follow the draft). After 'Aplicar', check 'Nada coincide con tu búsqueda'.
    - ExpenseList.dom.test.tsx WR-02: select 'Plantas', press 'Aplicar', then check 'Filtros (1)' and that no 'Ipsum' shows. Reopen the panel: Categoría shows CUSTOM_ID. After act(deleteCategory), check 'Filtros' and that Categoría shows '' (the open draft drops the deleted category), and that 'Ipsum' and 'Lorem' both show.
  </behavior>
  <action>
    Per U-2, rework the panel state in src/features/expenses/FilterBar.tsx without any effect hook. Derive in render and act in event handlers only (react-tips:no-unnecessary-effects cases 1 and 2).

    1. src/i18n/es.ts: add `applyFilters: 'Aplicar',` right after `clearFilters`. Leave `filtersButton` unchanged.
    2. FilterBar.tsx, above the component: add `type PanelValues = Pick<Filters, 'categoryId' | 'period'>;` and a small pure helper `samePanel(a: PanelValues, b: PanelValues): boolean`. It is true when categoryId, period.from and period.to are all strictly equal.
    3. Replace `const [open, setOpen] = useState(false)` with `const [draft, setDraft] = useState<{ base: PanelValues; value: PanelValues } | null>(null);` and derive `const open = draft !== null;`. Also derive `const applied: PanelValues = { categoryId: filters.categoryId, period: filters.period };` and `const shown = draft !== null && samePanel(draft.base, applied) ? draft.value : applied;`. Above `shown`, write a short comment: when the applied panel filters change while the panel is open (either Limpiar filtros, or a deleted category that now reads as null), the draft restarts from them, so Aplicar cannot bring cleared values back. The search query is not compared, so typing keeps pending edits.
    4. Add a local function `edit(patch: Partial<PanelValues>)` that calls `setDraft({ base: applied, value: { ...shown, ...patch } })`. Re-basing on every edit keeps an edit made after an external clear valid.
    5. Toggle onClick: `setDraft(open ? null : { base: applied, value: applied })`. This seeds the draft from the applied filters in the click handler on open, and discards it on close.
    6. Panel inputs read `shown` and call `edit`, never `onChange`. The Categoría select uses value `shown.categoryId ?? ''` and calls `edit({ categoryId: event.target.value || null })`. Desde uses value `shown.period.from ?? ''` and max `shown.period.to ?? undefined`, and calls `edit({ period: { ...shown.period, from: event.target.value || null } })`. Hasta uses value `shown.period.to ?? ''` and min `shown.period.from ?? undefined`, and calls `edit({ period: { ...shown.period, to: event.target.value || null } })`.
    7. Add the Aplicar button as the last child of the panel grid div: `type="button"`, text `es.applyFilters`, className `min-h-11 w-full cursor-pointer rounded bg-black px-4 font-semibold text-white motion-safe:transition-colors hover:bg-gray-800 active:bg-gray-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-black sm:col-span-full sm:w-auto sm:justify-self-end`. Its onClick calls `onChange({ ...filters, categoryId: shown.categoryId, period: shown.period })`, then `setDraft(null)`, then `toggleRef.current?.focus()`. Spreading `filters` keeps the live search query. Add `const toggleRef = useRef<HTMLButtonElement>(null);` (import useRef) and put `ref={toggleRef}` on the toggle button.
    8. The search input, the clear-search button and the summary 'Limpiar filtros' (`onChange(EMPTY_FILTERS)`) stay exactly as they are. The derivation in step 3 handles a clear while the panel is open, including the empty-state button in FilteredExpenses. Do not edit FilteredExpenses.tsx.
    9. Update the component's doc comment. Replace the sentence "Inputs are controlled and update on every change; the only local state is whether the panel is open." with: the search is live; the panel fields are a local draft, seeded when the panel opens, applied by Aplicar and discarded when the panel is closed with the toggle (quick 261231-scp).
    10. Tests: add the new describe and migrate the four existing tests exactly as listed in <behavior>. Add `vi` to the vitest import in FilterBar.dom.test.tsx. Look Aplicar up with getByRole('button', { name: 'Aplicar' }). Leave the remaining tests unchanged ('is collapsed by default…', the category options test, showPeriod={false}, clickable looks, the search tests). They must keep passing, because the toggle text and the panel grid classes do not change in this task.
  </action>
  <verify>
    <automated>npx vitest run src/features/expenses/FilterBar.dom.test.tsx src/features/expenses/ExpenseList.dom.test.tsx src/features/expenses/MonthGrid.dom.test.tsx</automated>
    <automated>test "$(grep -c "applyFilters: 'Aplicar'" src/i18n/es.ts)" -eq 1  # [HEAD=0 EXPECT==1]</automated>
    <automated>test "$(LC_ALL=C grep -vE '^[[:space:]]*(//|/\*|\*([[:space:]]|/|$))' src/features/expenses/FilterBar.tsx | LC_ALL=C grep -cE 'useState<\{ base: PanelValues')" -eq 1  # [HEAD=0 EXPECT==1]</automated>
    <automated>d=$(git diff 7eb1965 -- src ':!*.test.*') && test "$(printf '%s\n' "$d" | grep -cE '^\+.*\b(useEffect|useLayoutEffect)\(')" -eq 0  # [HEAD=0 EXPECT==0] invariant from .claude/CLAUDE.md React Rules</automated>
  </verify>
  <done>Panel changes do not touch the list until Aplicar. Aplicar applies the draft with the live query, closes the panel and focuses the toggle. Closing with the toggle discards the draft. Reopening seeds from the applied filters. A clear or a category deletion while the panel is open never brings old values back. The new and migrated tests pass, and the three filter DOM files are green. No effect hook was added.</done>
</task>

<task type="auto" tdd="true">
  <name>Task 2: Filter icon toggle with a count badge and an accessible name (U-1, U-3)</name>
  <files>src/ui/icons.tsx, src/features/expenses/FilterBar.tsx, src/features/expenses/FilterBar.dom.test.tsx</files>
  <read_first>src/ui/icons.tsx, src/features/expenses/FilterBar.tsx (the toggle button as left by Task 1), src/features/expenses/FilterBar.dom.test.tsx (describe 'clickable looks (quick 261231-rlg)')</read_first>
  <behavior>
    Add these to the 'draft filters and Aplicar (quick 261231-scp)' describe, or to a sibling describe 'filter icon button (quick 261231-scp)':
    - With nothing applied: getByRole('button', { name: 'Filtros' }) exists, its textContent is '' (no visible word, no badge), and it contains an svg with aria-hidden 'true'. It has classes 'min-h-11' and 'min-w-11'.
    - Apply 'GROCERIES' plus Desde '2026-11-01' through the panel and Aplicar. getByRole('button', { name: 'Filtros (2)' }) exists. within(button).getByText('2') has aria-hidden 'true' and class 'rounded-full'. After the summary 'Limpiar filtros', the button is named 'Filtros' again and its textContent is '' (the badge is gone).
    - The 'clickable looks (quick 261231-rlg)' test still passes unchanged: cursor-pointer, hover:bg-gray-100, active:bg-gray-200, focus-visible:outline-2.
    - The 'is collapsed by default…' test still passes unchanged: aria-expanded toggles, aria-controls points at the panel, and the button's parent element contains the searchbox.
  </behavior>
  <action>
    Per U-1:

    1. src/ui/icons.tsx: add `export function FilterIcon({ className }: IconProps)` right after SearchIcon, in the same shape as its neighbours. It returns `<Icon className={className}>` holding one funnel outline: a `polygon` element with points `22 3 2 3 10 12.46 10 19 14 21 14 12.46 22 3`. Do not change the Icon wrapper or any other icon.
    2. src/features/expenses/FilterBar.tsx: import FilterIcon next to CloseIcon and SearchIcon. Compute `const count = activeFilterCount(filters);` once in render, from the applied filters (not the draft).
    3. On the toggle button, keep type, `ref={toggleRef}`, aria-expanded, aria-controls and the onClick from Task 1. Add `aria-label={es.filtersButton(count)}`. Change the className to `relative flex min-h-11 min-w-11 shrink-0 cursor-pointer items-center justify-center rounded border border-gray-300 motion-safe:transition-colors hover:bg-gray-100 active:bg-gray-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-black`. This drops `px-3 text-sm font-semibold`, which only the text label needed, and keeps every hover, pressed and focus class.
    4. Replace the button's text child with `<FilterIcon />`. When `count > 0`, also render the badge `<span aria-hidden="true" className="absolute -top-1.5 -right-1.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-black px-1 text-xs leading-none font-semibold text-white">{count}</span>`. The aria-label carries the name, so the badge is only visual. When count is 0, no badge renders.
    5. Update the doc comment's "Search row (icon, box, Filtros button)" wording to say a filter icon button with a count badge.
    6. Tests: add the cases in <behavior>. Do not rename existing lookups: 'Filtros' and 'Filtros (1)' still match, through the aria-label.
  </action>
  <verify>
    <automated>npx vitest run src/features/expenses/FilterBar.dom.test.tsx src/features/expenses/ExpenseList.dom.test.tsx src/features/expenses/MonthGrid.dom.test.tsx</automated>
    <automated>test "$(grep -c '^export function FilterIcon' src/ui/icons.tsx)" -eq 1  # [HEAD=0 EXPECT==1]</automated>
    <automated>test "$(LC_ALL=C grep -vE '^[[:space:]]*(//|/\*|\*([[:space:]]|/|$))' src/features/expenses/FilterBar.tsx | LC_ALL=C grep -cE 'aria-label=\{es\.filtersButton\(count\)\}')" -eq 1  # [HEAD=0 EXPECT==1]</automated>
    <automated>npm test && npm run typecheck && npm run lint && npm run build</automated>
  </verify>
  <done>The toggle is a 44px funnel icon button named 'Filtros' or 'Filtros (N)', with aria-expanded, aria-controls and the existing hover, pressed and focus classes. A decorative badge shows N when N>0 and disappears at 0. The full suite, typecheck, lint and build pass.</done>
</task>

</tasks>

<threat_model>
## Trust Boundaries

| Boundary | Description |
|----------|-------------|
| user input -> list state | Search text, the category choice and the date strings stay in component state only. Nothing is persisted or sent (D-07) |

## STRIDE Threat Register

| Threat ID | Category | Component | Severity | Disposition | Mitigation Plan |
|-----------|----------|-----------|----------|-------------|-----------------|
| T-scp-01 | Tampering | Draft values passed to filterRows (src/features/expenses/FilterBar.tsx -> src/domain/filter.ts) | low | mitigate | Aplicar passes the same shape the inputs passed before ({ query, categoryId, period }). filterRows is unchanged: the category id is compared by equality and the bounds as text, never parsed (T-qjx-01). The migrated period and inverted-range tests cover this |
| T-scp-02 | Tampering | Badge and aria-label text | low | mitigate | The count is a number from activeFilterCount and the label is a static es string. Both render as React text or attributes, and no class name or markup is built from data |
| T-scp-03 | Information disclosure | Draft state | low | accept | The draft lives in React state and is discarded on close or reload. Nothing new is written to localStorage or sent to the proxy |
</threat_model>

<verification>
- `npm test` passes: the baseline of 1006 tests, with the four migrated cases, plus the new draft, Aplicar, badge and accessible-name cases.
- `npm run typecheck`, `npm run lint` and `npm run build` are clean.
- `git diff 7eb1965 -- src ':!*.test.*'` adds no effect-hook call. `git diff --quiet 7eb1965 -- package.json package-lock.json` exits 0, so no package was added.
- `git diff --stat 7eb1965 -- src` lists only the five files in files_modified. FilteredExpenses.tsx and src/domain/filter.ts are untouched, and no new component file exists.
</verification>

<success_criteria>
- Changes in the Gastos filter panel apply only when Aplicar is pressed. Aplicar closes the panel, and closing with the toggle discards the changes.
- Limpiar filtros with the panel open never brings old filter values back.
- The search box still filters on every keystroke.
- The toggle is a 44px funnel icon with a visible count badge and the accessible name 'Filtros' / 'Filtros (N)'. Hover, pressed and focus states are kept.
- No effect hook, no new package, no shared component.
</success_criteria>

<output>
Create `.planning/quick/261231-scp-gastos-filter-icon-button-and-draft-filt/261231-scp-SUMMARY.md` when done. Record the discretion choices from the objective: the draft model and its stated limitation, focus return, the kept accessible-name string, Aplicar layout, and the funnel icon.
</output>
