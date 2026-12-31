---
phase: 03-spending-insights
plan: 11
subsystem: ui
tags: [react, resumen, review-flow, suggestion-note, vitest, planning-docs]

requires:
  - phase: 03-spending-insights
    provides: "03-05/03-06: ExpenseList review flow and useCategorized; 03-10: the finished Resumen page"
provides:
  - "ReviewHost: the review sheet with its confirm flow (single optimistic write or paced bulk), shared by Gastos and Resumen"
  - "suggestionMinor(counted): the cents of counted spending that is still an unconfirmed suggestion"
  - "Resumen suggestion note between the stats row and the first card that opens the same review flow"
  - "EXP-05 recorded as deferred (D-01) in REQUIREMENTS.md and ROADMAP.md"
affects: [phase-03-verification, phase-04-edit-expenses]

actuals:
  tokens: 30000
  tasks: 2
  commits: 2
plan_head_before: 547e9034296e242f0cc595fc0215fcb9937a0967
plan_head_after: 17ef898e3f6cb8e83cb8e5925a274cdb60305bc6
commits: 2

tech-stack:
  added: []
  patterns:
    - "One host component owns a flow used from two screens: the callers keep only an open flag and mount it while open, so the sheet's ticks and drafts start fresh without an effect"
    - "Resumen reads the same categorized rows as Gastos, so a write through the proxy updates the note with no spinner of its own"

key-files:
  created:
    - src/features/expenses/ReviewHost.tsx
    - src/features/insights/SuggestionNote.dom.test.tsx
  modified:
    - src/features/expenses/ExpenseList.tsx
    - src/features/insights/InsightsPage.tsx
    - src/domain/insights.ts
    - src/i18n/es.ts
    - .planning/REQUIREMENTS.md
    - .planning/ROADMAP.md

key-decisions:
  - "The confirm flow moved from ExpenseList to ReviewHost unchanged in behaviour; the unchanged ReviewSheet and ExpenseList DOM tests prove the extraction (T-03-17)"
  - "EXP-05 stays unchecked and is NOT marked complete: it is Deferred by user decision (D-01), so requirements-completed is empty and the requirements mark-complete step was skipped"
  - "The note's text is a flex-1 span so a long amount wraps inside the button instead of pushing the chevron out"

requirements-completed: []
requirements-deferred: [EXP-05]

coverage:
  - id: D1
    description: "Resumen shows «Incluye {importe} en sugerencias sin confirmar · Revisar» between the stats row and the first card when the applied filters include suggested spending, and hides it when that amount is 0"
    requirement: EXP-05
    verification:
      - kind: unit
        ref: "src/features/insights/SuggestionNote.dom.test.tsx (shows the suggested amount, opens the shared review and updates after a confirm; shows no note once every suggestion is confirmed; shows no note when nothing is a suggestion)"
        status: pass
    human_judgment: false
  - id: D2
    description: "Tapping the note opens the existing review sheet; confirming writes the categories through the in-memory Tricount proxy and Resumen re-renders from the updated snapshot"
    verification:
      - kind: integration
        ref: "src/features/insights/SuggestionNote.dom.test.tsx (api.puts holds the write for m-3 only; the note drops from 35,00 € to 25,00 €)"
        status: pass
    human_judgment: false
  - id: D3
    description: "Gastos' suggestion strip and Resumen's note open one shared ReviewHost, so the confirm logic exists once and the Gastos review tests still pass"
    verification:
      - kind: unit
        ref: "src/features/expenses/ReviewSheet.dom.test.tsx and src/features/expenses/ExpenseList.dom.test.tsx unchanged, 38 tests across the three files pass"
        status: pass
    human_judgment: false
  - id: D4
    description: "EXP-05 is Deferred in REQUIREMENTS.md and ROADMAP.md no longer lists it for Phase 3, no longer promises per-expense exclusion and answers the device-only exclusions note"
    verification:
      - kind: other
        ref: "task 2 acceptance greps (EXP-05 Deferred row and checklist line, Requirements line, criterion 4, note) all at their expected counts"
        status: pass
    human_judgment: false
  - id: D5
    description: "The whole phase passes the gate: every test, typecheck, lint, production build and bundle secret scan; no legacy black/white/fixed-red or off-scale type class outside tests; no effect hook added in src; no code-splitting; no CORS header; tags schema untouched"
    requirement: INS-10
    verification:
      - kind: other
        ref: "npx vitest run (59 files, 1196 tests) && npm run typecheck && npm run lint && npm run check:bundle (clean, 3 files, 9 needles)"
        status: pass
    human_judgment: false
  - id: D6
    description: "Phone layout, tap accuracy and sheet behaviour on iPhone Safari at 375px; no horizontal overflow and stat tile wrapping at 360 and 375px; dark mode legibility and control states; screen-reader announcements and focus rings"
    verification: []
    human_judgment: true
    rationale: "jsdom has no layout, touch, native dialog or colour-scheme behaviour and no assistive technology; the phase's own backstops (UI-SPEC: monthly chart on a phone, Dialog focus and dismissal, stat tile values, dark mode) need the deployed app. The list is under Human Checks."

duration: 2min
completed: 2026-12-31
status: complete
---

# Phase 3 Plan 11: Suggestion Note, EXP-05 Deferral and Phase Gate Summary

**Resumen now flags unconfirmed suggested spending with a note that opens the same review flow as Gastos (extracted into a shared ReviewHost), EXP-05 is recorded as deferred, and the whole phase passes the gate (1196 tests, typecheck, lint, bundle scan).**

## Performance

- **Duration:** 2 min
- **Started:** 2026-12-31T21:52:07Z
- **Completed:** 2026-12-31T21:54:30Z
- **Tasks:** 2
- **Files modified:** 8 (2 created, 6 modified)

## Accomplishments

- `ReviewHost` holds the review's confirm flow (one optimistic write, or a paced bulk whose retry plans again from fresh data); `ExpenseList` and `InsightsPage` both mount it while their open flag is set.
- `suggestionMinor(counted)` sums the cents of counted rows whose source is a suggestion; `InsightsPage` shows the note between the stats row and the first card only when that sum is above 0, as a 44px button labelled with the existing review label.
- `SuggestionNote.dom.test.tsx` drives the real App over the in-memory Tricount: the note shows 35,00 €, the review opens, a partial confirm writes only the ticked name, and the note drops to 25,00 €; a second case confirms everything and the note disappears; a third shows no note without suggestions.
- EXP-05 is struck through and marked Deferred in REQUIREMENTS.md (checklist and traceability); ROADMAP.md's overview, phase list line, requirements line, note and success criterion 4 no longer promise per-expense exclusion.
- Phase gate green; every effect-hook, legacy-class, code-splitting, CORS and tags-schema guard passes.

## Task Commits

1. **Task 1: Tracer: the Resumen suggestion note opens the shared review flow** - `c8471ed` (feat)
2. **Task 2: EXP-05 deferral in REQUIREMENTS and ROADMAP; end-of-phase gate** - `17ef898` (docs)

**Plan metadata:** committed separately with STATE.md, ROADMAP.md and this SUMMARY (docs: complete plan).

The tracer gate: `<verify>` is automated-only, so it was re-run end to end after the commit (3 test files, 38 tests, typecheck, lint) and passed before Task 2 started.

## Files Created/Modified

- `src/features/expenses/ReviewHost.tsx` - the review sheet with its confirm flow, shared by Gastos and Resumen
- `src/features/expenses/ExpenseList.tsx` - mounts `ReviewHost` for the strip; its inline confirm and now-unused imports are gone
- `src/domain/insights.ts` - `suggestionMinor`
- `src/features/insights/InsightsPage.tsx` - the suggestion note and its `ReviewHost`
- `src/i18n/es.ts` - `suggestionNote(amount)`
- `src/features/insights/SuggestionNote.dom.test.tsx` - note, review, confirm, write and note update
- `.planning/REQUIREMENTS.md`, `.planning/ROADMAP.md` - EXP-05 deferral

## Decisions Made

- The confirm flow moved unchanged; the unchanged Gastos review tests are the proof (T-03-17).
- EXP-05 was not marked complete even though the plan's frontmatter lists it: the plan's purpose is to defer it (see Deviations).
- `suggestionMinor` is exercised through the DOM test rather than a separate domain test, since its only contract is the note's amount.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] The requirements bookkeeping would have marked a deferred requirement complete**
- **Found during:** state updates (after Task 2)
- **Issue:** The plan frontmatter declares `requirements: [EXP-05]`; the standard close-out marks declared IDs complete, which contradicts Task 2 deferring EXP-05 (D-01) and would flip the traceability row back to Complete.
- **Fix:** `requirements mark-complete` was not run for EXP-05; `requirements-completed` is empty and `requirements-deferred: [EXP-05]` records it. INS-01..INS-10 were already complete (INS-09 finished in 03-10).
- **Files modified:** none beyond the SUMMARY
- **Verification:** the `| EXP-05 | Phase 3 | Deferred (D-01) |` row is intact.

---

**Total deviations:** 1 auto-fixed (1 bookkeeping bug avoided). **Impact:** none on code; the requirements ledger stays truthful.

## Gate Results

| Check | Result |
|-------|--------|
| `npx vitest run` | 59 files, 1196 tests pass |
| `npm run typecheck` | clean |
| `npm run lint` (Biome) | 151 files, no findings (Biome reordered imports in two touched files before the Task 1 commit) |
| `npm run check:bundle` | build ok (single 861 kB chunk, the expected up-front bundle per D-19, the chunk-size warning is the known consequence); scan clean: 3 files, 9 needles |
| Legacy classes (`bg-white`, `font-medium`, ...) outside tests | 0 |
| `text-xs` outside tests | 0 |
| Effect hooks added in `src` since 6be34ad | none; `useEffect`/`useLayoutEffect` appear nowhere in non-test `src` |
| `lazy(` / `import(` in `src` | none (no code-splitting) |
| CORS header in `api`/`server` | none |
| `src/domain/tags.ts` vs 6be34ad | unchanged |
| `excluir de los gráficos` in `src` | absent |

No gate failure needed a fix.

## Effect Hooks (CLAUDE.md React rule)

None added in this plan and none remain in non-test `src`. The note's open state is a plain `useState`, the amount a `useMemo`, and `ReviewHost` is mounted only while open so the sheet's state resets without an effect.

## Human Checks (collected for end-of-phase verification)

Deploying is the user's push to main (Vercel builds from git); the executor did not push. The phase has to be deployed before these can be done.

1. **iPhone Safari, 375px, real tricount (INS-01, INS-09; 03-10 coverage D, 03-11 task 2):** on Resumen tap several month columns including near misses on the narrow columns; use the sheet arrows; open the month sheet and the review sheet; try Escape (desktop keyboard), a backdrop tap and the close button. Expected: ticks never overlap and the Y axis fits '10.000 €'; a tap opens the nearest month and the arrows fix a near miss in one tap; both sheets keep focus inside, close on Escape and backdrop tap, return focus to what opened them and sit at the bottom of the screen. Also from 03-10: the hover tooltip, cursor band and placement with a real pointer; the legend wrapping; about 28 months of columns.
2. **Overflow at 360px and 375px (03-02, 03-09):** scroll Gastos and Resumen end to end with the real tricount; look at the Total tile (24px) and the two-column stat tiles. Expected: nothing outside a chart scrolls horizontally; long amounts wrap inside the tiles; truncation of long custom category labels and name rows reads well, hover and pressed fills visible.
3. **Dark mode and control states (03-01, 03-03, 03-04, 03-05, 03-06, 03-07, 03-08):** switch the OS between light and dark with the app open and visit Gastos (Por mes and Todos), Resumen, every sheet (tagging, review, month, progress, push preview) and Categorías; hover and press controls on desktop. Expected: the scheme follows live with no reload; text and chart marks are legible; the hatch pattern, the payer chart, the 0.45 fade of running and cut months, pills, dashed suggestion outlines and the ring-offset on the current chip are visible; native date pickers and selects follow the scheme; no white surface remains in dark; hover and pressed fills are visible on every control.
4. **Screen reader (03-04, 03-06, 03-07):** the live announcement of Cambios sin aplicar, the summary receiving focus after a drill-down, and the labels of the shares and bars. Needs VoiceOver or similar.
5. **New in this plan:** with unconfirmed suggestions present, the Resumen note reads naturally, wraps without pushing the chevron at 360px, and its hover, pressed and focus states are visible in light and dark; confirming from the note feels the same as from Gastos.

## Issues Encountered

None. Task 1's tests passed on the first run; the only pre-commit change was Biome reordering imports.

## Known Stubs

None.

## Threat Flags

None. The only write path is the existing category-only proxy route via the unchanged `useCategoryWrites`; the bundle scan over the up-front bundle was clean (T-03-17, T-03-18).

## User Setup Required

None - no external service configuration required.

## Next Phase Readiness

- Phase 3 has all eleven plans executed; ready for phase verification and the human checks above once the user pushes main.
- Open: EXP-05 (per-expense exclusion) stays deferred; revisit after the insights have been used.

## Self-Check: PASSED

- FOUND: src/features/expenses/ReviewHost.tsx
- FOUND: src/features/insights/SuggestionNote.dom.test.tsx
- FOUND commits: c8471ed, 17ef898 (ancestors of HEAD)
- Coverage block validated with `uat.classify-coverage`

---
*Phase: 03-spending-insights*
*Completed: 2026-12-31*
