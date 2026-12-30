import type { CategorizedRow, Resolved } from './categorize.ts';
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

// One taggable name (D-08): every expense row sharing a nameKey. `count` includes rows that do not
// count (SETTLED, D-17); `totalMinor` sums only the rows that do. `resolved` is the name-level
// value, or a Tricount lock when every row is locked (D-03).
export type NameGroup<T extends CategorizedRow = CategorizedRow> = {
  nameKey: string;
  label: string;
  count: number;
  totalMinor: number;
  resolved: Resolved;
  rows: T[];
};

const labelCollator = new Intl.Collator('es');

function isUndecided(group: NameGroup<CategorizedRow>): boolean {
  return group.resolved.source === 'none' || group.resolved.source === 'suggestion';
}

// Income and settle-up rows are left out (D-11). Undecided names come first, then the rest, each
// block by total descending. `nameLevel` is a callback so this module stays free of tags.
export function groupByName<T extends CategorizedRow>(
  rows: readonly T[],
  nameLevel: (nameKey: string) => Resolved,
): NameGroup<T>[] {
  const byKey = new Map<string, T[]>();
  for (const row of rows) {
    if (row.kind !== 'expense') continue;
    const group = byKey.get(row.nameKey);
    if (group) group.push(row);
    else byKey.set(row.nameKey, [row]);
  }
  const groups: NameGroup<T>[] = [];
  for (const [nameKey, groupRows] of byKey) {
    const newest = sortExpenses(groupRows, 'date');
    const first = newest[0];
    if (first === undefined) continue;
    const locked = newest.every((row) => row.source === 'tricount');
    groups.push({
      nameKey,
      label: displayLabel(newest),
      count: newest.length,
      totalMinor: newest.reduce((sum, row) => sum + (row.counts ? row.amountMinor : 0), 0),
      resolved: locked ? { categoryId: first.categoryId, source: 'tricount' } : nameLevel(nameKey),
      rows: newest,
    });
  }
  return groups.sort(
    (a, b) =>
      Number(!isUndecided(a)) - Number(!isUndecided(b)) ||
      b.totalMinor - a.totalMinor ||
      labelCollator.compare(a.label, b.label),
  );
}
