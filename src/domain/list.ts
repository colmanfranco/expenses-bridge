import type { LedgerRow } from './normalize.ts';

export type MonthGroup<T extends LedgerRow = LedgerRow> = {
  month: string;
  totalMinor: number;
  rows: T[];
};

function byId(a: LedgerRow, b: LedgerRow): number {
  return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
}

// Later sortKey first. The keys are ISO text of fixed width, so text order is chronological.
function newestFirst(a: LedgerRow, b: LedgerRow): number {
  return a.sortKey < b.sortKey ? 1 : a.sortKey > b.sortKey ? -1 : 0;
}

// Always a new array. 'date': newest first, then id ascending. 'amount': largest amount first
// (integer minor units, never formatted text), then newest first, then id ascending.
export function sortExpenses<T extends LedgerRow>(rows: readonly T[], by: 'date' | 'amount'): T[] {
  const sorted = [...rows];
  if (by === 'date') return sorted.sort((a, b) => newestFirst(a, b) || byId(a, b));
  return sorted.sort((a, b) => b.amountMinor - a.amountMinor || newestFirst(a, b) || byId(a, b));
}

// Month groups newest first; each group's rows are in date order and its total is the sum of the
// rows that count, so the group totals add up to the ledger total.
export function groupByMonth<T extends LedgerRow>(rows: readonly T[]): MonthGroup<T>[] {
  const groups = new Map<string, T[]>();
  for (const row of sortExpenses(rows, 'date')) {
    const group = groups.get(row.month);
    if (group) group.push(row);
    else groups.set(row.month, [row]);
  }
  return [...groups.entries()]
    .sort(([a], [b]) => (a < b ? 1 : a > b ? -1 : 0))
    .map(([month, monthRows]) => ({
      month,
      totalMinor: monthRows.reduce((sum, row) => sum + (row.counts ? row.amountMinor : 0), 0),
      rows: monthRows,
    }));
}

// The distinct calendar years of the rows, ascending (empty for no rows).
export function dataYears(rows: readonly { month: string }[]): number[] {
  const years = new Set<number>();
  for (const row of rows) years.add(Temporal.PlainYearMonth.from(row.month).year);
  return [...years].sort((a, b) => a - b);
}

// The year to open on: today's year when it has rows, else the latest year with rows, else today's.
// `today` is injected: this module never reads the clock.
export function defaultYear(years: readonly number[], today: string): number {
  const current = Temporal.PlainDate.from(today).year;
  if (years.includes(current)) return current;
  return years.at(-1) ?? current;
}

// The 12 months of a year, January first. A month with rows is the very group groupByMonth returns
// (same total, same rows), so a tile total always equals its month header; others are empty.
export function monthsOfYear<T extends LedgerRow>(
  rows: readonly T[],
  year: number,
): MonthGroup<T>[] {
  const groups = new Map(groupByMonth(rows).map((group) => [group.month, group]));
  return Array.from({ length: 12 }, (_, index) => {
    const month = Temporal.PlainYearMonth.from({ year, month: index + 1 }).toString();
    return groups.get(month) ?? { month, totalMinor: 0, rows: [] };
  });
}

// The raw name shown for a set of rows that share a nameKey (D-10): the spelling that occurs most
// often; on a tie, the spelling of the row with the greatest sortKey (the newest). Pure.
export function displayLabel(rows: readonly LedgerRow[]): string {
  const spellings = new Map<string, { count: number; newest: string }>();
  for (const row of rows) {
    const seen = spellings.get(row.name);
    if (seen === undefined) spellings.set(row.name, { count: 1, newest: row.sortKey });
    else {
      seen.count += 1;
      if (row.sortKey > seen.newest) seen.newest = row.sortKey;
    }
  }
  let label = '';
  let best: { count: number; newest: string } | null = null;
  for (const [name, spelling] of spellings) {
    if (
      best === null ||
      spelling.count > best.count ||
      (spelling.count === best.count && spelling.newest > best.newest)
    ) {
      label = name;
      best = spelling;
    }
  }
  return label;
}
