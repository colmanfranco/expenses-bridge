---
quick_id: 261230-olv
phase: quick
plan: 261230-olv
type: execute
mode: quick
wave: 1
depends_on: []
files_modified:
  - src/App.tsx
  - src/features/tags/ExportImport.tsx
  - src/features/tags/ExportImport.dom.test.tsx
  - src/domain/tagsFile.ts
  - tests/domain/tagsFile.test.ts
  - tests/fixtures/tags-file.v1.json
  - src/i18n/es.ts
  - src/state/tagsStore.ts
  - src/domain/categorize.ts
  - src/features/expenses/ExpenseList.tsx
  - src/features/expenses/NameGroupList.tsx
  - src/features/expenses/NameGroupList.dom.test.tsx
  - tests/domain/groupByName.test.ts
  - src/domain/list.ts
  - src/ui/icons.tsx
  - src/features/categories/CategoryForm.dom.test.tsx
  - .planning/phases/02-categorize-expenses/02-UAT.md
  - .planning/phases/02-categorize-expenses/02-CONTEXT.md
  - .planning/REQUIREMENTS.md
  - .planning/STATE.md
autonomous: true
requirements: [STOR-02, EXP-04]

estimate:
  tokens: 50000
  raw_tokens: 50000
  tasks: 3
  confidence: low

must_haves:
  truths:
    - "The header actions row shows only the Categorías button: no Exportar etiquetas button, no Importar etiquetas button, no import dialog"
    - "The expense list has no Vista control (Movimientos | Por nombre); the Fecha | Importe sort control is always shown next to the filters"
    - "Tagging still works from every row through the per-row sheet with its Solo este | Todos toggle (D-06), and the review sheet still confirms suggestions"
    - "Tags already stored in eb:tags keep loading unchanged: the store's persist name, version, migrate and tagsDataSchema are untouched"
    - "npm run typecheck, npm run lint, npx vitest run and npm run build all pass"
  artifacts:
    - path: src/App.tsx
      provides: "Header actions = the Categorías button only"
    - path: src/features/expenses/ExpenseList.tsx
      provides: "Rows-only list with the always-visible date/amount sort"
    - path: src/i18n/es.ts
      provides: "Spanish strings without export/import or view-toggle keys"
    - path: .planning/phases/02-categorize-expenses/02-CONTEXT.md
      provides: "D-18 records the removal as a user decision"
  key_links:
    - from: src/App.tsx
      to: src/features/expenses/Header.tsx
      via: "actions prop receives the single Categorías button"
    - from: src/features/expenses/ExpenseList.tsx
      to: src/features/expenses/FilterBar.tsx
      via: "sortControl prop always receives SegmentedControl<SortBy>"
---

<objective>
User decision 2026-12-30: "el importar i exportar should be removed, we dont need that
functionality. same with the movimiento and Por nombre filters. That is not needed either."

Remove two Phase 2 features completely, with no leftover dead code:
1. Tags export/import (STOR-02): the two header buttons, the import confirmation dialog, the
   versioned tags-file module and their tests.
2. The view toggle and the group-by-name view (EXP-04, D-07, D-08): the segmented control and
   its list, plus the domain grouping code they alone used.

Purpose: the user does not need either feature; removing them shrinks the header and the list
toolbar on the phone.
Output: smaller UI and codebase, green typecheck/lint/tests/build, and planning docs (UAT,
CONTEXT D-18, REQUIREMENTS, STATE) that no longer describe the removed features.
</objective>

<execution_context>
@~/.claude/gsd-core/workflows/execute-plan.md
@~/.claude/gsd-core/templates/summary.md
</execution_context>

<context>
@.planning/STATE.md
@.claude/CLAUDE.md
@src/App.tsx
@src/features/expenses/ExpenseList.tsx
@src/i18n/es.ts
@src/domain/list.ts

Facts verified by grep at HEAD 6cfd1e4 (planner, 2026-12-30):
- The export/import component is imported only by src/App.tsx. The tags-file module is imported
  only by that component, its DOM test, tests/domain/tagsFile.test.ts and the `ParseFailure`
  type import in src/i18n/es.ts. The fixture tests/fixtures/tags-file.v1.json is read only by
  those two tests. tests/fixtures/tags.v1.json is a different fixture, used by
  tests/storage/tagsStore.test.ts, and STAYS.
- Store action `replaceTags` (src/state/tagsStore.ts, type member ~line 40, implementation
  ~lines 189-191) is called only by the export/import component; no test calls it.
- `toIsoInstant`, `nowMs`, `todayIso` (shared/clock.ts) and `Sheet` (src/ui/Sheet.tsx) have
  other users and STAY.
- The name-group list component is rendered only by ExpenseList. `groupByName`, `NameGroup`,
  `isUndecided`, `labelCollator` in src/domain/list.ts are used only by ExpenseList, that
  component and tests/domain/groupByName.test.ts. `displayLabel` in the same file is used by
  src/domain/categorize.ts and tests/domain/categorize.test.ts and STAYS.
- `resolveNameLevel` (src/domain/categorize.ts) is still called by `resolveCategory` in the same
  file: it STAYS, exported as today; only ExpenseList's import of it goes.
- `ChevronDownIcon` (src/ui/icons.tsx) is used only by the name-group list; `ChevronRightIcon`
  is used by SuggestionStrip and STAYS.
- es keys used only by removed code: view, viewRows, viewNames, timesCount, namesSummary,
  noTaggable, exportTags, exported, importTags, importTitle, importBody, dontImport,
  replaceTags, imported, importError, plus the module-private helper `tagCounts`. Keys
  namesCount and timesTotal are used by ReviewSheet and STAY; rowsSummary STAYS.
- src/features/categories/CategoryForm.dom.test.tsx has one test that clicks the removed
  "Por nombre" radio: 'from the group view writes the name rule for the group' (~line 277).
- src/ui/SegmentedControl.tsx stays (sort control and CategorySheet). CategorySheet.tsx,
  FilterBar.tsx and ReviewSheet.tsx are NOT modified (FilterBar's sortControl stays optional).
- Baseline at HEAD: 37 test files / 582 tests pass; typecheck and lint are clean.
- Node 26 is required: prefix every shell command with
  `export PATH=$HOME/.nvm/versions/node/v26.15.1/bin:$PATH;`.
</context>

<tasks>

<task type="auto">
  <name>Task 1: Remove tags export/import end to end (header, component, file module, strings, store action)</name>
  <files>src/App.tsx, src/features/tags/ExportImport.tsx, src/features/tags/ExportImport.dom.test.tsx, src/domain/tagsFile.ts, tests/domain/tagsFile.test.ts, tests/fixtures/tags-file.v1.json, src/i18n/es.ts, src/state/tagsStore.ts, src/domain/categorize.ts</files>
  <read_first>src/App.tsx (lines 1-20 and 90-120), src/i18n/es.ts (whole file), src/state/tagsStore.ts (lines 25-45 and 180-200), src/domain/categorize.ts (lines 60-80)</read_first>
  <action>
Per the user decision recorded as D-18 (written in Task 3), remove tags export/import (STOR-02) completely.

1. src/App.tsx: delete the import of `ExportImport` (line 11) and the `ExportImport` element inside the Header `actions` prop. Only the Categorías button remains, so pass it directly as `actions={<button ...>...</button>}` and drop the surrounding empty fragment (Biome's recommended noUselessFragments rule flags a single-child fragment). Keep the button's type, onClick, className and `{es.categoriesButton}` text byte-identical.
2. Delete with `git rm`: src/features/tags/ExportImport.tsx, src/features/tags/ExportImport.dom.test.tsx, src/domain/tagsFile.ts, tests/domain/tagsFile.test.ts, tests/fixtures/tags-file.v1.json. The src/features/tags directory disappears with them. Do NOT delete tests/fixtures/tags.v1.json (the store test uses it).
3. src/i18n/es.ts: delete line 3 (the type-only import from the tags-file module), the `tagCounts` helper together with its two comment lines above it (lines 28-36), and these keys of the `es` object: exportTags, exported, importTags, importTitle, importBody, dontImport, replaceTags, imported, and the whole importError object including its `satisfies` clause (lines 192-212). After the edit `confirmDelete: 'Eliminar categoría',` is the last key before the closing `};`.
4. src/state/tagsStore.ts: delete the `replaceTags` member of the store type and its implementation together with the two comment lines directly above it (the comment about one `set` for an imported file). Its only caller was the deleted component. Do NOT touch the persist options (name 'eb:tags', version, migrate, merge, partialize) or tagsDataSchema: tags already stored on the user's devices must keep loading.
5. src/domain/categorize.ts: in the comment above `resolveNameLevel`, the sentence that says rule ids come from storage or from a file now names a source that no longer exists; shorten it to "Rule ids come from storage, so lookups use Object.hasOwn ..." keeping the rest of the comment as is. No code change in this file.

Do not touch src/domain/tags.ts, shared/clock.ts or src/ui/Sheet.tsx (they have other users).
  </action>
  <verify>
    <automated>export PATH=$HOME/.nvm/versions/node/v26.15.1/bin:$PATH; test ! -e src/features/tags/ExportImport.tsx && test ! -e src/features/tags/ExportImport.dom.test.tsx && test ! -e src/domain/tagsFile.ts && test ! -e tests/domain/tagsFile.test.ts && test ! -e tests/fixtures/tags-file.v1.json && test -e tests/fixtures/tags.v1.json && ! grep -rnE 'tagsFile|tags-file|ExportImport|replaceTags|tagCounts|ParseFailure' src tests && [ "$(LC_ALL=C grep -cE '^  (exportTags|exported|importTags|importTitle|importBody|dontImport|replaceTags|imported|importError):' src/i18n/es.ts)" = 0 ] && npm run --silent typecheck && npx vitest run</automated>
  </verify>
  <done>
- The five files are gone; tests/fixtures/tags.v1.json still exists. [file-absence gate HEAD=all 5 exist EXPECT=none exist]
- `grep -rnE 'tagsFile|tags-file|ExportImport|replaceTags|tagCounts|ParseFailure' src tests` prints nothing. [HEAD=40 lines EXPECT==0]
- Anchored es key count for the nine export/import keys is 0. [HEAD=9 EXPECT==0]
- Typecheck passes and the full vitest run is green (fewer files than the 37 baseline, none failing).
  </done>
</task>

<task type="auto">
  <name>Task 2: Remove the Movimientos | Por nombre toggle and the group-by-name view; sort control always shown</name>
  <files>src/features/expenses/ExpenseList.tsx, src/features/expenses/NameGroupList.tsx, src/features/expenses/NameGroupList.dom.test.tsx, tests/domain/groupByName.test.ts, src/domain/list.ts, src/i18n/es.ts, src/ui/icons.tsx, src/features/categories/CategoryForm.dom.test.tsx</files>
  <read_first>src/features/expenses/ExpenseList.tsx (whole file), src/domain/list.ts (whole file), src/ui/icons.tsx (lines 55-75), src/features/categories/CategoryForm.dom.test.tsx (lines 1-40 and 270-300)</read_first>
  <action>
Per D-18 (written in Task 3), which reverses D-07 and D-08 and the group-view part of D-06, the list keeps only the rows view.

1. src/features/expenses/ExpenseList.tsx:
   - Imports: drop `resolveNameLevel` from the categorize import; change the list import to only `groupByMonth` and `sortExpenses`; drop the import of the name-group list component. Keep `categoryById`, `formatEur`, `monthLabel`, `useMemo`, `SegmentedControl` and `CategorySheet` (still used).
   - Delete the View type alias, the `view` useState, the `groupTarget` useState, the `groups` useMemo, and the render-time constants `namesTotalMinor`, `names` and `hasExpenses`. Keep `known`: the deleted-category filter fallback (WR-02) still derives from it.
   - Delete the view-switch segmented control element (the one whose legend is the es view string) that sits above FilterBar.
   - FilterBar props: `sortControl` is always the existing `SegmentedControl<SortBy>` element (remove the `names ? undefined :` branch, keep legend, value, options and onChange as they are). `summary` becomes: when `filtering`, `es.rowsSummary(shown.count, formatEur(shown.totalMinor))`, otherwise `null`.
   - The list body becomes a single ternary: `visible.length === 0` shows the existing no-match block (title, body, Limpiar filtros button) unchanged; otherwise `sortBy === 'amount'` shows the existing flat list, else the existing month sections. The no-taggable paragraph and the name-group list branch are removed.
   - Delete the whole `groupTarget !== null && (<CategorySheet .../>)` block. The per-row `target !== null` CategorySheet (scopeCount, Solo este | Todos, D-06) and the ReviewSheet block stay byte-identical.
   - Update the comment above the component only if it mentions the removed view (it currently does not; leave it).
   - Add no useEffect or useLayoutEffect (project React rule): this task only deletes state and derivations.
2. Delete with `git rm`: src/features/expenses/NameGroupList.tsx, src/features/expenses/NameGroupList.dom.test.tsx, tests/domain/groupByName.test.ts.
3. src/domain/list.ts: delete the `NameGroup` type with its three-line comment, `labelCollator`, `isUndecided`, and `groupByName` with its two-line comment, then delete the first line `import type { CategorizedRow, Resolved } from './categorize.ts';`, which is unused afterwards. Keep `MonthGroup`, `byId`, `newestFirst`, `sortExpenses`, `groupByMonth` and `displayLabel` (categorize.ts imports it) unchanged.
4. src/i18n/es.ts: delete the keys view, viewRows, viewNames, timesCount, namesSummary and noTaggable. Keep namesCount and timesTotal (ReviewSheet), rowsSummary, sortBy, sortDate, sortAmount, noMatchTitle, noMatchBody and clearFilters.
5. src/ui/icons.tsx: delete the `ChevronDownIcon` function (its only user was the deleted component). Keep `ChevronRightIcon`.
6. src/features/categories/CategoryForm.dom.test.tsx: delete the single test 'from the group view writes the name rule for the group' (it clicks the removed radio). The Todos path of creating a category from a row stays covered by 'creates a custom category from a row, applies it to the name, stores it and offers it next time'. If a helper or import in that file becomes unused, remove it (Biome reports it).

Do NOT modify src/ui/SegmentedControl.tsx, src/features/expenses/CategorySheet.tsx, src/features/expenses/FilterBar.tsx or src/features/expenses/ReviewSheet.tsx.
  </action>
  <verify>
    <automated>export PATH=$HOME/.nvm/versions/node/v26.15.1/bin:$PATH; test ! -e src/features/expenses/NameGroupList.tsx && test ! -e src/features/expenses/NameGroupList.dom.test.tsx && test ! -e tests/domain/groupByName.test.ts && ! grep -rnE 'NameGroup|groupByName|ChevronDownIcon|Por nombre' src tests && [ "$(LC_ALL=C grep -cE '^  (view|viewRows|viewNames|timesCount|namesSummary|noTaggable):' src/i18n/es.ts)" = 0 ] && grep -q 'SegmentedControl<SortBy>' src/features/expenses/ExpenseList.tsx && [ "$(grep -cE 'SegmentedControl<View>|legend=\{es\.view\}' src/features/expenses/ExpenseList.tsx)" = 0 ] && D=$(git diff HEAD -- src ':!*.test.*') && ! printf '%s\n' "$D" | grep -E '^\+.*(useEffect|useLayoutEffect)\(' && npm run --silent typecheck && npm run --silent lint && npx vitest run && npm run --silent build</automated>
  </verify>
  <done>
- The three files are gone. [file-absence gate HEAD=all 3 exist EXPECT=none exist]
- `grep -rnE 'NameGroup|groupByName|ChevronDownIcon|Por nombre' src tests` prints nothing. [HEAD=33 lines EXPECT==0]
- Anchored es key count for the six view keys is 0. [HEAD=6 EXPECT==0]
- ExpenseList keeps the SortBy segmented control and has no view-switch control. [SegmentedControl<SortBy> HEAD=1 EXPECT>=1; view control lines HEAD=2 EXPECT==0]
- No added effect lines in non-test src diff. [HEAD=0 EXPECT==0]
- Typecheck, Biome lint, the full vitest run and the Vite build all pass.
  </done>
</task>

<task type="auto">
  <name>Task 3: Record the removal in the planning docs (UAT, CONTEXT D-18, REQUIREMENTS, STATE)</name>
  <files>.planning/phases/02-categorize-expenses/02-UAT.md, .planning/phases/02-categorize-expenses/02-CONTEXT.md, .planning/REQUIREMENTS.md, .planning/STATE.md</files>
  <read_first>.planning/phases/02-categorize-expenses/02-UAT.md (whole file), .planning/phases/02-categorize-expenses/02-CONTEXT.md (lines 16-55), .planning/REQUIREMENTS.md (lines 20-45 and 95-115), .planning/STATE.md (lines 130-136)</read_first>
  <action>
Use Edit (scoped replacements) on every file; never rewrite a whole file.

1. .planning/phases/02-categorize-expenses/02-UAT.md:
   - Delete test 4 (the export-then-import check on the partner's phone) with its heading, expected and result lines.
   - Renumber test 5 (Refresh against the live tricount) to 4; its heading text stays the same apart from the number.
   - In test 1's expected line, drop the import sheet from the parenthesised list of sheets, so the list names only the tagging, review and Categorías sheets.
   - Summary: total 5 becomes 4 and pending 5 becomes 4; passed, issues, skipped, blocked stay 0. Leave the frontmatter and the Current Test block as they are.
2. .planning/phases/02-categorize-expenses/02-CONTEXT.md: after the D-17 bullet and before "### Claude's Discretion", add a subsection "### Rulings after execution (2026-12-30)" with one bullet: **D-18:** User decision 2026-12-30 (quick task 261230-olv): the "Movimientos | Por nombre" view toggle and the group-by-name view are removed, which supersedes D-07 and D-08, the group-view sentence of D-06, and the group-view mentions in D-11 and D-17; the list shows rows only, with the Fecha | Importe sort always visible. Tags export/import (STOR-02, the Export/import item under Claude's Discretion) is removed too; the user does not need it. Leave D-06, D-07, D-08, D-11, D-17 and the Claude's Discretion bullets themselves unedited (the record of what was decided stays).
3. .planning/REQUIREMENTS.md: on the EXP-04 bullet (line 26) and the STOR-02 bullet (line 43), wrap the requirement text after the bold ID in strikethrough and append " — Dropped 2026-12-30 by user decision (quick 261230-olv)". In the Traceability table change the Status cell of the EXP-04 row and the STOR-02 row from "Complete" to "Dropped (quick 261230-olv)". No other edits in this file.
4. .planning/STATE.md: in "### Blockers/Concerns", replace the "[Phase 2]:" Safari-eviction line with: "- [Phase 2]: Safari can evict localStorage after about 7 days without a visit; tags export/import was removed by user decision (quick 261230-olv), so tags live only in the browser until Phase 02.1 (sync tags to Tricount) ships". Touch nothing else in STATE.md (the orchestrator updates the Quick Tasks table itself).
  </action>
  <verify>
    <automated>F=.planning/phases/02-categorize-expenses/02-UAT.md; test -f "$F" && ! grep -q '^### 5\.' "$F" && [ "$(grep -c 'Export on one device' "$F")" = 0 ] && grep -q '^### 4\. Refresh against the live tricount' "$F" && grep -qx 'total: 4' "$F" && grep -qx 'pending: 4' "$F" && [ "$(grep -c 'Categorías, import' "$F")" = 0 ] && grep -q '^- \*\*D-18:\*\*' .planning/phases/02-categorize-expenses/02-CONTEXT.md && grep -qE '^\| EXP-04 \| Phase 2 \| Dropped' .planning/REQUIREMENTS.md && grep -qE '^\| STOR-02 \| Phase 2 \| Dropped' .planning/REQUIREMENTS.md && grep -q 'export/import was removed by user decision' .planning/STATE.md</automated>
  </verify>
  <done>
- UAT has 4 tests, no export/import test, the live-refresh test is number 4, total and pending are 4, and test 1 no longer lists an import sheet. ['### 5.' present HEAD=1 EXPECT==0; 'Export on one device' HEAD=1 EXPECT==0; '### 4. Refresh…' HEAD=0 EXPECT>=1; 'total: 4' and 'pending: 4' HEAD=0 EXPECT>=1 each; 'Categorías, import' HEAD=1 EXPECT==0]
- 02-CONTEXT.md has a D-18 bullet. [HEAD=0 EXPECT>=1]
- REQUIREMENTS.md traceability marks EXP-04 and STOR-02 Dropped. [HEAD=0 EXPECT>=1 each]
- STATE.md's Safari concern line no longer names export/import as the mitigation. [new phrase HEAD=0 EXPECT>=1]
  </done>
</task>

</tasks>

<threat_model>
## Trust Boundaries

| Boundary | Description |
|----------|-------------|
| user-picked file to browser app | The removed import read an untrusted JSON file into localStorage; after this plan no file input exists |
| localStorage to tags store | Stored eb:tags blobs stay validated by tagsDataSchema on load (unchanged) |

## STRIDE Threat Register

| Threat ID | Category | Component | Severity | Disposition | Mitigation Plan |
|-----------|----------|-----------|----------|-------------|-----------------|
| T-olv-01 | Tampering | src/features/tags (import path) | low | mitigate | The whole untrusted-file import path is deleted (Task 1), removing that input surface |
| T-olv-02 | Denial of Service | src/state/tagsStore.ts persist config | medium | mitigate | Task 1 forbids touching the persist name, version, migrate, merge and tagsDataSchema, so tags already stored on both phones keep loading; the tagsStore tests with tests/fixtures/tags.v1.json stay and must pass |
| T-olv-03 | Information Disclosure | localStorage eviction (Safari about 7 days) | low | accept | User chose to drop export/import; tags are browser-only until Phase 02.1 syncs them to Tricount (recorded in STATE.md, Task 3) |
</threat_model>

<verification>
Run from the repo root, after all three tasks:

- `export PATH=$HOME/.nvm/versions/node/v26.15.1/bin:$PATH; npm run --silent typecheck && npm run --silent lint && npx vitest run && npm run --silent build`
- `! grep -rnE 'tagsFile|tags-file|ExportImport|replaceTags|tagCounts|ParseFailure|NameGroup|groupByName|ChevronDownIcon|Por nombre' src tests`
- `git status --short` shows only the files listed in files_modified (deleted or modified).
</verification>

<success_criteria>
- Header: Categorías button only; no export or import control anywhere in the app.
- Expense list: no Vista toggle; the Fecha | Importe sort is always visible; tagging through the per-row sheet and the review sheet works as before.
- No orphaned code left: no tags-file module, no name-group component or domain grouping, no unused es keys, store action or icon.
- Stored tags format and persistence unchanged.
- Typecheck, lint, tests and build are green; planning docs describe the app as it now is.
</success_criteria>

<output>
Create `.planning/quick/261230-olv-remove-tags-export-import-and-the-movimi/261230-olv-SUMMARY.md` when done. List in it: files deleted, files modified, the confirmation that no useEffect/useLayoutEffect was added, and the final test count.
</output>
