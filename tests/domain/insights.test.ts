import { describe, expect, it } from 'vitest';
import type { CategorizedRow } from '../../src/domain/categorize.ts';
import {
  buildMonths,
  categoryTotals,
  countedRows,
  EMPTY_INSIGHT_FILTERS,
  type InsightFilters,
  MAX_AXIS_MONTHS,
} from '../../src/domain/insights.ts';
import { nameKey } from '../../src/domain/names.ts';

function row(
  id: string,
  date: string,
  amountMinor: number,
  overrides: Partial<CategorizedRow> = {},
): CategorizedRow {
  return {
    id,
    sortKey: `${date}T10:00:00.000000`,
    date,
    month: date.slice(0, 7),
    name: id,
    nameKey: nameKey(id),
    amountMinor,
    kind: 'expense',
    status: 'ACTIVE',
    payerName: 'Persona A',
    counts: true,
    excludedReason: null,
    tricount: { standard: '', custom: '' },
    categoryId: 'none',
    source: 'none',
    ...overrides,
  };
}

const TODAY = '2025-06-20';
const filters = (from: string | null, to: string | null, categoryId: string | null = null) =>
  ({ categoryId, period: { from, to } }) satisfies InsightFilters;

const ledger = [
  row('a', '2025-01-20', 1000, { categoryId: 'GROCERIES' }),
  row('b', '2025-03-05', 2500, { categoryId: 'TRANSPORT' }),
  row('c', '2025-03-30', 500, { categoryId: 'GROCERIES' }),
];

describe('month axis', () => {
  it('zero-fills the calendar months between the first and the last month with spending', () => {
    const months = buildMonths(ledger, EMPTY_INSIGHT_FILTERS, TODAY);
    expect(months.map((m) => m.month)).toEqual(['2025-01', '2025-02', '2025-03']);
    expect(months.map((m) => m.totalMinor)).toEqual([1000, 0, 3000]);
    expect(months[1]?.count).toBe(0);
    expect(months[1]?.byCategory.size).toBe(0);
    expect(months[2]?.byCategory.get('GROCERIES')).toBe(500);
  });

  it('is empty when the ledger has no counted spending', () => {
    expect(buildMonths([], EMPTY_INSIGHT_FILTERS, TODAY)).toEqual([]);
    expect(
      buildMonths([row('x', '2025-01-01', 100, { counts: false })], EMPTY_INSIGHT_FILTERS, TODAY),
    ).toEqual([]);
  });

  it('starts the axis at the Desde month and does not add empty months before the data', () => {
    const cut = buildMonths(ledger, filters('2025-02-10', null), TODAY);
    expect(cut.map((m) => m.month)).toEqual(['2025-02', '2025-03']);
    expect(cut[0]?.status).toBe('cut');
    const early = buildMonths(ledger, filters('2024-06-01', null), TODAY);
    expect(early.map((m) => m.month)).toEqual(['2025-01', '2025-02', '2025-03']);
    expect(early.every((m) => m.status !== 'cut')).toBe(true);
  });

  it('ends the axis at the Hasta month', () => {
    const cut = buildMonths(ledger, filters(null, '2025-02-15'), TODAY);
    expect(cut.map((m) => m.month)).toEqual(['2025-01', '2025-02']);
    expect(cut[1]?.status).toBe('cut');
  });

  it('caps the axis at MAX_AXIS_MONTHS months ending at the last month', () => {
    const months = buildMonths(
      [row('old', '2025-01-10', 100), row('bad', '9999-12-01', 100)],
      EMPTY_INSIGHT_FILTERS,
      TODAY,
    );
    expect(months).toHaveLength(MAX_AXIS_MONTHS);
    expect(months.at(-1)?.month).toBe('9999-12');
  });

  it('keeps the axis of the whole ledger when only a category is filtered', () => {
    const months = buildMonths(ledger, filters(null, null, 'TRANSPORT'), TODAY);
    expect(months.map((m) => m.month)).toEqual(['2025-01', '2025-02', '2025-03']);
    expect(months.map((m) => m.totalMinor)).toEqual([0, 0, 2500]);
  });
});

describe('month status (D-14)', () => {
  it('does not cut a month whose first or last day equals the bound, and cuts one day inside', () => {
    expect(buildMonths(ledger, filters(null, '2025-03-31'), TODAY).at(-1)?.status).toBe('full');
    expect(buildMonths(ledger, filters(null, '2025-03-30'), TODAY).at(-1)?.status).toBe('cut');
    expect(buildMonths(ledger, filters('2025-02-01', null), TODAY)[0]?.status).toBe('full');
    expect(buildMonths(ledger, filters('2025-02-02', null), TODAY)[0]?.status).toBe('cut');
  });

  it('marks the month of today as running, and a leap February last day as the month edge', () => {
    const months = buildMonths(ledger, EMPTY_INSIGHT_FILTERS, '2025-03-15');
    expect(months.map((m) => m.status)).toEqual(['full', 'full', 'running']);
    const leap = [row('l', '2024-02-10', 100), row('m', '2024-03-10', 100)];
    expect(buildMonths(leap, filters(null, '2024-03-31'), '2025-06-20')[1]?.status).toBe('full');
    expect(buildMonths(leap, filters('2024-02-01', '2024-02-29'), '2025-06-20')[0]?.status).toBe(
      'full',
    );
  });

  it('marks a month after the month of today as running too', () => {
    const months = buildMonths(ledger, EMPTY_INSIGHT_FILTERS, '2025-01-05');
    expect(months.map((m) => m.status)).toEqual(['running', 'running', 'running']);
  });

  it('counts the first month of the ledger as full even if its first row is late in the month', () => {
    expect(buildMonths(ledger, EMPTY_INSIGHT_FILTERS, TODAY)[0]?.status).toBe('full');
  });
});

describe('empty and inverted periods', () => {
  it('returns no month and no row when Desde is after Hasta', () => {
    const f = filters('2025-03-01', '2025-01-01');
    expect(buildMonths(ledger, f, TODAY)).toEqual([]);
    expect(countedRows(ledger, f)).toEqual([]);
  });

  it('returns no month when the period lies outside the data', () => {
    expect(buildMonths(ledger, filters('2026-01-01', null), TODAY)).toEqual([]);
    expect(buildMonths(ledger, filters(null, '2024-01-01'), TODAY)).toEqual([]);
  });
});

describe('what counts', () => {
  it('never lets a row with counts false or an income row reach a bucket', () => {
    const rows = [
      row('keep', '2025-03-01', 100),
      row('off', '2025-03-02', 900, { counts: false }),
      row('inc', '2025-03-03', 700, { kind: 'income' }),
    ];
    const months = buildMonths(rows, EMPTY_INSIGHT_FILTERS, TODAY);
    expect(months).toHaveLength(1);
    expect(months[0]?.totalMinor).toBe(100);
    expect(months[0]?.count).toBe(1);
    expect(countedRows(rows, EMPTY_INSIGHT_FILTERS).map((r) => r.id)).toEqual(['keep']);
  });
});

describe('purity', () => {
  it('returns equal results twice on frozen input and leaves the input unchanged', () => {
    const frozen = Object.freeze(ledger.map((r) => Object.freeze({ ...r })));
    const f = Object.freeze(filters('2025-01-10', '2025-03-30'));
    const before = JSON.stringify(frozen);
    const first = buildMonths(frozen, f, TODAY);
    const second = buildMonths(frozen, f, TODAY);
    expect(second).toEqual(first);
    expect(JSON.stringify(frozen)).toBe(before);
  });
});

describe('reconcile (D-08)', () => {
  it('has bucket totals equal to the counted rows total and to the category totals, to the cent', () => {
    const rows = [
      ...ledger,
      row('d', '2025-03-31', 10, { categoryId: 'OTHER' }),
      row('e', '2025-01-02', 20, { categoryId: 'none' }),
      row('f', '2025-03-04', 5, { kind: 'income' }),
    ];
    const counted = countedRows(rows, EMPTY_INSIGHT_FILTERS);
    const countedTotal = counted.reduce((sum, r) => sum + r.amountMinor, 0);
    const bucketTotal = buildMonths(rows, EMPTY_INSIGHT_FILTERS, TODAY).reduce(
      (sum, m) => sum + m.totalMinor,
      0,
    );
    const categoryTotal = categoryTotals(counted).reduce((sum, c) => sum + c.totalMinor, 0);
    expect(bucketTotal).toBe(countedTotal);
    expect(categoryTotal).toBe(countedTotal);
  });

  it('sorts category totals by amount descending, ties by id ascending', () => {
    const counted = [
      row('p', '2025-01-01', 100, { categoryId: 'b' }),
      row('q', '2025-01-01', 100, { categoryId: 'a' }),
      row('r', '2025-01-01', 300, { categoryId: 'c' }),
      row('s', '2025-01-01', 50, { categoryId: 'b' }),
    ];
    expect(categoryTotals(counted)).toEqual([
      { categoryId: 'c', totalMinor: 300 },
      { categoryId: 'b', totalMinor: 150 },
      { categoryId: 'a', totalMinor: 100 },
    ]);
  });
});
