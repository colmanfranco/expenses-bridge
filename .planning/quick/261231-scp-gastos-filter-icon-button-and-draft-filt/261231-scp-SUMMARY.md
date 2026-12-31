---
quick_id: 261231-scp
phase: quick
plan: 261231-scp
subsystem: expenses-filters
tags: [gastos, filters, react, a11y]
status: complete
requirements: [EXP-02]
key-files:
  modified:
    - src/features/expenses/FilterBar.tsx
    - src/features/expenses/FilterBar.dom.test.tsx
    - src/features/expenses/ExpenseList.dom.test.tsx
    - src/i18n/es.ts
    - src/ui/icons.tsx
decisions:
  - "Draft model: draft { base, value } | null in FilterBar, shown derived in render; no effect"
commits: 2
plan_head_before: 8fec2d2
plan_head_after: b213f366f249f6403642a34c69dc460626a2e043
actuals:
  tasks: 2
  commits: 2
completed: 2026-12-31
---

# Quick 261231-scp: Gastos filter icon button and draft filters

The Gastos filter panel is now a draft that Aplicar applies, and the "Filtros (N)" text button is a 44px funnel icon button with a count badge.

## Accomplishments

- Task 1 (32c3db2): Categoría, Desde and Hasta are a local draft. Nothing changes in the list until Aplicar. Aplicar applies the draft with the live search text, closes the panel and returns focus to the toggle. Closing with the toggle discards the draft; opening seeds it from the applied filters.
- Task 2 (b213f36): `FilterIcon` (funnel outline) in `src/ui/icons.tsx`. The toggle is icon-only with `aria-label={es.filtersButton(count)}` and a decorative `aria-hidden` badge when N>0. Hover, pressed and focus-visible classes, `aria-expanded` and `aria-controls` are kept.
- Tests: new describes for draft/Aplicar and the icon button, four existing tests migrated to press Aplicar. `npm test` 1016 passed, typecheck, lint and build clean.

## Choices (discretion)

- Draft model: `draft: { base: PanelValues; value: PanelValues } | null` (null = closed). `shown = draft && samePanel(draft.base, applied) ? draft.value : applied`. When applied panel values change under an open panel (summary or empty-state Limpiar, deleted category), the draft restarts from them, so Aplicar cannot bring old values back. The query is not compared, so typing keeps pending edits. `edit()` re-bases on every edit.
- Limitation: a pending panel edit made while the applied panel values were already empty survives a Limpiar that only clears the search text. Nothing was applied, so no old value returns.
- Focus: Aplicar focuses the toggle via a ref in the click handler.
- Accessible name: `es.filtersButton` unchanged, now used as `aria-label`; the badge is aria-hidden.
- Aplicar layout: last grid child, `w-full` on phones, `sm:col-span-full sm:w-auto sm:justify-self-end`. Same button in the month sheet panel (showPeriod false). Plain div and `type="button"`, not a form.
- Icon: funnel outline `polygon`.
- No effect hooks added (zero `useEffect`/`useLayoutEffect` in the diff), no packages, no shared component; FilteredExpenses.tsx and src/domain/filter.ts untouched.

## Deviations from Plan

None - plan executed as written. Both tasks' source edits were applied in order; Task 2's tests were added alongside its source in its own commit.

## Known Stubs

None.

## Self-Check: PASSED

Files and commits 32c3db2 and b213f36 verified on main; full suite, typecheck, lint and build pass.
