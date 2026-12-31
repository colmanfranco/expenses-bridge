---
quick_id: 261231-qjx
phase: quick
plan: 261231-qjx
type: execute
mode: quick
wave: 1
depends_on: []
files_modified:
  - src/domain/filter.ts
  - tests/domain/filter.test.ts
  - src/domain/list.ts
  - tests/domain/ledger.test.ts
  - src/features/expenses/FilterBar.tsx
  - src/features/expenses/FilterBar.dom.test.tsx
  - src/features/expenses/FilteredExpenses.tsx
  - src/features/expenses/ExpenseList.tsx
  - src/features/expenses/ExpenseList.dom.test.tsx
  - src/features/expenses/MonthGrid.dom.test.tsx
  - src/App.dom.test.tsx
  - src/i18n/es.ts
  - src/ui/icons.tsx
  - src/ui/Sheet.tsx
  - src/ui/Sheet.dom.test.tsx
  - src/index.css
  - src/test-setup.ts
  - src/features/expenses/CategorySheet.tsx
  - src/features/expenses/CategorySheet.dom.test.tsx
  - src/features/expenses/CategoryPill.tsx
  - .planning/REQUIREMENTS.md
  - .planning/ROADMAP.md
  - .planning/phases/03-spending-insights/03-CONTEXT.md
autonomous: true
requirements: [EXP-02, EXP-03]

estimate:
  tokens: 95000
  raw_tokens: 95000
  tasks: 3
  confidence: low

must_haves:
  truths:
    - "The Gastos list has no sort control anywhere (Todos and the month sheet): Todos groups rows under month headers newest first with rows newest first, and the month sheet is one flat list newest first (U-2)"
    - "The search row holds the 'Buscar por nombre' box with a decorative magnifier icon inside it on the left, the clear button on the right when there is text, and the Filtros button on the same row; the box grows and the button keeps its width (U-3)"
    - "Inside Filtros, Período is a group of two native date inputs 'Desde' and 'Hasta'; empty means no bound; bounds are inclusive days compared with each row's 'YYYY-MM-DD' date as text; Desde after Hasta shows the 'Nada coincide' empty state; any bound set counts as one filter on the Filtros button; the month sheet shows no Período (U-4, D-05)"
    - "The category sheet shows compact rounded-full tags in one wrapping group (not two per row), with a small dashed 'Nueva categoría' tag at the end; Solo este | Todos, Guardar, selection, disabled states and accessible names are unchanged (U-1)"
    - "Every Sheet slides up (bottom and full variants) or fades in (dialog variant) with a backdrop fade on open; Cerrar, a backdrop tap or Escape plays the reverse before the sheet closes; with prefers-reduced-motion the sheet opens and closes instantly; a second close request while closing closes at once; no effect hook is added (U-5)"
    - "An expense row's category pill shows a pointer cursor, darkens on hover, shrinks slightly while pressed and keeps its focus-visible outline; pills without onPress are unchanged and income or settle-up rows still have no pill (U-6)"
    - "REQUIREMENTS.md strikes the amount sort from EXP-03 and states INS-04 as a start and end date; ROADMAP.md Phase 3 criterion 2 says the same; 03-CONTEXT.md D-05 describes the date range for both tabs and lists the two new deferred ideas (U-2, U-4, D-05)"
    - "The Categorías header button is unchanged; npm test, npm run typecheck, npm run lint and npm run build pass (U-7)"
  artifacts:
    - path: src/domain/filter.ts
      provides: "Period = { from: string | null; to: string | null } (the shared period model), filterRows(rows, filters) without a today argument, activeFilterCount counting the period once"
    - path: src/features/expenses/FilterBar.tsx
      provides: "Search row (icon, box, clear button, Filtros) and the Desde/Hasta date inputs inside a Período fieldset"
    - path: src/ui/icons.tsx
      provides: "SearchIcon in the existing 16px stroke style"
    - path: src/ui/Sheet.tsx
      provides: "Open animation classes for every variant, closing state with data-closing, onAnimationEnd that closes the dialog after the exit keyframe"
    - path: src/index.css
      provides: "Keyframes sheet-down, sheet-fade-in, sheet-fade-out next to sheet-up"
    - path: src/features/expenses/CategorySheet.tsx
      provides: "Tag-style pills in one flex-wrap group"
    - path: src/features/expenses/CategoryPill.tsx
      provides: "Hover, pressed and pointer states on the interactive pill"
  key_links:
    - from: src/features/expenses/FilterBar.tsx
      to: src/domain/filter.ts
      via: "Desde/Hasta onChange writes filters.period.from / .to ('' becomes null); the Filtros label reads activeFilterCount(filters)"
    - from: src/features/expenses/FilteredExpenses.tsx
      to: src/domain/filter.ts
      via: "useMemo over filterRows(rows, filters), two arguments"
    - from: src/features/expenses/FilteredExpenses.tsx
      to: src/domain/list.ts
      via: "groupByMonth(visible) for Todos, sortExpenses(visible) for the month sheet"
    - from: src/ui/Sheet.tsx
      to: src/index.css
      via: "motion-safe animate-[...] classes name the keyframes; onAnimationEnd closes only on sheet-down or sheet-fade-out"
---

<objective>
Clean up the Gastos screen from the user's screenshots (2026-12-31): tag-style pills in the category sheet, no sort control (always newest first), magnifier icon and Filtros on the search row, a Desde/Hasta date range replacing the Período presets, an open/close transition on every Sheet, and hover/pressed states on the row category pill. Record the decisions in REQUIREMENTS.md, ROADMAP.md and the Phase 3 context.

Purpose: the list reads better on a phone, the period filter is simpler, and the date range becomes the shared period model that Phase 3's Resumen tab reuses (D-05).
Output: updated domain filter and list helpers with unit tests, reworked FilterBar/FilteredExpenses, animated Sheet, restyled CategorySheet and CategoryPill, updated DOM tests, and three planning docs.

User decisions (from the orchestrator), cited as U-1 to U-7 in the order given: U-1 CategorySheet tag pills in one wrapping group, dashed 'Nueva categoría' tag last, toggle/Guardar/semantics kept; U-2 remove the 'Fecha | Importe' sort, always newest first, strike the amount sort in EXP-03, delete what this orphans; U-3 magnifier icon inside the search box and Filtros on the same row; U-4 Período = two native date inputs Desde/Hasta, inclusive day bounds on the 'YYYY-MM-DD' text, the shared period model for Gastos and the future Resumen, docs updated (D-05, INS-04, ROADMAP criterion 2, deferred ideas); U-5 Sheet open/close transition with reduced-motion fallback and no effect hook; U-6 hover/pressed/focus/pointer states on the row category pill; U-7 keep the Categorías header button exactly as it is.

Out of scope: editing an expense's title, amount or date; any Resumen/Insights work; dark mode; the Categorías button.

Shape: three tasks, each leaving the full suite green. No tracer slice: the architecture is proven (FilterBar, FilteredExpenses, Sheet, CategorySheet exist and are reused), and the work is a set of local changes.

Choice made for U-4 ("pick one and test it"): a Desde later than Hasta matches nothing, so the existing 'Nada coincide' empty state and its 'Limpiar filtros' button appear. The inputs also get min/max from each other, so the browser's calendar greys out the inverted dates. Swapping silently would change what the user typed.

Choice made for U-5: keyframe animations, not a transition with transition-behavior allow-discrete. Every parent unmounts its Sheet inside onClose, so a pure-CSS exit never gets to play, and the `overlay` property that keeps a closing dialog in the top layer is not available in every browser this app targets. The open animation is pure CSS (the existing sheet-up pattern). The close sets a closing state and the dialog's onAnimationEnd handler closes it, so no effect hook is needed. A parent that unmounts the Sheet itself, for example after a category pick, still closes it instantly. That is accepted: the month sheet is always closed by the user (Cerrar, backdrop, Escape).

Deviation to note in SUMMARY: the category-sheet tags are 36px tall (min-h-9), below the 44px target of 02-UI-SPEC, because the user asked for smaller, tag-like pills. gap-2 keeps neighbouring targets apart (WCAG 2.5.8 AA asks for 24px).
</objective>

<execution_context>
@~/.claude/gsd-core/workflows/execute-plan.md
@~/.claude/gsd-core/templates/summary.md
</execution_context>

<context>
@.planning/STATE.md
@.claude/CLAUDE.md
@.planning/phases/03-spending-insights/03-CONTEXT.md
@src/domain/filter.ts
@src/domain/list.ts
@src/features/expenses/FilterBar.tsx
@src/features/expenses/FilteredExpenses.tsx
@src/features/expenses/ExpenseList.tsx
@src/ui/Sheet.tsx
@src/features/expenses/CategorySheet.tsx
@src/features/expenses/CategoryPill.tsx
@src/ui/icons.tsx
@src/index.css
@src/test-setup.ts

Environment: every command needs Node 26, so prefix it with `export PATH=$HOME/.nvm/versions/node/v26.15.1/bin:$PATH;`. Baseline at HEAD fb47fb7: 47 test files / 990 tests pass. Scripts: `npm test` (vitest run), `npm run typecheck`, `npm run lint` (biome check .), `npm run build`.

Vitest projects (vite.config.ts): `tests/**/*.test.ts` runs in node and `src/**/*.dom.test.tsx` in jsdom with src/test-setup.ts. jsdom 31 facts checked while planning: there is no real showModal (test-setup sets the `open` attribute). `getComputedStyle(el).animationName` returns 'none' because no stylesheet is loaded. `window.matchMedia('(prefers-reduced-motion: no-preference)').matches` returns true, so it cannot tell whether an animation will run. There is no `AnimationEvent`: React then listens for the webkit-prefixed event name, and `fireEvent.animationEnd` never reaches onAnimationEnd unless test-setup defines AnimationEvent.

Interfaces the executor uses (already in the repo):
- `LedgerRow.date` is 'YYYY-MM-DD' (Temporal.PlainDate#toString in src/domain/normalize.ts). `month` is 'YYYY-MM'. `sortKey` is a fixed-width ISO date-time.
- `Filters = { query; categoryId: string | null; payerName: string | null; period: Period }` and `EMPTY_FILTERS` (frozen) in src/domain/filter.ts.
- `sortExpenses(rows, by)` and `groupByMonth(rows)` in src/domain/list.ts. groupByMonth calls the date branch of sortExpenses.
- `Sheet({ title, onClose, variant: 'bottom' | 'full' | 'dialog', dismissible?, footer?, children })` is a native <dialog>. The parent mounts it only while open. The ref callback calls showModal. handleClose calls onClose once the dialog is closed (and re-opens a non-dismissible one). handleClick closes on a backdrop tap.
- ExpenseRow meta line reads `${dayLabel(date)} · pagó <payer>`, e.g. '3 dic · pagó Persona A'.
- Tailwind v4: variants stack left to right (`motion-safe:data-closing:backdrop:x` becomes `@media (prefers-reduced-motion: no-preference) { .x[data-closing]::backdrop }`). `hover:`/`group-hover:` apply only on devices that can hover. Buttons have `cursor: default` unless cursor-pointer is set.
</context>

<tasks>

<task type="auto" tdd="true">
  <name>Task 1: Date-range Período, no sort control, search row with icon and Filtros</name>
  <files>src/domain/filter.ts, tests/domain/filter.test.ts, src/domain/list.ts, tests/domain/ledger.test.ts, src/features/expenses/FilterBar.tsx, src/features/expenses/FilterBar.dom.test.tsx, src/features/expenses/FilteredExpenses.tsx, src/features/expenses/ExpenseList.tsx, src/features/expenses/ExpenseList.dom.test.tsx, src/features/expenses/MonthGrid.dom.test.tsx, src/App.dom.test.tsx, src/i18n/es.ts, src/ui/icons.tsx</files>
  <read_first>src/domain/filter.ts, tests/domain/filter.test.ts, src/features/expenses/FilterBar.tsx, src/features/expenses/FilteredExpenses.tsx, src/domain/list.ts (sortExpenses, groupByMonth), tests/domain/ledger.test.ts lines 284-322, src/features/expenses/FilterBar.dom.test.tsx lines 150-298, src/features/expenses/ExpenseList.dom.test.tsx lines 111-145, src/features/expenses/MonthGrid.dom.test.tsx lines 117-177, src/App.dom.test.tsx lines 112-118</read_first>
  <behavior>
    - filterRows takes two arguments (rows, filters). Rows dated 2026-12-15, 2026-12-01, 2026-11-30, 2026-11-01 and 2025-12-31 give these results.
    - Period { from: '2026-12-01', to: null } keeps 2026-12-15 and 2026-12-01: the lower bound is inclusive.
    - { from: null, to: '2026-11-30' } keeps 2026-11-30, 2026-11-01 and 2025-12-31: the upper bound is inclusive.
    - { from: '2026-11-01', to: '2026-11-30' } keeps 2026-11-30 and 2026-11-01. { from: '2026-12-01', to: '2026-12-01' } keeps only 2026-12-01.
    - The bounds are days, not months: { from: '2026-11-15', to: '2026-12-05' } keeps 2026-12-01 and 2026-11-30 and drops 2026-12-15 and 2026-11-01.
    - A range across a year boundary, { from: '2025-12-31', to: '2026-11-01' }, keeps 2026-11-01 and 2025-12-31.
    - Desde after Hasta, { from: '2026-12-01', to: '2026-11-01' }, keeps nothing (the chosen rule). { from: null, to: null } keeps every row in input order.
    - activeFilterCount: EMPTY_FILTERS gives 0. Only from set gives 1, only to set gives 1, both set give 1 (one Período filter). With category and payer also set, the total is 3. isFiltering is true when only a period bound is set.
    - The search, category, payer and summarize cases keep their current expectations (called without the old today argument).
    - sortExpenses(rows) takes no sort key: newest sortKey first, then id ascending. It returns a new array and leaves its input alone.
  </behavior>
  <action>
RED first, in tests/domain/filter.test.ts:
- Drop the TODAY constant and the third argument from every filterRows call.
- Replace the describe 'filterRows: period with an injected today (2026-12-15)' with a 'filterRows: period (inclusive days, D-05)' describe holding the behavior cases above. Build its rows with the existing row() helper, overriding date and the matching month.
- Delete the describe for the per-month helper (its import goes too).
- Rewrite the activeFilterCount cases for the new Period shape.

In tests/domain/ledger.test.ts, describe 'sortExpenses': call it with the rows only. Keep 'returns an equal list for zero or one row', 'orders equal dates by id ascending' and 'does not mutate its input'. Add a newest-first case (three rows with different sortKey). Delete the two amount-only cases: 'orders equal amounts by date descending, then id ascending' and 'compares integer cents, not formatted text'. Run both files and see the period cases fail.

GREEN in src/domain/filter.ts (U-4, D-05):
- Change the type to `export type Period = { from: string | null; to: string | null }`. Add a one-line comment: the shared period model of Gastos and the Phase 3 Resumen (D-05), inclusive 'YYYY-MM-DD' days, null meaning no bound.
- EMPTY_FILTERS.period becomes `{ from: null, to: null }`. Freeze it too, so the shared default cannot be mutated.
- Remove periodBounds. filterRows(rows, f) keeps a row when (from is null or row.date >= from) and (to is null or row.date <= to). Compare the text directly: the strings are fixed-width, so text order is chronological. Never parse the bounds with Temporal or Date and never touch a time zone; a malformed bound simply compares as text and cannot throw. Update the function comment: day bounds, and "a start after the end keeps nothing".
- Delete the per-month helper `periodMonths`. Its only caller is FilteredExpenses; MonthGrid and ExpenseList use monthsOfYear from list.ts and do not need it.
- activeFilterCount counts the period as 1 when either bound is not null.

<!-- planner-discipline-allow: periodMonths -->
<!-- planner-discipline-allow: sortBy -->
<!-- planner-discipline-allow: sortDate -->
<!-- planner-discipline-allow: sortAmount -->
<!-- planner-discipline-allow: periodAll -->
<!-- planner-discipline-allow: periodThisMonth -->
<!-- planner-discipline-allow: periodLast3 -->
<!-- planner-discipline-allow: periodThisYear -->

In src/domain/list.ts (U-2): sortExpenses(rows) loses its second parameter and its amount branch: newest first, then id ascending. Update its comment and the groupByMonth call.

src/i18n/es.ts:
- Remove sortBy, sortDate and sortAmount, and periodAll, periodThisMonth, periodLast3 and periodThisYear.
- Add periodFrom: 'Desde' and periodTo: 'Hasta' next to filterPeriod. Keep filterPeriod 'Período'; it becomes the fieldset legend.

src/ui/icons.tsx (U-3): add `export function SearchIcon({ className }: IconProps)` in the same shape as the other icons, using the Icon wrapper (16px, aria-hidden). Draw a circle at cx 11, cy 11, r 8 and a path "m21 21-4.3-4.3" (the lucide search geometry).

src/features/expenses/FilterBar.tsx:
- Remove the sortControl and months props, the monthLabel import and the Period type import.
- Search row (U-3): one flex row (items-center, gap-2). It holds a wrapper (relative, min-w-0, flex-1) with the sr-only label, a SearchIcon (pointer-events-none, absolutely placed at the left and vertically centred, text-gray-500), the input (the same props, but left padding widened to pl-9 so the text clears the icon, pr-11 kept for the clear button) and the existing clear button. The Filtros button (add shrink-0) is the second child of the row. The separate row that held the sort control and Filtros goes away.
- Período (U-4, D-05): when showPeriod is true, the panel's third cell becomes a fieldset (no border or padding) with a legend reading es.filterPeriod, styled like the Field labels. Inside it sits a two-column grid of two Field blocks: es.periodFrom over an input type="date" and es.periodTo over an input type="date", each with its own useId replacing periodId.
- Values: value={filters.period.from ?? ''} and value={filters.period.to ?? ''}. onChange writes onChange({ ...filters, period: { ...filters.period, from: event.target.value || null } }), and the same for to.
- Constraints: Desde gets max={filters.period.to ?? undefined} and Hasta gets min={filters.period.from ?? undefined}. Reuse SELECT_CLASS for both inputs.
- Keep the panel grid classes (sm:grid-cols-3 with the period, sm:grid-cols-2 without). Update the component's head comment: the search row, the filters panel and the summary; no sort.

src/features/expenses/FilteredExpenses.tsx (U-2, U-4):
- Remove the SortBy type, its state, the SegmentedControl import and the sortControl prop.
- Remove the months memo and the month-entry fallback inside the filters memo (keep the category and payer fallbacks, WR-10).
- Remove the today prop; call filterRows(rows, filters).
- The list branch becomes: empty state, else singleMonth renders one flat ul over sortExpenses(visible), else the groupByMonth sections as today.
- Update the head comment: always by date, newest first; the sort by amount was dropped in quick 261231-qjx.

src/features/expenses/ExpenseList.tsx: stop passing today to both FilteredExpenses usages. todayValue stays, because defaultYear still uses it. Update the comment on the today prop: it now picks the year Por mes opens on.

DOM tests, layout-specific updates only:
- FilterBar.dom.test.tsx, 'is collapsed by default…': replace the button.parentElement flex-wrap check with expect(button.parentElement).toContainElement(the searchbox named 'Buscar por nombre'). Replace getByLabelText('Período') with getByRole('group', { name: 'Período' }) plus getByLabelText('Desde') and getByLabelText('Hasta').
- 'lists the category, payer and period options in order': drop the Período option list. Assert that Desde and Hasta are type="date" with an empty value.
- 'filters by period and by category': set the dates with fireEvent.change (not userEvent typing; jsdom date inputs need a full value). Desde '2026-11-01' and Hasta '2026-11-30' leave the one November row (Supermercado) and show 'Filtros (1)'. Changing both back to '' restores all rows. Then the existing category steps.
- Add a test: Desde '2026-12-01' with Hasta '2026-11-01' shows 'Nada coincide con tu búsqueda'. Hasta carries min '2026-12-01' and Desde carries max '2026-11-01'.
- Add a test that the search box's wrapper contains an svg with aria-hidden="true", and that the searchbox's accessible name is still 'Buscar por nombre'.
- Delete the WR-10 test 'falls back to the default when the month no longer has an expense' (that fallback no longer exists). Keep the payer one and rename the describe to 'a payer filter that lost its option (WR-10)'.
- In 'showPeriod={false}', remove the months prop and assert that neither the 'Período' group nor 'Desde' is present.
- ExpenseList.dom.test.tsx: replace 'switches to one flat list by amount with Importe and back with Fecha' with 'always lists by date with no sort control'. It asserts that no group named 'Ordenar por' and no radio named 'Importe' exists, and that the two month headings are still shown.
- MonthGrid.dom.test.tsx: in 'keeps the suggestion strip above the switch…', replace the 'Ordenar por' getByRole with a queryByRole that must be null. In the month-sheet test, rename it to '…with search and filters, newest first, without period or sort'. Remove the sort radios. Assert no 'Ordenar por' group inside the dialog and that the three listitems read '3 dic', '2 dic', '1 dic' in that order. Replace queryByLabelText('Período') with queryByLabelText('Desde').
- App.dom.test.tsx test (a): replace the 'Importe' radio assertion with the 'Buscar por nombre' searchbox, and update its comment.
  </action>
  <verify>
    <automated>export PATH=$HOME/.nvm/versions/node/v26.15.1/bin:$PATH; npx vitest run tests/domain/filter.test.ts tests/domain/ledger.test.ts src/features/expenses/FilterBar.dom.test.tsx src/features/expenses/ExpenseList.dom.test.tsx src/features/expenses/MonthGrid.dom.test.tsx src/App.dom.test.tsx && npm run typecheck && npm run lint && test "$(grep -c 'type="date"' src/features/expenses/FilterBar.tsx)" -ge 2 && test "$(grep -c '^export function SearchIcon' src/ui/icons.tsx)" -ge 1 && test "$(grep -rEc 'periodMonths|periodThisMonth|periodLast3|periodThisYear|periodAll|sortAmount|sortDate|sortBy|last-3-months' src tests | awk -F: '{s+=$2} END {print s+0}')" -eq 0</automated>
    Gate baselines: date inputs in FilterBar.tsx [HEAD=0 EXPECT>=2]; anchored SearchIcon export [HEAD=0 EXPECT>=1]; removed preset/sort identifiers across src and tests [HEAD=32 EXPECT==0] (identifiers only, so no comment can legitimately carry them once the code is gone).
  </verify>
  <done>filterRows filters by inclusive day bounds with no today argument. A Desde later than Hasta shows the empty state. No sort control exists, and both lists are newest first. The search row shows the icon, the box, the clear button and Filtros. The preset and sort strings, the per-month helper and the amount sort are gone. The listed tests, typecheck and lint pass.</done>
</task>

<task type="auto" tdd="true">
  <name>Task 2: Sheet open/close animation, tag pills in the category sheet, clickable row pill</name>
  <files>src/ui/Sheet.tsx, src/ui/Sheet.dom.test.tsx, src/index.css, src/test-setup.ts, src/features/expenses/CategorySheet.tsx, src/features/expenses/CategorySheet.dom.test.tsx, src/features/expenses/CategoryPill.tsx, src/features/expenses/ExpenseList.dom.test.tsx</files>
  <read_first>src/ui/Sheet.tsx, src/ui/Sheet.dom.test.tsx, src/index.css, src/test-setup.ts, src/features/expenses/CategorySheet.tsx, src/features/expenses/CategorySheet.dom.test.tsx lines 85-100 and 285-296, src/features/expenses/CategoryPill.tsx</read_first>
  <behavior>
    - Under jsdom (computed animation-name 'none', the same as with reduced motion), Cerrar, a backdrop tap and the existing tests close the Sheet at once. The existing test 'keeps the default: a Sheet without the prop still cancels…' still sees the cancel event not prevented.
    - With motion on (getComputedStyle mocked once to animationName 'sheet-up'), Cerrar sets data-closing on the dialog and does not call onClose. A later animationend with animationName 'sheet-down' on the dialog closes it, and onClose is called once.
    - With motion on, a cancel event (Escape) is prevented, data-closing is set, and the exit animationend calls onClose once. A backdrop tap behaves the same.
    - An animationend named 'sheet-up' (the open animation), or one whose target is a child element, never closes the dialog.
    - While data-closing is set, a second Cerrar click closes at once (onClose once).
    - A dismissible={false} Sheet behaves as before (all WR-04 tests green).
    - In the category sheet, the chips (aria-pressed buttons) share one parent with the flex-wrap class, 'Nueva categoría' is that parent's last child, and every chip label span has the truncate class.
    - A row pill with onPress renders a button with cursor-pointer, and its chip carries group-hover and group-active classes. CategoryPill rendered without onPress has no button and none of those classes.
  </behavior>
  <action>
src/test-setup.ts: add a minimal AnimationEvent before any test imports React, assigned only when missing (??=, like the dialog shims). It is a class extending Event whose constructor takes (type, init) and copies animationName, elapsedTime and pseudoElement from init, with '' / 0 / '' as defaults. Add a comment explaining it: without it React listens for the webkit-prefixed name in jsdom, and fireEvent.animationEnd never reaches onAnimationEnd.

src/index.css (U-5): next to the sheet-up keyframes, add three keyframes. sheet-down goes from translateY(0) to translateY(100%). sheet-fade-in goes from opacity 0 to opacity 1. sheet-fade-out goes from opacity 1 to opacity 0. Update the comment above them: sheets slide up on open and down on close, while centred dialogs and the backdrop fade; all only under motion-safe (quick 261231-qjx).

src/ui/Sheet.tsx (U-5, no effect hook):
- VARIANT classes. bottom keeps motion-safe:animate-[sheet-up_200ms_ease-out] and adds motion-safe:data-closing:animate-[sheet-down_200ms_ease-in_forwards]. full adds the same two classes. dialog adds motion-safe:animate-[sheet-fade-in_200ms_ease-out] and motion-safe:data-closing:animate-[sheet-fade-out_200ms_ease-in_forwards].
- The shared className keeps backdrop:bg-black/40 and adds motion-safe:backdrop:animate-[sheet-fade-in_200ms_ease-out] and motion-safe:data-closing:backdrop:animate-[sheet-fade-out_200ms_ease-in_forwards]. Keep the variant order data-closing before backdrop, so the pseudo-element comes last in the selector.
- State: `const [closing, setClosing] = useState(false)`. Render data-closing={closing ? '' : undefined} on the dialog.
- Module-level helper `animates(dialog)`: true when window.getComputedStyle(dialog).animationName is neither 'none' nor ''. Comment: the open animation's computed name tells whether an exit animation will run. It reads 'none' under prefers-reduced-motion (the classes are motion-safe) and wherever no stylesheet is loaded. Call window.getComputedStyle explicitly so tests can spy on it.
- requestClose(dialog): when closing is already true, or animates(dialog) is false, call dialog.close(). Otherwise setClosing(true). The first branch is the escape hatch: a second request always closes, so a lost animationend can never leave an invisible modal open.
- Close button: find the closest dialog as today and pass it to requestClose. handleClick: keep its guards and call requestClose(event.currentTarget) instead of close().
- onCancel when dismissible: if not closing and animates(event.currentTarget), preventDefault and setClosing(true). Otherwise do nothing, so the native close goes ahead. When not dismissible: keep preventDefault.
- onAnimationEnd: call event.currentTarget.close() only when closing is true, event.target === event.currentTarget, and event.animationName is 'sheet-down' or 'sheet-fade-out' (a module-level Set of the exit keyframe names). The close event then runs the existing handleClose, which calls onClose. Leave the ref callback, handleClose and the StrictMode and re-open logic untouched.
- Update the head comment: open and close animate; the parent still unmounts the Sheet in onClose; a parent-initiated unmount closes without the exit animation.

src/ui/Sheet.dom.test.tsx: add a describe 'Sheet open/close animation (quick 261231-qjx)' covering the Sheet behavior cases above. afterEach calls vi.restoreAllMocks(). Get every element first. Then call vi.spyOn(window, 'getComputedStyle').mockReturnValueOnce({ animationName: 'sheet-up' } as CSSStyleDeclaration) right before a fireEvent call. Use fireEvent, not userEvent: userEvent reads computed styles itself and would consume the mock. Fire the end with fireEvent.animationEnd(dialog, { animationName: 'sheet-down' }); for the child case, fire it on the content paragraph. The cancel case uses fireEvent(dialog, new Event('cancel', { cancelable: true })) and expects false.

src/features/expenses/CategorySheet.tsx (U-1):
- The chip container becomes 'flex flex-wrap gap-2' instead of the two-column grid.
- The chip class becomes compact tag styling: inline-flex min-h-9 max-w-full items-center gap-1 rounded-full px-3 py-1 text-sm font-semibold, plus the existing focus-visible outline classes.
- Label spans use truncate instead of line-clamp-2. CheckIcon keeps shrink-0, and the ring-2 ring-black ring-offset-2 selection marker stays.
- The Sin categoría chip gets border border-gray-300 bg-gray-100 text-gray-900, to match the row pill.
- Category chips keep bg-(--cat) text-white disabled:opacity-60 with data-cat.
- 'Nueva categoría' stays the last child of the group as a small dashed tag: border border-dashed border-gray-500 text-gray-900 with PlusIcon (shrink-0), and justify-center dropped.
- Scope toggle, footer Guardar, pick/select logic, disabled and aria-describedby handling, and the hint paragraphs are untouched. Update the head comment from chips to tags only where it describes layout.

src/features/expenses/CategorySheet.dom.test.tsx: rename 'scrolls inside the viewport and clamps chip labels to two lines' to '…and truncates tag labels to one line' and assert truncate. Add a test (or extend that one) asserting the chips share a parent with the flex-wrap class and that the button named 'Nueva categoría' is that parent's lastElementChild.

src/features/expenses/CategoryPill.tsx (U-6):
- When onPress is given, add `group cursor-pointer` to the wrapping button and keep its focus-visible outline.
- Append to the chip span's classes, only in that case, motion-safe:transition group-hover:brightness-90 group-hover:shadow-sm group-active:scale-95. Build it as one conditional string added to base before the chip is created, so all three looks (none, suggestion, solid) get it.
- The return path without onPress renders exactly the classes it renders today.

src/features/expenses/ExpenseList.dom.test.tsx: next to the existing pill tests, add a test for the clickable pill. The button found by name /Cambiar categoría de/ has cursor-pointer, and its chip span has group-hover:brightness-90 and group-active:scale-95. A CategoryPill rendered directly without onPress has neither class and no button.
  </action>
  <verify>
    <automated>export PATH=$HOME/.nvm/versions/node/v26.15.1/bin:$PATH; npx vitest run src/ui/Sheet.dom.test.tsx src/features/expenses/CategorySheet.dom.test.tsx src/features/expenses/ReviewSheet.dom.test.tsx src/features/expenses/ExpenseList.dom.test.tsx src/features/expenses/MonthGrid.dom.test.tsx && npm run typecheck && npm run lint && npm run build && test "$(grep -c 'data-closing' src/ui/Sheet.tsx)" -ge 1 && test "$(grep -c '@keyframes sheet-down' src/index.css)" -ge 1 && grep -qF '[data-closing]::backdrop' dist/assets/*.css && test "$(grep -c 'flex flex-wrap gap-2' src/features/expenses/CategorySheet.tsx)" -ge 1 && test "$(grep -c 'cursor-pointer' src/features/expenses/CategoryPill.tsx)" -ge 1 && D=$(git diff fb47fb7 -- src ':!*.test.*') && test "$(printf '%s\n' "$D" | LC_ALL=C grep -cE '^\+.*\b(useEffect|useLayoutEffect)\(')" -eq 0</automated>
    Gate baselines: data-closing in Sheet.tsx [HEAD=0 EXPECT>=1]; sheet-down keyframes [HEAD=0 EXPECT>=1]; a '[data-closing]::backdrop' selector in the built CSS [HEAD=0 EXPECT>=1] (proves the Tailwind variant order produced a backdrop rule); flex-wrap chip group [HEAD=0 EXPECT>=1]; cursor-pointer in CategoryPill.tsx [HEAD=0 EXPECT>=1]; added effect-hook lines in non-test src since fb47fb7 [HEAD=0 EXPECT==0 @fb47fb7 GUARD MUTATION: adding any effect-hook call line to src/ui/Sheet.tsx makes the count 1 and the gate fail] (a regression guard for the CLAUDE.md React rule, not the deliverable proof; Sheet.dom.test.tsx proves the behavior).
    <human-check>On `npm run dev` at an iPhone width (343px and 375px):
1. Tap a Por mes month tile. The full sheet slides up and the backdrop fades in. Cerrar, Escape and a backdrop tap each slide it down before it disappears.
2. Open a row pill. The category sheet shows small wrapping tags with the dashed 'Nueva categoría' last, Solo este | Todos and Guardar work, and a long custom label truncates on one line.
3. On a desktop browser, hovering a row pill darkens it, pressing it shrinks it, the cursor is a pointer, and Tab shows the outline.
4. With the OS 'reduce motion' setting on, sheets open and close instantly.
5. The Categorías header button looks and works as before.</human-check>
  </verify>
  <done>Every Sheet animates in and, for user-initiated closes, animates out before onClose. Reduced motion and jsdom close instantly, and a second close request always closes. The category sheet uses compact wrapping tags with the dashed 'Nueva categoría' last, with unchanged behavior and accessible names. Row pills read as clickable. The build emits the backdrop exit rule, no effect hook was added, and the listed tests, typecheck, lint and build pass.</done>
</task>

<task type="auto">
  <name>Task 3: Record the decisions in REQUIREMENTS.md, ROADMAP.md and the Phase 3 context</name>
  <files>.planning/REQUIREMENTS.md, .planning/ROADMAP.md, .planning/phases/03-spending-insights/03-CONTEXT.md</files>
  <read_first>.planning/REQUIREMENTS.md lines 20-30 and 55-62, .planning/ROADMAP.md lines 168-182, .planning/phases/03-spending-insights/03-CONTEXT.md</read_first>
  <action>
Use Edit (scoped replacements), never Write, on all three files. Touch nothing else in them; the EXP-05 and criterion 4 changes belong to Phase 3 planning (D-01), not this task.

.planning/REQUIREMENTS.md (U-2, U-4):
- Replace the EXP-03 line with: `- [x] **EXP-03**: User can sort by date ~~or amount~~ — Sort by amount dropped 2026-12-31 by user decision (quick 261231-qjx); the list is always newest first`. This follows the strike-plus-note style the EXP-04 line already uses. The traceability row stays.
- Replace the INS-04 line with: `- [ ] **INS-04**: User can filter insights by a start and end date (calendar pickers; either may be left empty) and by category — the date range replaced the presets 2026-12-31 by user decision (quick 261231-qjx, D-05)`.

.planning/ROADMAP.md, Phase 3 success criterion 2 (U-4): replace the whole line with `  2. User can narrow every chart with a start and end date (calendar pickers; either may be left empty) and a category filter, and sees the monthly average (full months only) next to the median, the month-over-month change for the latest full month, and a year-over-year comparison of the same months.` Keep the two-space indent and the numbering.

.planning/phases/03-spending-insights/03-CONTEXT.md (D-05, U-4, U-7):
- Replace the whole D-05 bullet with this text: `- **D-05:** One shared period model for both tabs: a start date and an end date ("Desde" / "Hasta", native date inputs with the browser calendar; either may be empty, meaning no bound). Bounds are inclusive days compared with each row's 'YYYY-MM-DD' date as text, never through a time zone; a start after the end matches nothing. This replaces the period presets in both Gastos and Resumen (user decision 2026-12-31); the Gastos side shipped in quick 261231-qjx as Period = { from, to } in src/domain/filter.ts. A drill-down carries exact dates: a month drill-down sets the first and last day of that month. Each tab keeps its own filter values; a drill-down overwrites the Gastos filters. — **Reversibility:** reversible — the shape change already happened in quick 261231-qjx and Resumen reuses Period as it is; quick presets could come back later as shortcuts that fill the two dates, with no shape change.` Put backticks around Period = { from, to } and src/domain/filter.ts, as the file does for code.
- In Claude's Discretion, replace the bullet about how the custom-range picker looks with: `- Resumen's period picker is the same Desde/Hasta pair as Gastos (D-05). Bounds are days while chart buckets stay months: how a month only partly inside the range is labeled, and whether it counts toward the average and median (D-14), is open for Phase 3 planning.`
- In code_context, Reusable Assets: replace the filter.ts bullet's second sentence (the one about extending Period/periodBounds) with: The shared period model (D-05) is already here: `Period = { from, to }`, inclusive 'YYYY-MM-DD' days or null (quick 261231-qjx).
- In the FilterBar bullet, keep the leading backticked path and replace the text after its colon with: the Gastos filter UI (Desde/Hasta date inputs since quick 261231-qjx) that drill-down must be able to set programmatically.
- Append two bullets to the deferred list: `- A header menu that holds the Categorías button (user, 2026-12-31: keep the button for now).` and `- Editing an expense's title, amount and date — its own Phase 4 with a spike (the proxy is category-only, D-15/SYNC-07).`
  </action>
  <verify>
    <automated>test "$(grep -c '261231-qjx' .planning/REQUIREMENTS.md)" -ge 2 && grep -qF '**EXP-03**: User can sort by date ~~or amount~~' .planning/REQUIREMENTS.md && grep -qE '\*\*INS-04\*\*: User can filter insights by a start and end date' .planning/REQUIREMENTS.md && grep -qE '^  2\. User can narrow every chart with a start and end date' .planning/ROADMAP.md && grep -qF '**D-05:** One shared period model for both tabs: a start date and an end date' .planning/phases/03-spending-insights/03-CONTEXT.md && grep -qF 'same Desde/Hasta pair as Gastos' .planning/phases/03-spending-insights/03-CONTEXT.md && grep -qF 'Desde/Hasta date inputs since quick 261231-qjx' .planning/phases/03-spending-insights/03-CONTEXT.md && grep -qF 'A header menu that holds the Categorías button' .planning/phases/03-spending-insights/03-CONTEXT.md && grep -qF 'its own Phase 4 with a spike' .planning/phases/03-spending-insights/03-CONTEXT.md</automated>
    Gate baselines (grep -q gates read as line counts): '261231-qjx' in REQUIREMENTS.md [HEAD=0 EXPECT>=2]; struck EXP-03 line [HEAD=0 EXPECT>=1]; INS-04 date-range wording [HEAD=0 EXPECT>=1]; anchored ROADMAP criterion 2 [HEAD=0 EXPECT>=1]; D-05 date-range opening [HEAD=0 EXPECT>=1]; discretion bullet [HEAD=0 EXPECT>=1]; FilterBar bullet [HEAD=0 EXPECT>=1]; header-menu deferred bullet [HEAD=0 EXPECT>=1]; edit-expense deferred bullet [HEAD=0 EXPECT>=1].
  </verify>
  <done>EXP-03 shows the amount sort struck with the dated note. INS-04 and ROADMAP Phase 3 criterion 2 describe a start and end date. In 03-CONTEXT.md, D-05 (with an accurate Reversibility note), the discretion bullet and the code_context bullets describe the shipped date range, and the deferred list holds the header-menu and edit-expense items. Nothing else in the three files changed.</done>
</task>

</tasks>

<threat_model>
## Trust Boundaries

| Boundary | Description |
|----------|-------------|
| user input -> filterRows | Desde/Hasta values come from native date inputs, and drill-down will set them in Phase 3 |
| proxy snapshot -> browser render | Category labels (custom text from Tricount) render inside the restyled tags and pills |

## STRIDE Threat Register

| Threat ID | Category | Component | Severity | Disposition | Mitigation Plan |
|-----------|----------|-----------|----------|-------------|-----------------|
| T-qjx-01 | Tampering | filterRows period bounds (src/domain/filter.ts) | low | mitigate | Bounds are only compared as text with row.date. They are never parsed (no Temporal or Date call that could throw a RangeError), never turned into a regular expression or markup, and a malformed value just matches by text order. The domain tests pin inclusive, open and inverted bounds |
| T-qjx-02 | Denial of service | Sheet closing state (src/ui/Sheet.tsx) | low | mitigate | A lost animationend could leave an invisible modal over the page. requestClose closes at once when a close is already in progress, and the onCancel path stops preventing the native close while closing, so a second tap or Escape always closes. The exit runs only when the computed animation-name is not 'none'. Sheet.dom.test.tsx covers all of this |
| T-qjx-03 | Tampering | Category labels in CategorySheet tags and CategoryPill | low | mitigate | Labels stay React text nodes. Color still comes from the literal bg-(--cat) class with data-cat, and no class name is built from data. Only static class strings change |
| T-qjx-04 | Information disclosure | Filter values and the closing state | low | accept | Plain in-memory state, never persisted or sent (Phase 2 D-07, Phase 3 D-06) |
| T-qjx-SC | Tampering | npm installs | low | accept | No dependency is added or upgraded. `git diff --quiet fb47fb7 -- package.json package-lock.json` must exit 0 at the end of the plan |
</threat_model>

<verification>
- `export PATH=$HOME/.nvm/versions/node/v26.15.1/bin:$PATH; npm test` passes: the 990 baseline tests at fb47fb7, minus the deleted preset/amount/month-fallback cases, plus the new period, Sheet, tag and pill cases.
- `npm run typecheck`, `npm run lint` and `npm run build` are clean.
- `git diff fb47fb7 -- src ':!*.test.*'` adds no effect-hook call; any effect would need the react-tips:no-unnecessary-effects review, a one-line justification comment and a SUMMARY entry. `git diff --quiet fb47fb7 -- package.json package-lock.json` exits 0.
- `git diff fb47fb7 -- src/features/expenses/Header.tsx` is empty (the Categorías button is untouched, U-7).
- Each of U-1..U-7 and D-05 traces to a task: Task 1 (U-2, U-3, U-4, D-05), Task 2 (U-1, U-5, U-6), Task 3 (U-2, U-4, U-7 deferred note, D-05).
</verification>

<success_criteria>
- Gastos shows no sort control, and every list is newest first.
- The search row holds the magnifier icon, the box and Filtros on one line.
- Período is a Desde/Hasta date pair with inclusive day bounds; an inverted range shows the empty state; the month sheet has no Período.
- The category sheet shows compact wrapping tags with a dashed 'Nueva categoría' last, and behaves as before.
- Sheets animate in and out, are instant under reduced motion, and never get stuck invisible.
- Row category pills read as clickable on hover, press and focus.
- REQUIREMENTS.md, ROADMAP.md and 03-CONTEXT.md record the amount-sort drop, the date range (D-05, INS-04, criterion 2) and the two deferred ideas.
- All automated gates pass, and the human check is recorded for end-of-phase verification.
</success_criteria>

<output>
Create `.planning/quick/261231-qjx-gastos-screen-ui-cleanup-tag-pills-date-/261231-qjx-SUMMARY.md` when done
</output>
