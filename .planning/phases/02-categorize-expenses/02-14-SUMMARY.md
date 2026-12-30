---
phase: 02-categorize-expenses
plan: 14
subsystem: storage
tags: [export-import, tags-file, versioned-format, validation, a11y, tdd]
status: complete

requires:
  - phase: 02-categorize-expenses
    provides: "tagsDataSchema, knownCategoryIds, useTagsStore and the Header actions slot (02-05 to 02-13), Sheet dialog variant (02-08)"
provides:
  - "src/domain/tagsFile.ts: versioned v1 envelope, serializeTags, exportFileName, parseTagsFile (never throws), importCounts"
  - "Store action replaceTags(token, data), one set"
  - "ExportImport in the header actions row: 'Exportar etiquetas', 'Importar etiquetas', status line, error alert, replace confirmation"
  - "tests/fixtures/tags-file.v1.json pinning the export format"
affects: []

actuals:
  tokens: 60000
  basis: touched
  tasks: 2
  commits: 3

plan_head_before: 7e1cbe7ac7623b1e4dbfe81313d147bb1e64a633
plan_head_after: c5cd8131f2d9e9e2acd54f50a4e010642de47bc1
commits: 3

tech-stack:
  added: []
  patterns:
    - "One tags file contract: the file's data is validated with the same tagsDataSchema the store loads with, so an imported value can never be something a reload would drop"
    - "A timer started in a handler is cleaned up by a ref callback on an always-mounted control instead of an unmount effect"

key-files:
  created:
    - src/domain/tagsFile.ts
    - src/features/tags/ExportImport.tsx
    - src/features/tags/ExportImport.dom.test.tsx
    - tests/domain/tagsFile.test.ts
    - tests/fixtures/tags-file.v1.json
  modified:
    - src/state/tagsStore.ts
    - src/App.tsx
    - src/i18n/es.ts

key-decisions:
  - "The file carries only { customCategories, nameRules, exceptions, excluded }, built field by field, so the store's quarantine, the token, member names and amounts cannot reach it"
  - "The 1 MB cap is checked on file.size before reading and again on the UTF-8 bytes in parseTagsFile"
  - "A rule or exception pointing to an id that is neither predefined, 'none' nor defined in the file is refused as 'dangling', including an unknown std: id"
  - "Import replaces the active tricount's tags only; other tricounts are untouched"

requirements-completed: [STOR-02, STOR-01]

coverage:
  - id: D1
    description: "'Exportar etiquetas' in the header downloads expenses-bridge-tags-YYYY-MM-DD.json holding the v1 envelope with this tricount's categories, rules, exceptions and exclusions, and shows 'Etiquetas exportadas' for 4 s"
    requirement: STOR-02
    verification:
      - kind: automated_ui
        ref: "src/features/tags/ExportImport.dom.test.tsx#ExportImport export (STOR-02) > downloads the dated tags file and shows the status for 4 s"
        status: pass
      - kind: unit
        ref: "tests/domain/tagsFile.test.ts#serializeTags and exportFileName (STOR-02) > writes the committed v1 envelope for the synthetic tags"
        status: pass
    human_judgment: false
  - id: D2
    description: "The exported file holds no share token, member name or amount"
    requirement: STOR-02
    verification:
      - kind: unit
        ref: "tests/domain/tagsFile.test.ts#serializeTags and exportFileName (STOR-02) > holds no share token, member name or amount"
        status: pass
    human_judgment: false
  - id: D3
    description: "A valid file opens the confirmation with the counts and singulars; No importar and a backdrop tap write nothing; Reemplazar etiquetas replaces this tricount's tags in one write and shows 'Etiquetas importadas: ...' for 4 s"
    requirement: STOR-02
    verification:
      - kind: automated_ui
        ref: "src/features/tags/ExportImport.dom.test.tsx#ExportImport import (STOR-02) > opens the confirmation with the counts and writes nothing on No importar"
        status: pass
      - kind: automated_ui
        ref: "src/features/tags/ExportImport.dom.test.tsx#ExportImport import (STOR-02) > writes nothing when the backdrop closes the dialog"
        status: pass
      - kind: automated_ui
        ref: "src/features/tags/ExportImport.dom.test.tsx#ExportImport import (STOR-02) > replaces this tricount only on Reemplazar etiquetas and shows the result for 4 s"
        status: pass
    human_judgment: false
  - id: D4
    description: "Each bad file (not JSON, wrong shape, over 1 MB, newer version, dangling rule) shows its own alert with 'Cerrar', opens no dialog and leaves the stored tags unchanged; the over-size file is never read"
    requirement: STOR-02
    verification:
      - kind: automated_ui
        ref: "src/features/tags/ExportImport.dom.test.tsx#ExportImport import (STOR-02) > refuses a file over 1 MB without reading it"
        status: pass
      - kind: automated_ui
        ref: "src/features/tags/ExportImport.dom.test.tsx#ExportImport import (STOR-02) > shows an alert for 0, opens no dialog and keeps the tags"
        status: pass
      - kind: unit
        ref: "tests/domain/tagsFile.test.ts#parseTagsFile (STOR-02, STOR-01) > names a file from a newer app version, whatever else it holds"
        status: pass
    human_judgment: false
  - id: D5
    description: "The importer enforces the shared v1 schema: label of 41 code points refused, 40 accepted; '__proto__' dropped and 'constructor' kept; unknown category ids refused; parseTagsFile never throws (STOR-01)"
    requirement: STOR-01
    verification:
      - kind: unit
        ref: "tests/domain/tagsFile.test.ts#parseTagsFile (STOR-02, STOR-01) > refuses a label of 41 code points but accepts 40"
        status: pass
      - kind: unit
        ref: "tests/domain/tagsFile.test.ts#parseTagsFile (STOR-02, STOR-01) > drops a __proto__ key and keeps constructor as an own key"
        status: pass
      - kind: unit
        ref: "tests/domain/tagsFile.test.ts#parseTagsFile (STOR-02, STOR-01) > refuses a rule or an exception that points to an unknown custom category"
        status: pass
      - kind: unit
        ref: "tests/domain/tagsFile.test.ts#parseTagsFile (STOR-02, STOR-01) > never throws, whatever the text"
        status: pass
    human_judgment: false
  - id: D6
    description: "Export then import reproduces the same tags on another tricount; importing the same file twice gives the same tags; a second read cannot start while one is in progress"
    requirement: STOR-02
    verification:
      - kind: automated_ui
        ref: "src/features/tags/ExportImport.dom.test.tsx#ExportImport import (STOR-02) > round-trips an export into another tricount"
        status: pass
      - kind: automated_ui
        ref: "src/features/tags/ExportImport.dom.test.tsx#ExportImport import (STOR-02) > importing the same file twice leaves deep-equal tags"
        status: pass
      - kind: automated_ui
        ref: "src/features/tags/ExportImport.dom.test.tsx#ExportImport import (STOR-02) > disables Importar etiquetas while a file is being read"
        status: pass
      - kind: unit
        ref: "tests/domain/tagsFile.test.ts#parseTagsFile (STOR-02, STOR-01) > parses the same text to deep-equal data, and exports re-import cleanly"
        status: pass
    human_judgment: false
  - id: D7
    description: "End-of-phase iPhone Safari check: file save via the Share sheet and import from Archivos on the partner's phone, plus the sheet, keyboard and truncation checks of the whole phase at 375px"
    requirement: STOR-02
    verification: []
    human_judgment: true
    rationale: "Native file picker, Share sheet, Safari storage and layout on a real phone cannot be asserted in jsdom; the plan assigns it to the end-of-phase human check."
---

# Phase 2 Plan 14: Export and Import Tags Summary

**The header gets 'Exportar etiquetas' (a dated v1 JSON file with this tricount's categories, name rules, exceptions and exclusions, and no token, names or amounts) and 'Importar etiquetas' (a file validated with the store's own Zod schema, a specific alert for each bad file, and a replace confirmation that states the counts), so tags survive Safari storage eviction and can be copied to the partner's phone.**

## Performance

- **Duration:** about 3 min by the shell clock (start 2026-12-30T16:24:19Z, end 16:27:12Z)
- **Tasks:** 2 (1 tracer, 1 TDD)
- **Files:** 5 created, 3 modified

## Accomplishments

- `serializeTags(tags, exportedAt)` writes `{ app: 'expenses-bridge', kind: 'tags', version: 1, exportedAt, data }` with `data` built from exactly four fields; `exportFileName(today)` gives `expenses-bridge-tags-YYYY-MM-DD.json`. The format is pinned by `tests/fixtures/tags-file.v1.json`.
- `parseTagsFile(text)` returns `{ ok: true, data }` or one of five reasons (`too-large` on UTF-8 bytes, `unreadable`, `newer-version`, `shape`, `dangling`), in that order, and never throws. The `data` schema is the store's `tagsDataSchema`, so caps, id and color formats and the `__proto__` drop come for free.
- `ExportImport` sits next to 'Categorías' in the header actions row. Export runs from the click handler through the injectable `download` (default `downloadText`, the only Blob and `<a download>` code). Import is a hidden `<input type="file" accept="application/json,.json">`; the button is disabled while the file is read; a file over 1 MB is refused from `file.size` without being read.
- A valid file opens a dialog with the counts and singulars; only 'Reemplazar etiquetas' calls `replaceTags(token, data)` (one `set`), then a 4 s status line. 'No importar', Escape and a backdrop tap write nothing.

## Task Commits

1. **Task 1: Tracer, export from the header to a versioned file** - `dbeb742` (feat)
2. **Task 2 RED: failing tests for importing a tags file** - `2ac22f1` (test)
3. **Task 2 GREEN: import after a confirmation, with a message for every bad file** - `c5cd813` (feat)

## Deviations from Plan

None - plan executed exactly as written. Verification used the full `npx vitest run`, `npm run -s typecheck`, `npx biome check .` and `npm run -s check:bundle` under Node 26 (the plan's `--project` and `source ~/.nvm/nvm.sh` forms were replaced as the orchestrator instructed). At the Task 2 RED run all 11 new unit tests failed with `parseTagsFile is not a function` and 11 of the 12 DOM tests failed on the missing file input (the export test from Task 1 still passed), so RED reflected the missing behavior, not a syntax or fixture fault; the plan is `type: execute`, so `gsd_run check tdd-red-evidence` was not used. Two small additions beyond the listed cases: a backdrop-tap test and an unknown `std:` id case for 'dangling'.

## Verification

- `npx vitest run`: 556 passed (36 files). `npm run -s typecheck`: clean. `npx biome check .`: clean. `npm run -s check:bundle`: built, "clean (3 files, 9 needles)".
- Acceptance criteria: `export function serializeTags`, `expenses-bridge-tags-`, `Etiquetas exportadas`, `<ExportImport` and the fixture present (Task 1); `Reemplazar etiquetas`, `export function parseTagsFile`, `accept="application/json,.json"`, `replaceTags` in the store (2 matches) and no `dangerouslySetInnerHTML` in `src` (Task 2). All pass.
- Tracer gate: the Task 1 verify (export end to end) passed before the import task started.
- The end-of-phase iPhone Safari check from the plan is a human step and was not run here (see coverage D7).

## TDD Gate Compliance

Task 2: `test(02-14)` `2ac22f1` failed on the planned behavior, followed by `feat(02-14)` `c5cd813` green. Task 1 is a tracer committed as one `feat` with its tests.

## useEffect review

No `useEffect` or `useLayoutEffect` was added: `git diff 521582b -- src ':!*.test.*' | grep -E '^\+.*\b(useEffect|useLayoutEffect)\('` returns nothing. File reading runs in the input's `onChange` handler, export and the status timer in click handlers, and the pending import and the alert are plain `useState`. The one external system is the browser timer: it is started in the handler that shows a status, and a ref callback on the always-mounted export button clears it on unmount (the same ref-cleanup approach `Sheet` uses), so no effect is needed.

## Known Stubs

None.

## Threat Flags

None. T-02-15 to T-02-18 are mitigated: validation before any write (byte cap, try/catch, shared Zod schema, referential check), a confirmation that states what is lost with only 'Reemplazar etiquetas' writing in one `set`, and an export built from the tags alone with a test that asserts the token, names and amounts are absent. Imported labels render as React text nodes only.

## Self-Check: PASSED

- FOUND: src/domain/tagsFile.ts, src/features/tags/ExportImport.tsx, src/features/tags/ExportImport.dom.test.tsx, tests/domain/tagsFile.test.ts, tests/fixtures/tags-file.v1.json
- FOUND: commits dbeb742, 2ac22f1, c5cd813
- Coverage self-check run below.
