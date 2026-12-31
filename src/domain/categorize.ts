import { allCategories, type Category, knownCategoryIds, UNCATEGORIZED_ID } from './categories.ts';
import { displayLabel } from './list.ts';
import { labelKey } from './names.ts';
import type { LedgerRow } from './normalize.ts';
import { suggestCategory } from './suggest.ts';
import type { TagsData } from './tags.ts';

// The whole D-02 order: tricount, exception, rule, suggestion, none.
export type Source = 'tricount' | 'exception' | 'rule' | 'suggestion' | 'none';

export type Resolved = { categoryId: string; source: Source };

export type CategorizedRow = LedgerRow & Resolved;

// `known`: ids a rule or exception may point to. `byLabel`: labelKey of each category label -> id,
// derived from the live categories on every resolve and never stored (D-04).
export type ResolveContext = {
  known: ReadonlySet<string>;
  byLabel: ReadonlyMap<string, string>;
};

export function resolveContext(custom: readonly Category[]): ResolveContext {
  const byLabel = new Map<string, string>();
  for (const category of allCategories(custom)) {
    const key = labelKey(category.label);
    // Predefined categories come first, so a custom label equal to one never takes its place.
    if (key !== '' && !byLabel.has(key)) byLabel.set(key, category.id);
  }
  return { known: knownCategoryIds(custom), byLabel };
}

// Tricount's own category enum -> app category (D-04). SHOPPING, INSURANCE and OTHER are left out
// on purpose (D-15): a mapped value locks the row above every app level, and the user ruled to let
// the app's own tagging decide those. Mapping one later is a one-line edit here. Together with
// UNCATEGORIZED, unknown values and '' they mean "no Tricount category", so the next level decides.
export const TRICOUNT_MAP: Readonly<Record<string, string>> = Object.freeze({
  GROCERIES: 'std:supermercado',
  FOOD_AND_DRINK: 'std:restaurantes',
  TRANSPORT: 'std:transporte',
  TRAVEL: 'std:viajes-alojamiento',
  ENTERTAINMENT: 'std:ocio',
  HEALTHCARE: 'std:salud',
  RENT_AND_UTILITIES: 'std:hogar',
});

// Custom text is tried first, for every entry (A2); text matching no label falls back to the enum.
// The enum is read through Object.hasOwn because it is untrusted upstream text.
export function tricountCategoryId(
  tricount: { standard: string; custom: string },
  byLabel: ReadonlyMap<string, string>,
): string | null {
  const custom = labelKey(tricount.custom);
  if (custom !== '') {
    const byText = byLabel.get(custom);
    if (byText !== undefined) return byText;
  }
  if (Object.hasOwn(TRICOUNT_MAP, tricount.standard))
    return TRICOUNT_MAP[tricount.standard] ?? null;
  return null;
}

const NO_CATEGORY: Resolved = Object.freeze({ categoryId: UNCATEGORIZED_ID, source: 'none' });

// A rule to UNCATEGORIZED_ID is an explicit 'Sin categoría' (D-16) and keeps source 'rule'. Rule
// ids come from storage, so lookups use Object.hasOwn (a name 'constructor'
// must not resolve through an inherited property) and a dangling id degrades instead of throwing.
// Below a rule comes the keyword suggestion (CAT-05, D-02): derived on every call and never stored.
export function resolveNameLevel(
  nameKey: string,
  tags: TagsData,
  known: ReadonlySet<string>,
): Resolved {
  if (Object.hasOwn(tags.nameRules, nameKey)) {
    const categoryId = tags.nameRules[nameKey];
    if (categoryId !== undefined && known.has(categoryId)) return { categoryId, source: 'rule' };
  }
  const suggested = suggestCategory(nameKey);
  if (suggested !== null) return { categoryId: suggested, source: 'suggestion' };
  return NO_CATEGORY;
}

// D-02, D-03: Tricount's category comes first and no app level can change such a row. Then a
// per-expense exception beats the name rule. An exception to 'none' is an explicit
// 'Sin categoría' (D-16); a dangling exception id falls through to the name level.
export function resolveCategory(row: LedgerRow, tags: TagsData, ctx: ResolveContext): Resolved {
  const tricountId = tricountCategoryId(row.tricount, ctx.byLabel);
  if (tricountId !== null) return { categoryId: tricountId, source: 'tricount' };
  if (Object.hasOwn(tags.exceptions, row.id)) {
    const categoryId = tags.exceptions[row.id];
    if (categoryId !== undefined && ctx.known.has(categoryId)) {
      return { categoryId, source: 'exception' };
    }
  }
  return resolveNameLevel(row.nameKey, tags, ctx.known);
}

// Only expense rows resolve, whatever their status or `counts` (D-17: SETTLED rows are taggable);
// income, settle-up and unknown rows always resolve to none (D-11). Never mutates its input.
export function categorizeRows(rows: readonly LedgerRow[], tags: TagsData): CategorizedRow[] {
  const ctx = resolveContext(tags.customCategories);
  return rows.map((row) => ({
    ...row,
    ...(row.kind === 'expense' ? resolveCategory(row, tags, ctx) : NO_CATEGORY),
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

// One entry per name with at least one expense row currently showing a suggestion. A name whose
// rows are all Tricount-locked, or that has a rule, has none and is never pending (D-03, RESEARCH
// Pitfall 4). `count` is the name's expense rows; `totalMinor` sums the rows that count, so a
// SETTLED row is in `count` but not in `totalMinor` (D-17). Largest total first, ties by label.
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
      count: group.length,
      totalMinor: group.reduce((sum, row) => sum + (row.counts ? row.amountMinor : 0), 0),
    });
  }
  return pending.sort((a, b) => b.totalMinor - a.totalMinor || collator.compare(a.label, b.label));
}

// How many expense rows each category holds, for the Categorías screen and the delete dialog.
// `total`: every row resolved to the id, whatever the source. `assigned`: the rows an app rule or
// exception put there. `tricount`: the rows Tricount's own category locks there, which a delete
// leaves where they are (D-03). SETTLED rows count (D-17); income and rows resolved to none, even an
// explicit 'Sin categoría', do not.
export type CategoryUsage = { total: number; assigned: number; tricount: number };

export function categoryUsage(rows: readonly CategorizedRow[]): ReadonlyMap<string, CategoryUsage> {
  const usage = new Map<string, CategoryUsage>();
  for (const row of rows) {
    if (row.kind !== 'expense' || row.categoryId === UNCATEGORIZED_ID) continue;
    const current = usage.get(row.categoryId) ?? { total: 0, assigned: 0, tricount: 0 };
    current.total += 1;
    if (row.source === 'rule' || row.source === 'exception') current.assigned += 1;
    if (row.source === 'tricount') current.tricount += 1;
    usage.set(row.categoryId, current);
  }
  return usage;
}

// The category Tricount itself stores for an expense row, or null when it stores none. Rows whose
// category comes from a local rule, exception or suggestion are not in Tricount yet.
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
