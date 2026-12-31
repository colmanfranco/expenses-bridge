---
quick_id: 261231-rlg
phase: quick
plan: 261231-rlg
type: execute
mode: quick
wave: 1
depends_on: []
files_modified:
  - src/domain/filter.ts
  - tests/domain/filter.test.ts
  - src/features/expenses/FilterBar.tsx
  - src/features/expenses/FilterBar.dom.test.tsx
  - src/features/expenses/FilteredExpenses.tsx
  - src/features/expenses/ExpenseList.tsx
  - src/features/expenses/MonthGrid.dom.test.tsx
  - src/i18n/es.ts
  - .planning/REQUIREMENTS.md
  - src/App.tsx
  - src/features/expenses/Header.tsx
  - src/features/expenses/Header.dom.test.tsx
  - src/ui/SegmentedControl.tsx
  - src/ui/Sheet.tsx
  - src/ui/Sheet.dom.test.tsx
autonomous: true
requirements: [EXP-02]

estimate:
  tokens: 65000
  raw_tokens: 65000
  tasks: 3
  confidence: low

must_haves:
  truths:
    - "The Filtros panel (Todos and the month sheet) has no 'Pagó' control. Filters has no payer field, and the Filtros count counts only category and period. Every expense row still shows 'pagó <name>' (U-2)"
    - "Inside Filtros, a visible 'Período' legend groups two bordered boxes. Each box shows a small muted 'Desde' or 'Hasta' caption on top and the native date value below it, with no label outside the boxes. The accessible names are still 'Desde' and 'Hasta', the min/max cross-limits are unchanged, and Desde after Hasta still shows 'Nada coincide' (U-1, D-05)"
    - "At 343–375px the panel is one column: Categoría full width, then Período with its two boxes side by side. From sm, Categoría (2fr) and Período (3fr) share one row and line up. The month sheet panel (no Período) shows Categoría in the first of two columns from sm (U-3)"
    - "These controls show a pointer cursor, a light gray background on hover, a darker one while pressed and a black focus-visible outline: the Categorías header button, the Filtros button, the Actualizar button (only while enabled), the Volver button and the inactive option of every segmented control (Por mes | Todos, Solo este | Todos). The selected option and a disabled Actualizar do not change on hover (U-4)"
    - "The category sheet (bottom variant) sits flush with the bottom edge of the screen with rounded top corners, full width on phones and centered with max-w-2xl from sm. It never pins to the top. It stops at 85dvh and scrolls inside, with the title row and Cerrar sticky at the top and the Guardar footer sticky at the bottom. It still slides up from the bottom, closes with Cerrar, Escape or a backdrop tap after the exit animation, and opens and closes instantly under reduced motion (U-5)"
    - "REQUIREMENTS.md EXP-02 strikes the payer filter and notes 'Payer filter dropped 2026-12-31 by user decision (quick 261231-rlg)' (U-2)"
    - "No effect hook or package was added. npm test, npm run typecheck, npm run lint and npm run build pass"
  artifacts:
    - path: src/domain/filter.ts
      provides: "Filters = { query, categoryId, period } with no payer field; filterRows and activeFilterCount without a payer term"
    - path: src/features/expenses/FilterBar.tsx
      provides: "Panel with Categoría plus a Período fieldset of two caption-in-box date fields; the 2fr/3fr sm grid; Filtros button states"
    - path: src/ui/SegmentedControl.tsx
      provides: "Hover, pressed and pointer states on the unselected option only"
    - path: src/ui/Sheet.tsx
      provides: "Bottom variant anchored to the bottom edge (top-auto), safe-area bottom padding, sticky header row"
    - path: .planning/REQUIREMENTS.md
      provides: "EXP-02 with the payer filter struck and the 261231-rlg note"
  key_links:
    - from: src/features/expenses/ExpenseList.tsx
      to: src/features/expenses/FilteredExpenses.tsx
      via: "Both FilteredExpenses usages (Todos and the month Sheet) pass rows, custom, onTag (and singleMonth) and no member-name list"
    - from: src/features/expenses/FilterBar.tsx
      to: src/domain/filter.ts
      via: "Desde/Hasta onChange writes filters.period.from / .to ('' becomes null); the Filtros label reads activeFilterCount(filters)"
    - from: src/features/expenses/CategorySheet.tsx
      to: src/ui/Sheet.tsx
      via: "CategorySheet renders <Sheet> with the default 'bottom' variant and a footer; that variant's classes decide where it is placed"
---

<objective>
Polish the Gastos filters and the bottom sheet based on the user's screenshots (2026-12-31). This follows quick 261231-qjx.

User decisions (from the orchestrator), cited as U-1 to U-5:
- U-1: In Período, drop the 'Desde'/'Hasta' labels above the boxes and show them as small helper text inside each date box. Keep the accessible names and the min/max cross-limits.
- U-2: Remove the 'Pagó' payer filter and everything it orphans. The payer stays on the rows. Strike it from EXP-02 with a note.
- U-3: With Pagó gone, lay out Categoría and the two date boxes so they fit at 343–375px and on desktop.
- U-4: Add hover, pressed, focus-visible and pointer states to the Categorías header button, the inactive segmented-control option, the Filtros button and the Header's plain buttons (Actualizar, Volver), using Tailwind only. A disabled button does not change on hover.
- U-5 (scope addition from the coordinator): the bottom sheet renders pinned to the top of the viewport with empty space under it. It must sit at the bottom edge on phones and on wide screens: full width on phones, rounded top corners, at most about 85dvh with internal scroll, header and Guardar footer visible, safe-area bottom padding. Keep the qjx animation, reduced motion, focus trap, Escape and the `[data-closing]::backdrop` rule.

Purpose: the filter panel reads cleanly on a phone, the buttons look clickable, and the category sheet behaves like a normal mobile bottom sheet.
Output: the domain filter without a payer field, plus updated unit tests. A reworked FilterBar panel. Button states in App/Header/FilterBar/SegmentedControl. A bottom-anchored Sheet. Updated DOM tests and the EXP-02 note.

Shape: three sequential tasks in one plan. Each leaves the full suite green, and Tasks 1 and 2 both edit FilterBar.tsx. There is no tracer slice: every component already exists and the work is a set of local changes to proven code (same reasoning as 261231-qjx).

Choices made (Claude's discretion, record them in SUMMARY):
- U-1 caption placement: caption on top, value below, inside one bordered box. A caption to the left of the value would leave about 70px for the date in a 135px phone box, which is too tight. The box is a `<label>` element that both wraps the input and points at it with htmlFor. Tapping anywhere in the box (caption included) focuses the date input, and the accessible name stays 'Desde'/'Hasta'.
- U-1 'Período' legend: it stays as a visible fieldset legend, styled like the 'Categoría' label. It keeps the a11y group, names the pair visually, and makes the boxes line up with the select on the sm row.
- U-3 grid: `sm:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]` when Período is shown. At 640px this gives Categoría about 224px (enough for 'Todas las categorías' plus the arrow) and about 164px per date box (enough for desktop Chrome's value plus its calendar icon). At max-w-2xl it gives about 237px and 173px. At 343px, page p-4 and panel p-4 leave 279px, so each phone box gets about 135px. That fits a 16px value ('31/12/2026', or iOS '31 dic 2026') plus px-3. The month sheet keeps `sm:grid-cols-2`, so its lone Categoría does not stretch.
- U-2 `Ledger.memberNames` (src/domain/normalize.ts) stays. It is snapshot data with its own ledger test, and the Phase 3 'Pagado por' card (03-CONTEXT D-12) needs the member list. Only the filter plumbing that read it is removed.
- U-2 03-CONTEXT.md is not edited. Checked while planning: D-04's drill-down sets category, period/month or name search only, D-07's Resumen filters are period + category, and D-12 'Pagado por' is a chart, not a filter.
- U-5: only the `bottom` variant changes placement, and CategorySheet is its only user. The `full` variant (month sheet, ReviewSheet, Categorías screen) stays full-screen by design: it fills the viewport, so it leaves no gap under it. The `dialog` variant (push preview, progress, Categorías confirmations) stays a centered modal. All three variants get the sticky header row, because the header markup is shared.
- U-5 safe area: `env(safe-area-inset-bottom)` resolves to 0 while index.html has no `viewport-fit=cover`, so today the padding is 1rem, as now. index.html is not touched.

Out of scope: Insights/Resumen, dark mode, and the other buttons: the search-box clear button, the summary 'Limpiar filtros' link, the empty-state 'Limpiar filtros' button and the sheet buttons. Also out of scope: turning the full or dialog variants into bottom sheets, and viewport-fit=cover.
</objective>

<execution_context>
@~/.claude/gsd-core/workflows/execute-plan.md
@~/.claude/gsd-core/templates/summary.md
</execution_context>

<context>
@.planning/STATE.md
@.claude/CLAUDE.md
@.planning/quick/261231-qjx-gastos-screen-ui-cleanup-tag-pills-date-/261231-qjx-SUMMARY.md
@src/domain/filter.ts
@src/features/expenses/FilterBar.tsx
@src/features/expenses/FilteredExpenses.tsx
@src/features/expenses/Header.tsx
@src/ui/SegmentedControl.tsx
@src/ui/Sheet.tsx

Environment: every command needs Node 26, so prefix it with `export PATH=$HOME/.nvm/versions/node/v26.15.1/bin:$PATH;`. Plan base: HEAD 0971075 (only docs commits since 261231-qjx, which left 47 test files / 1002 tests passing). Scripts: `npm test` (vitest run), `npm run typecheck`, `npm run lint` (biome check .), `npm run build`. Vitest projects: `tests/**/*.test.ts` runs in node, and `src/**/*.dom.test.tsx` runs in jsdom with src/test-setup.ts. Class-presence assertions with `toHaveClass` are the existing way to test clickable looks (see 'the clickable category pill' in src/features/expenses/ExpenseList.dom.test.tsx).

Interfaces the executor uses (already in the repo):
- `Filters = { query: string; categoryId: string | null; payerName: string | null; period: Period }`, a frozen `EMPTY_FILTERS`, `filterRows(rows, f)`, `activeFilterCount(f)` and `isFiltering(f)` in src/domain/filter.ts. `Period = { from: string | null; to: string | null }` is the shared period model (D-05). Leave it as it is.
- `FilterBar({ filters, onChange, memberNames, custom, summary, showPeriod = true })`. `SELECT_CLASS = 'min-h-11 w-full rounded border border-gray-500 bg-white px-3 text-base'`. The local `Field({ id, label, children })` renders a label above its child.
- `FilteredExpenses({ rows, memberNames, custom, singleMonth = false, onTag })`. Its `filters` useMemo drops a chosen category or payer that no longer has an option (derived, never synced into state).
- `ExpenseList` renders FilteredExpenses twice (Todos and inside the month Sheet), each with `memberNames={ledger.memberNames}`.
- es.ts keys: `filterCategory: 'Categoría'`, `filterPayer: 'Pagó'`, `filterPeriod: 'Período'`, `periodFrom: 'Desde'`, `periodTo: 'Hasta'`, `allPayers: 'Todos'`. `paidBy` ('pagó X', the row meta) and every other 'Todos' key stay.
- `Header` buttons: Volver (onChange, text-only, already has hover:text-gray-900 and a focus-visible outline) and Actualizar (refresh, `disabled={isFetching}`, `disabled:opacity-50`). App.tsx passes the Categorías button as `actions`.
- `SegmentedControl` renders one `<label>` per option on a `bg-gray-100` track. The selected one is `bg-black text-white`. Focus is shown by `has-[:focus-visible]:outline-*`. ExpenseList (Por mes | Todos) and CategorySheet (Solo este | Todos) use it.
- `Sheet` VARIANT map: `bottom` = 'fixed inset-x-0 bottom-0 m-0 mx-auto w-full max-w-2xl max-h-[85dvh] overflow-y-auto rounded-t-2xl bg-white p-4 …animations', `full` = '… h-dvh max-h-none … p-4 …', `dialog` = 'm-auto … max-w-md rounded-2xl bg-white p-4 …'. The header row is `<div className="flex items-start justify-between gap-3">` (h2 + close button). The body is `<div className="mt-3">`, and the footer is `sticky bottom-0 border-t border-gray-200 bg-white p-4`. CategorySheet is the only `bottom` (default variant) user.
- Why the bottom sheet pins to the top: the browser's style for a modal dialog sets `inset-block: 0` (top 0 and bottom 0). The variant only sets `bottom-0` and `m-0`, so top stays 0. With a fit-content height and zero margins, the box resolves against top. `top-auto` (an author style, which always beats the browser's) releases top, so `bottom-0` anchors it. Tailwind v4.3.5 also has the `enabled:` variant (`&:enabled`) and `open:`.
</context>

<!-- planner-discipline-allow: payerName -->
<!-- planner-discipline-allow: memberNames -->
<!-- planner-discipline-allow: filterPayer -->
<!-- planner-discipline-allow: allPayers -->

<tasks>

<task type="auto" tdd="true">
  <name>Task 1: Filtros panel — drop the Pagó filter, Desde/Hasta captions inside the date boxes, phone-first grid, EXP-02 note</name>
  <files>src/domain/filter.ts, tests/domain/filter.test.ts, src/features/expenses/FilterBar.tsx, src/features/expenses/FilterBar.dom.test.tsx, src/features/expenses/FilteredExpenses.tsx, src/features/expenses/ExpenseList.tsx, src/features/expenses/MonthGrid.dom.test.tsx, src/i18n/es.ts, .planning/REQUIREMENTS.md</files>
  <read_first>src/domain/filter.ts, tests/domain/filter.test.ts, src/features/expenses/FilterBar.tsx, src/features/expenses/FilterBar.dom.test.tsx, src/features/expenses/FilteredExpenses.tsx, src/features/expenses/MonthGrid.dom.test.tsx (the month-sheet test near the 'Pagó' assertion)</read_first>
  <behavior>
    - activeFilterCount({ query: 'x', categoryId: 'none', period: { from: '2026-01-01', to: '2026-12-31' } }) is 2. A Filters object literal with a payer field no longer typechecks (U-2).
    - In Todos and in the month sheet, the open Filtros panel has no control labelled 'Pagó': queryByLabelText('Pagó') is null (U-2).
    - Choosing 'GROCERIES' in Categoría shows 'Filtros (1)', a '/^\d+ movimientos? · /' summary and fewer rows. 'Limpiar filtros' then resets Categoría to '', the button to 'Filtros' and the list to every row. This replaces the old payer variant of the test and keeps its count/summary/reset coverage.
    - The panel with Período has classes 'grid' and 'sm:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]'. Without Período (showPeriod false) it keeps 'sm:grid-cols-2' (U-3).
    - The 'Período' group (role group) contains exactly two label elements. For each of 'Desde' and 'Hasta': getByLabelText(name) is a type=date input, getByText(name) has class 'text-xs', and getByText(name).closest('label') contains that input and has class 'border'. The caption and its value share one bordered box (U-1).
    - The existing period tests keep passing unchanged: Desde/Hasta filter, the inverted range shows 'Nada coincide', and min/max are set from each other (D-05).
  </behavior>
  <action>
RED first. Update the tests so they fail at HEAD, then implement.

Tests:
- tests/domain/filter.test.ts: delete the `describe('filterRows: payer')` block. In the first activeFilterCount test, remove the payer field from the full Filters literal (the expectation becomes 2), delete the payer-only expectation, and retitle it 'counts category and period that differ from the defaults; the query is not counted'. The row() helper keeps its payerName value, because CategorizedRow still carries the payer.
- src/features/expenses/FilterBar.dom.test.tsx:
  - In the panel test, rename the title to '... lays out in one column then two'. Assert the new grid class. Replace the 'Pagó' presence check with queryByLabelText('Pagó') being null. Add the caption-in-box assertions from the behavior list.
  - In the options test, drop the 'Pagó' options line.
  - Replace the 'filters by payer, counts it on the button...' test with the category version described in the behavior list.
  - Delete the whole 'a payer filter that lost its option (WR-10)' describe, since the fallback it covered is removed.
  - In 'showPeriod={false}', drop the memberNames prop from the FilterBar render and assert 'Pagó' is absent. Keep its sm:grid-cols-2 assertion.
- src/features/expenses/MonthGrid.dom.test.tsx: in the month-sheet test, the `getByLabelText('Pagó')` presence line becomes `queryByLabelText('Pagó')` toBeNull.

Implementation (U-2):
- src/domain/filter.ts: remove payerName from the Filters type and from EMPTY_FILTERS, remove the payer clause in filterRows and the payer term in activeFilterCount. Period, isFiltering and summarize stay as they are.
- src/features/expenses/FilteredExpenses.tsx: remove the memberNames prop (type and destructuring). In the filters useMemo, remove the payer branch, so its dependencies become [chosenFilters, known]. Rewrite the comment above it to talk only about a chosen category that disappears (deleted on the Categorías screen). Stop passing memberNames to FilterBar.
- src/features/expenses/ExpenseList.tsx: remove the memberNames attribute from both FilteredExpenses usages.
- src/features/expenses/FilterBar.tsx: remove the memberNames prop (type and destructuring), the payerId useId and the whole Pagó Field with its select.
- src/i18n/es.ts: delete the filterPayer and allPayers keys only.
- Keep Ledger.memberNames in src/domain/normalize.ts and its test, for the Phase 3 'Pagado por' card (D-12).
- Do not leave comments that name the removed field or prop.

Date boxes (U-1), inside the existing Período fieldset (keep the fieldset `min-w-0 space-y-1 border-0 p-0` and the visible legend `block text-sm font-medium`):
- Replace the two Field wrappers with one bordered box per bound. The box is a `<label htmlFor={fromId}>` (or toId) that also wraps its input, with classes 'flex min-h-11 min-w-0 flex-col justify-center rounded border border-gray-500 bg-white px-3 py-0.5 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-black'. The border color matches SELECT_CLASS, and the focus ring follows the SegmentedControl pattern.
- Inside the box, first a caption `<span className="text-xs leading-4 text-gray-600">` with es.periodFrom (or es.periodTo), then the date input. Keep the input's id, type="date", value, max/min and onChange exactly as today. Replace its SELECT_CLASS with 'min-h-6 w-full min-w-0 border-0 bg-transparent p-0 text-base leading-6 outline-none [&::-webkit-date-and-time-value]:text-left'.
  - min-h-6 stops iOS Safari collapsing an empty date input.
  - The pseudo-element class left-aligns the value that iOS centers.
  - text-base (16px) avoids the iOS zoom.
  - The ring moves to the box, which is why the input drops its own outline.
- The box comes out at about 44px, matching the Categoría select.
- Native date inputs ignore the hint-text attribute, which is why the caption is a real element.
- The Field component and SELECT_CLASS stay, since Categoría still uses them.

Grid (U-3): the panel class becomes `grid gap-4 rounded border border-gray-300 bg-gray-50 p-4`, plus 'sm:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]' when showPeriod is true or 'sm:grid-cols-2' when false. The inner date grid stays 'grid grid-cols-2 gap-2', so the two boxes sit side by side on phones too.

Docs (U-2): in .planning/REQUIREMENTS.md, replace the EXP-02 line with exactly:
- [x] **EXP-02**: User can search by name and filter by category (including "Sin categoría")~~, payer~~ and period — Payer filter dropped 2026-12-31 by user decision (quick 261231-rlg); the payer still shows on every row

The traceability row stays 'Complete'. Do not edit 03-CONTEXT.md (checked: nothing there assumes a Gastos payer filter).
  </action>
  <verify>
    <automated>export PATH=$HOME/.nvm/versions/node/v26.15.1/bin:$PATH; npx vitest run tests/domain/filter.test.ts src/features/expenses/FilterBar.dom.test.tsx src/features/expenses/MonthGrid.dom.test.tsx src/features/expenses/ExpenseList.dom.test.tsx && npm run typecheck && npm run lint && npm run build && test "$(cat src/domain/filter.ts src/features/expenses/FilterBar.tsx src/features/expenses/FilteredExpenses.tsx | LC_ALL=C grep -vE '^[[:space:]]*(//|/\*|\*([[:space:]]|/|$))' | grep -c 'payerName')" -eq 0 && test "$(cat src/features/expenses/FilterBar.tsx src/features/expenses/FilteredExpenses.tsx src/features/expenses/ExpenseList.tsx | LC_ALL=C grep -vE '^[[:space:]]*(//|/\*|\*([[:space:]]|/|$))' | grep -c 'memberNames')" -eq 0 && ! grep -qE '^[[:space:]]+(filterPayer|allPayers):' src/i18n/es.ts && grep -qF 'sm:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]' src/features/expenses/FilterBar.tsx && grep -qE 'minmax\(0, ?2fr\)' dist/assets/*.css && grep -qF '~~, payer~~ and period — Payer filter dropped 2026-12-31 by user decision (quick 261231-rlg)' .planning/REQUIREMENTS.md</automated>
    Gate baselines:
    - payerName code lines in filter.ts + FilterBar.tsx + FilteredExpenses.tsx [HEAD=8 EXPECT==0]
    - memberNames code lines in FilterBar.tsx + FilteredExpenses.tsx + ExpenseList.tsx [HEAD=10 EXPECT==0]
    - filterPayer/allPayers keys in es.ts [HEAD=2 EXPECT==0]
    - 2fr/3fr grid class in FilterBar.tsx [HEAD=0 EXPECT>=1]
    - a 'minmax(0,2fr)' rule in the built CSS [HEAD=0 EXPECT>=1] (proves Tailwind emitted the arbitrary grid)
    - EXP-02 note matches in REQUIREMENTS.md [HEAD=0 EXPECT>=1]
    <human-check>On `npm run dev` at 343px and 375px, open Filtros in Todos:
1. Categoría is full width, then 'Período' with two boxes side by side. Each box shows a small gray 'Desde'/'Hasta' inside it above the date, and there is no Pagó.
2. Tapping a box opens the calendar.
3. At desktop width, Categoría and Período sit on one row with aligned boxes.
4. The month sheet's Filtros shows only Categoría.</human-check>
  </verify>
  <done>The payer filter is gone from the domain, the panel, the props, the strings and the tests, and rows still show the payer. Período shows two caption-in-box date fields that keep their accessible names and cross-limits. The panel is one column on phones and a 2fr/3fr row from sm. EXP-02 carries the 261231-rlg note. The listed tests, typecheck, lint and build pass.</done>
</task>

<task type="auto">
  <name>Task 2: Hover, pressed, focus-visible and pointer states on the plain buttons and the segmented control</name>
  <files>src/App.tsx, src/features/expenses/Header.tsx, src/features/expenses/FilterBar.tsx, src/ui/SegmentedControl.tsx, src/features/expenses/Header.dom.test.tsx, src/features/expenses/FilterBar.dom.test.tsx</files>
  <read_first>src/features/expenses/Header.tsx, src/ui/SegmentedControl.tsx, src/features/expenses/Header.dom.test.tsx (baseProps and renderHeader helpers), the Categorías button in src/App.tsx (the `actions` prop)</read_first>
  <action>
Tailwind classes only, inline on each element, matching how each file owns its class strings (U-4). The state set for a white bordered button is 'cursor-pointer motion-safe:transition-colors hover:bg-gray-100 active:bg-gray-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-black'. It mirrors the row pill (darker on hover, pointer, the same black outline). Tailwind v4 applies hover only on devices that can hover, so phones get the pressed state on tap.
- src/App.tsx: append the set to the Categorías button's className. Its label, onClick and position stay unchanged.
- src/features/expenses/FilterBar.tsx: append the set to the Filtros button's className.
- src/features/expenses/Header.tsx, Actualizar (it is disabled while fetching): use the enabled-scoped form, so a disabled button gets no hover, press or pointer: 'enabled:cursor-pointer motion-safe:transition-colors enabled:hover:bg-gray-100 enabled:active:bg-gray-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-black'. Keep 'disabled:opacity-50' and the rest of its classes.
- src/features/expenses/Header.tsx, Volver: keep its hover:text-gray-900 and focus-visible outline, and add 'cursor-pointer motion-safe:transition-colors hover:bg-gray-100 active:bg-gray-200'.
- src/ui/SegmentedControl.tsx: only the unselected branch of the label class (today 'text-gray-900') gains 'cursor-pointer motion-safe:transition-colors hover:bg-gray-200 active:bg-gray-300'. The track is bg-gray-100, so hover reads one step darker. The selected branch ('bg-black text-white') and the has-[:focus-visible] outline stay unchanged.
- No other button changes (see Out of scope in the objective).

Tests (class presence, as for the row pill):
- src/features/expenses/Header.dom.test.tsx: add a test. Actualizar has 'enabled:cursor-pointer', 'enabled:hover:bg-gray-100', 'enabled:active:bg-gray-200' and 'focus-visible:outline-2', and does not have the unscoped 'hover:bg-gray-100', so a disabled button never darkens. Volver has 'cursor-pointer', 'hover:bg-gray-100' and 'active:bg-gray-200'.
- src/features/expenses/FilterBar.dom.test.tsx: add a describe 'clickable looks (quick 261231-rlg)' using renderAll, which leaves Todos selected.
  - The Filtros button has 'cursor-pointer', 'hover:bg-gray-100', 'active:bg-gray-200' and 'focus-visible:outline-2'.
  - The parent label of the radio named 'Por mes' (unselected) has 'cursor-pointer' and 'hover:bg-gray-200'.
  - The parent label of the radio named 'Todos' (selected) has 'bg-black' and neither of those.
- The Categorías button in App.tsx is covered by the grep gate below, not a new App test.
  </action>
  <verify>
    <automated>export PATH=$HOME/.nvm/versions/node/v26.15.1/bin:$PATH; npx vitest run src/features/expenses/Header.dom.test.tsx src/features/expenses/FilterBar.dom.test.tsx src/features/expenses/CategorySheet.dom.test.tsx src/App.dom.test.tsx && npm run typecheck && npm run lint && grep -q 'hover:bg-gray-100' src/App.tsx && grep -q 'enabled:hover:bg-gray-100' src/features/expenses/Header.tsx && grep -q 'hover:bg-gray-100' src/features/expenses/FilterBar.tsx && grep -q 'hover:bg-gray-200' src/ui/SegmentedControl.tsx</automated>
    Gate baselines:
    - hover:bg-gray-100 in App.tsx [HEAD=0 EXPECT>=1]
    - enabled:hover:bg-gray-100 in Header.tsx [HEAD=0 EXPECT>=1]
    - hover:bg-gray-100 in FilterBar.tsx [HEAD=0 EXPECT>=1]
    - hover:bg-gray-200 in SegmentedControl.tsx [HEAD=0 EXPECT>=1]
    <human-check>On a desktop browser:
1. Hovering Categorías, Filtros, Actualizar or Volver shows a pointer and a light gray background. Pressing makes it darker, and Tab shows the black outline.
2. While Actualizar is disabled (during a refresh), hovering changes nothing.
3. In Por mes | Todos and in the category sheet's Solo este | Todos, hovering the inactive option darkens it, and the selected one does not change.</human-check>
  </verify>
  <done>Each listed control reads as clickable on hover, press and keyboard focus. A disabled Actualizar and the selected segment do not change on hover. The class tests and the listed suites, typecheck and lint pass.</done>
</task>

<task type="auto">
  <name>Task 3: Bottom sheet anchored to the bottom edge, with a sticky header and safe-area padding</name>
  <files>src/ui/Sheet.tsx, src/ui/Sheet.dom.test.tsx</files>
  <read_first>src/ui/Sheet.tsx, src/ui/Sheet.dom.test.tsx (renderSheet helper and the 'dialog padding' backdrop test), the 'scrolls inside the viewport' test in src/features/expenses/CategorySheet.dom.test.tsx (asserts max-h-[85dvh] and overflow-y-auto on the dialog)</read_first>
  <action>
U-5: CSS classes only, no JS and no effect hook. The open/exit keyframes, `animates()`, the closing state, handleCancel/handleClick/handleAnimationEnd, the ref callback and the backdrop classes (including the data-closing backdrop rule) stay exactly as they are.

VARIANT map in src/ui/Sheet.tsx:
- bottom: add 'top-auto'. This releases the top: 0 that the browser's modal-dialog style sets, so 'bottom-0' anchors the sheet to the bottom edge, and 'inset-x-0 mx-auto w-full max-w-2xl' keeps it full width on phones and centered from sm. Replace 'p-4' with 'px-4 pt-0 pb-[max(1rem,env(safe-area-inset-bottom))]'. Keep 'fixed bottom-0 m-0 mx-auto w-full max-w-2xl max-h-[85dvh] overflow-y-auto rounded-t-2xl bg-white' and both animation classes. The sheet-up/sheet-down keyframes now visibly slide from the bottom edge.
- full: replace 'p-4' with 'px-4 pt-0 pb-[max(1rem,env(safe-area-inset-bottom))]', since it is also flush with the bottom. Nothing else changes: it stays full-screen (h-dvh).
- dialog: replace 'p-4' with 'px-4 pt-0 pb-4'. Nothing else changes: it stays the centered m-auto modal.

Header row (shared by every variant): the `<div>` holding the h2 and the close button becomes 'sticky top-0 z-10 flex items-start justify-between gap-3 bg-white pt-4'. The dialog has no top padding now, so the header sits at the very top of the scroll area and sticks there however the browser insets sticky boxes. It covers the content scrolling under it, and Cerrar stays reachable while a long sheet scrolls. The body `mt-3` and the sticky footer (Guardar) stay as they are.

The sheet already has rounded top corners and clips its scrolled content to them through overflow-y-auto. Max height stays 85dvh (CategorySheet's test pins it).

Tests: in src/ui/Sheet.dom.test.tsx, add a describe 'Sheet placement (quick 261231-rlg)':
1. The default (bottom) sheet's dialog has 'fixed', 'top-auto', 'bottom-0', 'mx-auto', 'rounded-t-2xl', 'max-h-[85dvh]', 'overflow-y-auto' and 'pb-[max(1rem,env(safe-area-inset-bottom))]'.
2. The h2's parent element has 'sticky', 'top-0' and 'bg-white'.
3. A variant="dialog" Sheet keeps 'm-auto' and has no 'top-auto'.

The existing backdrop, dismissible and animation tests must keep passing unchanged. A click at (15, 15) still targets the dialog itself through its side padding, which stays inside the mocked box.
  </action>
  <verify>
    <automated>export PATH=$HOME/.nvm/versions/node/v26.15.1/bin:$PATH; npx vitest run src/ui/Sheet.dom.test.tsx src/features/expenses/CategorySheet.dom.test.tsx src/features/expenses/MonthGrid.dom.test.tsx src/features/expenses/ReviewSheet.dom.test.tsx src/features/expenses/PushPreview.dom.test.tsx && npm run typecheck && npm run lint && npm run build && grep -q 'top-auto' src/ui/Sheet.tsx && grep -qF 'safe-area-inset-bottom' dist/assets/*.css && grep -qF '[data-closing]::backdrop' dist/assets/*.css && D=$(git diff 0971075 -- src ':!*.test.*') && test "$(printf '%s\n' "$D" | LC_ALL=C grep -cE '^\+.*\b(useEffect|useLayoutEffect)\(')" -eq 0 && git diff --quiet 0971075 -- package.json package-lock.json</automated>
    Gate baselines:
    - top-auto in Sheet.tsx [HEAD=0 EXPECT>=1]
    - safe-area-inset-bottom in the built CSS [HEAD=0 EXPECT>=1] (proves the arbitrary padding compiled)
    - '[data-closing]::backdrop' in the built CSS [HEAD=1 EXPECT>=1 GUARD MUTATION: dropping the motion-safe:data-closing:backdrop animate class from the Sheet dialog className removes the rule and the gate fails] (the qjx backdrop exit rule must survive the class edits)
    - added effect-hook lines in non-test src since 0971075 [HEAD=0 EXPECT==0 GUARD MUTATION: adding any effect-hook call line to src/ui/Sheet.tsx makes the count 1 and the gate fail] (a regression guard for the CLAUDE.md React rule, not the deliverable proof)
    - package.json/package-lock.json unchanged since 0971075 (regression guard; the pinned-range diff in the command exits 1 on any change)
    <human-check>On `npm run dev` at 343px and 375px:
1. Tap a row's category pill. The category sheet rises from the bottom edge and stays flush with it, with rounded top corners and the dimmed page above. It is no longer pinned to the top.
2. With many categories (or a short window), the sheet stops at about 85% of the height and scrolls inside, while the title with Cerrar and the Guardar footer stay visible.
3. Cerrar, Escape and a backdrop tap each slide it down. With the OS 'reduce motion' setting on, it opens and closes instantly.
4. On a desktop width, the sheet stays at the bottom, centered, at most 672px wide.
5. The month sheet is still full-screen, and the push-preview and Categorías confirmation dialogs are still centered.</human-check>
  </verify>
  <done>The bottom sheet is anchored to the bottom edge on every width, with safe-area bottom padding, a sticky header and an unchanged sticky footer. The full and dialog variants keep their placement. Animations, reduced motion, dismissal and the backdrop rule work as before. No effect hook or package was added, and the listed suites, typecheck, lint and build pass.</done>
</task>

</tasks>

<threat_model>
## Trust Boundaries

| Boundary | Description |
|----------|-------------|
| user input -> filterRows | The Desde/Hasta values and the category id come from native inputs (and, once Phase 3 ships, from drill-down) |
| proxy snapshot -> browser render | Payer names and category labels (custom text from Tricount) render in rows, select options and sheets |

## STRIDE Threat Register

| Threat ID | Category | Component | Severity | Disposition | Mitigation Plan |
|-----------|----------|-----------|----------|-------------|-----------------|
| T-rlg-01 | Tampering | filterRows after the payer clause is removed (src/domain/filter.ts) | low | mitigate | The remaining clauses do not change: the query is compared as normalized text, the category id by equality, and the period bounds as text and never parsed (T-qjx-01). tests/domain/filter.test.ts keeps the period and category cases, and typecheck rejects any leftover payer field |
| T-rlg-02 | Information disclosure | Payer names on rows | low | accept | Removing the select drops one text sink. Rows keep rendering the payer as a React text node, and nothing new is persisted or sent (Phase 2 D-07, Phase 3 D-06) |
| T-rlg-03 | Tampering | Class strings in FilterBar, Header, App, SegmentedControl, Sheet | low | mitigate | Only static literal class strings change, and no class name is built from data. Category labels and the caption strings stay React text nodes |
| T-rlg-04 | Denial of service | Sheet placement and sticky header (src/ui/Sheet.tsx) | low | mitigate | A sheet must stay dismissible. The bottom sheet leaves the backdrop above it tappable, Escape and Cerrar still close it, and the sticky header keeps Cerrar visible on a long sheet. The existing Sheet.dom.test.tsx backdrop, dismissible and second-close tests must pass unchanged |
| T-rlg-SC | Tampering | npm installs | low | accept | No dependency is added or upgraded. `git diff --quiet 0971075 -- package.json package-lock.json` must exit 0 at the end of the plan |
</threat_model>

<verification>
- `export PATH=$HOME/.nvm/versions/node/v26.15.1/bin:$PATH; npm test` passes: the baseline suite, minus the deleted payer cases, plus the new caption, grid, clickable-looks and placement cases.
- `npm run typecheck`, `npm run lint` and `npm run build` are clean.
- `git diff 0971075 -- src ':!*.test.*'` adds no effect-hook call. `git diff --quiet 0971075 -- package.json package-lock.json` exits 0.
- Traceability: Task 1 covers U-1, U-2 and U-3 (EXP-02 note; D-05 period model unchanged; D-04 drill-down unaffected). Task 2 covers U-4. Task 3 covers U-5.
- The human checks of the three tasks are recorded for end-of-phase verification (workflow.human_verify_mode = end-of-phase).
</verification>

<success_criteria>
- The Filtros panel has Categoría and a Período pair of caption-in-box date fields, and no Pagó. It fits at 343–375px and lines up on desktop.
- Payer names still show on every row. EXP-02 records the drop.
- Categorías, Filtros, Actualizar (when enabled), Volver and the inactive segment read as clickable on hover, press and focus.
- The category sheet sits at the bottom edge on phones and desktop, scrolls inside at 85dvh with its header and footer visible, and keeps its animation and dismissal behavior.
- All automated gates pass.
</success_criteria>

<output>
Create `.planning/quick/261231-rlg-gastos-filter-polish-date-helper-text-in/261231-rlg-SUMMARY.md` when done
</output>
