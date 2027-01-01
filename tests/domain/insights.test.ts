import { describe, expect, it } from 'vitest';
import type { CategorizedRow } from '../../src/domain/categorize.ts';
import { type AmountRange, EMPTY_AMOUNT, filterRows, summarize } from '../../src/domain/filter.ts';
import {
  biggestExpenses,
  buildMonths,
  categoryDrill,
  categoryTotals,
  countedRows,
  EMPTY_INSIGHT_FILTERS,
  type InsightFilters,
  MAX_AXIS_MONTHS,
  monthDrill,
  monthOverMonth,
  monthStats,
  nameDrill,
  payerTotals,
  share,
  topMonths,
  topNames,
  yearOverYear,
  yearSlots,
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
const filters = (
  from: string | null,
  to: string | null,
  categoryId: string | null = null,
  amount: AmountRange = EMPTY_AMOUNT,
) => ({ categoryId, period: { from, to }, amount }) satisfies InsightFilters;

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

  it('carries the spending of each payer per month; a zero month has an empty map', () => {
    const rows = [
      row('p', '2025-01-20', 1000, { payerName: 'Persona A' }),
      row('q', '2025-03-05', 2500, { payerName: 'Persona B' }),
      row('r', '2025-03-30', 500, { payerName: 'Persona A' }),
    ];
    const months = buildMonths(rows, EMPTY_INSIGHT_FILTERS, TODAY);
    expect(months[0]?.byPayer.get('Persona A')).toBe(1000);
    expect(months[1]?.byPayer.size).toBe(0);
    expect(months[2]?.byPayer.get('Persona A')).toBe(500);
    expect(months[2]?.byPayer.get('Persona B')).toBe(2500);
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

describe('three views against the Total (INS-03, D-08)', () => {
  // Two payers, four categories and an empty February; spending only (D-18).
  const rows = [
    row('a', '2025-01-05', 12345, { categoryId: 'GROCERIES', payerName: 'Persona A' }),
    row('b', '2025-01-20', 6789, { categoryId: 'TRANSPORT', payerName: 'Persona B' }),
    row('c', '2025-03-02', 4000, { categoryId: 'FOOD_AND_DRINK', payerName: 'Persona B' }),
    row('d', '2025-03-15', 1, { categoryId: 'none', payerName: 'Persona A' }),
    row('e', '2025-03-31', 999, { categoryId: 'GROCERIES', payerName: 'Persona B' }),
    row('f', '2025-04-01', 5000, { categoryId: 'TRANSPORT', payerName: 'Persona A' }),
    // Rows that never count, whatever the filter.
    row('g', '2025-02-10', 777, { kind: 'income', payerName: 'Persona A' }),
    row('h', '2025-03-10', 888, { counts: false, payerName: 'Persona B' }),
  ];

  const cases: [string, InsightFilters][] = [
    ['empty filters', EMPTY_INSIGHT_FILTERS],
    ['a category filter', filters(null, null, 'GROCERIES')],
    ['a date range cutting two months', filters('2025-01-10', '2025-03-20')],
    ['a category and a date range', filters('2025-01-01', '2025-03-31', 'TRANSPORT')],
    ['a range that matches nothing', filters('2026-01-01', null)],
  ];

  it.each(cases)('has monthly, category and payer sums equal to the Total for %s', (_, applied) => {
    const counted = countedRows(rows, applied);
    const total = summarize(counted).totalMinor;
    const sum = (list: { totalMinor: number }[]) => list.reduce((acc, x) => acc + x.totalMinor, 0);
    expect(sum(buildMonths(rows, applied, TODAY))).toBe(total);
    expect(sum(categoryTotals(counted))).toBe(total);
    expect(sum(payerTotals(counted))).toBe(total);
  });

  it('has each month byPayer adding up to the month total', () => {
    for (const month of buildMonths(rows, EMPTY_INSIGHT_FILTERS, TODAY)) {
      const sum = [...month.byPayer.values()].reduce((acc, minor) => acc + minor, 0);
      expect(sum).toBe(month.totalMinor);
    }
  });

  it('puts the larger payer first and breaks ties by name whatever the input order', () => {
    expect(payerTotals(countedRows(rows, EMPTY_INSIGHT_FILTERS))).toEqual([
      { payerName: 'Persona A', totalMinor: 17346 },
      { payerName: 'Persona B', totalMinor: 11788 },
    ]);
    const tied = [
      row('p', '2025-01-01', 100, { payerName: 'Zoe' }),
      row('q', '2025-01-01', 100, { payerName: 'Ana' }),
    ];
    const order = (list: CategorizedRow[]) => payerTotals(list).map((p) => p.payerName);
    expect(order(tied)).toEqual(['Ana', 'Zoe']);
    expect(order([...tied].reverse())).toEqual(['Ana', 'Zoe']);
  });
});

describe('share', () => {
  it('is null for a zero total, 0 for a zero part and part over total otherwise', () => {
    expect(share(5, 0)).toBeNull();
    expect(share(0, 100)).toBe(0);
    expect(share(25, 100)).toBe(0.25);
  });
});

describe('category totals against the Total (INS-10)', () => {
  const rows = [
    row('a', '2025-01-01', 60000, { categoryId: 'x' }),
    row('b', '2025-01-02', 30000, { categoryId: 'y' }),
    row('c', '2025-01-03', 9000, { categoryId: 'z' }),
    row('d', '2025-01-04', 1000),
  ];

  it('adds up to the Total of summarize, to the cent', () => {
    const counted = countedRows(rows, EMPTY_INSIGHT_FILTERS);
    const sum = categoryTotals(counted).reduce((total, c) => total + c.totalMinor, 0);
    expect(sum).toBe(summarize(counted).totalMinor);
  });

  it('puts equal totals in ascending id order whatever the input order', () => {
    const tied = [
      row('p', '2025-01-01', 100, { categoryId: 'b' }),
      row('q', '2025-01-01', 100, { categoryId: 'a' }),
    ];
    const order = (list: CategorizedRow[]) => categoryTotals(list).map((c) => c.categoryId);
    expect(order(tied)).toEqual(['a', 'b']);
    expect(order([...tied].reverse())).toEqual(['a', 'b']);
  });
});

// One expense per month on the 10th, so each month total is the given amount.
const monthly = (entries: [string, number][], overrides: Partial<CategorizedRow> = {}) =>
  entries.map(([month, amountMinor]) => row(`m-${month}`, `${month}-10`, amountMinor, overrides));

describe('monthStats', () => {
  const totals = (list: number[], first = '2025-01') =>
    buildMonths(
      list.map((amount, index) =>
        row(
          `t${index}`,
          `${Temporal.PlainYearMonth.from(first).add({ months: index }).toString()}-10`,
          amount,
        ),
      ),
      EMPTY_INSIGHT_FILTERS,
      '2030-01-01',
    );

  it('averages with one rounding and takes the middle total as the median', () => {
    expect(monthStats(totals([100, 200, 400]))).toEqual({
      fullCount: 3,
      averageMinor: 233,
      medianMinor: 200,
    });
  });

  it('takes the mean of the middle two for an even count', () => {
    expect(monthStats(totals([100, 200, 300, 401]))).toEqual({
      fullCount: 4,
      averageMinor: 250,
      medianMinor: 250,
    });
  });

  it('is null when no month is full, and the running and cut months never enter', () => {
    expect(monthStats([])).toEqual({ fullCount: 0, averageMinor: null, medianMinor: null });
    const months = buildMonths(
      monthly([
        ['2025-01', 1000],
        ['2025-02', 9000],
      ]),
      filters('2025-01-15', null),
      '2025-02-20',
    );
    expect(months.map((m) => m.status)).toEqual(['cut', 'running']);
    expect(monthStats(months).averageMinor).toBeNull();
  });

  it('counts a full month with no spending as a real month', () => {
    const months = buildMonths(
      monthly([
        ['2025-01', 300],
        ['2025-03', 300],
      ]),
      EMPTY_INSIGHT_FILTERS,
      '2030-01-01',
    );
    expect(monthStats(months)).toEqual({ fullCount: 3, averageMinor: 200, medianMinor: 300 });
  });
});

describe('monthOverMonth', () => {
  const mom = (
    entries: [string, number][],
    f: InsightFilters = EMPTY_INSIGHT_FILTERS,
    today = '2025-12-20',
  ) => monthOverMonth(buildMonths(monthly(entries), f, today));

  it('compares the latest full month with the month just before it', () => {
    expect(
      mom([
        ['2025-04', 400],
        ['2025-05', 500],
      ]),
    ).toEqual({ kind: 'value', latest: '2025-05', previous: '2025-04', ratio: 0.25 });
  });

  it('needs two full months', () => {
    expect(mom([['2025-04', 400]])).toEqual({ kind: 'na', reason: 'needTwoMonths' });
    expect(mom([])).toEqual({ kind: 'na', reason: 'needTwoMonths' });
  });

  it('is unavailable when the month before is running, cut or off the axis', () => {
    const two: [string, number][] = [
      ['2025-04', 400],
      ['2025-05', 500],
    ];
    // Latest full month is April itself: May is running.
    expect(mom(two, EMPTY_INSIGHT_FILTERS, '2025-05-20')).toEqual({
      kind: 'na',
      reason: 'needTwoMonths',
    });
    // April cut by Desde.
    expect(mom(two, filters('2025-04-10', null))).toEqual({
      kind: 'na',
      reason: 'needTwoMonths',
    });
    // Desde after April: April is off the axis.
    expect(mom(two, filters('2025-05-01', null))).toEqual({
      kind: 'na',
      reason: 'needTwoMonths',
    });
  });

  it('reports a zero previous month instead of dividing by it', () => {
    // 2025-04 is a zero-filled full month between the two months with spending.
    expect(
      mom([
        ['2025-03', 400],
        ['2025-05', 500],
      ]),
    ).toEqual({ kind: 'na', reason: 'previousZero' });
  });
});

describe('yearOverYear', () => {
  const all = [
    ...monthly([
      ['2024-09', 1000],
      ['2024-10', 1000],
      ['2024-11', 1000],
      ['2024-12', 1000],
      ['2025-06', 500],
      ['2025-09', 1500],
      ['2025-10', 1500],
      ['2025-11', 1500],
      ['2025-12', 1500],
    ]),
  ];
  const yoy = (rows: CategorizedRow[], f: InsightFilters) =>
    yearOverYear(rows, f, buildMonths(rows, f, '2026-03-01'));

  it('compares every full period month with the same month a year before', () => {
    expect(yoy(all, filters('2025-09-01', null))).toEqual({
      kind: 'value',
      ratio: 0.5,
      comparable: 4,
      periodMonths: 4,
      from: '2024-09',
      to: '2024-12',
      sameYear: true,
    });
  });

  it('compares only the months whose counterpart is on or after the first spending month', () => {
    const result = yoy(all, filters('2025-06-01', null));
    expect(result).toMatchObject({
      kind: 'value',
      comparable: 4,
      periodMonths: 7,
      from: '2024-09',
      to: '2024-12',
    });
  });

  it('is unavailable when no counterpart is on the ledger or the earlier total is 0', () => {
    expect(
      yoy(
        monthly([
          ['2025-09', 1500],
          ['2025-10', 1500],
        ]),
        EMPTY_INSIGHT_FILTERS,
      ),
    ).toEqual({
      kind: 'na',
      reason: 'noPriorYear',
    });
    // Counterparts exist but a different category: the earlier total with the filter is 0.
    const mixed = [
      ...monthly([['2024-09', 1000]], { categoryId: 'TRANSPORT' }),
      ...monthly(
        [
          ['2025-09', 1500],
          ['2025-10', 900],
        ],
        { categoryId: 'GROCERIES' },
      ),
    ];
    expect(yoy(mixed, filters('2025-09-01', '2025-09-30', 'GROCERIES'))).toEqual({
      kind: 'na',
      reason: 'noPriorYear',
    });
  });

  it('keeps the category filter but ignores Desde and Hasta on the earlier side', () => {
    const rows = [
      ...monthly(
        [
          ['2024-09', 1000],
          ['2024-10', 400],
        ],
        { categoryId: 'GROCERIES' },
      ),
      ...monthly([['2024-09', 7000]], { categoryId: 'TRANSPORT' }),
      ...monthly([['2025-09', 1500]], { categoryId: 'GROCERIES' }),
      ...monthly([['2025-10', 800]], { categoryId: 'GROCERIES' }),
    ];
    // Hasta 2025-09-30 excludes October of the period; 2024-09 is before Desde but still read.
    expect(yoy(rows, filters('2025-09-01', '2025-09-30', 'GROCERIES'))).toMatchObject({
      kind: 'value',
      ratio: 0.5,
      comparable: 1,
      periodMonths: 1,
    });
  });

  it('is not sameYear when the period spans two calendar years', () => {
    const rows = monthly([
      ['2024-11', 1000],
      ['2024-12', 1000],
      ['2025-01', 1000],
      ['2025-11', 1200],
      ['2025-12', 1200],
      ['2026-01', 1200],
    ]);
    expect(yoy(rows, filters('2025-11-01', '2026-01-31'))).toMatchObject({
      kind: 'value',
      sameYear: false,
      from: '2024-11',
      to: '2025-01',
    });
  });
});

describe('biggestExpenses (INS-08, D-11)', () => {
  it('ranks by amount, ties newest first, then by id, and does not mutate the input', () => {
    const rows = [
      row('b', '2025-02-01', 500),
      row('z', '2025-03-01', 500),
      row('a', '2025-03-01', 500),
      row('big', '2025-01-01', 900),
      row('small', '2025-04-01', 100),
    ];
    const before = rows.map((r) => r.id);
    expect(biggestExpenses(rows).map((r) => r.id)).toEqual(['big', 'a', 'z', 'b', 'small']);
    expect(rows.map((r) => r.id)).toEqual(before);
  });

  it('keeps at most `limit` rows', () => {
    const rows = Array.from({ length: 12 }, (_, i) => row(`r${i}`, '2025-01-01', 100 + i));
    expect(biggestExpenses(rows)).toHaveLength(10);
    expect(biggestExpenses(rows, 3).map((r) => r.id)).toEqual(['r11', 'r10', 'r9']);
    expect(biggestExpenses([])).toEqual([]);
  });
});

describe('topNames (INS-08)', () => {
  const named = (id: string, name: string, amountMinor: number, date = '2025-01-10') =>
    row(id, date, amountMinor, { name, nameKey: nameKey(name) });

  it('groups names that differ only by accent or case, keeps an emoji variant apart', () => {
    const rows = [
      named('1', 'Café', 100, '2025-01-01'),
      named('2', 'Café', 200, '2025-01-02'),
      named('3', 'cafe', 300, '2025-01-03'),
      named('4', 'CAFE', 400, '2025-01-04'),
      named('5', 'Café ☕', 5000),
    ];
    const top = topNames(rows);
    expect(top).toHaveLength(2);
    expect(top[0]).toEqual({ nameKey: 'cafe ☕', label: 'Café ☕', count: 1, totalMinor: 5000 });
    expect(top[1]).toEqual({ nameKey: 'cafe', label: 'Café', count: 4, totalMinor: 1000 });
  });

  it('orders equal totals by nameKey ascending and keeps at most `limit` rows', () => {
    const rows = [named('1', 'Zeta', 100), named('2', 'Alfa', 100), named('3', 'Beta', 100)];
    expect(topNames(rows).map((n) => n.label)).toEqual(['Alfa', 'Beta', 'Zeta']);
    expect(topNames(rows, 2)).toHaveLength(2);
    expect(topNames([])).toEqual([]);
  });
});

describe('topMonths (INS-08, D-13)', () => {
  const months = (entries: [string, number][], f = EMPTY_INSIGHT_FILTERS, today = '2025-12-20') =>
    buildMonths(monthly(entries), f, today);

  it('ranks the full months by total with the gap from the average', () => {
    const buckets = months([
      ['2025-01', 1000],
      ['2025-02', 3000],
      ['2025-03', 2000],
    ]);
    const average = monthStats(buckets).averageMinor;
    expect(topMonths(buckets, average)).toEqual([
      { month: '2025-02', totalMinor: 3000, gapMinor: 1000 },
      { month: '2025-03', totalMinor: 2000, gapMinor: 0 },
      { month: '2025-01', totalMinor: 1000, gapMinor: -1000 },
    ]);
  });

  it('orders equal totals newest first', () => {
    const buckets = months([
      ['2025-01', 1000],
      ['2025-02', 1000],
      ['2025-03', 1000],
    ]);
    expect(topMonths(buckets, 1000).map((m) => m.month)).toEqual(['2025-03', '2025-02', '2025-01']);
  });

  it('never ranks a running or cut month, and is empty with no full month or no average', () => {
    const buckets = months(
      [
        ['2025-01', 9000],
        ['2025-02', 1000],
        ['2025-03', 8000],
      ],
      filters('2025-01-15', '2025-03-31'),
      '2025-03-10',
    );
    // January is cut by Desde, March is running: only February is full.
    expect(buckets.map((b) => b.status)).toEqual(['cut', 'full', 'running']);
    expect(topMonths(buckets, 1000).map((m) => m.month)).toEqual(['2025-02']);
    expect(topMonths([], null)).toEqual([]);
    expect(topMonths(buckets, null)).toEqual([]);
    expect(
      topMonths(
        buckets.filter((b) => b.status !== 'full'),
        5000,
      ),
    ).toEqual([]);
  });

  it('keeps at most `limit` rows', () => {
    const buckets = months(
      Array.from({ length: 12 }, (_, i) => [`2024-${String(i + 1).padStart(2, '0')}`, 100 + i]),
    );
    expect(topMonths(buckets, 100)).toHaveLength(10);
    expect(topMonths(buckets, 100, 4)).toHaveLength(4);
  });
});

describe('monthDrill and nameDrill (INS-09, D-04, D-05)', () => {
  it('opens the whole month with the applied category when no dates are applied', () => {
    expect(monthDrill(filters(null, null, 'GROCERIES'), '2025-10')).toEqual({
      query: '',
      categoryId: 'GROCERIES',
      period: { from: '2025-10-01', to: '2025-10-31' },
      amount: EMPTY_AMOUNT,
    });
  });

  it('narrows to the applied range', () => {
    expect(monthDrill(filters('2025-10-15', null), '2025-10').period).toEqual({
      from: '2025-10-15',
      to: '2025-10-31',
    });
    expect(monthDrill(filters(null, '2025-10-20'), '2025-10').period).toEqual({
      from: '2025-10-01',
      to: '2025-10-20',
    });
  });

  it('ends February on its last day, leap year included', () => {
    expect(monthDrill(EMPTY_INSIGHT_FILTERS, '2024-02').period.to).toBe('2024-02-29');
    expect(monthDrill(EMPTY_INSIGHT_FILTERS, '2025-02').period.to).toBe('2025-02-28');
  });

  it('nameDrill searches the label as plain text with the applied category and dates', () => {
    const applied = filters('2025-01-01', '2025-06-30', 'TRANSPORT');
    expect(nameDrill(applied, 'a.*(b')).toEqual({
      query: 'a.*(b',
      categoryId: 'TRANSPORT',
      period: applied.period,
      amount: EMPTY_AMOUNT,
    });
  });
});

describe('drills and year over year carry the amount range (D-10)', () => {
  const range = { min: 2000, max: 15000 };
  const applied = filters('2025-01-01', '2025-06-30', 'TRANSPORT', range);

  it('categoryDrill, nameDrill and monthDrill copy the applied range', () => {
    expect(categoryDrill(applied, 'GROCERIES').amount).toEqual(range);
    expect(nameDrill(applied, 'Mercadona').amount).toEqual(range);
    expect(monthDrill(applied, '2025-03').amount).toEqual(range);
  });

  it('yearOverYear reads the earlier months under the same range', () => {
    const rows = [
      row('p1', '2024-09-03', 1000),
      row('p2', '2024-09-04', 4000),
      row('q1', '2025-09-03', 1500),
      row('q2', '2025-09-04', 8000),
    ];
    const run = (f: InsightFilters) => yearOverYear(rows, f, buildMonths(rows, f, '2026-03-01'));
    const open = run(filters('2025-09-01', null));
    expect(open).toMatchObject({ kind: 'value' });
    if (open.kind === 'value') expect(open.ratio).toBeCloseTo(9500 / 5000 - 1);
    const narrowed = run(filters('2025-09-01', null, null, { min: 3000, max: null }));
    expect(narrowed).toMatchObject({ kind: 'value' });
    if (narrowed.kind === 'value') expect(narrowed.ratio).toBeCloseTo(8000 / 4000 - 1);
  });

  it('countedRows under a range sums to filterRows plus the kind and counts checks', () => {
    const rows = [
      row('a', '2025-03-01', 1000),
      row('b', '2025-03-02', 5000),
      row('c', '2025-03-03', 9000, { kind: 'income' }),
      row('d', '2025-03-04', 6000, { counts: false }),
      row('e', '2025-03-05', 20000),
    ];
    const f = filters(null, null, null, { min: 2000, max: 15000 });
    const expected = filterRows(rows, { query: '', ...f }).filter(
      (r) => r.kind === 'expense' && r.counts,
    );
    expect(countedRows(rows, f)).toEqual(expected);
    expect(summarize(countedRows(rows, f)).totalMinor).toBe(5000);
  });
});

describe('yearSlots (D-12)', () => {
  const axis = buildMonths(ledger, EMPTY_INSIGHT_FILTERS, TODAY);

  it('always returns the 12 months Jan-Dec of the year, in order', () => {
    const slots = yearSlots(axis, 2025);
    expect(slots.map((slot) => slot.month)).toEqual(
      Array.from({ length: 12 }, (_, index) => `2025-${String(index + 1).padStart(2, '0')}`),
    );
    expect(yearSlots([], 2031)).toHaveLength(12);
  });

  it('carries the axis bucket for a month on the axis and null for every other month', () => {
    const slots = yearSlots(axis, 2025);
    expect(slots[0]?.bucket?.totalMinor).toBe(1000);
    expect(slots[1]?.bucket?.totalMinor).toBe(0);
    expect(slots[2]?.bucket?.totalMinor).toBe(3000);
    expect(slots.slice(3).every((slot) => slot.bucket === null)).toBe(true);
  });

  it('gives a year the axis does not reach twelve empty slots', () => {
    expect(yearSlots(axis, 2024).every((slot) => slot.bucket === null)).toBe(true);
  });
});
