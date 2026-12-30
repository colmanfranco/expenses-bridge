import { afterEach, describe, expect, it } from 'vitest';
import { type Snapshot, snapshotSchema } from '../../shared/snapshot.ts';
import {
  dataYears,
  defaultYear,
  groupByMonth,
  monthsOfYear,
  sortExpenses,
} from '../../src/domain/list.ts';
import { AmountParseError, parseDecimalToMinor } from '../../src/domain/money.ts';
import { type LedgerRow, normalize, POLICY_KEY } from '../../src/domain/normalize.ts';
import syntheticSnapshot from '../fixtures/synthetic-snapshot.json';

const snapshot = snapshotSchema.parse(syntheticSnapshot);

// By hand, under the confirmed policy (ACTIVE counts, SETTLED shown but not counted, INACTIVE
// hidden, a status never seen counts): 395,00 + 507,00 - 15,50 + 12,00 + 25,00 + 3,50 + 3,50.
const EXPECTED_TOTAL_MINOR = 39_500 + 50_700 - 1_550 + 1_200 + 2_500 + 350 + 350;

function withEntries(entries: Snapshot['entries'], dropped = 0): Snapshot {
  return {
    ...snapshot,
    entries,
    diagnostics: { dropped, totalUpstreamEntries: entries.length + dropped },
  };
}

function entry(overrides: Partial<Snapshot['entries'][number]> = {}): Snapshot['entries'][number] {
  return {
    id: 'x-1',
    date: '2026-12-01 10:00:00.000000',
    description: 'Concepto',
    typeTransaction: 'NORMAL',
    status: 'ACTIVE',
    amount: { value: '-10.00', currency: 'EUR' },
    payerUuid: 'mem-a',
    category: 'UNCATEGORIZED',
    categoryCustom: '',
    ...overrides,
  };
}

function row(overrides: Partial<LedgerRow> = {}): LedgerRow {
  return {
    id: 'r-1',
    sortKey: '2026-12-01T10:00:00.000000',
    date: '2026-12-01',
    month: '2026-12',
    name: 'Fila',
    nameKey: 'fila',
    amountMinor: 100,
    kind: 'expense',
    status: 'ACTIVE',
    payerName: 'Persona A',
    counts: true,
    excludedReason: null,
    tricount: { standard: '', custom: '' },
    ...overrides,
  };
}

describe('parseDecimalToMinor', () => {
  it.each([
    ['-507', -50_700],
    ['-395.00', -39_500],
    ['15.5', 1_550],
    ['0', 0],
    ['-0.05', -5],
    ['-0.00', 0],
    ['  12.34 ', 1_234],
  ])('%s gives %i', (input, expected) => {
    expect(Object.is(parseDecimalToMinor(input), expected)).toBe(true);
  });

  it.each(['abc', '1.234', '', '1,5', '--1', '1e3', '.5'])('rejects %j', (input) => {
    expect(() => parseDecimalToMinor(input)).toThrow(AmountParseError);
  });

  it('rejects a number too large to stay an exact integer', () => {
    expect(() => parseDecimalToMinor('99999999999999999999')).toThrow(AmountParseError);
  });
});

describe('normalize the synthetic snapshot', () => {
  const ledger = normalize(snapshot);
  const byId = (id: string) => ledger.rows.find((r) => r.id === id);

  it('uses the policy whose candidate the reconciliation test reads', () => {
    expect(POLICY_KEY).toBe('ACTIVE');
  });

  it('totals spending to the cent under the decided policy', () => {
    expect(ledger.totalSpentMinor).toBe(EXPECTED_TOTAL_MINOR);
  });

  it('lets a positive NORMAL entry lower spending exactly as the signed sum says', () => {
    expect(byId('e-03')?.amountMinor).toBe(-1_550);
    const without = normalize(
      withEntries(
        snapshot.entries.filter((e) => e.id !== 'e-03'),
        1,
      ),
    );
    expect(without.totalSpentMinor - ledger.totalSpentMinor).toBe(1_550);
  });

  it("carries Tricount's own category into every row's tricount field (D-01)", () => {
    expect(byId('e-01')?.tricount).toEqual({ standard: 'GROCERIES', custom: '' });
    expect(byId('e-11')?.tricount).toEqual({ standard: 'OTHER', custom: 'Mascotas 🐶' });
  });

  it('still parses a Phase 1 cached snapshot without the two fields and normalizes it to empty tricount values', () => {
    const phase1 = structuredClone(syntheticSnapshot) as unknown as {
      entries: Record<string, unknown>[];
    };
    for (const e of phase1.entries) {
      delete e.category;
      delete e.categoryCustom;
    }
    const parsed = snapshotSchema.parse(phase1);
    expect(parsed.entries.every((e) => e.category === '' && e.categoryCustom === '')).toBe(true);
    const rows = normalize(parsed).rows;
    expect(rows.length).toBeGreaterThan(0);
    expect(rows.every((r) => r.tricount.standard === '' && r.tricount.custom === '')).toBe(true);
  });

  it('lists the BALANCE row as a transfer that does not count', () => {
    expect(byId('e-05')).toMatchObject({
      kind: 'transfer',
      counts: false,
      excludedReason: 'transfer',
    });
  });

  it('lists INCOME as not counted and counts it as excluded', () => {
    expect(byId('e-04')).toMatchObject({ kind: 'income', counts: false, excludedReason: 'income' });
    expect(ledger.incomeExcludedCount).toBe(1);
  });

  it('leaves the INACTIVE row out of the list and counts it as hidden', () => {
    expect(byId('e-06')).toBeUndefined();
    expect(ledger.diagnostics.hiddenCount).toBe(1);
  });

  it('shows the SETTLED row as not counted', () => {
    expect(byId('e-07')).toMatchObject({
      kind: 'expense',
      counts: false,
      excludedReason: 'status',
    });
  });

  it('accounts for every upstream entry: shown + hidden + dropped', () => {
    expect(ledger.rows.length + ledger.diagnostics.hiddenCount + ledger.diagnostics.dropped).toBe(
      snapshot.diagnostics.totalUpstreamEntries,
    );
  });

  it('counts a status never seen as counted and reports it', () => {
    expect(byId('e-08')).toMatchObject({ counts: true, status: 'WEIRD' });
    expect(ledger.diagnostics.unknownStatusCount).toBe(1);
  });

  it('does not report an unseen status on a row that is not counted', () => {
    const ledgerWithUncounted = normalize(
      withEntries([
        entry({ id: 'u-1', status: 'NEW_STATE', typeTransaction: 'INCOME' }),
        entry({ id: 'u-2', status: 'NEW_STATE', typeTransaction: 'BALANCE' }),
        entry({ id: 'u-3', status: 'NEW_STATE', typeTransaction: 'ODD' }),
        entry({ id: 'u-4', status: 'NEW_STATE', amount: { value: '-5.00', currency: 'USD' } }),
      ]),
    );

    expect(ledgerWithUncounted.rows.every((r) => !r.counts)).toBe(true);
    expect(ledgerWithUncounted.diagnostics.unknownStatusCount).toBe(0);
  });

  it('keeps the USD row out of the total and reports it', () => {
    expect(byId('e-09')).toMatchObject({ counts: false, excludedReason: 'currency' });
    expect(ledger.diagnostics.foreignCurrencyCount).toBe(1);
  });

  it('shows rows as the header count and tallies statuses and kinds over every entry', () => {
    expect(ledger.entryCount).toBe(ledger.rows.length);
    expect(ledger.diagnostics.statusCounts).toMatchObject({
      ACTIVE: 9,
      INACTIVE: 1,
      SETTLED: 1,
      WEIRD: 1,
    });
    expect(ledger.diagnostics.kindCounts).toMatchObject({ expense: 10, income: 1, transfer: 1 });
  });

  it('names the payer from the member list and trims descriptions', () => {
    expect(byId('e-02')?.payerName).toBe('Persona B');
    expect(ledger.memberNames).toEqual(['Persona A', 'Persona B']);
  });

  it('month totals add up to the ledger total', () => {
    const groups = groupByMonth(ledger.rows);
    expect(groups.reduce((sum, g) => sum + g.totalMinor, 0)).toBe(ledger.totalSpentMinor);
    expect(groups.map((g) => g.month)).toEqual(['2026-12', '2026-11']);
  });

  describe('time zones', () => {
    const original = process.env.TZ;
    afterEach(() => {
      if (original === undefined) delete process.env.TZ;
      else process.env.TZ = original;
    });

    it.each(['Pacific/Kiritimati', 'Pacific/Pago_Pago', 'UTC'])(
      'puts 2026-11-30 23:59:59 in noviembre whatever the process zone (%s)',
      (zone) => {
        process.env.TZ = zone;
        const late = normalize(snapshot).rows.find((r) => r.id === 'e-01');
        expect(late).toMatchObject({ month: '2026-11', date: '2026-11-30' });
        const early = normalize(snapshot).rows.find((r) => r.id === 'e-02');
        expect(early).toMatchObject({ month: '2026-12', date: '2026-12-01' });
      },
    );
  });
});

describe('normalize edge cases', () => {
  it('gives zero for an empty snapshot', () => {
    const ledger = normalize(withEntries([]));
    expect(ledger).toMatchObject({
      rows: [],
      totalSpentMinor: 0,
      entryCount: 0,
      incomeExcludedCount: 0,
    });
    expect(groupByMonth(ledger.rows)).toEqual([]);
  });

  it('drops a row whose amount or date cannot be read and counts it', () => {
    const ledger = normalize(
      withEntries([
        entry({ id: 'ok' }),
        entry({ id: 'bad-amount', amount: { value: '1.234', currency: 'EUR' } }),
        entry({ id: 'bad-date', date: 'ayer por la tarde' }),
      ]),
    );
    expect(ledger.rows.map((r) => r.id)).toEqual(['ok']);
    expect(ledger.diagnostics.dropped).toBe(2);
    expect(ledger.totalSpentMinor).toBe(1_000);
  });

  it('adds upstream drops to its own', () => {
    expect(normalize(withEntries([entry()], 3)).diagnostics.dropped).toBe(3);
  });

  it('treats an unknown transaction type as unknown, not counted, and reports it', () => {
    const ledger = normalize(withEntries([entry({ typeTransaction: 'MYSTERY' })]));
    expect(ledger.rows[0]).toMatchObject({
      kind: 'unknown',
      counts: false,
      excludedReason: 'unknown',
    });
    expect(ledger.diagnostics.unknownKindCount).toBe(1);
    expect(ledger.totalSpentMinor).toBe(0);
  });

  it("names an empty description '(sin concepto)' and keys it the same", () => {
    expect(normalize(withEntries([entry({ description: '   ' })])).rows[0]).toMatchObject({
      name: '(sin concepto)',
      nameKey: '(sin concepto)',
    });
  });

  it('keeps the trimmed display name and gives the accent-free lower-case name key', () => {
    expect(normalize(withEntries([entry({ description: '  Café  ' })])).rows[0]).toMatchObject({
      name: 'Café',
      nameKey: 'cafe',
    });
  });

  it("shows '—' for a payer that is not a member", () => {
    expect(normalize(withEntries([entry({ payerUuid: 'nobody' })])).rows[0]?.payerName).toBe('—');
  });
});

describe('sortExpenses', () => {
  it('returns an equal list for zero or one row', () => {
    expect(sortExpenses([], 'date')).toEqual([]);
    expect(sortExpenses([], 'amount')).toEqual([]);
    const one = [row()];
    expect(sortExpenses(one, 'amount')).toEqual(one);
  });

  it('orders equal amounts by date descending, then id ascending', () => {
    const rows = [
      row({ id: 'b', amountMinor: 500, sortKey: '2026-12-02T10:00:00.000000' }),
      row({ id: 'c', amountMinor: 500, sortKey: '2026-12-03T10:00:00.000000' }),
      row({ id: 'a', amountMinor: 500, sortKey: '2026-12-02T10:00:00.000000' }),
    ];
    expect(sortExpenses(rows, 'amount').map((r) => r.id)).toEqual(['c', 'a', 'b']);
  });

  it('orders equal dates by id ascending', () => {
    const rows = [row({ id: 'z' }), row({ id: 'a' }), row({ id: 'm' })];
    expect(sortExpenses(rows, 'date').map((r) => r.id)).toEqual(['a', 'm', 'z']);
  });

  it('does not mutate its input', () => {
    const rows = [row({ id: 'b', amountMinor: 1 }), row({ id: 'a', amountMinor: 2 })];
    const copy = structuredClone(rows);
    sortExpenses(rows, 'amount');
    sortExpenses(rows, 'date');
    expect(rows).toEqual(copy);
  });

  it('compares integer cents, not formatted text', () => {
    const rows = [
      row({ id: 'small', amountMinor: 999 }),
      row({ id: 'neg', amountMinor: -500 }),
      row({ id: 'big', amountMinor: 1000 }),
      row({ id: 'zero', amountMinor: 0 }),
    ];
    expect(sortExpenses(rows, 'amount').map((r) => r.id)).toEqual(['big', 'small', 'zero', 'neg']);
  });
});

describe('groupByMonth', () => {
  it('groups newest month first with rows in date order and counting-only totals', () => {
    const rows = [
      row({ id: 'a', month: '2026-11', sortKey: '2026-11-30T23:59:59.000000', amountMinor: 100 }),
      row({ id: 'b', month: '2026-12', sortKey: '2026-12-01T00:00:01.000000', amountMinor: 200 }),
      row({ id: 'c', month: '2026-12', sortKey: '2026-12-05T09:00:00.000000', amountMinor: 300 }),
      row({
        id: 'd',
        month: '2026-12',
        sortKey: '2026-12-06T09:00:00.000000',
        amountMinor: 900,
        counts: false,
      }),
    ];
    const groups = groupByMonth(rows);
    expect(groups.map((g) => [g.month, g.totalMinor, g.rows.map((r) => r.id)])).toEqual([
      ['2026-12', 500, ['d', 'c', 'b']],
      ['2026-11', 100, ['a']],
    ]);
  });
});

describe('dataYears', () => {
  it('returns the distinct years of the rows, ascending', () => {
    const rows = ['2024-09', '2026-12', '2026-11', '2026-01'].map((month, i) =>
      row({ id: `r-${i}`, month }),
    );
    expect(dataYears(rows)).toEqual([2024, 2026]);
  });

  it('returns no years for no rows', () => {
    expect(dataYears([])).toEqual([]);
  });
});

describe('defaultYear', () => {
  it('prefers the year of today when it has rows', () => {
    expect(defaultYear([2024, 2026], '2026-12-30')).toBe(2026);
  });

  it('falls back to the latest year with rows when today has none', () => {
    expect(defaultYear([2024, 2025], '2026-12-30')).toBe(2025);
    expect(defaultYear([2024, 2026], '2025-06-01')).toBe(2026);
  });

  it('uses the year of today when there are no years', () => {
    expect(defaultYear([], '2026-12-30')).toBe(2026);
  });
});

describe('monthsOfYear', () => {
  const rows = [
    row({ id: 'a', month: '2025-12', sortKey: '2025-12-31T10:00:00.000000' }),
    row({ id: 'b', month: '2026-03', sortKey: '2026-03-02T10:00:00.000000', amountMinor: 200 }),
    row({ id: 'c', month: '2026-03', sortKey: '2026-03-09T10:00:00.000000', amountMinor: 300 }),
    row({
      id: 'd',
      month: '2026-07',
      sortKey: '2026-07-09T10:00:00.000000',
      amountMinor: 900,
      counts: false,
    }),
    row({ id: 'e', month: '2027-01', sortKey: '2027-01-01T10:00:00.000000' }),
  ];

  it('returns 12 groups from January to December', () => {
    const groups = monthsOfYear(rows, 2026);
    expect(groups).toHaveLength(12);
    expect(groups.map((g) => g.month)).toEqual([
      '2026-01',
      '2026-02',
      '2026-03',
      '2026-04',
      '2026-05',
      '2026-06',
      '2026-07',
      '2026-08',
      '2026-09',
      '2026-10',
      '2026-11',
      '2026-12',
    ]);
  });

  it('reuses the groupByMonth group for a month with rows', () => {
    const march = groupByMonth(rows).find((g) => g.month === '2026-03');
    expect(march?.totalMinor).toBe(500);
    expect(monthsOfYear(rows, 2026)[2]).toEqual(march);
  });

  it('gives a month without rows an empty group', () => {
    expect(monthsOfYear(rows, 2026)[0]).toEqual({ month: '2026-01', totalMinor: 0, rows: [] });
  });

  it('keeps the rows of a month whose rows do not count, with a zero total', () => {
    const july = monthsOfYear(rows, 2026)[6];
    expect(july?.rows.map((r) => r.id)).toEqual(['d']);
    expect(july?.totalMinor).toBe(0);
  });

  it('never shows rows of other years', () => {
    const ids = monthsOfYear(rows, 2026).flatMap((g) => g.rows.map((r) => r.id));
    expect(ids).not.toContain('a');
    expect(ids).not.toContain('e');
  });

  it('gives 12 empty groups for a year without rows', () => {
    const groups = monthsOfYear(rows, 2030);
    expect(groups).toHaveLength(12);
    expect(groups.every((g) => g.rows.length === 0 && g.totalMinor === 0)).toBe(true);
  });
});
