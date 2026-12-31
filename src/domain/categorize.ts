import {
  allCategories,
  type Category,
  isPredefinedId,
  knownCategoryIds,
  PREDEFINED_NAME_KEYS,
  UNCATEGORIZED_ID,
} from './categories.ts';
import { displayLabel } from './list.ts';
import { labelKey } from './names.ts';
import type { LedgerRow } from './normalize.ts';
import { suggestCategory } from './suggest.ts';
import type { TagsData } from './tags.ts';

// Where an expense's category comes from (D-01, D-03, D-04, D-07): the category Tricount stores, a
// suggestion derived from Tricount data (history first, keyword table second), or no category.
export type Source = 'tricount' | 'suggestion' | 'none';

export type Resolved = { categoryId: string; source: Source };

export type CategorizedRow = LedgerRow & Resolved;

// `known`: every category id that exists (the filter drops a chosen id that is gone). `byLabel`:
// labelKey of each category label -> id, derived from the live categories on every resolve and never
// stored (D-04).
export type ResolveContext = {
  known: ReadonlySet<string>;
  byLabel: ReadonlyMap<string, string>;
};

export function resolveContext(custom: readonly Category[]): ResolveContext {
  // Predefined labels and codes come first, so a custom label equal to one never takes its place.
  const byLabel = new Map<string, string>(PREDEFINED_NAME_KEYS);
  for (const category of allCategories(custom)) {
    const key = labelKey(category.label);
    if (key !== '' && !byLabel.has(key)) byLabel.set(key, category.id);
  }
  return { known: knownCategoryIds(custom), byLabel };
}

// Whether the Tricount app shows an entry's `category_custom` as its category: only when the category
// is OTHER, or empty (the custom-text shape). Under any other built-in code and under UNCATEGORIZED
// the app hides the text, and the upstream API cannot clear it
// (02.1-SPIKE.md "App display", D-20). The one predicate behind both the read mapping and the
// derived custom categories, so a leftover text can neither set a category nor keep one alive.
export function showsCustomText(standard: string): boolean {
  return standard === 'OTHER' || standard === '';
}

// The read of Tricount's own category (D-22): a built-in code is the category of the same id, whatever
// custom text is left over. The upstream API cannot clear `category_custom`, so an entry re-categorized
// from a custom text to a built-in code keeps the old text, and the Tricount app hides that text unless
// the category is OTHER (`showsCustomText`). Under OTHER or an empty type the text decides: no text is
// OTHER itself (and nothing for an empty type), text that spells a category label belongs to that
// category, any other text is a custom category. UNCATEGORIZED and unknown values read as no stored
// category. `standard` is untrusted upstream text, so it goes through `isPredefinedId`, a Set lookup.
export function tricountCategoryId(
  tricount: { standard: string; custom: string },
  byLabel: ReadonlyMap<string, string>,
): string | null {
  if (!showsCustomText(tricount.standard)) {
    return isPredefinedId(tricount.standard) ? tricount.standard : null;
  }
  const custom = labelKey(tricount.custom);
  if (custom === '') return tricount.standard === 'OTHER' ? 'OTHER' : null;
  return byLabel.get(custom) ?? null;
}

// Whether Tricount stores custom text on this entry, under any category. The API cannot clear
// `category_custom` (02.1-SPIKE.md "Custom text") and the Tricount app shows it whenever the category is
// OTHER ("App display"), so OTHER with empty text over such an entry would show the old text, not
// OTHER. The app never writes, plans or suggests it for such a row (D-22 answer 1).
export function keepsCustomText(row: Pick<LedgerRow, 'tricount'>): boolean {
  return row.tricount.custom.trim() !== '';
}

const NO_CATEGORY: Resolved = Object.freeze({ categoryId: UNCATEGORIZED_ID, source: 'none' });

// D-03: the most used Tricount category among the expenses with the same normalized name, for every
// name that has one. Only expense rows with a stored category count; income and settle-up rows, and
// rows Tricount has no category for, are left out. A tie goes to the category whose newest expense is
// newer (greater `sortKey`), then to the smaller category id by code point, so the result does not
// depend on the row order and both phones show the same suggestion (RESEARCH Pitfall 13). Derived on
// every call and never stored (D-05).
export function historySuggestions(
  rows: readonly LedgerRow[],
  byLabel: ReadonlyMap<string, string>,
): ReadonlyMap<string, string> {
  type Tally = { count: number; newest: string };
  const tallies = new Map<string, Map<string, Tally>>();
  for (const row of rows) {
    if (row.kind !== 'expense') continue;
    const categoryId = tricountCategoryId(row.tricount, byLabel);
    if (categoryId === null) continue;
    const byCategory = tallies.get(row.nameKey) ?? new Map<string, Tally>();
    const tally = byCategory.get(categoryId) ?? { count: 0, newest: row.sortKey };
    tally.count += 1;
    if (row.sortKey > tally.newest) tally.newest = row.sortKey;
    byCategory.set(categoryId, tally);
    tallies.set(row.nameKey, byCategory);
  }
  const history = new Map<string, string>();
  for (const [nameKey, byCategory] of tallies) {
    let best: { categoryId: string; tally: Tally } | null = null;
    for (const [categoryId, tally] of byCategory) {
      if (best === null || beats({ categoryId, tally }, best)) best = { categoryId, tally };
    }
    if (best !== null) history.set(nameKey, best.categoryId);
  }
  return history;
}

// More expenses, then a newer newest expense, then the smaller id (plain code-point comparison).
function beats(
  a: { categoryId: string; tally: { count: number; newest: string } },
  b: { categoryId: string; tally: { count: number; newest: string } },
): boolean {
  if (a.tally.count !== b.tally.count) return a.tally.count > b.tally.count;
  if (a.tally.newest !== b.tally.newest) return a.tally.newest > b.tally.newest;
  return a.categoryId < b.categoryId;
}

// D-01, D-03, D-04, D-07: the category Tricount stores is the category. Without one the suggestion is
// the name's history in Tricount, then the keyword table, then none. Rows resolved to 'suggestion'
// are never written until the user confirms (D-05).
function resolveCategory(
  row: LedgerRow,
  ctx: ResolveContext,
  history: ReadonlyMap<string, string>,
): Resolved {
  const stored = tricountCategoryId(row.tricount, ctx.byLabel);
  if (stored !== null) return { categoryId: stored, source: 'tricount' };
  // OTHER is never suggested for a row that keeps custom text (D-22 answer 1): the keyword step decides.
  const allowed = (categoryId: string | null | undefined): categoryId is string =>
    categoryId !== null &&
    categoryId !== undefined &&
    !(categoryId === 'OTHER' && keepsCustomText(row));
  const fromHistory = history.get(row.nameKey);
  if (allowed(fromHistory)) return { categoryId: fromHistory, source: 'suggestion' };
  const fromKeyword = suggestCategory(row.nameKey);
  if (allowed(fromKeyword)) return { categoryId: fromKeyword, source: 'suggestion' };
  return NO_CATEGORY;
}

// Only expense rows resolve, whatever their status or `counts` (D-17: SETTLED rows are taggable);
// income, settle-up and unknown rows always resolve to none (D-11). Never mutates its input. The tags
// only supply the custom categories whose labels Tricount's custom text can match (D-11); callers
// pass the merged list (derived from Tricount's text plus the device-only ones), never the stored one.
export function categorizeRows(
  rows: readonly LedgerRow[],
  tags: Pick<TagsData, 'customCategories'>,
): CategorizedRow[] {
  const ctx = resolveContext(tags.customCategories);
  const history = historySuggestions(rows, ctx.byLabel);
  return rows.map((row) => ({
    ...row,
    ...(row.kind === 'expense' ? resolveCategory(row, ctx, history) : NO_CATEGORY),
  }));
}

// The N of 'Todos "<nombre>" (N)' while no category is selected or a new one is being created: every
// expense row of the name, Tricount-stored ones included (D-02). It equals the write set of a
// category no expense of the name has yet, which is exactly what a new category is.
export function scopeCount(rows: readonly CategorizedRow[], nameKey: string): number {
  return rows.filter((row) => row.kind === 'expense' && row.nameKey === nameKey).length;
}

// A name that still carries an unconfirmed suggestion, for the bulk review (D-12).
export type PendingName = {
  nameKey: string;
  label: string;
  categoryId: string;
  count: number;
  totalMinor: number;
};

const collator = new Intl.Collator('es');

// One entry per name with at least one expense row currently showing a suggestion; a name whose
// expenses all have a Tricount category is never pending (D-03, RESEARCH Pitfall 4). `count` is the
// number of the name's expense rows that show a suggestion, which is what a confirm writes (D-05);
// `totalMinor` sums the name's rows that count, so a SETTLED row is in `count` but not in `totalMinor`
// (D-17). Largest total first, ties by label.
export function pendingSuggestions(rows: readonly CategorizedRow[]): PendingName[] {
  const byName = new Map<string, CategorizedRow[]>();
  for (const row of rows) {
    if (row.kind !== 'expense') continue;
    const group = byName.get(row.nameKey);
    if (group) group.push(row);
    else byName.set(row.nameKey, [row]);
  }
  const pending: PendingName[] = [];
  for (const [nameKey, group] of byName) {
    const suggested = group.find((row) => row.source === 'suggestion');
    if (suggested === undefined) continue;
    pending.push({
      nameKey,
      label: displayLabel(group),
      categoryId: suggested.categoryId,
      count: group.filter((row) => row.source === 'suggestion').length,
      totalMinor: group.reduce((sum, row) => sum + (row.counts ? row.amountMinor : 0), 0),
    });
  }
  return pending.sort((a, b) => b.totalMinor - a.totalMinor || collator.compare(a.label, b.label));
}

// How many expense rows each category holds, for the Categorías screen and the delete dialog: every
// row resolved to the id, whatever the source. SETTLED rows count (D-17); income and rows resolved to
// none do not.
export function categoryUsage(rows: readonly CategorizedRow[]): ReadonlyMap<string, number> {
  const usage = new Map<string, number>();
  for (const row of rows) {
    if (row.kind !== 'expense' || row.categoryId === UNCATEGORIZED_ID) continue;
    usage.set(row.categoryId, (usage.get(row.categoryId) ?? 0) + 1);
  }
  return usage;
}

// The category Tricount itself stores for an expense row, or null when it stores none. A row showing
// a suggestion is not in Tricount yet.
export function storedCategoryId(row: CategorizedRow): string | null {
  return row.source === 'tricount' ? row.categoryId : null;
}

// The expense rows 'Todos' writes for a name: every row of that name whose stored Tricount category
// differs from the target, whatever its status or current category (D-01, D-02). Income and settle-up
// rows are never written, and rows already on the target are left out so the progress total counts
// only real writes (RESEARCH Pitfall 12). 'none' compares against "no Tricount category".
export function writeSetForName(
  rows: readonly CategorizedRow[],
  nameKey: string,
  targetId: string,
): CategorizedRow[] {
  const target = targetId === UNCATEGORIZED_ID ? null : targetId;
  return rows.filter(
    (row) => row.kind === 'expense' && row.nameKey === nameKey && storedCategoryId(row) !== target,
  );
}
