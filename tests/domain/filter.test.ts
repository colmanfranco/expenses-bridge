import { describe, expect, it } from 'vitest';
import type { CategorizedRow } from '../../src/domain/categorize.ts';
import {
  activeFilterCount,
  EMPTY_AMOUNT,
  EMPTY_FILTERS,
  type Filters,
  filterRows,
  isFiltering,
  summarize,
} from '../../src/domain/filter.ts';
import { nameKey } from '../../src/domain/names.ts';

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
    expect(names(filterRows(rows, withQuery('cafe')))).toEqual([
      'Café',
      'CAFÉ',
      'Cafetería (centro)',
    ]);
  });

  it('keeps every row for an empty or whitespace-only query and is not filtering', () => {
    expect(filterRows(rows, withQuery('   '))).toHaveLength(rows.length);
    expect(filterRows(rows, withQuery(''))).toHaveLength(rows.length);
    expect(isFiltering(withQuery('   '))).toBe(false);
    expect(isFiltering(withQuery('te'))).toBe(true);
  });

  it.each([
    ['(', ['Cafetería (centro)']],
    ['.*', ['a.*b']],
    ['[', []],
    ['\\', []],
  ])('matches %j as plain text and never throws', (query, expected) => {
    expect(names(filterRows(rows, withQuery(query)))).toEqual(expected);
  });

  it('returns a new array in input order and leaves the input alone', () => {
    const result = filterRows(rows, EMPTY_FILTERS);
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
    row('sugerida', { categoryId: 'GROCERIES', source: 'suggestion' }),
    row('tricount', { categoryId: 'GROCERIES', source: 'tricount' }),
    row('ocio', { categoryId: 'ENTERTAINMENT', source: 'tricount' }),
    row('ingreso', { kind: 'income', categoryId: 'none', source: 'none' }),
    row('liquidacion', { kind: 'transfer', categoryId: 'none', source: 'none' }),
  ];
  const by = (categoryId: string | null) =>
    names(filterRows(rows, { ...EMPTY_FILTERS, categoryId }));

  it("keeps expense rows resolved to none and drops income and settle-up rows for 'none'", () => {
    expect(by('none')).toEqual(['sin']);
  });

  it('matches the resolved category whatever its source', () => {
    expect(by('GROCERIES')).toEqual(['sugerida', 'tricount']);
    expect(by('ENTERTAINMENT')).toEqual(['ocio']);
  });

  it('keeps every row for no category filter', () => {
    expect(by(null)).toHaveLength(rows.length);
  });
});

describe('filterRows: period (inclusive days, D-05)', () => {
  const dates = ['2026-12-15', '2026-12-01', '2026-11-30', '2026-11-01', '2025-12-31'];
  const rows = dates.map((date) => row(date, { date, month: date.slice(0, 7) }));
  const by = (from: string | null, to: string | null) =>
    names(filterRows(rows, { ...EMPTY_FILTERS, period: { from, to } }));

  it('a start date keeps that day and later (inclusive lower bound)', () => {
    expect(by('2026-12-01', null)).toEqual(['2026-12-15', '2026-12-01']);
  });

  it('an end date keeps that day and earlier (inclusive upper bound)', () => {
    expect(by(null, '2026-11-30')).toEqual(['2026-11-30', '2026-11-01', '2025-12-31']);
  });

  it('keeps both ends of a range, and a single-day range keeps that day only', () => {
    expect(by('2026-11-01', '2026-11-30')).toEqual(['2026-11-30', '2026-11-01']);
    expect(by('2026-12-01', '2026-12-01')).toEqual(['2026-12-01']);
  });

  it('the bounds are days, not months', () => {
    expect(by('2026-11-15', '2026-12-05')).toEqual(['2026-12-01', '2026-11-30']);
  });

  it('a range across a year boundary works', () => {
    expect(by('2025-12-31', '2026-11-01')).toEqual(['2026-11-01', '2025-12-31']);
  });

  it('a start after the end keeps nothing, and no bounds keep every row in input order', () => {
    expect(by('2026-12-01', '2026-11-01')).toEqual([]);
    expect(by(null, null)).toEqual(dates);
  });
});

describe('filterRows: amount (D-07, D-09, D-25)', () => {
  const rows = [
    row('under', { amountMinor: 1999 }),
    row('low', { amountMinor: 2000 }),
    row('mid', { amountMinor: 7550 }),
    row('high', { amountMinor: 15000 }),
    row('over', { amountMinor: 15001 }),
    row('ingreso', { kind: 'income', amountMinor: 5000 }),
    row('liquidacion', { kind: 'transfer', amountMinor: 5000 }),
  ];
  const by = (amount: { min: number | null; max: number | null }) =>
    names(filterRows(rows, { ...EMPTY_FILTERS, amount }));

  it('keeps expense rows inside the inclusive range and drops 19,99 and 150,01', () => {
    expect(by({ min: 2000, max: 15000 })).toEqual(['low', 'mid', 'high']);
  });

  it('drops income and settle-up rows whatever their amount while a range is set', () => {
    expect(by({ min: 0, max: null })).not.toContain('ingreso');
    expect(by({ min: null, max: 1_000_000 })).not.toContain('liquidacion');
  });

  it('keeps every row, income and transfers included, for an empty range', () => {
    expect(by(EMPTY_AMOUNT)).toHaveLength(rows.length);
    expect(by({ min: null, max: null })).toEqual(names(rows));
  });

  it('treats a missing side as open', () => {
    expect(by({ min: 15000, max: null })).toEqual(['high', 'over']);
    expect(by({ min: null, max: 2000 })).toEqual(['under', 'low']);
  });
});

describe('activeFilterCount', () => {
  it('counts category and period that differ from the defaults; the query is not counted', () => {
    expect(activeFilterCount(EMPTY_FILTERS)).toBe(0);
    expect(activeFilterCount(withQuery('cafe'))).toBe(0);
    expect(
      activeFilterCount({
        ...EMPTY_FILTERS,
        query: 'x',
        categoryId: 'none',
        period: { from: '2026-01-01', to: '2026-12-31' },
      }),
    ).toBe(2);
  });

  it('counts the period once whether one or both bounds are set', () => {
    expect(activeFilterCount({ ...EMPTY_FILTERS, period: { from: '2026-01-01', to: null } })).toBe(
      1,
    );
    expect(activeFilterCount({ ...EMPTY_FILTERS, period: { from: null, to: '2026-01-01' } })).toBe(
      1,
    );
    expect(
      activeFilterCount({ ...EMPTY_FILTERS, period: { from: '2026-01-01', to: '2026-02-01' } }),
    ).toBe(1);
    expect(isFiltering({ ...EMPTY_FILTERS, period: { from: '2026-01-01', to: null } })).toBe(true);
  });

  it('counts a set amount range once and an empty one not at all (D-07)', () => {
    expect(activeFilterCount({ ...EMPTY_FILTERS, amount: EMPTY_AMOUNT })).toBe(0);
    expect(activeFilterCount({ ...EMPTY_FILTERS, amount: { min: 2000, max: null } })).toBe(1);
    expect(activeFilterCount({ ...EMPTY_FILTERS, amount: { min: null, max: 9000 } })).toBe(1);
    expect(activeFilterCount({ ...EMPTY_FILTERS, amount: { min: 2000, max: 9000 } })).toBe(1);
    expect(isFiltering({ ...EMPTY_FILTERS, amount: { min: 2000, max: null } })).toBe(true);
  });
});
