import { allCategories, type Category, knownCategoryIds, UNCATEGORIZED_ID } from './categories.ts';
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
// ids come from storage or an imported file, so lookups use Object.hasOwn (a name 'constructor'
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

// The N of 'Todos "<nombre>" (N)': the expense rows of that name a rule will change, so rows locked
// by Tricount's own category are left out (D-03).
export function scopeCount(rows: readonly CategorizedRow[], nameKey: string): number {
  return rows.filter(
    (row) => row.kind === 'expense' && row.nameKey === nameKey && row.source !== 'tricount',
  ).length;
}
