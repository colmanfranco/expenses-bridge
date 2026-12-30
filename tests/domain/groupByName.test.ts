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
});
