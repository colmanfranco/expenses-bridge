---
phase: 02-categorize-expenses
reviewed: 2026-12-30T12:00:00Z
depth: standard
files_reviewed: 29
files_reviewed_list:
  - src/App.dom.test.tsx
  - src/App.tsx
  - src/domain/categorize.ts
  - src/domain/format.ts
  - src/domain/list.ts
  - src/domain/names.ts
  - src/domain/tags.ts
  - src/features/categories/CategoryForm.dom.test.tsx
  - src/features/expenses/CategorySheet.dom.test.tsx
  - src/features/expenses/ExpenseList.dom.test.tsx
  - src/features/expenses/ExpenseList.tsx
  - src/features/expenses/FilterBar.dom.test.tsx
  - src/features/expenses/FilterBar.tsx
  - src/features/expenses/FilteredExpenses.tsx
  - src/features/expenses/Header.dom.test.tsx
  - src/features/expenses/Header.tsx
  - src/features/expenses/MonthGrid.dom.test.tsx
  - src/features/expenses/MonthGrid.tsx
  - src/features/expenses/ReviewSheet.dom.test.tsx
  - src/i18n/es.ts
  - src/state/tagsStore.dom.test.tsx
  - src/state/tagsStore.ts
  - src/ui/icons.tsx
  - src/ui/Sheet.dom.test.tsx
  - src/ui/Sheet.tsx
  - tests/domain/format.test.ts
  - tests/domain/ledger.test.ts
  - tests/domain/names.test.ts
  - tests/domain/tags.test.ts
findings:
  critical: 0
  warning: 4
  info: 3
  total: 7
  necessity: 0
status: issues_found
---

# Phase 2: Code Review Report

**Reviewed:** 2026-12-30T12:00:00Z
**Depth:** standard
**Files Reviewed:** 29
**Status:** issues_found

## Summary

This is a second pass. It covers the pass-1 fixes (WR-01 to WR-06, IN-01) and the code the later quick tasks
added: the Por mes / Todos view (`MonthGrid`, `FilteredExpenses`, the year and month helpers in `list.ts`), the
rebuilt `Header` (static update time, press-time cooldown), and `formatEur`, `monthName` and `updatedAt`.
`vitest run` passes: 34 files, 547 tests.

The pass-1 fixes hold. Sheet backdrop clicks are tested against the dialog rect. The `__proto__` handling
round-trips. I found no injection, XSS, secret or prototype-pollution problems. Untrusted keys still go through
`Object.hasOwn`, spread-built maps and Zod records, and labels reach the DOM as text nodes only.

React rule check: the only `useEffect` in pass-1 scope was removed with the live clock (2525fb4). The scoped
files now contain no `useEffect` or `useLayoutEffect`. The `Sheet` ref callback syncs a native `<dialog>`,
which is an external system, so it passes.

The four warnings are a cooldown hint that never goes away, a "Todos (N)" count that overstates what a rule
changes, a store write path that validates a trimmed label but persists the raw one, and period and payer
filters that go stale the way pass-1 WR-02 did. Pass 1 left four items deferred (IN-02 to IN-05); IN-03 ("Este
mes" frozen at mount), IN-04 (`aria-controls` on an unmounted panel) and IN-05 are still present in the scoped
files and are not repeated below.

## Warnings

### WR-07: The refresh-cooldown hint stays on screen after the cooldown has ended

**File:** `src/features/expenses/Header.tsx:42-56,94-98`
**Issue:** The "no timer" refactor (2525fb4) set `tooSoon` to true on a press inside the 30 s window and cleared
it only on the next accepted press. Nothing clears it when the window elapses. The user presses Actualizar,
presses again 5 s later, and sees "Espera unos segundos antes de volver a actualizar". The text then stays,
inside a `role="status"` region, indefinitely: a minute later it still tells the user to wait, although a press
would now work. It also stays after the user switches tabs or opens other sheets. The test at
`Header.dom.test.tsx:127-144` only asserts the hint after a refused press and its absence after an accepted
one, so it never checks the case of waiting without pressing.
**Fix:** Either clear the hint on any interaction that proves time has passed (derive it, never store it), or
re-use the press time. A derived version needs no state:
```tsx
const [refusedAt, setRefusedAt] = useState<number | null>(null);
// in refresh(): on refusal setRefusedAt(now); on acceptance setRefusedAt(null)
// in render:
const tooSoon = refusedAt !== null && readClock() - (lastRefreshAt ?? 0) < REFRESH_COOLDOWN_MS;
```
This still evaluates only at render, so the hint can outlive the window until the next render. If it must
disappear at the 30 s mark, use a single `setTimeout` in the press handler (an event handler, not an effect)
that resets `tooSoon`, and cancel it on the next press. Add a test that advances 30 s without pressing and
expects the hint gone.

### WR-08: "Todos "<nombre>" (N)" counts rows that the rule will not change

**File:** `src/domain/categorize.ts:107-113` (used at `src/features/expenses/ExpenseList.tsx:137`)
**Issue:** The comment says N is "the expense rows of that name a rule will change", but the filter is only
`source !== 'tricount'`. A row that has a per-expense exception (`source === 'exception'`) is counted, and
"Todos" does not change it: `assignName(token, nameKey, id, target.id)` removes only the tapped row's own
exception (`tags.ts:53`), and the other exception rows keep their category (D-06). Example: a name with 6
rows, 3 pinned by an exception. The toggle reads `Todos "Lidl" (6)`, and tapping it recategorizes 3 rows
(the 2 unpinned rows plus the tapped one, if it was pinned). The sheet advertises a bigger effect than it has.
`tests/domain/categorize.test.ts:191-203,295-309` covers only Tricount-locked and income rows, so the exception
case is untested.
**Fix:** Count the rows the rule will actually reach, plus the tapped row, whose own exception is cleared.
Pass the tapped row id:
```ts
export function scopeCount(rows: readonly CategorizedRow[], nameKey: string, fromRowId?: string): number {
  return rows.filter(
    (row) =>
      row.kind === 'expense' &&
      row.nameKey === nameKey &&
      row.source !== 'tricount' &&
      (row.source !== 'exception' || row.id === fromRowId),
  ).length;
}
```
If counting pinned rows is the intended wording, correct the comment and the D-06 label instead. Either way,
add a test with an exception row.

### WR-09: The store validates the trimmed label but persists the raw one, so a caller that skips the form can make the whole token's tags fail to load

**File:** `src/state/tagsStore.ts:154-168,180-187`
**Issue:** `createCategory` and `updateCategory` call `validateCategoryLabel`, which trims the label
(`categories.ts:78`) and then measures length, but write `category.label` / `patch.label` unchanged. The
comment above `createCategory` claims "what is written is always what loads back". `tagsDataSchema` counts the
raw code points (`tags.ts:135-137`). A label of 40 characters plus one leading or trailing space passes
validation (trimmed length 40) and is stored as 41 code points. On the next load the whole `tagsDataSchema`
parse of that token fails, and `mergeStoredTags` backs the entry up and drops it. The user loses every rule,
exception and category of that tricount, and there is no restore screen. Today the form trims before it calls
the store (`CategoryForm.tsx:63`), so the path is latent, but the store's own guard exists precisely for
callers that skip the form and it does not cover this case. The cost is the failure the invariant comment
promises cannot happen.
**Fix:** Write the trimmed text, which is what was validated:
```ts
const created = createCategory(current, { ...category, label: category.label.trim() });
// updateCategory:
updateCategory(current, id, { ...patch, label: patch.label.trim() })
```
Add a store test that creates a category with a 40-character label plus a trailing space and reloads
(`mergeStoredTags`) to pin the round trip.

### WR-10: A period or payer filter that no longer has an option stays active while its select shows the default

**File:** `src/features/expenses/FilteredExpenses.tsx:41-53` and `src/features/expenses/FilterBar.tsx:115-148`
**Issue:** Pass-1 WR-02 fixed this for a deleted category by deriving an effective filter. Two siblings keep
the same defect. `period` can be `month:YYYY-MM` and `payerName` can be a member name, and both are chosen
from options built from live data (`periodMonths(rows)`, `memberNames`). After a refresh that removes the last
expense of that month, or a member that is renamed or removed (an upstream edit, then "Actualizar" with the
Todos view still mounted), the chosen value has no `<option>`. A controlled `<select>` with an unmatched value
shows its first option ("Todo el período" / "Todos"), while `filterRows` keeps filtering to it. The result is
"Nada coincide con tu búsqueda" with a filter panel that appears unfiltered. "Filtros (1)" still counts it, but
nothing says which one. The pass-1 disposition deferred the payer case; the period case is the same shape and
is reachable the same way.
**Fix:** Extend the derivation that already exists in `FilteredExpenses`:
```tsx
const filters = useMemo(() => {
  let next = chosenFilters;
  if (next.categoryId !== null && !known.has(next.categoryId)) next = { ...next, categoryId: null };
  if (next.payerName !== null && !memberNames.includes(next.payerName)) next = { ...next, payerName: null };
  if (next.period.startsWith('month:') && !months.includes(next.period.slice(6))) next = { ...next, period: 'all' };
  return next;
}, [chosenFilters, known, memberNames, months]);
```
Add a test that rerenders with a dropped month and asserts the list is unfiltered and the summary hidden.

## Info

### IN-06: `formatAge` hard-codes Spanish text and `updatedAt` throws where `formatAge` degrades

**File:** `src/domain/format.ts:14,63`
**Issue:** `formatAge` returns the literal `'hace unos segundos'`, while every other user-facing string lives in
`es.ts`; the file comment in `categories.ts:47` shows the domain avoids `es.ts` on purpose, so the string is
the only unlocalized text in the domain layer outside that documented case. Separately, `formatAge` treats an
unparseable `fetchedAt` as unknown (through `isoToMs`, which returns NaN), while `updatedAt` calls
`Temporal.Instant.from(fromIso)` directly and throws a `RangeError` during `Header` render. `snapshotSchema`
accepts any string for `fetchedAt` (`shared/snapshot.ts:7`). The crash is recoverable (`AppErrorBoundary`
removes the stored snapshot), and the proxy always writes a valid instant, so this is a robustness gap and not
a live bug.
**Fix:** Have `updatedAt` fall back (for example return `{ day: null, time: '--:--' }`) when `isoToMs(fromIso)`
is NaN, or validate `fetchedAt` with `z.iso.datetime({ offset: true })` in the schema. Move the age phrase to
the caller or pass it in.

### IN-07: `FilteredExpenses` builds a full label map to read one set

**File:** `src/features/expenses/FilteredExpenses.tsx:43`
**Issue:** `resolveContext(custom).known` runs `labelKey` (NFD, regex replaces) over every category label to
build `byLabel`, then discards it. `knownCategoryIds` in `categories.ts:98` is the direct source. It also ties
this component to the resolver's internals.
**Fix:** `const known = useMemo(() => knownCategoryIds(custom), [custom]);` and drop the `resolveContext` import.

### IN-08: A repeated tag announcement is silent

**File:** `src/features/expenses/ExpenseList.tsx:52,99-101,143-145`
**Issue:** The live region's text is replaced by `es.tagAnnouncement(name, label)`. When the user tags the same
row with the same category twice (for example "Solo este" then "Todos", or a correction back and forth), the
string is identical, React makes no DOM change, and a screen reader announces nothing the second time. It
affects only assistive technology users.
**Fix:** Clear the message before setting it (`setAnnouncement('')` in the handler, then set it from a
`queueMicrotask`/`requestAnimationFrame` callback), or append a zero-width space that alternates on each use.

---

_Reviewed: 2026-12-30T12:00:00Z_
_Reviewer: Claude (gsd-code-reviewer)_
_Depth: standard_
