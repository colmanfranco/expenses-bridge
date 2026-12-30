import { describe, expect, it } from 'vitest';
import type { CategorizedRow } from '../../src/domain/categorize.ts';
import {
  EMPTY_FILTERS,
  type Filters,
  filterRows,
  isFiltering,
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
