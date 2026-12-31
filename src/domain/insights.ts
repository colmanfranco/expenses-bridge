import type { CategorizedRow } from './categorize.ts';
import { filterRows, type Period } from './filter.ts';

// Pure aggregation behind Resumen (Phase 3). Every figure of the page comes from one counted row
// set, so the monthly, category and payer views add up to the same total to the cent (D-08).
// Money stays integer cents; dates are 'YYYY-MM-DD' / 'YYYY-MM' text. The module never reads the
// clock: `today` is injected.

export type InsightFilters = { categoryId: string | null; period: Period };

export const EMPTY_INSIGHT_FILTERS: InsightFilters = Object.freeze({
  categoryId: null,
  period: Object.freeze({ from: null, to: null }),
});

export type MonthStatus = 'full' | 'running' | 'cut';

export type MonthBucket = {
  month: string; // 'YYYY-MM'
  status: MonthStatus;
  totalMinor: number;
  count: number;
  byCategory: ReadonlyMap<string, number>; // categoryId -> cents
};

// The rows Resumen sums: expenses that count, under the Desde / Hasta / Categoría filters. A filter
// with no category keeps income and transfer rows, so the kind and counts checks are mandatory.
export function countedRows(rows: readonly CategorizedRow[], f: InsightFilters): CategorizedRow[] {
  return filterRows(rows, { query: '', ...f }).filter(
    (row) => row.kind === 'expense' && row.counts,
  );
}

// One bucket per calendar month from the first to the last month that has counted spending in the
// whole ledger (not the category-filtered rows, so the axis does not jump when the category
// changes). A month with no spending is a zero bucket, never a gap (D-08).
export function buildMonths(
  all: readonly CategorizedRow[],
  f: InsightFilters,
  _today: string,
): MonthBucket[] {
  const ledgerRows = countedRows(all, EMPTY_INSIGHT_FILTERS);
  if (ledgerRows.length === 0) return [];
  let first = ledgerRows[0]?.month ?? '';
  let last = first;
  for (const row of ledgerRows) {
    if (row.month < first) first = row.month;
    if (row.month > last) last = row.month;
  }

  const totals = new Map<
    string,
    { totalMinor: number; count: number; byCategory: Map<string, number> }
  >();
  for (const row of countedRows(all, f)) {
    const bucket = totals.get(row.month) ?? { totalMinor: 0, count: 0, byCategory: new Map() };
    bucket.totalMinor += row.amountMinor;
    bucket.count += 1;
    bucket.byCategory.set(
      row.categoryId,
      (bucket.byCategory.get(row.categoryId) ?? 0) + row.amountMinor,
    );
    totals.set(row.month, bucket);
  }

  const months: MonthBucket[] = [];
  const end = Temporal.PlainYearMonth.from(last);
  for (
    let month = Temporal.PlainYearMonth.from(first);
    Temporal.PlainYearMonth.compare(month, end) <= 0;
    month = month.add({ months: 1 })
  ) {
    const key = month.toString();
    const bucket = totals.get(key);
    months.push({
      month: key,
      status: 'full',
      totalMinor: bucket?.totalMinor ?? 0,
      count: bucket?.count ?? 0,
      byCategory: bucket?.byCategory ?? new Map(),
    });
  }
  return months;
}

// Category totals of a counted row set, largest first, ties by category id ascending (code-unit
// order) so the stack order is the same on every device.
export function categoryTotals(
  counted: readonly CategorizedRow[],
): { categoryId: string; totalMinor: number }[] {
  const totals = new Map<string, number>();
  for (const row of counted) {
    totals.set(row.categoryId, (totals.get(row.categoryId) ?? 0) + row.amountMinor);
  }
  return [...totals.entries()]
    .map(([categoryId, totalMinor]) => ({ categoryId, totalMinor }))
    .sort(
      (a, b) =>
        b.totalMinor - a.totalMinor ||
        (a.categoryId < b.categoryId ? -1 : a.categoryId > b.categoryId ? 1 : 0),
    );
}
