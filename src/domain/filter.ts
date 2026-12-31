import type { CategorizedRow } from './categorize.ts';
import { nameKey } from './names.ts';

// The shared period model of Gastos and the Phase 3 Resumen (D-05): inclusive 'YYYY-MM-DD' days,
// null meaning no bound.
export type Period = { from: string | null; to: string | null };

export type Filters = {
  query: string;
  categoryId: string | null;
  payerName: string | null;
  period: Period;
};

export const EMPTY_FILTERS: Filters = Object.freeze({
  query: '',
  categoryId: null,
  payerName: null,
  period: Object.freeze({ from: null, to: null }),
});

// Search and filters over the categorized rows (EXP-02). Always a new array in input order. The
// query is compared as plain text after the same normalization as name rules (case and accents
// ignored); it never becomes a regular expression, so special characters are literal (T-02-10).
// A category filter keeps only expense rows: income and settle-up rows have no category (D-11).
// The period bounds are inclusive days compared as text with the row's 'YYYY-MM-DD' date (fixed
// width, so text order is chronological; never parsed, so a malformed bound cannot throw). A start
// after the end keeps nothing.
export function filterRows<T extends CategorizedRow>(rows: readonly T[], f: Filters): T[] {
  const q = nameKey(f.query);
  const { from, to } = f.period;
  return rows.filter(
    (row) =>
      (q === '' || row.nameKey.includes(q)) &&
      (f.categoryId === null || (row.kind === 'expense' && row.categoryId === f.categoryId)) &&
      (f.payerName === null || row.payerName === f.payerName) &&
      (from === null || row.date >= from) &&
      (to === null || row.date <= to),
  );
}

// The panel filters that differ from their default; the search query is not counted.
export function activeFilterCount(f: Filters): number {
  return (
    (f.categoryId !== null ? 1 : 0) +
    (f.payerName !== null ? 1 : 0) +
    (f.period.from !== null || f.period.to !== null ? 1 : 0)
  );
}

export function isFiltering(f: Filters): boolean {
  return nameKey(f.query) !== '' || activeFilterCount(f) > 0;
}

// Integer cents: the sum is formatted once by the caller, so 0,10 + 0,20 has no float artifact.
export function summarize(rows: readonly CategorizedRow[]): { count: number; totalMinor: number } {
  return {
    count: rows.length,
    totalMinor: rows.reduce((sum, row) => sum + (row.counts ? row.amountMinor : 0), 0),
  };
}
