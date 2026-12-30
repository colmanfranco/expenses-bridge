import { type Category, knownCategoryIds, UNCATEGORIZED_ID } from './categories.ts';
import type { LedgerRow } from './normalize.ts';
import type { TagsData } from './tags.ts';

// The whole D-02 order is declared here; levels are filled in place (the keyword suggestion level
// arrives in 02-07 between 'rule' and 'none').
export type Source = 'tricount' | 'exception' | 'rule' | 'suggestion' | 'none';

export type Resolved = { categoryId: string; source: Source };

export type CategorizedRow = LedgerRow & Resolved;

export type ResolveContext = { known: ReadonlySet<string> };

export function resolveContext(custom: readonly Category[]): ResolveContext {
  return { known: knownCategoryIds(custom) };
}

const NO_CATEGORY: Resolved = Object.freeze({ categoryId: UNCATEGORIZED_ID, source: 'none' });

// A rule to UNCATEGORIZED_ID is an explicit 'Sin categoría' (D-16) and keeps source 'rule'. Rule
// ids come from storage or an imported file, so lookups use Object.hasOwn (a name 'constructor'
// must not resolve through an inherited property) and a dangling id degrades instead of throwing.
export function resolveNameLevel(
  nameKey: string,
  tags: TagsData,
  known: ReadonlySet<string>,
): Resolved {
  if (Object.hasOwn(tags.nameRules, nameKey)) {
    const categoryId = tags.nameRules[nameKey];
    if (categoryId !== undefined && known.has(categoryId)) return { categoryId, source: 'rule' };
  }
  return NO_CATEGORY;
}

// D-02: a per-expense exception beats the name rule. An exception to 'none' is an explicit
// 'Sin categoría' (D-16); a dangling exception id falls through to the name level.
export function resolveCategory(row: LedgerRow, tags: TagsData, ctx: ResolveContext): Resolved {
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
