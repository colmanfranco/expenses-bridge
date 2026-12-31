---
quick_id: 261231-qjx
phase: quick
plan: 261231-qjx
subsystem: ui
tags: [gastos, filters, sheet, animation, tailwind]
requires: []
provides:
  - "Period = { from, to } shared period model (inclusive YYYY-MM-DD days)"
  - "Animated Sheet (open and exit) with reduced-motion fallback"
affects: [03-spending-insights]
tech-stack:
  added: []
  patterns:
    - "Exit animation through a closing state plus onAnimationEnd, no effect hook"
key-files:
  created: []
  modified:
    - src/domain/filter.ts
    - src/domain/list.ts
    - src/features/expenses/FilterBar.tsx
    - src/features/expenses/FilteredExpenses.tsx
    - src/features/expenses/ExpenseList.tsx
    - src/features/expenses/CategorySheet.tsx
    - src/features/expenses/CategoryPill.tsx
    - src/ui/Sheet.tsx
    - src/ui/icons.tsx
    - src/index.css
    - src/test-setup.ts
    - src/i18n/es.ts
    - .planning/REQUIREMENTS.md
    - .planning/ROADMAP.md
    - .planning/phases/03-spending-insights/03-CONTEXT.md
decisions:
  - "Desde later than Hasta matches nothing (shows Nada coincide); the inputs also get min/max from each other"
  - "Exit animation uses keyframes plus a closing state, not an allow-discrete transition"
  - "Category-sheet tags are 36px tall (below the 44px target of 02-UI-SPEC) by user request"
metrics:
  duration: "about 10 minutes"
  completed: 2026-12-31
status: complete
commits: 3
plan_head_before: fb47fb744f275dffa5e4bac2953449b1a7638618
plan_head_after: ea19d358525f8c5bf80ed1c3e60f56ef7de8f8d7
actuals:
  tokens: 51000
  basis: touched
  tasks: 3
  commits: 3
---

# Quick 261231-qjx: Gastos screen UI cleanup Summary

Gastos now has a Desde/Hasta date-range Período, no sort control (always newest first), a search row with a magnifier icon and the Filtros button, animated sheets, compact tag pills in the category sheet and a clickable-looking row pill; the decisions are recorded in the planning docs.

## Accomplishments

- **Date-range Período (U-4, D-05):** `Period` is now `{ from, to }`, inclusive `YYYY-MM-DD` days compared as text with each row's date. `filterRows(rows, filters)` no longer takes `today`. A Desde after Hasta shows the "Nada coincide" empty state; the inputs constrain each other with min/max. The period counts as one filter on the Filtros button; the month sheet shows no Período.
- **No sort control (U-2):** `sortExpenses(rows)` is newest first, then id. Todos groups under month headers; the month sheet is one flat newest-first list. The amount sort, `periodMonths`, the preset strings and the month-fallback in `FilteredExpenses` are gone.
- **Search row (U-3):** magnifier icon (`SearchIcon`) inside the box, clear button on the right, Filtros on the same row (`shrink-0`).
- **Sheet transition (U-5):** every Sheet slides up (bottom, full) or fades in (dialog) with a backdrop fade; Cerrar, a backdrop tap or Escape plays the exit before `onClose`. Reduced motion and jsdom close instantly; a second request while closing closes at once. No effect hook.
- **Tags in the category sheet (U-1):** compact rounded-full tags in one `flex flex-wrap gap-2` group, dashed "Nueva categoría" tag last; selection, Solo este | Todos, Guardar and accessible names unchanged.
- **Row pill states (U-6):** pointer cursor, `group-hover:brightness-90`, `group-active:scale-95`, focus outline kept; pills without `onPress` unchanged.
- **Docs (Task 3):** EXP-03 strikes the amount sort, INS-04 and ROADMAP Phase 3 criterion 2 describe a start and end date, 03-CONTEXT.md D-05, the discretion bullet, the code_context bullets and the two new deferred ideas are updated.
- The Categorías header button is untouched (U-7): `git diff fb47fb7 -- src/features/expenses/Header.tsx` is empty.

## Task Commits

| Task | Commit | Description |
| ---- | ------ | ----------- |
| 1 | 9186c7c | Date-range Período, no sort control, search row with icon |
| 2 | 8e65253 | Animated sheets, tag-style category pills, clickable row pill |
| 3 | ea19d35 | Planning docs: amount-sort drop, shared date-range model |

## Deviations from Plan

The plan was executed as written. Notes:

- The category-sheet tags are 36px tall (`min-h-9`), below the 44px target of 02-UI-SPEC, because the user asked for smaller, tag-like pills. `gap-2` keeps neighbouring targets apart (WCAG 2.5.8 AA asks for 24px). This was announced in the plan.
- The `FilterBar` period fieldset reuses `SELECT_CLASS` for the date inputs, as specified.
- Test counts: 990 baseline, now 1002 (47 test files).

## Effect hooks

No `useEffect` or `useLayoutEffect` was added (`git diff fb47fb7 -- src ':!*.test.*'` adds none). The Sheet exit uses a `closing` state set in the close handlers and an `onAnimationEnd` handler.

## Known Stubs

None.

## Threat Flags

None. T-qjx-01 (period bounds compared as text, never parsed) and T-qjx-02 (second close request always closes) are covered by tests in `tests/domain/filter.test.ts` and `src/ui/Sheet.dom.test.tsx`. `package.json` and `package-lock.json` are unchanged.

## Verification

- `npm test`: 47 files, 1002 tests pass. `npm run typecheck`, `npm run lint` and `npm run build` are clean.
- The built CSS contains a `[data-closing]::backdrop` rule (the Tailwind variant order is right).
- Human check still open (end-of-phase verification), on `npm run dev` at 343px and 375px: months sheet slides up and down with Cerrar, Escape and backdrop tap; category sheet shows small wrapping tags and a one-line truncated long label; row pill hover, press and Tab outline on desktop; sheets open and close instantly with OS reduce motion; Categorías button looks and works as before.

## Self-Check: PASSED

- Commits 9186c7c, 8e65253 and ea19d35 exist on `main`; `git rev-list --count fb47fb7..HEAD` is 3.
- The edited source and planning files exist.
