---
phase: 02-categorize-expenses
verified: 2026-12-30T17:45:00Z
status: human_needed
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
  - "src/domain/categorize.ts"
  - "src/domain/filter.ts"
  - "src/domain/list.ts"
  - "src/domain/suggest.ts"
  - "src/domain/tags.ts"
  - "src/domain/tagsFile.ts"
  - "src/features/categories/CategoriesScreen.tsx"
  - "src/features/expenses/ExpenseList.tsx"
  - "src/features/tags/ExportImport.tsx"
  - "src/state/tagsStore.ts"
covered_digest: "v5:sha256:35ecc3e50eeb75aa71e0f00ab51be71ae561853beaaa683d485eae73707f8a39"
behavior_unverified: 0
overrides_applied: 0
human_verification:
  - test: "Open the app on an iPhone (Safari) at 375px, 360px and 343px widths. Open the tagging sheet, the review sheet, the Categorías screen and the import dialog."
    expected: "Sheets trap focus, close on Escape/backdrop and return focus to the opener; no horizontal overflow; 60-char names and 40-char labels truncate or clamp without pushing the amount off screen; the on-screen keyboard keeps the new-category input and its buttons visible and scrollable."
    why_human: "Native <dialog>, dvh units and the iOS keyboard cannot be exercised in jsdom (02-03, 02-04, 02-06, 02-11, 02-12, 02-14 flag human_judgment)."
  - test: "Open the app in two browser tabs, tag a name in tab A, then tag another in tab B."
    expected: "The tab that persists last owns the whole 'eb:tags' blob (documented last-write-wins, no merge); no UI error appears and nothing throws."
    why_human: "Cross-tab storage behavior is not simulated by the test suite (02-05, 02-11 backstop truths)."
  - test: "Read through src/domain/suggest.ts and the suggested categories on the real tricount."
    expected: "The committed keyword table holds only shop/brand names and generic words, with no private name or term. Coverage floor already passes locally (gated tests ran green against .private/snapshot.json)."
    why_human: "Whether a keyword is a private term is a judgment call; this verifier could only confirm that the real member names, title and custom-category texts do not appear in tracked files (0 of 3 hits)."
  - test: "Export tags on one device, move the file to the partner's phone (Share sheet / Archivos) and import it."
    expected: "The partner's device shows the same categories, rules and exceptions after the confirmation dialog."
    why_human: "Real file save and file picker on iPhone Safari (02-14 human_judgment)."
  - test: "Press Actualizar against the live tricount after tagging and confirm that tagged names (including entries Tricount added later) keep their categories, and that any entry with a Tricount category shows the locked 'desde Tricount' pill."
    expected: "Tags persist across the refresh; Tricount-categorized entries are locked."
    why_human: "The git-ignored real snapshot predates Phase 2 and carries no category fields (0 of 958 entries), so the real Tricount category mapping has only been exercised on the synthetic fixture."
---

# Phase 2: Categorize Expenses Verification Report

**Phase Goal:** As a member of our shared tricount, I want to tag expense names with predefined or custom categories, override single expenses and confirm keyword suggestions in bulk, so that every expense, including future ones, lands in the right category without retagging.
**Verified:** 2026-12-30T17:45:00Z
**Status:** human_needed
**Re-verification:** No (initial verification)

Automated gates re-run by the verifier: `npm run -s typecheck` clean, `npx vitest run` 582/582 (37 files), `npx biome check .` clean, `npm run build` ok. The only skipped tests are the git-ignored real-data gates (`suggest.real`, `reconcile.real`); `suggest.real` ran locally against `.private/snapshot.json` and passed. No `.skip`/`.todo`/`.only` anywhere in `src` or `tests`; no TBD/FIXME/XXX markers.

## Goal Achievement

### Observable Truths (ROADMAP Success Criteria)

| # | Truth | Status | Evidence |
|---|-------|--------|----------|
| 1 | Every expense shows its category (predefined, custom or "Sin categoría"), suggestions marked unconfirmed, income/transfer badged; search by name and filter by category (incl. Sin categoría), payer, period | VERIFIED | `ExpenseRow.tsx` renders `CategoryPill` for every `kind === 'expense'` row (incl. SETTLED) and the grey `BADGE` for income/transfer with no pill. `CategoryPill.tsx` draws suggestions as `border-dashed` + dot + "?" with state `sugerida sin confirmar`. `domain/filter.ts` `filterRows` matches `nameKey.includes(nameKey(query))` (plain text, accent/case-insensitive), category on resolved id (any source, `none` = Sin categoría), payer and period; `FilterBar.tsx` + summary line with `Limpiar filtros` wired in `ExpenseList.tsx` (`filterRows(rows, filters, todayValue)`). |
| 2 | In the group-by-name view (total desc, untagged first) tagging a name once tags every expense of that name, including later ones, after a refresh; pending suggestions confirm in bulk | VERIFIED | `groupByName` (list.ts) orders undecided (none/suggestion) first, then by total, Intl.Collator('es') ties; `NameGroupList` pill calls `assignName(token, group.nameKey, id)`. Rules are keyed by `nameKey` in `eb:tags` by token, independent of the snapshot, and `categorizeRows(ledger.rows, tags)` re-runs on every new ledger, so later entries resolve through the rule. `SuggestionStrip` + `ReviewSheet` -> `confirmSuggestions(token, choices)` writes rules in one store write; nothing written before "Confirmar seleccionadas". Independent spot-check (node script on the real reducers): rule on 'Zzz' applied to every row of that name; 'Cafè' and 'Cafe' share one rule. |
| 3 | "Solo este / Todos con este nombre" prompt; Solo este = exception that beats the rule; a rule beats a suggestion; a Tricount-categorized entry stays locked ("desde Tricount") | VERIFIED | `CategorySheet.tsx` renders `SegmentedControl` (Solo este / Todos "<nombre>" (N)) when `scopeCount` is passed, default 'all'. `ExpenseList` maps 'one' -> `setException`, 'all' -> `assignName(..., target.id)` (clears only that row's exception). `resolveCategory` order verified by spot-check output: tricount > exception > rule > suggestion > none (e.g. row `b` exception Salud beats rule Ocio; row `a` explicit `none` rule beats the Mercadona suggestion; row `d` GROCERIES stays `std:supermercado/tricount` after a rule and an exception target it). `ExpenseRow` shows `desde Tricount` and `CategoryPill` renders a lock span, never a button, for source `tricount`. |
| 4 | Create/rename custom category with a color and use it like a predefined one; deleting shows usage and moves expenses to a chosen category (default Sin categoría); predefined offer no delete | VERIFIED | `CategoryForm` (12 palette colors, `validateCategoryLabel`: empty/too-long/taken/limit) in `CategorySheet` ("Nueva categoría") and `CategoriesScreen`; ids `cus:<crypto.randomUUID()>`. `createCategory` store action writes category + first assignment in one `set`. `CategoriesScreen` lists predefined rows with no controls and custom rows with Editar/Eliminar; `DeleteDialog` shows `deleteBody(assigned)` / `deleteTricount(n)`, "Mover a" select with Sin categoría default and selected; `deleteCategory` reducer moves rules + exceptions and removes the category in one write, ignores `std:`/unknown ids; `updateCategory` ignores `std:`. |
| 5 | Tags survive reload and refresh; export to JSON and import on the partner's device gives the same categories and assignments | VERIFIED (device part human) | `tagsStore.ts`: zustand `persist` name `eb:tags`, version 1, `migrate`, synchronous hydrate through `browserStorage`; `mergeStoredTags` validates per token with `tagsDataSchema`, backs up broken entries (hash-keyed, read-back confirmed, quarantine fallback) instead of dropping. `tests/fixtures/tags.v1.json` + `tags-file.v1.json` pin the formats. `ExportImport.tsx`: `serializeTags` (field-by-field; no token, members or amounts), 1 MB cap before read, `parseTagsFile` (version, schema, category validity, dangling ids), confirmation `Sheet` before `replaceTags`. Round-trip tests exist in `tests/domain/tagsFile.test.ts`. Real-phone import is a human item. |

**Score:** 5/5 roadmap success criteria verified; 0 present-but-behavior-unverified (the iPhone / cross-tab invariants are carried as `backstop` human items).

### Plan must-haves (14 plans)

All truths from the 14 PLAN frontmatters were checked against the code (not the SUMMARYs). Highlights that were verified in code, not only by claim:

| Plan | Key must-have | Status | Evidence |
|------|---------------|--------|----------|
| 02-01 | Snapshot carries `category`/`categoryCustom`; legacy cache still parses; `LedgerRow.tricount` | VERIFIED | `shared/snapshot.ts` `.default('')`; `server/project.ts` `str(value.category)`, `str(value.category_custom)`; `git diff 5caedee HEAD -- api` empty (proxy route unchanged), `server/project.ts` diff is only the two projected fields (prohibition holds). |
| 02-02 | 10 stable ids; `none` reserved; D-04 map; SHOPPING/INSURANCE/OTHER unmapped; `Object.hasOwn` lookups; reducers pure | VERIFIED | `categories.ts`, `categorize.ts` (`TRICOUNT_MAP`, `tricountCategoryId` tries custom text first), `tags.ts`, frozen `EMPTY_TAGS`. |
| 02-03 | `eb:tags` persisted by token; pills on every expense row; no write on load | VERIFIED | `tagsStore.ts` actions only called from user handlers; `useTags` returns frozen `EMPTY_TAGS` by identity for unknown token. |
| 02-04 | Bottom sheet, explicit Sin categoría chip, 44px pill button with source in name, markup as text | VERIFIED | `Sheet.tsx` native dialog `max-h-[85dvh] overflow-y-auto`; `CategorySheet` chips `line-clamp-2`; React text nodes only. |
| 02-05 | Validating merge + backup, v1 migrate, `__proto__` handling, no Temporal at import | VERIFIED | `mergeStoredTags`, `tagsDataSchema`, `nameKey` maps `__proto__` -> `_proto_`; writers refuse `__proto__`. Backup key is `<label>:<content hash>` (post-plan fix e74ff35/7d41263, documented intentional deviation from `<epochMs>`). |
| 02-06 | Scope toggle default Todos; Solo este always writes exception; N excludes locked | VERIFIED | `setException` stores even when equal to the rule; `scopeCount` filters `source !== 'tricount'`. |
| 02-07 | Keyword table, token/prefix matching, `pendingSuggestions`, coverage floor, no real names | VERIFIED (read-through human) | `suggest.ts` whole-token and `*` prefix compile; `suggest.real.test.ts` ran green on `.private/snapshot.json`; real member names, title and custom-category texts appear in 0 tracked files. |
| 02-08 | Strip counts names; review groups by category in catalog order; draft pick writes nothing; disabled at k = 0 | VERIFIED | `SuggestionStrip`, `ReviewSheet` (drafts held in a Map until `confirm`). |
| 02-09 | Search/filters never persisted, summary + clear always shown while filtering; integer-cent summary | VERIFIED | Filters are `useState` in `ExpenseList`; `summarize` sums integer minor units. |
| 02-10 | Group view segmented control, SETTLED counted in "N x" not total, income excluded, collator order | VERIFIED | `groupByName`, `NameGroupList` (name button + sibling pill button). |
| 02-11 | Create from sheet, label validation, one write, no create in draft mode | VERIFIED | `CategoryForm`, store `createCategory` revalidates label; `ReviewSheet` passes no `onCreate`. |
| 02-12 | Categorías screen, usage counts, decorative refresh glyph, Header actions slot; "keep user's Header edits" | VERIFIED | `CategoriesScreen`, `categoryUsage`, Header `actions` rendered under the count line, `aria-hidden` glyph. Header shows title only by the user's explicit choice (1699c04); the must-have is satisfied by building on that committed state. |
| 02-13 | Edit/delete custom with confirmation; predefined immutable; delete is one write and idempotent | VERIFIED | `deleteCategory`/`updateCategory` reducers; dialog writes only on "Eliminar categoría". |
| 02-14 | Export/import with confirmation, error alerts, round trip, no token/members/amounts in file | VERIFIED | `ExportImport.tsx`, `tagsFile.ts`; `downloadText` only called from a click handler. |

### Required Artifacts

| Artifact | Status | Details |
|----------|--------|---------|
| `src/domain/{names,categories,tags,categorize,suggest,filter,list,tagsFile}.ts` | VERIFIED | Exist, substantive, imported and used by the UI (grep + build). |
| `src/state/tagsStore.ts` | VERIFIED | Persisted, validated, wired in `ExpenseList`, `CategoriesScreen`, `ExportImport`. |
| `src/features/expenses/*`, `src/features/categories/*`, `src/features/tags/*`, `src/ui/{Sheet,SegmentedControl,icons}.tsx` | VERIFIED | All rendered from `App.tsx` / `ExpenseList.tsx`. |
| `tests/fixtures/tags.v1.json`, `tags-file.v1.json`, `synthetic-*.json` | VERIFIED | Present; synthetic only. |

### Key Link Verification

| From | To | Status | Details |
|------|----|--------|---------|
| `ExpenseList` -> `categorizeRows`, `useTags(token)`, `filterRows`, `groupByName`, `pendingSuggestions`, `scopeCount` | domain | WIRED | Direct calls in `useMemo`. |
| `ExpenseList` -> `assignName/setException/confirmSuggestions/createCategory` | store | WIRED | Called from sheet handlers. |
| `App` -> `ExpenseList token`, `CategoriesScreen`, `ExportImport` in Header `actions` | UI | WIRED | `App.tsx`. |
| `CategoriesScreen` -> `deleteCategory/updateCategory/createCategory`, `categoryUsage` | store/domain | WIRED | Direct. |
| `ExportImport` -> `parseTagsFile` / `serializeTags` / `replaceTags` | domain/store | WIRED | Confirmation precedes `replaceTags`. |
| `server/project.ts` -> `snapshotSchema` | proxy | WIRED | Two string fields projected; route untouched. |

### Data-Flow Trace (Level 4)

| Artifact | Data | Source | Real Data | Status |
|----------|------|--------|-----------|--------|
| Category pills | `row.categoryId/source` | `categorizeRows(ledger.rows, tags)`; ledger from the live snapshot, tags from `eb:tags` | Yes | FLOWING |
| Tricount lock | `row.tricount` | proxy `category`/`category_custom` -> snapshot -> `normalize` | Yes (synthetic fixture); real tricount unverified, see human item | FLOWING |

### Behavioral Spot-Checks

| Behavior | Command | Result | Status |
|----------|---------|--------|--------|
| Precedence tricount > exception > rule > suggestion > none; "Todos" clears only the row's exception; explicit `none` rule; accent-insensitive shared rule | node script importing the real `categorize.ts`/`tags.ts`/`names.ts` (scratchpad `spot.mts`) | Output matched every expectation (see SC 2 and 3) | PASS |
| Whole suite | `npx vitest run` | 582/582 | PASS |
| Types, lint, build | `npm run -s typecheck`, `npx biome check .`, `npm run build` | clean / clean / ok | PASS |
| Real-data keyword coverage floor | `npx vitest run tests/domain/suggest` | 27 passed (gated tests ran) | PASS |

### Requirements Coverage

Requirement IDs in the PLAN frontmatters (union of the 14 plans): CAT-01, CAT-02, CAT-03, CAT-04, CAT-05, CAT-06, CAT-07, CAT-08, EXP-01, EXP-02, EXP-04, STOR-01, STOR-02. This is exactly the 13 IDs the phase declares; none are missing and none are orphaned (REQUIREMENTS.md maps EXP-03 to Phase 1 and EXP-05 to Phase 3).

| Requirement | Source Plan(s) | Status | Evidence |
|-------------|---------------|--------|----------|
| EXP-01 | 02-01, 02-03, 02-04, 02-09 | SATISFIED | Pills on all expense rows, badges on income/transfer. |
| EXP-02 | 02-09, 02-10 | SATISFIED | `filter.ts`, `FilterBar.tsx`; filters apply to both views. |
| EXP-04 | 02-10 | SATISFIED | `groupByName`, `NameGroupList`. |
| CAT-01 | 02-02, 02-04 | SATISFIED | 10 `PREDEFINED_CATEGORIES` with stable `std:` ids. |
| CAT-02 | 02-02, 02-04 | SATISFIED | `nameRules` keyed by `nameKey`; applies to future rows. |
| CAT-03 | 02-06 | SATISFIED | Scope toggle; exception reducer. |
| CAT-04 | 02-01, 02-02, 02-06, 02-07 | SATISFIED | `resolveCategory`, spot-check. |
| CAT-05 | 02-07 | SATISFIED | `suggest.ts`, dashed pill, `source: 'suggestion'` counted. |
| CAT-06 | 02-08 | SATISFIED | `confirmSuggestions`, `ReviewSheet`. |
| CAT-07 | 02-11, 02-12, 02-13 | SATISFIED | Create/rename/recolor with palette. |
| CAT-08 | 02-12, 02-13 | SATISFIED | Usage count, move-on-delete, predefined immutable. |
| STOR-01 | 02-03, 02-05, 02-14 | SATISFIED | Versioned `eb:tags` keyed by token, validated merge with backup. |
| STOR-02 | 02-14 | SATISFIED | Export/import with confirmation; device round trip is a human item. |

REQUIREMENTS.md already marks all 13 as Complete / `[x]`.

### Test Quality Audit

| Test area | Linked Req | Skipped | Circular | Assertion level | Verdict |
|-----------|-----------|---------|----------|-----------------|---------|
| `tests/domain/{categorize,tags,names,suggest,filter,groupByName,tagsFile,categories}.test.ts` | CAT-01..08, EXP-02/04, STOR-02 | 0 | None | Value / behavioral (reducer outputs, deep-equality, idempotency) | OK |
| `src/**/*.dom.test.tsx` (ExpenseList, CategorySheet, ReviewSheet, CategoriesScreen, ExportImport, tagsStore, ...) | EXP-01, CAT-*, STOR-* | 0 | None | Behavioral (user-event flows, accessible names, rehydrate) | OK |
| `tests/domain/suggest.real.test.ts` | CAT-05 | skipIf no `.private` snapshot (ran here) | None (thresholds, no embedded real values) | Value | OK |

Disabled tests on requirements: 0. Circular patterns: 0. Insufficient assertions: none found.

### Anti-Patterns Found

| File | Line | Pattern | Severity | Impact |
|------|------|---------|----------|--------|
| `src/features/expenses/Header.tsx` | 55 | `useEffect` that only clears the refresh-cooldown `setTimeout` on unmount | Info | Justified (browser timer is an external system; comment from IN-01). Phase added no other effect; `useNow.ts` is a Phase 1 hook. Consistent with the project React rule and the `no-unnecessary-effects` skill. |
| `src/features/expenses/FilterBar.tsx` | n/a | `aria-controls` may point at an unmounted panel (IN-04, deferred) | Info | Accessibility nicety only. |
| `src/features/tags/ExportImport.tsx` | n/a | Live region mounts together with its content (IN-02, deferred) | Info | May not be announced by some screen readers. |
| `src/features/expenses/ExpenseList.tsx` | 48 | "Este mes" read once at mount (IN-03, deferred); `payerName` filter not reset if members change after refresh | Info | Edge cases already recorded in `02-REVIEW-DISPOSITION.md`. |

No blocker anti-patterns, no unreferenced debt markers, no stubs. Review warnings WR-01..WR-06 and IN-01 are fixed in code (commits a148037, a031a44, 8c35160, 02d5cab, d07e573, 9515e08, e99f43b).

### Deliberate deviations (not gaps)

- Header shows only the tricount title (member names removed, commit 1699c04).
- 02-05 post-plan fixes (backup key `<label>:<hash>`, uncapped rule keys), WR-03 (`__proto__` refused / `_proto_`), WR-04 (import refuses invalid custom categories): intentional, documented, covered by tests.
- ROADMAP.md still shows Phase 2 as `[ ]`; that is an orchestrator bookkeeping step, not a code gap.

### Human Verification Required

1. **iPhone Safari layout, sheets and keyboard (375/360/343px).** Test: open tagging sheet, review sheet, Categorías, import dialog, new-category form with the keyboard open, 60-char names and 40-char labels. Expected: focus trapped and returned, no horizontal overflow, truncation/clamping, form stays visible. Why human: native dialog, `dvh` and the iOS keyboard are not available in jsdom.
2. **Two tabs.** Test: tag in tab A then tab B. Expected: last persist owns `eb:tags`, no error. Why human: cross-tab storage is not simulated.
3. **Keyword table read-through.** Expected: only brands and generic words. Why human: judgment on privacy (automated check found 0 real names in tracked files).
4. **Export on one device, import on the partner's phone.** Expected: same categories, rules and exceptions after confirmation. Why human: real file save/picker on iPhone.
5. **Refresh against the live tricount.** Expected: tags persist across refresh and Tricount-categorized entries show the locked pill. Why human: the local real snapshot predates Phase 2 and has no category fields, so real Tricount categories are only covered by the synthetic fixture.

### Gaps Summary

No gaps. All five roadmap success criteria and all 14 plans' must-haves are satisfied in the code, all 13 phase requirements are accounted for, and the automated gates are green. Status is `human_needed` solely because of the device and judgment checks above (iPhone Safari, two tabs, keyword read-through, partner-phone import, live-Tricount refresh), which the SUMMARYs flag as `human_judgment` and which cannot be verified programmatically.

---

_Verified: 2026-12-30T17:45:00Z_
_Verifier: Claude (gsd-verifier)_
