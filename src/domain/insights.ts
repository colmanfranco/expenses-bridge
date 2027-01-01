import type { CategorizedRow } from './categorize.ts';
import { type AmountRange, EMPTY_AMOUNT, type Filters, filterRows, type Period } from './filter.ts';
import { displayLabel } from './list.ts';

// Pure aggregation behind Resumen (Phase 3). Every figure of the page comes from one counted row
// set, so the monthly, category and payer views add up to the same total to the cent (D-08).
// Money stays integer cents; dates are 'YYYY-MM-DD' / 'YYYY-MM' text. The module never reads the
// clock: `today` is injected.

export type InsightFilters = { categoryId: string | null; period: Period; amount: AmountRange };

export const EMPTY_INSIGHT_FILTERS: InsightFilters = Object.freeze({
  categoryId: null,
  period: Object.freeze({ from: null, to: null }),
  amount: EMPTY_AMOUNT,
});

export const MAX_AXIS_MONTHS = 600; // 50 years

export type MonthStatus = 'full' | 'running' | 'cut';

export type MonthBucket = {
  month: string; // 'YYYY-MM'
  status: MonthStatus;
  totalMinor: number;
  count: number;
  byCategory: ReadonlyMap<string, number>; // categoryId -> cents
  byPayer: ReadonlyMap<string, number>; // payerName -> cents
};

// The rows Resumen sums: expenses that count, under the Desde / Hasta / Categoría / importe filters. A filter
// with no category keeps income and transfer rows, so the kind and counts checks are mandatory.
export function countedRows(rows: readonly CategorizedRow[], f: InsightFilters): CategorizedRow[] {
  return filterRows(rows, { query: '', ...f }).filter(
    (row) => row.kind === 'expense' && row.counts,
  );
}

// The part of the counted spending that is still an unconfirmed suggestion (D-09).
export function suggestionMinor(counted: readonly CategorizedRow[]): number {
  let total = 0;
  for (const row of counted) if (row.source === 'suggestion') total += row.amountMinor;
  return total;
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
    {
      totalMinor: number;
      count: number;
      byCategory: Map<string, number>;
      byPayer: Map<string, number>;
    }
  >();
  for (const row of countedRows(all, f)) {
    const bucket = totals.get(row.month) ?? {
      totalMinor: 0,
      count: 0,
      byCategory: new Map(),
      byPayer: new Map(),
    };
    bucket.totalMinor += row.amountMinor;
    bucket.count += 1;
    bucket.byCategory.set(
      row.categoryId,
      (bucket.byCategory.get(row.categoryId) ?? 0) + row.amountMinor,
    );
    bucket.byPayer.set(row.payerName, (bucket.byPayer.get(row.payerName) ?? 0) + row.amountMinor);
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
      byPayer: bucket?.byPayer ?? new Map(),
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

export type YearSlot = { month: string; bucket: MonthBucket | null };

// The 12 months of `year`, January first, each with the bucket of the axis when the axis has it. A
// month off the axis (before the first spending, after the last, or outside Desde / Hasta) has no
// bucket and reads as an empty row.
export function yearSlots(months: readonly MonthBucket[], year: number): YearSlot[] {
  const byMonth = new Map(months.map((bucket) => [bucket.month, bucket]));
  return Array.from({ length: 12 }, (_, index) => {
    const month = Temporal.PlainYearMonth.from({ year, month: index + 1 }).toString();
    return { month, bucket: byMonth.get(month) ?? null };
  });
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

// Payer totals of a counted row set, largest first, ties by payer name ascending (code-unit order).
// Payers are grouped by display name: the rows carry no payer id, and two members who share a name
// would merge (accepted for a two-person tricount). The unknown payer is the literal '—'.
export function payerTotals(
  counted: readonly CategorizedRow[],
): { payerName: string; totalMinor: number }[] {
  const totals = new Map<string, number>();
  for (const row of counted) {
    totals.set(row.payerName, (totals.get(row.payerName) ?? 0) + row.amountMinor);
  }
  return [...totals.entries()]
    .map(([payerName, totalMinor]) => ({ payerName, totalMinor }))
    .sort(
      (a, b) =>
        b.totalMinor - a.totalMinor ||
        (a.payerName < b.payerName ? -1 : a.payerName > b.payerName ? 1 : 0),
    );
}

// A part's share of a total, 0 to 1; null when the total is 0 (nothing to divide). The counted rows
// are spending only (D-18), so neither argument is negative and there is no rule for a negative part.
export function share(part: number, total: number): number | null {
  return total === 0 ? null : part / total;
}

// The Gastos filters a category row in Resumen opens (INS-09, D-04): that category plus the applied
// Desde / Hasta and an empty search. A new object, so it overwrites whatever Gastos had and never
// aliases the Resumen state; the caller passes the applied filters, never a draft.
export function categoryDrill(applied: InsightFilters, categoryId: string): Filters {
  return { query: '', categoryId, period: applied.period, amount: applied.amount };
}

// The biggest expenses of a counted row set (INS-08, D-11): by amount, ties newest first, then by id,
// so two phones show the same order. Sorts a copy.
export function biggestExpenses(counted: readonly CategorizedRow[], limit = 10): CategorizedRow[] {
  return [...counted]
    .sort(
      (a, b) =>
        b.amountMinor - a.amountMinor ||
        (a.sortKey < b.sortKey ? 1 : a.sortKey > b.sortKey ? -1 : 0) ||
        (a.id < b.id ? -1 : a.id > b.id ? 1 : 0),
    )
    .slice(0, limit);
}

// The Gastos filters a top-name or biggest-expense row opens (INS-09, D-04): the name as a plain
// search plus the applied category and dates. The query is matched as a substring of the normalized
// name, never as a RegExp, so Gastos may list more rows than the row's own count.
export function nameDrill(applied: InsightFilters, label: string): Filters {
  return {
    query: label,
    categoryId: applied.categoryId,
    period: applied.period,
    amount: applied.amount,
  };
}

// Names with the most spending in a counted row set (INS-08): rows group by `nameKey` (accents,
// case and spacing folded, emoji kept), each group is labelled with the spelling `displayLabel`
// picks. Largest total first, ties by nameKey ascending (code-unit order).
export function topNames(
  counted: readonly CategorizedRow[],
  limit = 10,
): { nameKey: string; label: string; count: number; totalMinor: number }[] {
  const groups = new Map<string, CategorizedRow[]>();
  for (const row of counted) {
    const group = groups.get(row.nameKey);
    if (group === undefined) groups.set(row.nameKey, [row]);
    else group.push(row);
  }
  return [...groups.entries()]
    .map(([key, rows]) => ({
      nameKey: key,
      label: displayLabel(rows),
      count: rows.length,
      totalMinor: rows.reduce((sum, row) => sum + row.amountMinor, 0),
    }))
    .sort(
      (a, b) =>
        b.totalMinor - a.totalMinor || (a.nameKey < b.nameKey ? -1 : a.nameKey > b.nameKey ? 1 : 0),
    )
    .slice(0, limit);
}

// The full months ranked by total, each with its gap from the monthly average (INS-08, D-13). A
// running or cut month never ranks (D-14); no average means no full month. Equal totals: newest first.
export function topMonths(
  months: readonly MonthBucket[],
  averageMinor: number | null,
  limit = 10,
): { month: string; totalMinor: number; gapMinor: number }[] {
  if (averageMinor === null) return [];
  return months
    .filter((bucket) => bucket.status === 'full')
    .map(({ month, totalMinor }) => ({ month, totalMinor, gapMinor: totalMinor - averageMinor }))
    .sort(
      (a, b) => b.totalMinor - a.totalMinor || (a.month < b.month ? 1 : a.month > b.month ? -1 : 0),
    )
    .slice(0, limit);
}

// The Gastos filters a top-month row opens (INS-09, D-04, D-05): the month's first and last day,
// narrowed to the applied Desde / Hasta (compared as 'YYYY-MM-DD' text), and the applied category.
export function monthDrill(applied: InsightFilters, month: string): Filters {
  const yearMonth = Temporal.PlainYearMonth.from(month);
  const first = yearMonth.toPlainDate({ day: 1 }).toString();
  const last = yearMonth.toPlainDate({ day: yearMonth.daysInMonth }).toString();
  const { from, to } = applied.period;
  return {
    query: '',
    categoryId: applied.categoryId,
    period: {
      from: from !== null && from > first ? from : first,
      to: to !== null && to < last ? to : last,
    },
    amount: applied.amount,
  };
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

// Latest full month against the calendar month just before it (D-14). Only a full month on the axis
// can be the "before": a running, cut or off-axis month, or a lone full month, is `needTwoMonths`.
// Resumen counts spending only, so a previous total is never negative (D-18); 0 is `previousZero`.
export function monthOverMonth(
  months: readonly MonthBucket[],
): { kind: 'value'; latest: string; previous: string; ratio: number } | Unavailable {
  const latest = months.findLast((bucket) => bucket.status === 'full');
  if (latest === undefined) return { kind: 'na', reason: 'needTwoMonths' };
  const previousKey = Temporal.PlainYearMonth.from(latest.month).subtract({ months: 1 }).toString();
  const previous = months.find((bucket) => bucket.month === previousKey);
  if (previous === undefined || previous.status !== 'full') {
    return { kind: 'na', reason: 'needTwoMonths' };
  }
  if (previous.totalMinor <= 0) return { kind: 'na', reason: 'previousZero' };
  return {
    kind: 'value',
    latest: latest.month,
    previous: previous.month,
    ratio: (latest.totalMinor - previous.totalMinor) / previous.totalMinor,
  };
}

// The period's full months against the same calendar months one year earlier, read from the whole
// ledger under the same category and amount filters and whatever the Desde / Hasta range (D-15, D-10).
// A month counts only when its earlier counterpart is on or after the first month with spending, so a
// tricount younger than a year compares what it can. Nothing comparable, or an earlier total of 0
// (D-18), is `noPriorYear`.
export function yearOverYear(
  all: readonly CategorizedRow[],
  f: InsightFilters,
  months: readonly MonthBucket[],
):
  | {
      kind: 'value';
      ratio: number;
      comparable: number;
      periodMonths: number;
      from: string;
      to: string;
      sameYear: boolean;
    }
  | Unavailable {
  const periodFull = months.filter((bucket) => bucket.status === 'full');
  const latest = periodFull.at(-1);
  const ledgerRows = countedRows(all, EMPTY_INSIGHT_FILTERS);
  if (latest === undefined || ledgerRows.length === 0) return { kind: 'na', reason: 'noPriorYear' };
  let firstSpending = ledgerRows[0]?.month ?? '';
  for (const row of ledgerRows) if (row.month < firstSpending) firstSpending = row.month;

  // A `today` past the latest period month, so no earlier month reads as running.
  const after = Temporal.PlainYearMonth.from(latest.month)
    .add({ months: 1 })
    .toPlainDate({ day: 1 })
    .toString();
  const earlier = new Map(
    buildMonths(
      all,
      { categoryId: f.categoryId, period: EMPTY_INSIGHT_FILTERS.period, amount: f.amount },
      after,
    ).map((bucket) => [bucket.month, bucket.totalMinor] as const),
  );

  let periodTotal = 0;
  let earlierTotal = 0;
  let comparable = 0;
  let from = '';
  let to = '';
  const years = new Set<number>();
  for (const bucket of periodFull) {
    const month = Temporal.PlainYearMonth.from(bucket.month);
    const counterpart = month.subtract({ years: 1 }).toString();
    if (counterpart < firstSpending) continue;
    periodTotal += bucket.totalMinor;
    earlierTotal += earlier.get(counterpart) ?? 0;
    comparable += 1;
    if (from === '') from = counterpart;
    to = counterpart;
    years.add(month.year);
  }
  if (comparable === 0 || earlierTotal <= 0) return { kind: 'na', reason: 'noPriorYear' };
  return {
    kind: 'value',
    ratio: (periodTotal - earlierTotal) / earlierTotal,
    comparable,
    periodMonths: periodFull.length,
    from,
    to,
    sameYear: years.size === 1,
  };
}
