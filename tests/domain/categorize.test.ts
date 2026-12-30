import { describe, expect, it } from 'vitest';
import { type Snapshot, snapshotSchema } from '../../shared/snapshot.ts';
import { PREDEFINED_CATEGORIES } from '../../src/domain/categories.ts';
import { categorizeRows } from '../../src/domain/categorize.ts';
import { nameKey } from '../../src/domain/names.ts';
import { type LedgerRow, normalize } from '../../src/domain/normalize.ts';
import { assignName, EMPTY_TAGS, type TagsData } from '../../src/domain/tags.ts';
import syntheticSnapshot from '../fixtures/synthetic-snapshot.json';

const snapshot = snapshotSchema.parse(syntheticSnapshot);

type Entry = Snapshot['entries'][number];

function entry(overrides: Partial<Entry> = {}): Entry {
  return {
    id: 'x-1',
    date: '2026-12-01 10:00:00.000000',
    description: 'Concepto',
    typeTransaction: 'NORMAL',
    status: 'ACTIVE',
    amount: { value: '-10.00', currency: 'EUR' },
    payerUuid: 'mem-a',
    category: '',
    categoryCustom: '',
    ...overrides,
  };
}

function rowsOf(entries: Entry[]): LedgerRow[] {
  return normalize({
    ...snapshot,
    entries,
    diagnostics: { dropped: 0, totalUpstreamEntries: entries.length },
  }).rows;
}

describe('predefined catalog (CAT-01)', () => {
  it('ships exactly the 10 predefined ids in catalog order', () => {
    expect(PREDEFINED_CATEGORIES.map((c) => c.id)).toEqual([
      'std:transporte',
      'std:viajes-alojamiento',
      'std:ocio',
      'std:regalos',
      'std:supermercado',
      'std:restaurantes',
      'std:hogar',
      'std:deporte',
      'std:salud',
      'std:otros',
    ]);
  });
});

describe('categorizeRows by name rule: normalize -> nameKey -> tags -> resolver (tracer)', () => {
  const rows = rowsOf([
    entry({ id: 'a', description: 'Lorem' }),
    entry({ id: 'b', description: 'lorém ' }),
    entry({ id: 'c', description: 'Ipsum' }),
  ]);
  const tags = assignName(EMPTY_TAGS, nameKey('Lorem'), 'std:ocio');

  it('gives every row with the same normalized name the rule category', () => {
    const resolved = categorizeRows(rows, tags);
    expect(resolved.map((r) => [r.id, r.categoryId, r.source])).toEqual([
      ['a', 'std:ocio', 'rule'],
      ['b', 'std:ocio', 'rule'],
      ['c', 'none', 'none'],
    ]);
  });

  it('resolves a row that only shows up in a later snapshot', () => {
    const later = rowsOf([...[entry({ id: 'd', description: 'LOREM' })]]);
    expect(categorizeRows(later, tags)[0]).toMatchObject({
      categoryId: 'std:ocio',
      source: 'rule',
    });
  });

  it("resolves a rule to an unknown 'cus:' id as none", () => {
    const dangling = assignName(EMPTY_TAGS, nameKey('Lorem'), 'cus:gone');
    expect(categorizeRows(rows, dangling)[0]).toMatchObject({ categoryId: 'none', source: 'none' });
  });

  it("resolves a rule to 'none' as an explicit Sin categoría", () => {
    const explicit = assignName(EMPTY_TAGS, nameKey('Lorem'), 'none');
    expect(categorizeRows(rows, explicit)[0]).toMatchObject({ categoryId: 'none', source: 'rule' });
  });

  it("never resolves 'constructor' or '__proto__' through an inherited property", () => {
    const odd = rowsOf([
      entry({ id: 'p', description: 'constructor' }),
      entry({ id: 'q', description: '__proto__' }),
    ]);
    expect(categorizeRows(odd, EMPTY_TAGS).map((r) => [r.categoryId, r.source])).toEqual([
      ['none', 'none'],
      ['none', 'none'],
    ]);
  });

  it('resolves income and settle-up rows to none and a SETTLED expense through its rule', () => {
    const synthetic = normalize(snapshot).rows;
    const settled = synthetic.find((r) => r.id === 'e-07');
    const income = synthetic.find((r) => r.id === 'e-04');
    const transfer = synthetic.find((r) => r.id === 'e-05');
    expect(settled?.status).toBe('SETTLED');
    const all = [income, transfer, settled].map((r) => r?.nameKey ?? '');
    const ruled = all.reduce<TagsData>((acc, key) => assignName(acc, key, 'std:ocio'), EMPTY_TAGS);
    const byId = new Map(categorizeRows(synthetic, ruled).map((r) => [r.id, r]));
    expect(byId.get('e-04')).toMatchObject({ categoryId: 'none', source: 'none' });
    expect(byId.get('e-05')).toMatchObject({ categoryId: 'none', source: 'none' });
    expect(byId.get('e-07')).toMatchObject({ categoryId: 'std:ocio', source: 'rule' });
  });

  it('keeps input order and leaves rows and tags unchanged', () => {
    const rowsCopy = structuredClone(rows);
    const tagsCopy = structuredClone(tags);
    const resolved = categorizeRows(rows, tags);
    expect(resolved.map((r) => r.id)).toEqual(rows.map((r) => r.id));
    expect(rows).toEqual(rowsCopy);
    expect(tags).toEqual(tagsCopy);
  });
});
