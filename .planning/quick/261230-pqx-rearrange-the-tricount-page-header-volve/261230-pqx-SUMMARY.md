---
phase: quick
plan: 261230-pqx
subsystem: ui
tags: [header, tailwind, react, i18n]
requires: []
provides:
  - "Tricount page header: Volver button on top, title row with update time left of Actualizar, total under title, no count line"
affects: [src/features/expenses/Header.tsx]
tech-stack:
  added: []
  patterns: ["inline lucide-style icons in src/ui/icons.tsx", "flex-wrap with basis-40 so the right group wraps instead of squeezing the title"]
key-files:
  created: []
  modified:
    - src/ui/icons.tsx
    - src/i18n/es.ts
    - src/features/expenses/Header.tsx
    - src/App.tsx
    - src/features/expenses/Header.dom.test.tsx
    - src/App.dom.test.tsx
decisions:
  - "ArrowLeftIcon added to the existing inline icon module (lucide path data); no lucide-react or shadcn dependency"
  - "Right group wraps under the title (still one line, right-aligned) when the title column would drop below 10rem"
metrics:
  tasks: 2
  completed: 2026-12-30
status: complete
requirements: [DATA-08, DATA-09]
commits: 2
plan_head_before: 05a9ddba53430b987f720315f3e0cf5d99472605
plan_head_after: 4f7778209fa6c4e509f0548dd56fbdd93ceb7cf2
actuals:
  tasks: 2
  commits: 2
---

# Phase quick Plan 261230-pqx: Rearrange the tricount page header Summary

Header now reads: ghost "Volver" button (arrow-left icon) at the top, then a row with the title and "Total gastado" on the left and ["Actualizado a las HH:MM" + Actualizar] on the right; the "N movimientos" line is gone.

## Accomplishments

- ArrowLeftIcon added to `src/ui/icons.tsx`; `es.back = 'Volver'` added; unused `es.entries` removed (`es.change` kept for the no-data error screen).
- Header: Volver button (same `onChange` / D-03 handler as the old Cambiar link), title row with `min-w-0 grow basis-40` left column and `ml-auto flex shrink-0 items-center gap-2` right group (time span, `whitespace-nowrap text-xs`, immediately left of the Actualizar button). Income-excluded count (DATA-09) kept under the total. Cooldown logic untouched.
- `entryCount` prop removed from Header and App.
- Header and App DOM tests updated; new tests for Volver position/icon/click, update time left of Actualizar, total directly under the title, no "movimiento" text.

## Task Commits

1. Task 1 (tracer): `d43006c` feat(quick-261230-pqx)
2. Task 2: `4f77782` test(quick-261230-pqx)

## Deviations from Plan

None to the code plan. Plan-declared deviations were followed as written: inline icon instead of lucide-react/shadcn, and on narrow phones the [time + Actualizar] group wraps (still on one line) under the title instead of sitting beside it.

Biome reformatted one long line in the new Header test (formatting only).

## Verification

`npm test` (547 passed), `npm run typecheck`, `npm run lint`, `npm run build` all pass. Zero added `useEffect`/`useLayoutEffect` lines in non-test src since 05a9ddb; no effects introduced.

## Pending human check (not run by the executor)

`npm run dev` at desktop, 375px and 343px: confirm Volver top-left, time and Actualizar on one line, right group under the title on phones, no mid-word title break, Volver returns to the paste screen, double press of Actualizar shows the cooldown hint.

## Known Stubs

None.

## Self-Check: PASSED

- Commits d43006c and 4f77782 exist on the current branch.
- Modified files present; all grep gates from the plan held.
