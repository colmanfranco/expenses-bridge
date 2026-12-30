# Phase 2: Categorize Expenses - Pattern Map

**Mapped:** 2026-12-30
**Files analyzed:** 30 new/modified
**Analogs found:** 24 / 30 (all analog paths verified git-tracked)

## File Classification

| New/Modified File | Role | Data Flow | Closest Analog | Match |
|---|---|---|---|---|
| `shared/snapshot.ts` (mod) | schema | transform | itself | exact |
| `server/project.ts` (mod) | service | transform | itself (`entries.push` block) | exact |
| `tests/fixtures/synthetic-{registry,snapshot}.json` (mod) | fixture | - | themselves | exact |
| `src/domain/normalize.ts` (mod) | domain | transform | itself (`LedgerRow`, `rows.push`) | exact |
| `src/domain/names.ts` | utility | transform | `src/domain/money.ts` / `format.ts` (pure helpers) | role |
| `src/domain/categories.ts` | config | - | `normalize.ts` top-of-file policy constants (lines 4-14) | role |
| `src/domain/suggest.ts` | utility | transform | `normalize.ts` `KIND_BY_TYPE` table + lookup | partial |
| `src/domain/categorize.ts` | domain | transform | `normalize.ts` | role |
| `src/domain/tags.ts` | domain (reducers) | CRUD | `src/domain/list.ts` (pure, returns new arrays) | role |
| `src/domain/tagsFile.ts` | utility | file-I/O | `src/storage/snapshotCache.ts` (envelope + safeParse) | role |
| `src/domain/filter.ts` | utility | transform | `src/domain/list.ts` | exact |
| `src/domain/list.ts` (mod, `groupByName`) | utility | transform | itself (`groupByMonth`) | exact |
| `src/state/tagsStore.ts` | store | CRUD | `src/state/appStore.ts` | exact |
| `src/features/expenses/ExpenseRow.tsx` (mod) | component | request-response | itself | exact |
| `src/features/expenses/ExpenseList.tsx` (mod) | component | event-driven | itself | exact |
| `CategoryPill.tsx`, `FilterBar.tsx`, `SuggestionStrip.tsx`, `NameGroupList.tsx` | component | event-driven | `ExpenseList.tsx` toggle buttons / `ExpenseRow.tsx` badge | role |
| `CategorySheet.tsx`, `ReviewSheet.tsx`, `src/ui/Sheet.tsx` | component | event-driven | none (native `<dialog>`) | none |
| `src/features/categories/CategoriesScreen.tsx` | component | CRUD | `ExpenseList.tsx` + `PasteBox.tsx` (form) | partial |
| `src/features/tags/ExportImport.tsx` | component | file-I/O | none | none |
| `src/features/expenses/Header.tsx` (mod, entry points) | component | event-driven | itself (user has uncommitted edits; read as-is) | exact |
| `src/i18n/es.ts` (mod) | config | - | itself | exact |
| `src/test-setup.ts` (mod, dialog shim) | config | - | itself (1 line today) | exact |
| `tests/domain/*.test.ts` (new) | test | - | `tests/domain/ledger.test.ts` | exact |
| `tests/domain/suggest.real.test.ts` | test | - | `tests/domain/reconcile.real.test.ts` | exact |
| `tests/storage/tagsStore.test.ts` | test | - | `tests/storage/snapshotCache.test.ts` | role |
| `src/**/*.dom.test.tsx` (new) | test | - | `ExpenseList.dom.test.tsx` | exact |

## Pattern Assignments

### `shared/snapshot.ts` + `server/project.ts` (contract change, lockstep)

**Analog:** themselves. Add inside the entries object (shared/snapshot.ts lines 11-19), after `payerUuid: z.string(),`:
```typescript
category: z.string().default(''),
categoryCustom: z.string().default(''),
```
In `server/project.ts` lines 77-85 `entries.push({...})` add after `payerUuid: payerOf(value),`:
```typescript
category: str(value.category),
categoryCustom: str(value.category_custom),
```
Update the comment at project.ts lines 39-41 (it says category is NOT copied). Note: `z.infer` output type makes the fields required, so `entry()` helpers in tests (`tests/domain/ledger.test.ts` lines 22-33) and any `Snapshot['entries'][number]` literals need the two fields. Update both synthetic fixtures in one commit (`tests/server/project.test.ts` deep-equals them). `snapshotCache.ts` needs no change (`envelopeSchema` embeds `snapshotSchema`, `.default('')` keeps old caches valid).

### `src/domain/normalize.ts` (mod)

**Analog:** itself. Extend `LedgerRow` (lines 18-33) with `nameKey: string` and `tricount: { standard: string; custom: string }`; populate in `rows.push` (lines 143-153):
```typescript
rows.push({
  id: entry.id,
  ...when,
  name: entry.description.trim() || '(sin concepto)',
  // add: nameKey: nameKey(name), tricount: { standard: entry.category, custom: entry.categoryCustom },
  amountMinor, kind, status: entry.status,
  payerName: memberNamesByUuid.get(entry.payerUuid) ?? '—',
  counts, excludedReason: reason,
});
```
Imports use `.ts` extensions and relative paths (`import { parseDecimalToMinor } from './money.ts';`). Test helper `row()` in `tests/domain/ledger.test.ts` line 35 must gain the new fields.

### `src/domain/categories.ts`, `names.ts`, `suggest.ts`, `categorize.ts`

**Analog:** `normalize.ts` (exported constant tables with a policy comment, plain-record lookup, pure functions, no React/DOM). Table style (lines 54-58):
```typescript
const KIND_BY_TYPE: Record<string, Kind> = { NORMAL: 'expense', INCOME: 'income', BALANCE: 'transfer' };
...
const kind = KIND_BY_TYPE[entry.typeTransaction] ?? 'unknown';
```
Caution: this lookup style is unsafe for user-derived keys. For `nameRules`/`exceptions` use `Object.hasOwn` (same guard already used in `src/i18n/es.ts` `errorMessage`: `Object.hasOwn(messages, code) ? messages[code] : ...`). Use the RESEARCH Code Examples verbatim for `nameKey`, `labelKey`, `suggestCategory`, `TRICOUNT_MAP`, `resolveCategory`. Clocks and Temporal: no `Temporal.Now` inside pure functions (see `shared/clock.ts`, `src/hooks/useNow.ts` for injection).

### `src/domain/tags.ts` (reducers), `src/domain/filter.ts`, `list.ts` `groupByName`

**Analog:** `src/domain/list.ts`. Pattern: pure, always return a new array/object, never mutate input, explicit tie-breaks (lines 5-20), group via `Map` then map to result objects (lines 24-38):
```typescript
export function groupByMonth(rows: readonly LedgerRow[]): MonthGroup[] {
  const groups = new Map<string, LedgerRow[]>();
  for (const row of sortExpenses(rows, 'date')) {
    const group = groups.get(row.month);
    if (group) group.push(row); else groups.set(row.month, [row]);
  }
  return [...groups.entries()].sort(...).map(([month, monthRows]) => ({
    month,
    totalMinor: monthRows.reduce((sum, row) => sum + (row.counts ? row.amountMinor : 0), 0),
    rows: monthRows,
  }));
}
```
Copy for `groupByName`: total sums only `row.counts`; accept `readonly` inputs; deterministic tie-breaks (`Intl.Collator('es')`). Reducers write maps with spread + computed key (`{ ...rules, [key]: id }`), never `obj[key] = v`.

### `src/state/tagsStore.ts`

**Analog:** `src/state/appStore.ts` (lines 1-42). Copy:
```typescript
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { browserStorage } from '../storage/browserStorage.ts';

export const useAppStore = create<AppState>()(
  persist(
    (set) => ({ ... }),
    {
      name: 'eb:app',            // -> 'eb:tags'
      version: 1,
      storage: createJSONStorage(() => browserStorage),
      partialize: (state) => ({ activeToken: state.activeToken }),   // -> { byToken }
      merge: (persistedState, currentState) => {   // called on first visit with undefined
        const stored = typeof persistedState === 'object' && persistedState !== null ? (persistedState as {...}).activeToken : null;
        ...
        return { ...currentState, activeToken };
      },
    },
  ),
);
```
Replace the hand `typeof` check with a Zod `safeParse` per token entry (back up invalid raw JSON to `eb:tags-backup:<token>:<ms>`). Add `migrate: (state) => state`. Selector: module-level frozen `EMPTY_TAGS` for `s.byToken[token] ?? EMPTY_TAGS`.

### `src/domain/tagsFile.ts` (export/import schema)

**Analog:** `src/storage/snapshotCache.ts` lines 10-13, 23-44: versioned envelope with `z.literal(1)`, `JSON.parse` in try/catch, then `safeParse`, never throw:
```typescript
const envelopeSchema = z.object({ v: z.literal(1), data: z.object({...}) });
try { parsedJson = JSON.parse(raw); } catch { ...return null; }
const parsed = envelopeSchema.safeParse(parsedJson);
if (!parsed.success) { ...return null; }
```
For import return a discriminated result (`{ok:true,data}|{ok:false,reason}`) so the UI shows specific Spanish messages (newer version, too large, dangling ids). Schema shape: RESEARCH Pattern 7.

### `src/features/expenses/ExpenseRow.tsx` (mod)

**Analog:** itself. Badge map and layout (lines 5-11, 17-29). The slot for the pill is the comment at line 19 (`The name leaves room beside it for the Phase 2 category pill`), inside the `flex min-w-0 items-baseline gap-2` span, next to the `excludedReason` badge span (`shrink-0 rounded bg-gray-200 px-1.5 py-0.5 text-xs text-gray-700`). Keep untrusted text as React text nodes. Rows with `kind !== 'expense'` render no pill (D-11). Props change from `{ row }` to also take resolved category + `onTag`.

### `src/features/expenses/ExpenseList.tsx` (mod)

**Analog:** itself. Toggle buttons pattern (lines 19-40) to copy for the "Movimientos | Por nombre" segmented control:
```tsx
<button key={by} type="button" aria-pressed={sortBy === by} onClick={() => setSortBy(by)}
  className={`rounded border px-2 py-1 ${sortBy === by ? 'border-black bg-black text-white' : 'border-gray-300'}`}>
```
State is `useState`; derived data (filter -> categorize -> group) via `useMemo`, no `useEffect`. The `ledger.rows.length === 0` early return (line 15) precedes hooks: when adding hooks, move them above the early return. Month headers: `sticky top-0 border-b border-gray-200 bg-white py-1 font-semibold`.

### `Header.tsx` (mod: "Categorías" and export/import entry points)

**Analog:** itself (uncommitted edits present; double quotes in current working copy vs single quotes elsewhere, formatting is Biome's call, do not reformat). Add buttons in the action row (lines 69-90) using the link style `text-blue-700 underline` or the bordered button style `rounded border border-gray-300 px-2 py-1`. Props are an explicit `Props` type with `onX(): void` callbacks (lines 10-23).

### Sheet pieces (`src/ui/Sheet.tsx`, `CategorySheet`, `ReviewSheet`) and `ExportImport`

No analog in codebase (no dialogs, no file I/O). Use RESEARCH Pattern 8 (native `<dialog>`, `showModal()` from ref callback) and Pattern 7 (Blob download in one tiny `downloadText` function). Test shim goes in `src/test-setup.ts`, which currently is only `import '@testing-library/jest-dom/vitest';`.

### `CategoriesScreen.tsx` (form inputs)

Partial: look at `src/features/setup/PasteBox.tsx` for the existing input/form + `es` copy conventions (not read in detail here; planner should open it). Inputs use `text-base` (iOS zoom).

### Tests

- Domain: `tests/domain/ledger.test.ts` lines 1-40: `import { ... } from 'vitest'`, `snapshotSchema.parse(syntheticFixture)`, local `entry()` / `row()` / `withEntries()` factory helpers with `Partial<...>` overrides. Copy this for new `names/suggest/categorize/tags/filter` tests (table-driven).
- Real-data gated: `tests/domain/reconcile.real.test.ts` lines 10-22: `existsSync(.private/snapshot.json)`, `describe.skipIf(!available)`, assertions only, nothing printed. Use for the suggestion coverage-ratio test (embed no real names).
- DOM: `src/features/expenses/ExpenseList.dom.test.tsx` lines 1-28: `render`, `userEvent.setup()`, `afterEach(cleanup)`, `rowNamed()` helper via `within(li)`; `inline(entries)` builds a ledger from synthetic entries. Node-project tests match `tests/**/*.test.ts`, dom project `src/**/*.dom.test.tsx`.
- Storage: model `tests/storage/tagsStore.test.ts` on `tests/storage/snapshotCache.test.ts` (StoragePort fake).

## Shared Patterns

### Spanish strings
**Source:** `src/i18n/es.ts` (`export const es = {...}` with function entries like `es.paidBy(name)`, `es.totalSpent(...)`; `messages` record guarded by `Object.hasOwn`). **Apply to:** every new component; all copy fixed in CONTEXT/UI-SPEC goes here. `tests/i18n/es.test.ts` exists and may constrain additions.

### Never-throwing storage
**Source:** `src/storage/browserStorage.ts` (passed to `createJSONStorage(() => browserStorage)`); `snapshotCache.writeSnapshot` returns false instead of throwing. **Apply to:** `tagsStore`, backup writes.

### Imports and module style
Relative imports with explicit `.ts`/`.tsx` extensions; `import type` for types; shared contracts from `../../shared/*.ts`. Biome formats.

### Prototype-key safety
**Source:** `src/i18n/es.ts` `errorMessage` (`Object.hasOwn`). **Apply to:** all reads of `nameRules`, `exceptions`, `TRICOUNT_MAP`.

### Untrusted text rendering
**Source:** `ExpenseRow.tsx` header comment (React text nodes only). **Apply to:** category labels, names, import file content.

### Injected clock
**Source:** `shared/clock.ts`, `Header.tsx` `clock?: () => number` prop and `useNow`. **Apply to:** period filter presets and export filename (pass `today`, no `Temporal.Now` in pure code; fake timers do not move Temporal).

## No Analog Found

| File | Role | Data Flow | Reason |
|---|---|---|---|
| `src/ui/Sheet.tsx`, `CategorySheet.tsx`, `ReviewSheet.tsx` | component | event-driven | No modal/dialog exists; use RESEARCH Pattern 8 |
| `src/features/tags/ExportImport.tsx` | component | file-I/O | No download/upload code; use RESEARCH Pattern 7 |
| `src/domain/suggest.ts` table logic | utility | transform | Only loose analog (`KIND_BY_TYPE`); use RESEARCH Pattern 6 |
| Segmented control, filter bar | component | event-driven | Only the sort toggle buttons exist (copy that styling) |

## Metadata

**Analog search scope:** whole tracked tree (`git ls-files`, excluding `.planning`): `shared/`, `server/`, `src/`, `tests/`.
**Files read:** appStore, list, ExpenseRow, ExpenseList, Header (working copy), normalize, snapshotCache, project, snapshot, test-setup, ledger.test (head), ExpenseList.dom.test (head), es.ts (head), reconcile.real.test (head).
**Not read (planner should open):** `src/features/setup/PasteBox.tsx`, `src/storage/browserStorage.ts`, `tests/storage/snapshotCache.test.ts`, `tests/server/project.test.ts`, 02-UI-SPEC.md.
**Pattern extraction date:** 2026-12-30
