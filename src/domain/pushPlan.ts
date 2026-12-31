import type { CategorizedRow } from './categorize.ts';
import { storedCategoryId } from './categorize.ts';
import type { TagsData } from './tags.ts';

// One expense the one-time push writes to Tricount (D-06).
export type PushItem = { entryId: string; categoryId: string };

// The expenses the legacy Phase 2 tags still have to write: expense rows with no Tricount category
// whose exception, else name rule, gives a category. Keyword suggestions are never consulted. The
// plan is derived from the rows it is given, so planning again after some writes landed returns only
// the rest. Never mutates its inputs.
export function planPush(rows: readonly CategorizedRow[], legacy: TagsData): PushItem[] {
  const items: PushItem[] = [];
  for (const row of rows) {
    if (row.kind !== 'expense' || storedCategoryId(row) !== null) continue;
    const categoryId = legacy.exceptions[row.id] ?? legacy.nameRules[row.nameKey];
    if (categoryId === undefined) continue;
    items.push({ entryId: row.id, categoryId });
  }
  return items;
}
