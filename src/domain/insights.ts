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

export const MAX_AXIS_MONTHS = 600; // 50 years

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
  today: string,
): MonthBucket[] {
  const { from, to } = f.period;
  // A start after the end matches nothing (D-05).
  if (from !== null && to !== null && from > to) return [];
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

  // The bounds clip the axis ('YYYY-MM' text compares chronologically); a Desde before the data adds
  // no leading empty month and a Hasta after it no trailing one.
  if (from !== null && from.slice(0, 7) > first) first = from.slice(0, 7);
  if (to !== null && to.slice(0, 7) < last) last = to.slice(0, 7);
  if (first > last) return [];
  // A bad upstream date (year 9999) must not build an axis of ~100k months: keep at most the last
  // MAX_AXIS_MONTHS months.
  const earliest = Temporal.PlainYearMonth.from(last)
    .subtract({ months: MAX_AXIS_MONTHS - 1 })
    .toString();
  if (first < earliest) first = earliest;

  const currentMonth = today.slice(0, 7);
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
      status: monthStatus(month, key, currentMonth, f.period),
      totalMinor: bucket?.totalMinor ?? 0,
      count: bucket?.count ?? 0,
      byCategory: bucket?.byCategory ?? new Map(),
    });
  }
  return months;
}

// Running: the month of today or later. Cut: Desde is after the month's first day or Hasta before its
// last day, compared as 'YYYY-MM-DD' text like filterRows. Bounds that touch the month edge keep it
// full. The first month of the ledger counts as full even if the tricount started mid-month.
function monthStatus(
  month: Temporal.PlainYearMonth,
  key: string,
  currentMonth: string,
  { from, to }: Period,
): MonthStatus {
  if (key >= currentMonth) return 'running';
  const firstDay = month.toPlainDate({ day: 1 }).toString();
  const lastDay = month.toPlainDate({ day: month.daysInMonth }).toString();
  return (from !== null && from > firstDay) || (to !== null && to < lastDay) ? 'cut' : 'full';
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

// Why a stat cannot be computed; the UI turns each reason into its own sentence.
export type Unavailable = {
  kind: 'na';
  reason: 'noFullMonth' | 'needTwoMonths' | 'previousZero' | 'noPriorYear';
};

// Average and median over the full months only (running and cut months never enter, D-14). A full
// month with no spending is a real month. Rounded once, to the cent; an even count takes the mean of
// the middle two.
export function monthStats(months: readonly MonthBucket[]): {
  fullCount: number;
  averageMinor: number | null;
  medianMinor: number | null;
} {
  const totals = months
    .filter((bucket) => bucket.status === 'full')
    .map((bucket) => bucket.totalMinor)
    .sort((a, b) => a - b);
  const fullCount = totals.length;
  if (fullCount === 0) return { fullCount, averageMinor: null, medianMinor: null };
  const sum = totals.reduce((acc, total) => acc + total, 0);
  const middle = fullCount >> 1;
  const medianMinor =
    fullCount % 2 === 1
      ? (totals[middle] ?? 0)
      : Math.round(((totals[middle - 1] ?? 0) + (totals[middle] ?? 0)) / 2);
  return { fullCount, averageMinor: Math.round(sum / fullCount), medianMinor };
}
