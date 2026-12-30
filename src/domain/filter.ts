import type { CategorizedRow } from './categorize.ts';
import { nameKey } from './names.ts';

export type Period = 'all' | 'this-month' | 'last-3-months' | 'this-year' | `month:${string}`;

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
  period: 'all',
});

// Inclusive 'YYYY-MM' bounds of a period, from the injected `today` ('YYYY-MM-DD'); null = no bound.
// The module never reads the clock. Months are fixed-width text, so text order is chronological.
function periodBounds(period: Period, today: string): { from: string; to: string } | null {
  if (period === 'all') return null;
  if (period.startsWith('month:')) {
    const month = period.slice('month:'.length);
    return { from: month, to: month };
  }
  const now = Temporal.PlainDate.from(today);
  const current = now.toString().slice(0, 7);
  if (period === 'this-month') return { from: current, to: current };
  if (period === 'last-3-months') {
    return { from: now.subtract({ months: 2 }).toString().slice(0, 7), to: current };
  }
  return { from: `${current.slice(0, 4)}-01`, to: `${current.slice(0, 4)}-12` };
}

// Search and filters over the categorized rows (EXP-02). Always a new array in input order. The
// query is compared as plain text after the same normalization as name rules (case and accents
// ignored); it never becomes a regular expression, so special characters are literal (T-02-10).
// A category filter keeps only expense rows: income and settle-up rows have no category (D-11).
export function filterRows<T extends CategorizedRow>(
  rows: readonly T[],
  f: Filters,
  today: string,
): T[] {
  const q = nameKey(f.query);
  const bounds = periodBounds(f.period, today);
  return rows.filter(
    (row) =>
      (q === '' || row.nameKey.includes(q)) &&
      (f.categoryId === null || (row.kind === 'expense' && row.categoryId === f.categoryId)) &&
      (f.payerName === null || row.payerName === f.payerName) &&
      (bounds === null || (row.month >= bounds.from && row.month <= bounds.to)),
  );
}

// The distinct months present, newest first: the per-month entries of the period select.
export function periodMonths(rows: readonly { month: string }[]): string[] {
  return [...new Set(rows.map((row) => row.month))].sort().reverse();
}

// The panel filters that differ from their default; the search query is not counted.
export function activeFilterCount(f: Filters): number {
  return (
    (f.categoryId !== null ? 1 : 0) + (f.payerName !== null ? 1 : 0) + (f.period !== 'all' ? 1 : 0)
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
