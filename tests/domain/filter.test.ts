import { describe, expect, it } from 'vitest';
import type { CategorizedRow } from '../../src/domain/categorize.ts';
import {
  activeFilterCount,
  EMPTY_FILTERS,
  type Filters,
  filterRows,
  isFiltering,
  periodMonths,
  summarize,
} from '../../src/domain/filter.ts';
import { nameKey } from '../../src/domain/names.ts';

const TODAY = '2026-12-15';

function row(name: string, overrides: Partial<CategorizedRow> = {}): CategorizedRow {
  return {
    id: name,
    sortKey: '2026-12-01T10:00:00.000000',
    date: '2026-12-01',
    month: '2026-12',
    name,
    nameKey: nameKey(name),
    amountMinor: 100,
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

function names(rows: readonly CategorizedRow[]): string[] {
  return rows.map((r) => r.name);
}

function withQuery(query: string): Filters {
  return { ...EMPTY_FILTERS, query };
}

describe('filterRows: search by name (EXP-02)', () => {
  const rows = [row('Café'), row('CAFÉ'), row('Té'), row('Cafetería (centro)'), row('a.*b')];

  it('ignores case and accents', () => {
    expect(names(filterRows(rows, withQuery('cafe'), TODAY))).toEqual([
      'Café',
      'CAFÉ',
      'Cafetería (centro)',
    ]);
  });

  it('keeps every row for an empty or whitespace-only query and is not filtering', () => {
    expect(filterRows(rows, withQuery('   '), TODAY)).toHaveLength(rows.length);
    expect(filterRows(rows, withQuery(''), TODAY)).toHaveLength(rows.length);
    expect(isFiltering(withQuery('   '))).toBe(false);
    expect(isFiltering(withQuery('te'))).toBe(true);
  });

  it.each([
    ['(', ['Cafetería (centro)']],
    ['.*', ['a.*b']],
    ['[', []],
    ['\\', []],
  ])('matches %j as plain text and never throws', (query, expected) => {
    expect(names(filterRows(rows, withQuery(query), TODAY))).toEqual(expected);
  });

  it('returns a new array in input order and leaves the input alone', () => {
    const result = filterRows(rows, EMPTY_FILTERS, TODAY);
    expect(result).not.toBe(rows);
    expect(names(result)).toEqual(names(rows));
  });
});

describe('summarize', () => {
  it('sums integer cents with no floating-point artifact and skips rows that do not count', () => {
    const rows = [
      row('a', { amountMinor: 10 }),
      row('b', { amountMinor: 20 }),
      row('c', { amountMinor: 9_999, counts: false }),
    ];
    expect(summarize(rows)).toEqual({ count: 3, totalMinor: 30 });
    expect(summarize([])).toEqual({ count: 0, totalMinor: 0 });
  });
});

describe('filterRows: category (EXP-02, D-11)', () => {
  const rows = [
    row('sin', { categoryId: 'none', source: 'none' }),
    row('sugerida', { categoryId: 'std:supermercado', source: 'suggestion' }),
    row('tricount', { categoryId: 'std:supermercado', source: 'tricount' }),
    row('ocio', { categoryId: 'std:ocio', source: 'tricount' }),
    row('ingreso', { kind: 'income', categoryId: 'none', source: 'none' }),
    row('liquidacion', { kind: 'transfer', categoryId: 'none', source: 'none' }),
  ];
  const by = (categoryId: string | null) =>
    names(filterRows(rows, { ...EMPTY_FILTERS, categoryId }, TODAY));

  it("keeps expense rows resolved to none and drops income and settle-up rows for 'none'", () => {
    expect(by('none')).toEqual(['sin']);
  });

  it('matches the resolved category whatever its source', () => {
    expect(by('std:supermercado')).toEqual(['sugerida', 'tricount']);
    expect(by('std:ocio')).toEqual(['ocio']);
  });

  it('keeps every row for no category filter', () => {
    expect(by(null)).toHaveLength(rows.length);
  });
});

describe('filterRows: payer', () => {
  it('keeps only the rows paid by that member', () => {
    const rows = [
      row('a', { payerName: 'Persona A' }),
      row('b', { payerName: 'Persona B' }),
      row('b2', { payerName: 'Persona B' }),
    ];
    expect(names(filterRows(rows, { ...EMPTY_FILTERS, payerName: 'Persona B' }, TODAY))).toEqual([
      'b',
      'b2',
    ]);
  });
});

describe('filterRows: period with an injected today (2026-12-15)', () => {
  const months = ['2026-12', '2026-11', '2026-10', '2026-09', '2025-12'];
  const rows = months.map((month) => row(month, { month }));
  const by = (period: Filters['period'], today = TODAY) =>
    filterRows(rows, { ...EMPTY_FILTERS, period }, today).map((r) => r.month);

  it('this-month keeps the current month only', () => {
    expect(by('this-month')).toEqual(['2026-12']);
  });

  it('last-3-months keeps the current month and the two before it', () => {
    expect(by('last-3-months')).toEqual(['2026-12', '2026-11', '2026-10']);
  });

  it('last-3-months crosses a year boundary', () => {
    expect(by('last-3-months', '2027-01-05')).toEqual(['2026-12', '2026-11']);
    expect(
      filterRows(
        [row('x', { month: '2026-11' }), row('y', { month: '2026-10' })],
        { ...EMPTY_FILTERS, period: 'last-3-months' },
        '2027-01-05',
      ).map((r) => r.month),
    ).toEqual(['2026-11']);
  });

  it('this-year drops the previous year', () => {
    expect(by('this-year')).toEqual(['2026-12', '2026-11', '2026-10', '2026-09']);
  });

  it('a month entry keeps only that month and all keeps everything', () => {
    expect(by('month:2026-11')).toEqual(['2026-11']);
    expect(by('all')).toEqual(months);
  });
});

describe('periodMonths', () => {
  it('returns the distinct months present, newest first', () => {
    const rows = [
      row('a', { month: '2026-11' }),
      row('b', { month: '2026-12' }),
      row('c', { month: '2026-11' }),
      row('d', { month: '2025-12' }),
    ];
    expect(periodMonths(rows)).toEqual(['2026-12', '2026-11', '2025-12']);
    expect(periodMonths([])).toEqual([]);
  });
});

describe('activeFilterCount', () => {
  it('counts category, payer and period that differ from the defaults; the query is not counted', () => {
    expect(activeFilterCount(EMPTY_FILTERS)).toBe(0);
    expect(activeFilterCount(withQuery('cafe'))).toBe(0);
    expect(
      activeFilterCount({
        query: 'x',
        categoryId: 'none',
        payerName: 'Persona A',
        period: 'this-year',
      }),
    ).toBe(3);
    expect(activeFilterCount({ ...EMPTY_FILTERS, payerName: 'Persona A' })).toBe(1);
    expect(isFiltering({ ...EMPTY_FILTERS, period: 'this-month' })).toBe(true);
  });
});
