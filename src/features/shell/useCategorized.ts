import { useMemo } from 'react';
import {
  type CategorizedRow,
  categorizeRows,
  pendingSuggestions,
} from '../../domain/categorize.ts';
import type { Ledger } from '../../domain/normalize.ts';
import { deriveCustomCategories, mergeCustomCategories } from '../../domain/tricountCategory.ts';
import { useTags } from '../../state/tagsStore.ts';

// The categories and categorized rows every tab reads, derived on every render and never stored.
// Tricount's own custom text comes first, then the categories only this device knows (D-11).
export function useCategorized(ledger: Ledger, token: string) {
  const tags = useTags(token);
  const custom = useMemo(
    () => mergeCustomCategories(deriveCustomCategories(ledger.rows), tags.customCategories),
    [ledger.rows, tags.customCategories],
  );
  const rows: CategorizedRow[] = useMemo(
    () => categorizeRows(ledger.rows, { customCategories: custom }),
    [ledger.rows, custom],
  );
  // Derived over every row: the strip ignores any filter and nothing here is stored (D-12).
  const pending = useMemo(() => pendingSuggestions(rows), [rows]);
  return { custom, rows, pending };
}
