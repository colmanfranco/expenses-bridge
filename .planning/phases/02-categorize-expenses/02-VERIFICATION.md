---
phase: 02-categorize-expenses
verified: 2026-12-31T15:30:00Z
status: passed
score: 5/5 must-haves verified
covered_files:
  - ".planning/phases/02-categorize-expenses/02-01-PLAN.md"
  - ".planning/phases/02-categorize-expenses/02-01-SUMMARY.md"
  - ".planning/phases/02-categorize-expenses/02-02-PLAN.md"
  - ".planning/phases/02-categorize-expenses/02-02-SUMMARY.md"
  - ".planning/phases/02-categorize-expenses/02-03-PLAN.md"
  - ".planning/phases/02-categorize-expenses/02-03-SUMMARY.md"
  - ".planning/phases/02-categorize-expenses/02-04-PLAN.md"
  - ".planning/phases/02-categorize-expenses/02-04-SUMMARY.md"
  - ".planning/phases/02-categorize-expenses/02-05-PLAN.md"
  - ".planning/phases/02-categorize-expenses/02-05-SUMMARY.md"
  - ".planning/phases/02-categorize-expenses/02-06-PLAN.md"
  - ".planning/phases/02-categorize-expenses/02-06-SUMMARY.md"
  - ".planning/phases/02-categorize-expenses/02-07-PLAN.md"
  - ".planning/phases/02-categorize-expenses/02-07-SUMMARY.md"
  - ".planning/phases/02-categorize-expenses/02-08-PLAN.md"
  - ".planning/phases/02-categorize-expenses/02-08-SUMMARY.md"
  - ".planning/phases/02-categorize-expenses/02-09-PLAN.md"
  - ".planning/phases/02-categorize-expenses/02-09-SUMMARY.md"
  - ".planning/phases/02-categorize-expenses/02-10-PLAN.md"
  - ".planning/phases/02-categorize-expenses/02-10-SUMMARY.md"
  - ".planning/phases/02-categorize-expenses/02-11-PLAN.md"
  - ".planning/phases/02-categorize-expenses/02-11-SUMMARY.md"
  - ".planning/phases/02-categorize-expenses/02-12-PLAN.md"
  - ".planning/phases/02-categorize-expenses/02-12-SUMMARY.md"
  - ".planning/phases/02-categorize-expenses/02-13-PLAN.md"
  - ".planning/phases/02-categorize-expenses/02-13-SUMMARY.md"
  - ".planning/phases/02-categorize-expenses/02-14-PLAN.md"
  - ".planning/phases/02-categorize-expenses/02-14-SUMMARY.md"
  - "server/project.ts"
  - "shared/snapshot.ts"
  - "src/App.tsx"
  - "src/domain/categories.ts"
  - "src/domain/categorize.ts"
  - "src/domain/filter.ts"
  - "src/domain/format.ts"
  - "src/domain/list.ts"
  - "src/domain/names.ts"
  - "src/domain/suggest.ts"
  - "src/domain/tags.ts"
  - "src/domain/tricountCategory.ts"
  - "src/features/categories/CategoriesScreen.tsx"
  - "src/features/categories/CategoryForm.tsx"
  - "src/features/expenses/CategoryPill.tsx"
  - "src/features/expenses/CategorySheet.tsx"
  - "src/features/expenses/ExpenseList.tsx"
  - "src/features/expenses/ExpenseRow.tsx"
  - "src/features/expenses/FilterBar.tsx"
  - "src/features/expenses/FilteredExpenses.tsx"
  - "src/features/expenses/Header.tsx"
  - "src/features/expenses/ReviewSheet.tsx"
  - "src/features/expenses/SuggestionStrip.tsx"
  - "src/i18n/es.ts"
  - "src/state/tagsStore.ts"
covered_digest: "v5:sha256:c1052dbd0fccdbe19e1a4adf87e5f1b17063d899161acf625202dae1292aadeb"
behavior_unverified: 0
overrides_applied: 0
re_verification:
  previous_status: human_needed
  previous_score: 5/5
  gaps_closed: []
  gaps_remaining: []
  regressions: []
decision_coverage:
  honored: 17
  total: 18
  not_honored:
    - "D-18 (a removal decision; honored by quick task 261230-olv, see Superseded items; the gate's substring heuristic cannot find an absence)"
human_verification: []
---

# Phase 2: Categorize Expenses Verification Report

**Phase Goal:** As a member of our shared tricount, I want to tag expense names with predefined or custom categories, override single expenses and confirm keyword suggestions in bulk, so that every expense, including future ones, lands in the right category without retagging.
**Verified:** 2026-12-31T15:30:00Z
**Status:** passed
**Re-verification:** Yes. The earlier report (human_needed, 5/5) went stale because Phase 02.1, quick task 261230-olv and today's review fixes changed the code it covered. Every truth below was re-read against current source, judged against the design as it now stands.

## How the design changed since the first report

The first report verified the Phase 2 design as planned (name rules, per-expense exceptions, group-by-name view, export/import file, app-owned categories in localStorage). Three recorded decisions replaced parts of it. Truths are judged against the decided design, and each superseded item is named with where it was decided.

| Superseded item | Decided in | Where it is recorded |
|---|---|---|
| Group-by-name view ("Movimientos / Por nombre"), D-07, D-08, group-view parts of D-06/D-11/D-17; EXP-04 | User decision 2026-12-30, quick task 261230-olv | `02-CONTEXT.md` D-18; `REQUIREMENTS.md` line 26 (EXP-04 struck through, "Dropped") and traceability row `Dropped (quick 261230-olv)` |
| Tags export/import file; STOR-02 | Same quick task | `02-CONTEXT.md` D-18; `REQUIREMENTS.md` line 53 and traceability row `Dropped` |
| Stored name rules, per-expense exceptions and the "Solo este wins over a rule" precedence; categories stored only in localStorage | Phase 02.1, user decision to write categories back to Tricount | `REQUIREMENTS.md` CAT-02, CAT-04, SYNC-01..03, STOR-01 (rewritten, "revised in 02.1"), Out of Scope row "User-editable rule engine"; `02.1-CONTEXT.md`; `02.1-VERIFICATION.md` truths 3-5, 12 |
| Tricount-categorized entries locked ("desde Tricount"), D-03 | Phase 02.1 (Tricount is now the only record and the category is editable) | `REQUIREMENTS.md` SYNC-01; `02.1-UAT.md` test 7 (no lock) |
| Ten app-defined predefined categories with Spanish ids | Phase 02.1 D-22 (user, 2026-12-31): Tricount's ten built-in codes, 1-to-1, readable Spanish labels | `REQUIREMENTS.md` CAT-01; `02.1-CONTEXT.md` D-22; `02.1-UAT.md` test 4 |
| Recolor of custom categories (CAT-07) | 02.1 D-12: color derives from the label | `REQUIREMENTS.md` CAT-07 and Out of Scope row "Shared custom-category colors" |
| Persisted `eb:tags` as the source of tags | 02.1 (version 2; holds only unused custom categories, exclusions and legacy rules until the one-time push) | `REQUIREMENTS.md` STOR-01; `src/state/tagsStore.ts` version 2 with `migrateStoredTags` |

## Goal Achievement

### Observable Truths (ROADMAP success criteria, read against the decided design)

| # | Truth | Status | Evidence |
|---|-------|--------|----------|
| 1 | Every expense shows its category (predefined, custom or "Sin categoría"), suggestions marked unconfirmed, income/transfer badged; search by name, filter by category (incl. Sin categoría), payer, period | VERIFIED | `ExpenseRow.tsx` renders `CategoryPill` for every `kind === 'expense'` row and a grey badge (`BADGE[row.excludedReason]`) with no pill for income/transfer. `CategoryPill.tsx` draws a suggestion as `border-2 border-dashed`, a dot and "?" and puts the source in the button's accessible name. `domain/filter.ts` `filterRows`: name query over `nameKey` (accent/case-insensitive, never a regex), category on the resolved id (`none` = Sin categoría), payer, period. `FilteredExpenses.tsx` wires `FilterBar`, summary and "Limpiar filtros"; WR-10 fix derives a payer or month filter that lost its option back to unset. Tests in `FilterBar.dom.test.tsx` and `tests/domain/filter.test.ts` pass. |
| 2 | Tagging a name once tags every expense with that name, including later ones, without retagging; pending suggestions confirmed in bulk. (Group-by-name view dropped, D-18) | VERIFIED (by the 02.1 design) | "Todos "<nombre>" (N)" in `CategorySheet` calls `writeName` in `ExpenseList.tsx`: `writeSetForName(rows, nameKey, categoryId)` writes the category to every expense of that normalized name in Tricount (one write, or a paced bulk via `startBulk`). Future expenses: `categorize.ts` `historySuggestions` suggests the most used Tricount category among same-name expenses (deterministic tie-break), then `suggestCategory` keyword, then none, so a later same-name expense shows the suggestion with no retagging. Bulk confirm: `SuggestionStrip` -> `ReviewSheet` -> `confirmReview` writes only ticked names' rows that still show a suggestion; nothing is written before "Confirmar seleccionadas". Tests: `categorize.test.ts` (history, tie-breaks, `writeSetForName`, `pendingSuggestions`), `CategorySheet.dom.test.tsx`, `ReviewSheet.dom.test.tsx`; 02.1 UAT tests 5, 7, 8, 13 (real tricount, two phones) pass. |
| 3 | "Solo este / Todos con este nombre" prompt on changing a category; Solo este affects one expense; a keyword suggestion never overrides a stored category. (Rule-vs-exception precedence and the "locked" Tricount category superseded by 02.1) | VERIFIED (by the 02.1 design) | `CategorySheet.tsx` shows `SegmentedControl` Solo este / Todos (N), default Todos (`useState<Scope>('all')`). `onPick` in `ExpenseList.tsx`: 'one' -> `writeOne(target.id, ...)` (skipped when equal to what Tricount stores), 'all' -> `writeName`. `resolveCategory`: stored Tricount category first (`source: 'tricount'`), then history suggestion, keyword suggestion, none; `categorize.test.ts` "sits below a Tricount category" and "ignores local rules and exceptions" pass. Tricount-stored entries are editable, not locked (02.1-UAT test 7 pass). No `setException`/`assignName`/`nameRules` writer remains in `src` (grep: 0 hits). |
| 4 | Create and rename a custom category with a color and use it like a predefined one; deleting shows usage and moves expenses to a chosen category (default Sin categoría); predefined offer no delete | VERIFIED | `CategoryForm` (label validation) is reachable from `CategorySheet` ("Nueva categoría") and `CategoriesScreen`; `newCategory` gives id `cus:<randomUUID>` and `paletteFor(labelKey(label))` (color from the fixed palette by label; recolor removed per 02.1 D-12). Created category is written to the expense as OTHER plus its label (`toTricount`). `CategoriesScreen.tsx`: `RenameDialog` and `DeleteDialog` show the count before `startBulk`; "Mover a" defaults to Sin categoría; predefined rows render no manage buttons. WR-09 fix (4996211): store persists `label.trim()` (the text it validated); two rehydrate tests pass. 02.1-UAT tests 5, 9, 10 pass on the real tricount. |
| 5 | Tags survive a page reload and a refresh from Tricount; the same categories on the partner's device. (Export/import file dropped, D-18; replaced by Tricount as the shared store) | VERIFIED | Categories live in Tricount and are read back through the proxy on every load (`useSnapshot`, `tricountCategoryId`), so they survive reload and Actualizar; a confirmed-write overlay (`confirmedWrites.ts`) stops a stale server instance from flipping a pill back (02.1-UAT test 8). Device-only data (unused custom categories, legacy rules) stays in `eb:tags` version 2 via `persist` with `migrate` and a validating merge with backup (`tagsStore.ts`). Both partners seeing identical categories: 02.1-UAT test 13 (two real phones) pass. |

**Score:** 5/5 truths verified; 0 present-but-behavior-unverified.

### Review fixes made today (WR-07, WR-09, WR-10, IN-06, IN-07, IN-08)

| Fix | Commit | Verified in source |
|-----|--------|--------------------|
| WR-07 cooldown hint hides when the window ends | 189b559 | `Header.tsx` `refresh()` sets one `setTimeout` for the remaining time; no effect. Test in `Header.dom.test.tsx` passes. |
| WR-09 store persists trimmed label | 4996211 | `tagsStore.ts` lines 174 and 196 pass `label.trim()`. |
| WR-10 payer/month filter that lost its option | 56b4c33 | `FilteredExpenses.tsx` derived `filters`. |
| IN-06 `updatedAt` degrades to `--:--`; age phrase in `es.ts` | abad659 | `format.ts` `formatAge(..., justNow)`, `updatedAt` NaN branch; `tests/domain/format.test.ts` pass. |
| IN-07 `knownCategoryIds` read directly | 7a176c2 | `FilteredExpenses.tsx` `known` memo. |
| IN-08 repeated tag message re-announced | 224c79b | `ExpenseList.tsx` `announce` (functional update alternating a zero-width space; no effect). Test passes. |

WR-08 (pass 2) was skipped as stale: per-expense exceptions no longer exist, and `scopeCount` counts every expense of the name by design (02.1 D-02). Confirmed in `categorize.ts` (`scopeCount`, `Source = 'tricount' | 'suggestion' | 'none'`).

### Required Artifacts

| Artifact | Status | Details |
|----------|--------|---------|
| `src/domain/{names,categories,categorize,tricountCategory,suggest,filter,list,tags}.ts` | VERIFIED | Exist, substantive, imported by the UI; build and typecheck clean. |
| `src/state/tagsStore.ts` | VERIFIED | `eb:tags` version 2, migrate, validating merge, trimmed writes. |
| `src/features/expenses/{ExpenseList,FilteredExpenses,FilterBar,ExpenseRow,CategoryPill,CategorySheet,ReviewSheet,SuggestionStrip,Header}.tsx`, `src/features/categories/*`, `src/ui/{Sheet,SegmentedControl}.tsx` | VERIFIED | Rendered from `App.tsx`. |
| `shared/snapshot.ts`, `server/project.ts` | VERIFIED | Carry `category` / `categoryCustom`; write path is the 02.1 gated route. |
| Removed by decision: `src/domain/tagsFile.ts`, `ExportImport.tsx`, `groupByName`, `NameGroupList` | ABSENT as decided | `grep` for `groupByName|ExportImport|tagsFile|replaceTags|NameGroupList` across `src server shared tests`: 0 hits (no dead remnants). |

### Key Link Verification

| From | To | Status | Details |
|------|----|--------|---------|
| `ExpenseList` -> `categorizeRows`, `pendingSuggestions`, `scopeCount`, `writeSetForName` | domain | WIRED | `useMemo` over `ledger.rows` plus derived custom categories. |
| `ExpenseList` -> `writeOne` / `startBulk` | Tricount write path (02.1) | WIRED | `useCategoryWrites()`; verified in 02.1. |
| `ExpenseList` -> `createCategory` | store | WIRED | `onCreate`. |
| `CategoriesScreen` -> rename/delete -> `startBulk` | write path | WIRED | After the count dialog. |
| `FilteredExpenses` -> `filterRows` / `FilterBar` | domain/UI | WIRED | Same props for the month sheet and the all-rows view. |

### Data-Flow Trace (Level 4)

| Artifact | Data | Source | Real data | Status |
|----------|------|--------|-----------|--------|
| Category pills | `row.categoryId/source` | `categorizeRows(ledger.rows, custom)`; rows from the live snapshot (Tricount `category`/`category_custom`) | Yes (02.1 UAT on the real tricount) | FLOWING |
| Suggestion strip | `pendingSuggestions(rows)` | History plus keyword table | Yes | FLOWING |
| Custom category list | `deriveCustomCategories(rows)` + device-only | Tricount custom text | Yes | FLOWING |

### Behavioral Spot-Checks

| Behavior | Command | Result | Status |
|----------|---------|--------|--------|
| Types | `npm run -s typecheck` | clean | PASS |
| Whole suite | `npx vitest run` | 47 files, 990 tests passed | PASS |
| Lint/format | `npx biome check .` | 125 files, no fixes | PASS |
| Build | `npm run build` | built | PASS |
| Absent removed code, effects, debt markers | grep over `src server shared` | 0 removed-feature hits; 0 `useEffect`/`useLayoutEffect` outside tests; 0 TBD/FIXME/XXX | PASS |

### Probe Execution

None declared. Not applicable.

### Requirements Coverage

The union of the 14 plans' `requirements` frontmatter is the 13 IDs the phase declares; none missing, none orphaned (EXP-03 is Phase 1, EXP-05 and INS-* are Phase 3).

| Requirement | Status | Evidence |
|-------------|--------|----------|
| EXP-01 | SATISFIED | Truth 1 |
| EXP-02 | SATISFIED | Truth 1 (`filter.ts`, `FilterBar`) |
| EXP-04 | SUPERSEDED (dropped by user, quick 261230-olv) | REQUIREMENTS.md line 26 and traceability row; code removed with no remnants |
| CAT-01 | SATISFIED (revised in 02.1 / D-22) | `PREDEFINED_CATEGORIES` are Tricount's ten codes, readable Spanish labels |
| CAT-02 | SATISFIED (revised in 02.1) | "Todos" writes to Tricount now; future via history suggestion (truth 2) |
| CAT-03 | SATISFIED | Truth 3 |
| CAT-04 | SATISFIED (revised in 02.1) | `resolveCategory`: stored > history > keyword > none |
| CAT-05 | SATISFIED | `suggest.ts`, dashed pill, `source: 'suggestion'` |
| CAT-06 | SATISFIED | `ReviewSheet` -> `confirmReview` (paced bulk) |
| CAT-07 | SATISFIED (revised in 02.1) | Create and rename; color from the label; recolor removed |
| CAT-08 | SATISFIED (revised in 02.1) | Count, "Mover a" default Sin categoría, predefined immutable |
| STOR-01 | SATISFIED (revised in 02.1) | `eb:tags` v2 device data; categories in Tricount |
| STOR-02 | SUPERSEDED (dropped by user, quick 261230-olv) | REQUIREMENTS.md line 53 and traceability row; code removed |

### Test Quality Audit

| Test area | Linked Req | Skipped | Circular | Assertion level | Verdict |
|-----------|-----------|---------|----------|-----------------|---------|
| `tests/domain/{categorize,tricountCategory,suggest,filter,names,categories}.test.ts` | CAT-01..08, EXP-02 | 0 | None | Value / behavioral | OK |
| `src/**/*.dom.test.tsx` (ExpenseList, CategorySheet, ReviewSheet, CategoriesScreen, FilterBar, Header, tagsStore) | EXP-01, CAT-*, STOR-01 | 0 | None | Behavioral (user-event flows, rehydrate) | OK |
| `suggest.real`, `reconcile.real` | CAT-05 | skipIf no git-ignored snapshot (ran locally, no skips reported in this run) | None | Value | OK |

Disabled tests on requirements: 0. Circular patterns: 0. The in-memory Tricount harness in the DOM tests is a fake (proves app consistency, not Tricount's real display); real display was covered by the 02.1 UAT.

### Anti-Patterns Found

| File | Line | Pattern | Severity | Impact |
|------|------|---------|----------|--------|
| `src/features/expenses/Header.tsx` | 52-56 | Cooldown-hint `setTimeout` is not cleared on unmount | Info | React ignores a state set on an unmounted component; at most a 30 s dangling timer. No user effect. |
| `src/domain/categorize.ts` | ~190 | `pendingSuggestions` takes `categoryId` from the first suggested row of a name (02.1 WR-11) | Info | Only differs when rows of one name suggest different categories, possible only through the OTHER-over-custom-text guard. Already recorded in 02.1-VERIFICATION.md. |
| `.planning/ROADMAP.md` | 16, 62-73 | Phase 2 header is `[ ]` and the success-criteria text still describes the group-by-name view, exceptions and export/import | Warning (doc only) | Not a code gap. The decisions are recorded in `02-CONTEXT.md` D-18 and REQUIREMENTS.md, but ROADMAP.md was never reworded. See Gaps Summary. |
| `.planning/REQUIREMENTS.md` | 98 | DATA-02 traceability row marked `Complete` here while the 02.1 report mentioned `Pending (02.1)` | Info | Already corrected (`Phase 1, revised in 02.1 / Complete`). |

No blocker anti-patterns, no stubs, no unreferenced debt markers, no unjustified effects (none exist outside tests).

### Human Verification

None outstanding. Each earlier human item is closed or no longer applies:

| Earlier item | Resolution |
|---|---|
| iPhone Safari sheets, layout, keyboard | `02-UAT.md` test 1 passed; Phase 02.1 UAT tests 4 and 12 (readable categories and progress/Guardar sheet on the phone) passed after the sheet code was reworked. |
| Two tabs | `02-UAT.md` test 2 passed; now minor, since categories live in Tricount and `eb:tags` holds only device data. |
| Keyword table read-through | `02-UAT.md` test 3 passed. `suggest.ts` changed afterwards in 02.1-19 (85e66c3, f915157); the diff only retargets ids to Tricount codes and removes keywords, no new private terms. |
| Export on one phone, import on the other | Removed by decision D-18. |
| Refresh against the live tricount | Skipped in `02-UAT.md`, then done in Phase 02.1: UAT tests 5, 7, 8, 13 (real tricount, deployed app, two phones) pass. |

One non-blocking note, not a must-have and not a gate: the IN-08 fix re-announces a repeated tag message through a zero-width-space alternation, and jsdom cannot prove that a real screen reader reads it twice. It is an accessibility polish on an Info finding, so it does not hold the phase.

### Gaps Summary

No code gaps. The five success criteria hold against the design the user decided (Tricount as the single store, "Todos" writes now with history/keyword suggestions for future expenses, group-by-name view and export/import dropped). All 13 requirement IDs are accounted for: 11 satisfied (several revised in 02.1) and 2 (EXP-04, STOR-02) superseded by an explicit user decision recorded in `02-CONTEXT.md` D-18 and REQUIREMENTS.md. The decision-coverage gate reports 17/18; the one it cannot find is D-18, a removal decision whose evidence is an absence (confirmed by grep, 0 hits).

Housekeeping, not blocking, for the orchestrator when closing the phase: tick Phase 2 in ROADMAP.md and optionally reword its success criteria 2, 3 and 5 (and the goal sentence of the "Phase 2" summary line at the top of ROADMAP.md) to match the decided design, so a future reader of ROADMAP.md alone does not see the dropped features as requirements.

---

_Verified: 2026-12-31T15:30:00Z_
_Verifier: Claude (gsd-verifier)_
