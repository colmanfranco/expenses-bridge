# Phase 3: Spending Insights - Pattern Map

**Mapped:** 2026-12-31
**Files analyzed:** 19 new/modified
**Analogs found:** 17 / 19 (all analog paths verified git-tracked)

Note: quick 261231-scp has LANDED (commits 32c3db2, b213f36). RESEARCH.md Pitfall 10 / Open Question 1 are stale. `FilterBar.tsx` already has the funnel icon button with count badge, draft state, and Aplicar. Phase 3 starts from that state.

## File Classification

| New/Modified File | Role | Data Flow | Closest Analog | Match |
|---|---|---|---|---|
| `src/domain/insights.ts` | utility (pure domain) | transform | `src/domain/filter.ts` (+ `list.ts`) | exact |
| `tests/domain/insights.test.ts` | test | transform | `tests/domain/filter.test.ts` | exact |
| `tests/domain/insights.real.test.ts` | test | transform | `tests/domain/reconcile.real.test.ts` | exact |
| `src/features/shell/Shell.tsx` | component (tabs + lifted state) | request-response (state) | `src/features/expenses/ExpenseList.tsx` + `src/ui/SegmentedControl.tsx` | role-match |
| `src/features/shell/useCategorized.ts` | hook | transform | the 3 `useMemo`s in `ExpenseList.tsx` lines 71-80 | exact (extract) |
| `src/features/expenses/ReviewHost.tsx` | component | event-driven | `confirmReview` + `ReviewSheet` mounting in `ExpenseList.tsx` 114-151, 196-203 | exact (extract) |
| `src/features/expenses/ExpenseList.tsx` (modify) | component | CRUD | itself | modify |
| `src/features/expenses/FilteredExpenses.tsx` (modify) | component | transform | itself | modify |
| `src/features/expenses/FilterBar.tsx` (modify) | component | request-response | itself | modify |
| `src/ui/DateRangeFields.tsx` | component | request-response | `FilterBar.tsx` lines 143-175 (extract) | exact (extract) |
| `src/features/insights/InsightsPage.tsx` | component | transform | `ExpenseList.tsx` | role-match |
| `src/features/insights/FilterBlock.tsx` | component | request-response | `FilterBar.tsx` (draft + Aplicar) | exact |
| `src/features/insights/MonthlyCard.tsx`, `MonthHits.tsx` | component (chart) | transform | none in repo (use RESEARCH Pattern 3) | none |
| `src/features/insights/MonthSheet.tsx` | component | event-driven | `Sheet` use in `ExpenseList.tsx` 187-195 | role-match |
| `src/features/insights/CategoryList.tsx`, `PayerCard.tsx`, `TopLists.tsx`, `StatsRow.tsx` | component | transform | `SuggestionStrip.tsx` (button rows) + `CategoryPill.tsx` | partial |
| `src/features/insights/*.dom.test.tsx`, `src/features/shell/Shell.dom.test.tsx` | test | - | `src/features/expenses/FilterBar.dom.test.tsx` | exact |
| `src/test-setup.ts` (modify) | config | - | itself (`??=` polyfills) | exact |
| `src/index.css` (modify) | config | - | itself (`[data-cat]` rules) | exact |
| `src/App.tsx` (modify) | component | request-response | itself | modify |
| `src/i18n/es.ts` (modify) | config | - | itself | modify |

## Pattern Assignments

### `src/domain/insights.ts` (utility, transform)

**Analog:** `src/domain/filter.ts` (injected inputs, plain text date compare, integer cents)

**Imports and conventions** (filter.ts 1-2; `.ts` extensions are required in imports):
```typescript
import type { CategorizedRow } from './categorize.ts';
import { nameKey } from './names.ts';
```

**Period + filter reuse** (filter.ts 6-37): `Period = { from, to }`; `filterRows(rows, f)` compares `row.date >= from` as text. `filterRows` with `categoryId === null` keeps income and transfer rows, so insights must also keep only `row.kind === 'expense' && row.counts`.
```typescript
export type Period = { from: string | null; to: string | null };
export function filterRows<T extends CategorizedRow>(rows: readonly T[], f: Filters): T[] {
  const q = nameKey(f.query);
  const { from, to } = f.period;
  return rows.filter((row) =>
    (q === '' || row.nameKey.includes(q)) &&
    (f.categoryId === null || (row.kind === 'expense' && row.categoryId === f.categoryId)) &&
    (from === null || row.date >= from) && (to === null || row.date <= to));
}
```
**Money** (filter.ts 48-54): integer cents summed; format only at display with `formatEur`.
**Also use:** `groupByMonth`, `displayLabel` (`list.ts` 25, 71), `monthLabel`, `monthName`, `formatEur` (`format.ts` 30-48), `Temporal.PlainYearMonth` (no Date math), `today` always injected (never read the clock).

### `tests/domain/insights.test.ts` (test)

**Analog:** `tests/domain/filter.test.ts` lines 1-40: copy the `row()` factory:
```typescript
import { describe, expect, it } from 'vitest';
import type { CategorizedRow } from '../../src/domain/categorize.ts';
import { nameKey } from '../../src/domain/names.ts';
function row(name: string, overrides: Partial<CategorizedRow> = {}): CategorizedRow {
  return { id: name, sortKey: '2026-12-01T10:00:00.000000', date: '2026-12-01', month: '2026-12',
    name, nameKey: nameKey(name), amountMinor: 100, kind: 'expense', status: 'ACTIVE',
    payerName: 'Persona A', counts: true, excludedReason: null,
    tricount: { standard: '', custom: '' }, categoryId: 'none', source: 'none', ...overrides };
}
```
Real-data variant: copy the `describe.skipIf` pattern from `tests/domain/reconcile.real.test.ts`.

### `src/features/shell/Shell.tsx` (component, lifted state)

**Analog:** `ExpenseList.tsx` (plain-state style) and `SegmentedControl.tsx`.
**Plain state, never persisted** (ExpenseList 54-58):
```typescript
const [view, setView] = useState<View>('month');
const [todayValue] = useState(() => today ?? todayIso());
```
**Tab control** (SegmentedControl usage, ExpenseList 163-172):
```tsx
<SegmentedControl<View> legend={es.view} value={view}
  options={[{ value: 'month', label: es.viewByMonth }, { value: 'all', label: es.viewAll }]}
  onChange={setView} className="flex w-full" />
```
**Integration point** (App.tsx 111-120): replace `<ExpenseList ledger={ledger} token={token} />` inside `CategoryWritesProvider key={token}` with `<Shell ledger token />`; `CategoriesScreen` stays a sibling.
**Optional-controlled props:** `view`, `filters` and their setters become optional on `ExpenseList`/`FilteredExpenses`, falling back to local `useState` (seven dom test files render `ExpenseList` directly). Unmount the inactive tab panel (Recharts measures 0px when hidden). Focus on drill-down: callback ref (like Sheet's `showModal()` ref), never an effect.

### `src/features/shell/useCategorized.ts` (hook, extract)

**Analog:** `ExpenseList.tsx` 59-80 (move as is):
```typescript
const tags = useTags(token);
const custom = useMemo(
  () => mergeCustomCategories(deriveCustomCategories(ledger.rows), tags.customCategories),
  [ledger.rows, tags.customCategories]);
const rows = useMemo(() => categorizeRows(ledger.rows, { customCategories: custom }), [ledger.rows, custom]);
const pending = useMemo(() => pendingSuggestions(rows), [rows]);
```

### `src/features/expenses/ReviewHost.tsx` (extract)

**Analog:** `ExpenseList.tsx` `confirmReview` (118-151) and mounting (196-203). Keep `useCategoryWrites()` (`writeOne`, `startBulk`), `categorizeWithDerived(normalize(snapshot).rows, tags.customCategories)` inside `plan`, and the `OTHER`/`keepsCustomText` guard. Both `ExpenseList` and `InsightsPage` ("Revisar" in the suggestion note) mount it.
```tsx
{reviewOpen && (<ReviewSheet pending={pending} custom={custom}
  onConfirm={confirmReview} onClose={() => setReviewOpen(false)} />)}
```

### `src/features/expenses/FilteredExpenses.tsx` (modify)

Current filter state is local (line 27): `const [chosenFilters, setFilters] = useState(EMPTY_FILTERS);`, with the deleted-category derivation at 31-37 (keep). Change to use a controlled `filters`/`onFiltersChange` when passed, else this local state. The `singleMonth` instance keeps local state. The summary line (`es.rowsSummary`) needs a focusable target for drill-down focus.

### `src/features/expenses/FilterBar.tsx` (modify) and `src/ui/DateRangeFields.tsx` (extract)

**Landed state (current):** `PanelValues = Pick<Filters,'categoryId'|'period'>`, `samePanel`, draft `{ base, value }`, `shown`, `edit(patch)`, Aplicar button calls `onChange(...)`, `setDraft(null)`, `toggleRef.current?.focus()`.
**Extract to `DateRangeFields`** (lines 143-175 plus class constants 10-13): the `<fieldset>` with `DATE_BOX_CLASS`/`DATE_INPUT_CLASS`, `from` with `max={to}`, `to` with `min={from}`, `useId` for ids:
```tsx
<label htmlFor={fromId} className={DATE_BOX_CLASS}>
  <span className="text-xs leading-4 text-gray-600">{es.periodFrom}</span>
  <input id={fromId} type="date" value={shown.period.from ?? ''} max={shown.period.to ?? undefined}
    onChange={(event) => edit({ period: { ...shown.period, from: event.target.value || null } })}
    className={DATE_INPUT_CLASS} />
</label>
```
Props suggestion: `{ period, onChange(period) }`. `FilterBar` keeps `showPeriod` and the `SELECT_CLASS` category select.
**Drill-down caveat:** the draft rebases when applied values change externally (`samePanel` check, line 63), so a drill-down that overwrites `filters` is picked up with no effect needed.
**Dark-mode edits** here: `bg-white`, `bg-black`, `text-white`, `outline-black`, `bg-gray-50` classes (lines 7, 11, 109, 115, 183, 195). `FilterBar.dom.test.tsx` asserts `text-xs` (:178) and `bg-black` (:286), and `Sheet.dom.test.tsx:214`, `ExpenseList.dom.test.tsx:241` assert `bg-white`: update these with the migration.

### `src/features/insights/FilterBlock.tsx` (component, draft + Aplicar)

**Analog:** the landed `FilterBar.tsx` draft logic (lines 16-22, 54-67, 176-186). Reuse `samePanel`, the `{ base, value }` draft, `DateRangeFields`, the same funnel button/badge and `activeFilterCount`. The scp plan forbids extracting a shared component earlier; sharing the draft helper (e.g. a small hook or exported `samePanel`) is now allowed if the planner wants. Resumen has no search box.

### `src/features/insights/MonthSheet.tsx` (component)

**Analog:** `Sheet` usage, ExpenseList 187-195:
```tsx
<Sheet title={monthLabel(openGroup.month)} variant="full" onClose={() => setOpenMonth(null)}>...</Sheet>
```
Derive the open group on each render from the data, not stored copies.

### `src/features/insights/CategoryList.tsx`, `TopLists.tsx`, `PayerCard.tsx`, `StatsRow.tsx`

**Analog:** `SuggestionStrip.tsx` for full-width 44px button rows:
```tsx
<button type="button" onClick={onOpen}
  className="flex min-h-11 w-full items-center justify-between rounded border border-gray-300 bg-gray-50 px-4 text-left text-sm">
```
Category colors: `data-cat={category.color}` plus literal `bg-(--cat)` (CategoryPill.tsx 35-45); never build class names from data. "Sin categoría" uses the grey pill look (`border-gray-300 bg-gray-100`, CategoryPill 31). Biggest-expense rows reuse `CategoryPill` (non-button). Untrusted names render as React text nodes only.

### `src/features/insights/MonthlyCard.tsx`, `MonthHits.tsx` (chart)

**No in-repo analog** (Recharts is not installed yet). Use RESEARCH.md Pattern 3 (overlay hit rects with `usePlotArea`, custom `shape` for fade, `accessibilityLayer={false}`, tick `fill: 'var(--color-gray-600)'`, index-based dataKeys), Pattern 4 (hatch with `useId`).

### `src/test-setup.ts` (modify)

**Analog:** the `??=` polyfill style (lines 4-24). Add:
```typescript
globalThis.ResizeObserver ??= class ResizeObserver { observe() {} unobserve() {} disconnect() {} } as typeof ResizeObserver;
window.scrollTo = () => {};
```

### `src/index.css` (modify)

**Analog:** the `[data-cat="red"] { --cat: #b91c1c; }` blocks (lines 5-68, 20 palette ids). Add `--cat-chart` per id (plus dark shade inside `@media (prefers-color-scheme: dark)`), `@theme static` tokens, unlayered dark overrides of `--color-gray-*` and a `body` background (RESEARCH Pattern 6, Pitfall 4). Existing animations at 71-104 stay.

### Dom tests (`src/features/insights/*.dom.test.tsx`, `Shell.dom.test.tsx`)

**Analog:** `FilterBar.dom.test.tsx` 1-46: `cleanup` in `afterEach`, `useTagsStore.setState({ byToken: {} })` and `localStorage.clear()` in `beforeEach`, `snapshotSchema.parse(syntheticSnapshot)`, an `inline(entries)` helper to build a ledger with many months, fixed `TODAY = '2026-12-15'`, `userEvent.setup()`. The synthetic fixture has only 12 entries in 2026-11/12, so inline entries across more than 13 months are needed for YoY.

## Shared Patterns

### Domain purity and money
**Source:** `src/domain/filter.ts`. Integer cents everywhere, format once with `formatEur`, text date compare, `today` injected, `.ts` import extensions, Biome (single quotes, 2 spaces, width 100).

### No useEffect
**Source:** `FilteredExpenses.tsx` 29-37 (derive with `useMemo` instead of syncing state) and `FilterBar.tsx` 60-63 (derived `shown`). Use these shapes for every derived value; any kept effect needs a justification comment.

### Plain, unpersisted state
**Source:** `ExpenseList.tsx` 54-58 and `FilteredExpenses.tsx` 26-27 (D-06: no new storage keys).

### Accessibility and tap targets
**Source:** `FilterBar.tsx` 102-110 and `SegmentedControl.tsx` 28-34: `min-h-11`, `cursor-pointer`, `focus-visible:outline-2 focus-visible:outline-offset-2`, `motion-safe:transition-colors hover:... active:...`. After the dark-mode migration these `outline-black`, `bg-black text-white` classes become tokens.

### i18n
**Source:** `src/i18n/es.ts` (`es.periodFrom`, `es.applyFilters`, `es.filtersButton(count)`, `es.rowsSummary`). Every Spanish string goes there; `tests/i18n/es.test.ts` covers it.

## No Analog Found

| File | Role | Data Flow | Reason |
|---|---|---|---|
| `MonthlyCard.tsx` / `MonthHits.tsx` / payer trend chart | chart component | transform | No charts or Recharts exist; use RESEARCH Patterns 3-4 |
| Dark-mode token layer in `index.css` | config | - | No `dark:` styles besides `StaleBanner`; use RESEARCH Pattern 6 |

## Metadata

**Analog search scope:** `src/domain`, `src/features/expenses`, `src/ui`, `src/App.tsx`, `src/index.css`, `src/test-setup.ts`, `tests/domain`
**Files read:** FilterBar.tsx, FilteredExpenses.tsx, ExpenseList.tsx, filter.ts, App.tsx, SegmentedControl.tsx, CategoryPill.tsx, SuggestionStrip.tsx, index.css, test-setup.ts, filter.test.ts and FilterBar.dom.test.tsx (heads)
**Pattern extraction date:** 2026-12-31
