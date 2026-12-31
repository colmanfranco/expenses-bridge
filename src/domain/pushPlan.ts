import { knownCategoryIds, UNCATEGORIZED_ID } from './categories.ts';
import type { CategorizedRow } from './categorize.ts';
import { keepsCustomText, storedCategoryId } from './categorize.ts';
import type { TagsData } from './tags.ts';

// One expense the one-time push writes to Tricount (D-06).
export type PushItem = { entryId: string; categoryId: string };

// The expenses the legacy Phase 2 tags still have to write: expense rows with no Tricount category
// whose exception, else name rule, gives a category. Keyword suggestions are never consulted. Ids come
// from storage, so lookups use Object.hasOwn (a name such as 'constructor' is not an inherited rule)
// and a dangling id is skipped: a dangling exception falls back to the name's rule, like the Phase 2
// resolver. An explicit 'Sin categoría' writes nothing, because the row has no Tricount category to
// remove. The plan is derived from the rows it is given, so planning again after some writes landed
// returns only the rest. OTHER is skipped for a row that keeps custom text, which Tricount cannot clear
// (D-22 answer 1). Never mutates its inputs.
export function planPush(rows: readonly CategorizedRow[], legacy: TagsData): PushItem[] {
  const known = knownCategoryIds(legacy.customCategories);
  const lookup = (map: Record<string, string>, key: string): string | null => {
    if (!Object.hasOwn(map, key)) return null;
    const categoryId = map[key];
    return categoryId !== undefined && known.has(categoryId) ? categoryId : null;
  };
  const items: PushItem[] = [];
  for (const row of rows) {
    if (row.kind !== 'expense' || storedCategoryId(row) !== null) continue;
    const categoryId = lookup(legacy.exceptions, row.id) ?? lookup(legacy.nameRules, row.nameKey);
    if (categoryId === null || categoryId === UNCATEGORIZED_ID) continue;
    if (categoryId === 'OTHER' && keepsCustomText(row)) continue;
    items.push({ entryId: row.id, categoryId });
  }
  return items;
}
