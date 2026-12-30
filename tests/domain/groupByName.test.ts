import { describe, expect, it } from 'vitest';
import type { CategorizedRow, Resolved } from '../../src/domain/categorize.ts';
import { groupByName } from '../../src/domain/list.ts';

function row(overrides: Partial<CategorizedRow> = {}): CategorizedRow {
  return {
    id: 'r-1',
    sortKey: '2026-12-01T10:00:00.000000',
    date: '2026-12-01',
    month: '2026-12',
    name: 'Lorem',
    nameKey: 'lorem',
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

const none = (): Resolved => ({ categoryId: 'none', source: 'none' });
const rule = (): Resolved => ({ categoryId: 'std:ocio', source: 'rule' });

describe('groupByName (EXP-04)', () => {
  it('leaves out income and settle-up rows (D-11)', () => {
    const groups = groupByName(
      [
        row({ id: 'a' }),
        row({ id: 'b', name: 'Sueldo', nameKey: 'sueldo', kind: 'income' }),
        row({ id: 'c', name: 'Saldo', nameKey: 'saldo', kind: 'transfer' }),
      ],
      none,
    );
    expect(groups.map((g) => g.nameKey)).toEqual(['lorem']);
  });

  it('forms one group per name with the count and the integer-cent total of counted rows', () => {
    const [group] = groupByName(
      [row({ id: 'a', amountMinor: 1_010 }), row({ id: 'b', amountMinor: 2_020 })],
      none,
    );
    expect(group?.count).toBe(2);
    expect(group?.totalMinor).toBe(3_030);
  });

  it('counts a SETTLED row but leaves it out of the total (D-17)', () => {
    const [group] = groupByName(
      [
        row({ id: 'a', amountMinor: 1_000 }),
        row({ id: 'b', amountMinor: 2_000 }),
        row({ id: 'c', amountMinor: 5_000, status: 'SETTLED', counts: false }),
      ],
      none,
    );
    expect(group?.count).toBe(3);
    expect(group?.totalMinor).toBe(3_000);
  });

  it('puts an undecided name with a smaller total before a decided one', () => {
    const groups = groupByName(
      [
        row({ id: 'a', name: 'Ipsum', nameKey: 'ipsum', amountMinor: 9_000 }),
        row({ id: 'b', name: 'Lorem', nameKey: 'lorem', amountMinor: 100 }),
      ],
      (key) => (key === 'ipsum' ? rule() : none()),
    );
    expect(groups.map((g) => g.nameKey)).toEqual(['lorem', 'ipsum']);
  });

  it('orders the rows of a group newest first', () => {
    const [group] = groupByName(
      [
        row({ id: 'old', sortKey: '2026-11-01T10:00:00.000000' }),
        row({ id: 'new', sortKey: '2026-12-01T10:00:00.000000' }),
      ],
      none,
    );
    expect(group?.rows.map((r) => r.id)).toEqual(['new', 'old']);
  });

  it('orders ties inside a block with the Spanish collator: nu, ñu, z', () => {
    const groups = groupByName(
      ['z', 'ñu', 'nu'].map((name, i) => row({ id: `t-${i}`, name, nameKey: name })),
      none,
    );
    expect(groups.map((g) => g.label)).toEqual(['nu', 'ñu', 'z']);
  });

  it('sorts each block by total descending before the label tie-break', () => {
    const groups = groupByName(
      [
        row({ id: 'a', name: 'A', nameKey: 'a', amountMinor: 100 }),
        row({ id: 'b', name: 'B', nameKey: 'b', amountMinor: 300 }),
        row({ id: 'c', name: 'C', nameKey: 'c', amountMinor: 200 }),
      ],
      (key) => (key === 'c' ? rule() : none()),
    );
    expect(groups.map((g) => g.label)).toEqual(['B', 'A', 'C']);
  });

  it('groups spelling variants under the most frequent spelling and keeps Nafta2 apart', () => {
    const groups = groupByName(
      [
        row({ id: 'a', name: 'BonArea', nameKey: 'bonarea' }),
        row({ id: 'b', name: 'BonArea', nameKey: 'bonarea' }),
        row({ id: 'c', name: 'Bonarea', nameKey: 'bonarea' }),
        row({ id: 'd', name: 'Nafta2', nameKey: 'nafta2' }),
        row({ id: 'e', name: 'Nafta', nameKey: 'nafta' }),
      ],
      none,
    );
    expect(groups.map((g) => [g.label, g.count]).sort()).toEqual([
      ['BonArea', 3],
      ['Nafta', 1],
      ['Nafta2', 1],
    ]);
  });

  it('marks a name whose rows are all Tricount-locked as locked and sorts it as decided', () => {
    const groups = groupByName(
      [
        row({
          id: 'a',
          name: 'Bus',
          nameKey: 'bus',
          categoryId: 'std:transporte',
          source: 'tricount',
          amountMinor: 50,
        }),
        row({
          id: 'b',
          name: 'Bus',
          nameKey: 'bus',
          categoryId: 'std:transporte',
          source: 'tricount',
          amountMinor: 50,
        }),
        row({ id: 'c', name: 'Aaa', nameKey: 'aaa', amountMinor: 1 }),
      ],
      rule,
    );
    const bus = groups.find((g) => g.nameKey === 'bus');
    expect(bus?.resolved).toEqual({ categoryId: 'std:transporte', source: 'tricount' });
  });

  it('keeps the name-level value when only some rows are locked', () => {
    const [group] = groupByName(
      [row({ id: 'a', categoryId: 'std:transporte', source: 'tricount' }), row({ id: 'b' })],
      rule,
    );
    expect(group?.resolved).toEqual({ categoryId: 'std:ocio', source: 'rule' });
  });

  it('keeps markup and emoji labels as given', () => {
    const labels = ['<img src=x onerror=alert(1)>', 'Café ☕'];
    const groups = groupByName(
      labels.map((name, i) => row({ id: `m-${i}`, name, nameKey: name })),
      none,
    );
    expect(groups.map((g) => g.label).sort()).toEqual([...labels].sort());
  });
});
