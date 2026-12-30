---
phase: 02-categorize-expenses
plan: 05
subsystem: storage
tags: [zod, zustand, persist, localstorage, migration, backup]

requires:
  - phase: 02-categorize-expenses
    provides: "useTagsStore with persist 'eb:tags' v1 and a shape-only merge, TagsData, EMPTY_TAGS (plans 02-02, 02-03)"
provides:
  - "tagsDataSchema: Zod 4 schema of one tricount's persisted entry (bounded lengths, caps, label counted in code points, excluded defaults to [])"
  - "mergeStoredTags(persisted, port, stampMs): per-token validation; invalid entries are copied to eb:tags-backup:<key>:<epochMs> and dropped, a broken blob is copied whole to eb:tags-backup:all:<epochMs>"
  - "persist migrate step for version 1 (identity) and the committed fixture tests/fixtures/tags.v1.json"
affects: [02-11 custom categories, 02-14 tags import, 03 excluded entries]

actuals:
  tokens: 30000
  tasks: 2
  commits: 4

tech-stack:
  added: []
  patterns:
    - "Validating persist merge: safeParse per entry, backup then drop, never throw"
    - "Backup stamp reads the clock only when native Temporal exists, so module load never requires Temporal"
    - "Committed synthetic fixture pins a persisted format; a version bump needs a migrate step and a new fixture"

key-files:
  created:
    - tests/storage/tagsStore.test.ts
    - tests/fixtures/tags.v1.json
  modified:
    - src/domain/tags.ts
    - src/state/tagsStore.ts

key-decisions:
  - "Tricount-token keys and entry shape are validated on every load; a failing entry is backed up under eb:tags-backup:<key>:<epochMs> instead of being reset"
  - "backupStamp returns 0 when globalThis.Temporal is undefined: the store hydrates before main.tsx checks Temporal (D-23), and the stamp only names a backup key"
  - "v1 migrate is the identity step; later versions add theirs next to a new committed fixture"

patterns-established:
  - "Per-key validation with backup for any persisted map keyed by untrusted text"

requirements-completed: [STOR-01]

coverage:
  - id: D1
    description: "A stored entry that fails the schema is copied verbatim to eb:tags-backup:<key>:<epochMs> and dropped while other tokens' entries load; a blob whose byToken is not a plain object is backed up whole under eb:tags-backup:all:<epochMs>; undefined, null and a string return {} with no write"
    requirement: STOR-01
    verification:
      - kind: unit
        ref: "tests/storage/tagsStore.test.ts#keeps a valid entry and backs up and drops an invalid one"
        status: pass
      - kind: unit
        ref: "tests/storage/tagsStore.test.ts#backs up the whole blob when byToken is not a plain object"
        status: pass
      - kind: unit
        ref: "tests/storage/tagsStore.test.ts#returns {} with no write for undefined, null and a string"
        status: pass
    human_judgment: false
  - id: D2
    description: "The committed v1 fixture loads with equal data and no backup, and the persist options carry version 1 with a migrate step"
    requirement: STOR-01
    verification:
      - kind: unit
        ref: "tests/storage/tagsStore.test.ts#loads the committed v1 fixture with equal data and no backup"
        status: pass
      - kind: unit
        ref: "tests/storage/tagsStore.test.ts#carries version 1 and a migrate step in the persist options"
        status: pass
    human_judgment: false
  - id: D3
    description: "Share-token keys are case-exact, a key that is not a valid token is backed up and dropped, '__proto__' rule keys are dropped and 'constructor' kept as an own key"
    requirement: STOR-01
    verification:
      - kind: unit
        ref: "tests/storage/tagsStore.test.ts#keeps share tokens that differ only in case as separate entries"
        status: pass
      - kind: unit
        ref: "tests/storage/tagsStore.test.ts#backs up and drops a key that is not a valid share token"
        status: pass
      - kind: unit
        ref: "tests/storage/tagsStore.test.ts#drops a __proto__ rule key and keeps constructor as an own key"
        status: pass
    human_judgment: false
  - id: D4
    description: "Merging the same blob twice is deep-equal with no backup; an entry without excluded loads with []"
    requirement: STOR-01
    verification:
      - kind: unit
        ref: "tests/storage/tagsStore.test.ts#is idempotent: merging a merge result again is deep-equal and writes no backup"
        status: pass
      - kind: unit
        ref: "tests/storage/tagsStore.test.ts#loads an entry without excluded with []"
        status: pass
    human_judgment: false
  - id: D5
    description: "A custom label of 1 to 40 code points is valid (emoji counted as one), 41 is rejected; loading the store never requires Temporal"
    requirement: STOR-01
    verification:
      - kind: unit
        ref: "tests/storage/tagsStore.test.ts#keeps a custom label of 40 code points that includes an emoji"
        status: pass
      - kind: unit
        ref: "tests/storage/tagsStore.test.ts#rejects a custom label of 41 code points"
        status: pass
      - kind: unit
        ref: "src/main.dom.test.tsx (no-Temporal module load guard)"
        status: pass
    human_judgment: false
  - id: D6
    description: "Store actions update state in the node project with no storage, and tagsFor of an unknown token returns EMPTY_TAGS by identity"
    requirement: STOR-01
    verification:
      - kind: unit
        ref: "tests/storage/tagsStore.test.ts#updates state and returns EMPTY_TAGS by identity for an unknown token"
        status: pass
    human_judgment: false
  - id: D7
    description: "With the app open in two tabs the tab that persists last owns the whole eb:tags blob (no cross-tab merge), and a throwing storage write never reaches the UI"
    requirement: STOR-01
    verification: []
    human_judgment: true
    rationale: "Cross-tab behavior needs two real browser tabs; the plan marks it a backstop check. The never-throw write path is browserStorage's existing try/catch (Phase 1)."

duration: 12min
completed: 2026-12-30
status: complete
commits: 4
plan_head_before: e80488977dfc6b7b7ed051e3f8a4bc5cbe965c18
plan_head_after: 3fc2d373129ea4d50a63e9fd36c96ef7bcea3165
---

# Phase 02 Plan 05: Validated, versioned tags storage Summary

**The 'eb:tags' blob is validated per tricount with Zod on every load: a broken entry is copied to an eb:tags-backup:<key>:<epochMs> key instead of vanishing, other tricounts still load, and the v1 shape is pinned by a committed fixture and a migrate step.**

## Performance

- **Duration:** 12 min
- **Tasks:** 2
- **Files modified:** 4

## Accomplishments
- `tagsDataSchema` bounds one tricount's entry: `cus:<uuid>` ids, palette colors, labels of 1 to 40 code points (the form's count), rule maps with length caps, `excluded` capped and defaulting to `[]`.
- `mergeStoredTags` replaces the shape-only merge: undefined, null and non-objects give `{}` with no write; a non-plain `byToken` is backed up whole; each entry whose key fails `isValidToken` or the schema is backed up and dropped.
- `backupStamp` reads the clock only when `globalThis.Temporal` exists, so importing the store before `src/main.tsx` checks Temporal still works (`src/main.dom.test.tsx` passes).
- Persist options carry `version: 1` and an identity `migrate`, guarded by `tests/fixtures/tags.v1.json`.
- Case-exact token keys, `__proto__` dropped and `constructor` kept, idempotent merge, and the store actions in the node project are covered by tests.

## Task Commits

1. Task 1 (tracer) RED: `aa6729c` test
2. Task 1 GREEN: `b8c9651` feat (schema and validating merge)
3. Task 2 RED: `a966fa8` test (fixture and guarantees)
4. Task 2 GREEN: `3fc2d37` feat (migrate step)

The tracer gate: `<verify>` is automated only and `human_verify_mode` is `end-of-phase`, so the full suite, typecheck and lint were re-run (all green) and execution continued to Task 2.

## Deviations from Plan

None - plan executed exactly as written. The plan-02-04 tracer test that saves and restores `eb:tags` around `rehydrate()` still passes with the new merge.

## React Effects

No `useEffect` or `useLayoutEffect` added (the `git diff 521582b -- src ':!*.test.*'` grep returns nothing). The plan touches only domain and store modules.

## Known Stubs

None.

## Threat Flags

None. T-02-03 (corrupted or hand-edited storage) is mitigated as planned: per-token validation with caps, `isValidToken` keys, backup then drop, never-throwing port, no Temporal at module load.

## Verification

- `npx vitest run`: 346 passed (baseline 332 + 14 new), Node 26
- `npm run -s typecheck`: clean
- `npx biome check .`: clean
- `npx vitest run --project dom src/main.dom.test.tsx`: 5 passed
- Acceptance greps: `eb:tags-backup:` in tagsStore.ts (4), `tagsDataSchema` in tags.ts (1), `typeof globalThis.Temporal` (1), `migrate` (2), fixture file present

## Next

Ready for the next plan in wave 4/5.

## Self-Check: PASSED

Files tests/storage/tagsStore.test.ts, tests/fixtures/tags.v1.json, src/domain/tags.ts, src/state/tagsStore.ts exist; commits aa6729c, b8c9651, a966fa8, 3fc2d37 are ancestors of HEAD.

## Post-Plan Fixes (security review, 2026-12-30)

Two findings from the automated security review were fixed after this plan closed:

- `e74ff35`: `tagsDataSchema` no longer caps `nameRules`/`exceptions` **keys**. The writers (`assignName`, `setException`) cannot bound them, because descriptions and ids have no upstream length limit, so one long description used to invalidate and drop a whole tricount's tags on reload. The value caps are unchanged.
- `7d41263`: a broken entry is dropped only after its backup reads back. If the backup can't be confirmed, the raw entry goes into a persisted `quarantine` field (written only when non-empty) and is retried on every load. **The backup key format changed** from `eb:tags-backup:<key>:<epochMs>` (described above) to `eb:tags-backup:<label>:<fnv1a-32 hex of content>`, so the same broken value is only backed up once. `mergeStoredTags(persisted, port)` now returns `{ byToken, quarantine }`.

Tests: 346 → 357.
