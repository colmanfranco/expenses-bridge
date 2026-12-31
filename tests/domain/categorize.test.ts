import { describe, expect, it } from 'vitest';
import { type Snapshot, snapshotSchema } from '../../shared/snapshot.ts';
import { type Category, PREDEFINED_CATEGORIES } from '../../src/domain/categories.ts';
import {
  type CategorizedRow,
  categorizeRows,
  categoryUsage,
  pendingSuggestions,
  resolveContext,
  scopeCount,
  storedCategoryId,
  TRICOUNT_MAP,
  tricountCategoryId,
  writeSetForName,
} from '../../src/domain/categorize.ts';
import { displayLabel } from '../../src/domain/list.ts';
import { nameKey } from '../../src/domain/names.ts';
import { type LedgerRow, normalize } from '../../src/domain/normalize.ts';
import { assignName, EMPTY_TAGS, setException, type TagsData } from '../../src/domain/tags.ts';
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

describe('per-expense exception (D-02, D-06)', () => {
  const rows = rowsOf([
    entry({ id: 'a', description: 'Lorem' }),
    entry({ id: 'b', description: 'Lorem' }),
    entry({ id: 'c', description: 'Ipsum' }),
  ]);
  const ruled = assignName(EMPTY_TAGS, nameKey('Lorem'), 'std:ocio');
  const resolve = (tags: TagsData, id: string) =>
    categorizeRows(rows, tags).find((r) => r.id === id);

  it('beats the name rule', () => {
    expect(resolve(setException(ruled, 'a', 'std:salud'), 'a')).toMatchObject({
      categoryId: 'std:salud',
      source: 'exception',
    });
    expect(resolve(setException(ruled, 'a', 'std:salud'), 'b')).toMatchObject({
      categoryId: 'std:ocio',
      source: 'rule',
    });
  });

  it("resolves an exception to 'none' as an explicit Sin categoría", () => {
    expect(resolve(setException(ruled, 'a', 'none'), 'a')).toMatchObject({
      categoryId: 'none',
      source: 'exception',
    });
  });

  it('falls back to the name level when the exception id is dangling', () => {
    expect(resolve(setException(ruled, 'a', 'cus:gone'), 'a')).toMatchObject({
      categoryId: 'std:ocio',
      source: 'rule',
    });
  });

  it('keeps the pinned category after the rule changes, even if it equalled the old rule', () => {
    const pinned = setException(ruled, 'a', 'std:ocio');
    const changed = assignName(pinned, nameKey('Lorem'), 'std:salud');
    expect(resolve(changed, 'a')).toMatchObject({ categoryId: 'std:ocio', source: 'exception' });
    expect(resolve(changed, 'b')).toMatchObject({ categoryId: 'std:salud', source: 'rule' });
  });

  it("hands a row back to the rule when 'Todos' is chosen on it", () => {
    const pinned = setException(setException(ruled, 'a', 'std:salud'), 'b', 'std:hogar');
    const all = assignName(pinned, nameKey('Lorem'), 'std:deporte', 'a');
    expect(resolve(all, 'a')).toMatchObject({ categoryId: 'std:deporte', source: 'rule' });
    expect(resolve(all, 'b')).toMatchObject({ categoryId: 'std:hogar', source: 'exception' });
  });

  it("does not resolve an entry id 'constructor' through an inherited property", () => {
    const odd = rowsOf([entry({ id: 'constructor', description: 'Lorem' })]);
    expect(categorizeRows(odd, EMPTY_TAGS)[0]).toMatchObject({
      categoryId: 'none',
      source: 'none',
    });
  });
});

describe('scopeCount', () => {
  it('counts the expense rows of a name and ignores income rows and other names', () => {
    const rows = rowsOf([
      entry({ id: 'a', description: 'Lorem' }),
      entry({ id: 'b', description: 'lorem' }),
      entry({ id: 'c', description: 'Lorem', typeTransaction: 'INCOME' }),
      entry({ id: 'd', description: 'Ipsum' }),
    ]);
    const resolved = categorizeRows(rows, EMPTY_TAGS);
    expect(scopeCount(resolved, nameKey('Lorem'))).toBe(2);
    expect(scopeCount(resolved, nameKey('Ipsum'))).toBe(1);
    expect(scopeCount(resolved, nameKey('Nada'))).toBe(0);
  });

  it('counts every expense of the name, Tricount-stored ones included, and no settle-up row (D-02)', () => {
    const rows = rowsOf([
      entry({ id: 'a', description: 'Lorem', category: 'GROCERIES' }),
      entry({ id: 'b', description: 'Lorem', category: 'TRANSPORT' }),
      entry({ id: 'c', description: 'Lorem' }),
      entry({ id: 'd', description: 'Lorem', typeTransaction: 'BALANCE' }),
      entry({ id: 'e', description: 'Lorem', typeTransaction: 'INCOME' }),
    ]);
    expect(scopeCount(categorizeRows(rows, EMPTY_TAGS), nameKey('Lorem'))).toBe(3);
  });
});

describe('Tricount category (D-02, D-03, D-04, D-15)', () => {
  const resolveOne = (
    category: string,
    categoryCustom = '',
    tags: TagsData = EMPTY_TAGS,
    description = 'Lorem',
  ) => {
    const rows = rowsOf([entry({ id: 't-1', description, category, categoryCustom })]);
    return categorizeRows(rows, tags)[0];
  };

  it.each([
    ['GROCERIES', 'std:supermercado'],
    ['FOOD_AND_DRINK', 'std:restaurantes'],
    ['TRANSPORT', 'std:transporte'],
    ['TRAVEL', 'std:viajes-alojamiento'],
    ['ENTERTAINMENT', 'std:ocio'],
    ['HEALTHCARE', 'std:salud'],
    ['RENT_AND_UTILITIES', 'std:hogar'],
  ])('maps %s to %s with source tricount, above an exception and a rule', (standard, id) => {
    expect(resolveOne(standard)).toMatchObject({ categoryId: id, source: 'tricount' });
    const ruled = assignName(EMPTY_TAGS, nameKey('Lorem'), 'std:regalos');
    const both = setException(ruled, 't-1', 'std:deporte');
    expect(resolveOne(standard, '', both)).toMatchObject({ categoryId: id, source: 'tricount' });
  });

  it.each(['UNCATEGORIZED', 'SHOPPING', 'INSURANCE', 'OTHER', 'WEIRD', ''])(
    'lets %j fall through to the exception, the rule or none',
    (standard) => {
      expect(resolveOne(standard)).toMatchObject({ categoryId: 'none', source: 'none' });
      const ruled = assignName(EMPTY_TAGS, nameKey('Lorem'), 'std:regalos');
      expect(resolveOne(standard, '', ruled)).toMatchObject({
        categoryId: 'std:regalos',
        source: 'rule',
      });
      const pinned = setException(ruled, 't-1', 'std:deporte');
      expect(resolveOne(standard, '', pinned)).toMatchObject({
        categoryId: 'std:deporte',
        source: 'exception',
      });
    },
  );

  it('leaves SHOPPING, INSURANCE, OTHER and UNCATEGORIZED out of the table (D-15)', () => {
    for (const key of ['SHOPPING', 'INSURANCE', 'OTHER', 'UNCATEGORIZED']) {
      expect(Object.hasOwn(TRICOUNT_MAP, key)).toBe(false);
    }
  });

  it('matches custom text to a predefined label ignoring case, accents, emoji and spaces', () => {
    expect(resolveOne('OTHER', 'Ocio 🎉')).toMatchObject({
      categoryId: 'std:ocio',
      source: 'tricount',
    });
    expect(resolveOne('OTHER', '  OCIO ')).toMatchObject({
      categoryId: 'std:ocio',
      source: 'tricount',
    });
  });

  it('lets a mapped built-in type win over leftover custom text, as the Tricount app shows it (D-20)', () => {
    expect(resolveOne('GROCERIES', 'Ocio')).toMatchObject({
      categoryId: 'std:supermercado',
      source: 'tricount',
    });
    expect(resolveOne('OTHER', 'Ocio')).toMatchObject({
      categoryId: 'std:ocio',
      source: 'tricount',
    });
  });

  it('falls back to the enum when the custom text matches no label', () => {
    expect(resolveOne('GROCERIES', 'Nada parecido')).toMatchObject({
      categoryId: 'std:supermercado',
      source: 'tricount',
    });
  });

  it('matches a custom category label at resolve time without storing the match', () => {
    const mascotas: Category = { id: 'cus:1', label: 'Mascotas', color: 'teal' };
    expect(resolveOne('OTHER', 'Mascotas 🐶')).toMatchObject({
      categoryId: 'none',
      source: 'none',
    });
    const tags: TagsData = { ...EMPTY_TAGS, customCategories: [mascotas] };
    const copy = structuredClone(tags);
    expect(resolveOne('OTHER', 'Mascotas 🐶', tags)).toMatchObject({
      categoryId: 'cus:1',
      source: 'tricount',
    });
    expect(tags).toEqual(copy);
  });

  it('keeps a Tricount-categorized row locked after a rule and an exception target it', () => {
    const rows = rowsOf([
      entry({ id: 'a', description: 'Lorem', category: 'TRANSPORT' }),
      entry({ id: 'b', description: 'Lorem' }),
    ]);
    const tags = setException(
      assignName(EMPTY_TAGS, nameKey('Lorem'), 'std:ocio'),
      'a',
      'std:salud',
    );
    const resolved = categorizeRows(rows, tags);
    expect(resolved[0]).toMatchObject({ categoryId: 'std:transporte', source: 'tricount' });
    expect(resolved[1]).toMatchObject({ categoryId: 'std:ocio', source: 'rule' });
    expect(scopeCount(resolved, nameKey('Lorem'))).toBe(2);
  });

  it("maps an upstream standard of 'constructor' or '__proto__' to no category", () => {
    const { byLabel } = resolveContext([]);
    expect(tricountCategoryId({ standard: 'constructor', custom: '' }, byLabel)).toBeNull();
    expect(tricountCategoryId({ standard: '__proto__', custom: '' }, byLabel)).toBeNull();
    expect(resolveOne('constructor')).toMatchObject({ categoryId: 'none', source: 'none' });
  });
});

describe('keyword suggestion level (CAT-05, D-02, D-16)', () => {
  const resolveOne = (
    description: string,
    tags: TagsData = EMPTY_TAGS,
    category = '',
  ): ReturnType<typeof categorizeRows>[number] | undefined =>
    categorizeRows(rowsOf([entry({ id: 's-1', description, category })]), tags)[0];

  it('gives an untagged keyword name its suggested id with source suggestion', () => {
    expect(resolveOne('Mercadona')).toMatchObject({
      categoryId: 'std:supermercado',
      source: 'suggestion',
    });
  });

  it('resolves a name without a keyword to none when nothing is tagged', () => {
    expect(resolveOne('Lorem')).toMatchObject({ categoryId: 'none', source: 'none' });
  });

  it('sits below a Tricount category', () => {
    expect(resolveOne('Mercadona', EMPTY_TAGS, 'TRANSPORT')).toMatchObject({
      categoryId: 'std:transporte',
      source: 'tricount',
    });
  });

  it('sits below an exception', () => {
    const tags = setException(EMPTY_TAGS, 's-1', 'std:ocio');
    expect(resolveOne('Mercadona', tags)).toMatchObject({
      categoryId: 'std:ocio',
      source: 'exception',
    });
  });

  it('sits below a name rule', () => {
    const tags = assignName(EMPTY_TAGS, nameKey('Mercadona'), 'std:ocio');
    expect(resolveOne('Mercadona', tags)).toMatchObject({
      categoryId: 'std:ocio',
      source: 'rule',
    });
  });

  it("sits below an explicit 'none' rule", () => {
    const tags = assignName(EMPTY_TAGS, nameKey('Mercadona'), 'none');
    expect(resolveOne('Mercadona', tags)).toMatchObject({ categoryId: 'none', source: 'rule' });
  });

  it('never stores a suggestion: resolving leaves the tags unchanged', () => {
    const before = JSON.stringify(EMPTY_TAGS);
    resolveOne('Mercadona');
    expect(JSON.stringify(EMPTY_TAGS)).toBe(before);
  });

  it('leaves income and settle-up rows without a suggestion', () => {
    const rows = rowsOf([
      entry({ id: 'i-1', description: 'Mercadona', typeTransaction: 'INCOME' }),
    ]);
    expect(categorizeRows(rows, EMPTY_TAGS)[0]).toMatchObject({
      categoryId: 'none',
      source: 'none',
    });
  });
});

describe('displayLabel', () => {
  const named = (name: string, sortKey: string) =>
    rowsOf([
      entry({ id: `${name}-${sortKey}`, description: name, date: `${sortKey} 10:00:00.000000` }),
    ])[0] as LedgerRow;

  it('gives the most frequent spelling', () => {
    const rows = [
      named('BonArea', '2026-12-01'),
      named('BonArea', '2026-12-02'),
      named('Bonarea', '2026-12-03'),
    ];
    expect(displayLabel(rows)).toBe('BonArea');
  });

  it('breaks a tie with the spelling of the newest row', () => {
    const rows = [named('BonArea', '2026-12-01'), named('Bonarea', '2026-12-03')];
    expect(displayLabel(rows)).toBe('Bonarea');
    expect(displayLabel([...rows].reverse())).toBe('Bonarea');
  });
});

describe('pendingSuggestions (D-12, D-03)', () => {
  const pending = (entries: Entry[], tags: TagsData = EMPTY_TAGS) =>
    pendingSuggestions(categorizeRows(rowsOf(entries), tags));

  it('gives one entry per name with a visible suggestion: label, id, count and cent total', () => {
    const result = pending([
      entry({ id: 'a', description: 'Mercadona', amount: { value: '-10.50', currency: 'EUR' } }),
      entry({ id: 'b', description: 'mercadoná', amount: { value: '-4.25', currency: 'EUR' } }),
      entry({ id: 'c', description: 'Mercadona', amount: { value: '-1.00', currency: 'EUR' } }),
    ]);
    expect(result).toEqual([
      {
        nameKey: 'mercadona',
        label: 'Mercadona',
        categoryId: 'std:supermercado',
        count: 3,
        totalMinor: 1_575,
      },
    ]);
  });

  it('counts a SETTLED row in count but not in totalMinor (D-17)', () => {
    const [only] = pending([
      entry({ id: 'a', description: 'Taxi', amount: { value: '-3.00', currency: 'EUR' } }),
      entry({
        id: 'b',
        description: 'Taxi',
        status: 'SETTLED',
        amount: { value: '-7.00', currency: 'EUR' },
      }),
    ]);
    expect(only).toMatchObject({ count: 2, totalMinor: 300 });
  });

  it('leaves out a name whose rows are all Tricount-locked', () => {
    expect(pending([entry({ id: 'a', description: 'Mercadona', category: 'GROCERIES' })])).toEqual(
      [],
    );
  });

  it('keeps a name with one locked row and one suggested row, counting both rows', () => {
    const result = pending([
      entry({ id: 'a', description: 'Mercadona', category: 'GROCERIES' }),
      entry({ id: 'b', description: 'Mercadona' }),
    ]);
    expect(result).toHaveLength(1);
    expect(result[0]).toMatchObject({ nameKey: 'mercadona', count: 2, totalMinor: 2_000 });
  });

  it('leaves out a name with a rule, including an explicit none rule', () => {
    const ruled = assignName(EMPTY_TAGS, nameKey('Mercadona'), 'std:ocio');
    const none = assignName(EMPTY_TAGS, nameKey('Mercadona'), 'none');
    expect(pending([entry({ description: 'Mercadona' })], ruled)).toEqual([]);
    expect(pending([entry({ description: 'Mercadona' })], none)).toEqual([]);
  });

  it('leaves out a name with no keyword and a name whose rows all carry exceptions', () => {
    const pinned = setException(EMPTY_TAGS, 'a', 'std:ocio');
    expect(pending([entry({ id: 'a', description: 'Lorem' })])).toEqual([]);
    expect(pending([entry({ id: 'a', description: 'Mercadona' })], pinned)).toEqual([]);
  });

  it('never lists income and settle-up rows', () => {
    expect(
      pending([
        entry({ id: 'a', description: 'Mercadona', typeTransaction: 'INCOME' }),
        entry({ id: 'b', description: 'Mercadona', typeTransaction: 'BALANCE' }),
      ]),
    ).toEqual([]);
  });

  it('orders by total descending, ties by the Spanish collation of the label', () => {
    const result = pending([
      entry({ id: 'a', description: 'Taxi', amount: { value: '-5.00', currency: 'EUR' } }),
      entry({ id: 'b', description: 'Ñoño Bar', amount: { value: '-20.00', currency: 'EUR' } }),
      entry({ id: 'c', description: 'Uber', amount: { value: '-5.00', currency: 'EUR' } }),
      entry({ id: 'd', description: 'Hotel', amount: { value: '-5.00', currency: 'EUR' } }),
      entry({ id: 'e', description: 'Óptica', amount: { value: '-5.00', currency: 'EUR' } }),
    ]);
    expect(result.map((p) => p.label)).toEqual(['Ñoño Bar', 'Hotel', 'Óptica', 'Taxi', 'Uber']);
  });

  it('returns a new array and leaves the rows unchanged', () => {
    const rows = categorizeRows(rowsOf([entry({ description: 'Mercadona' })]), EMPTY_TAGS);
    const snapshotBefore = JSON.stringify(rows);
    expect(pendingSuggestions(rows)).not.toBe(pendingSuggestions(rows));
    expect(JSON.stringify(rows)).toBe(snapshotBefore);
  });
});

describe('categoryUsage', () => {
  it('counts rule, exception, suggested and Tricount-locked rows under their ids', () => {
    const rows = rowsOf([
      entry({ id: 'a', description: 'Lorem' }),
      entry({ id: 'b', description: 'Lorem' }),
      entry({ id: 'c', description: 'Ipsum' }),
      entry({ id: 'd', description: 'Mercadona' }),
      entry({ id: 'e', description: 'Otro', category: 'GROCERIES' }),
    ]);
    const tags = setException(
      assignName(EMPTY_TAGS, nameKey('Lorem'), 'std:ocio'),
      'c',
      'std:ocio',
    );
    const usage = categoryUsage(categorizeRows(rows, tags));
    expect(usage.get('std:ocio')).toEqual({ total: 3, assigned: 3, tricount: 0 });
    expect(usage.get('std:supermercado')).toEqual({ total: 2, assigned: 0, tricount: 1 });
  });

  it('ignores income rows and rows resolved to none, even an explicit Sin categoría', () => {
    const rows = rowsOf([
      entry({ id: 'a', description: 'Lorem' }),
      entry({ id: 'b', description: 'Ipsum' }),
      entry({ id: 'c', description: 'Salario', typeTransaction: 'INCOME' }),
    ]);
    const tags = assignName(EMPTY_TAGS, nameKey('Ipsum'), 'none');
    expect([...categoryUsage(categorizeRows(rows, tags)).keys()]).toEqual([]);
  });

  it('counts a SETTLED expense', () => {
    const rows = rowsOf([entry({ id: 'a', description: 'Lorem', status: 'SETTLED' })]);
    const tags = assignName(EMPTY_TAGS, nameKey('Lorem'), 'std:hogar');
    expect(categoryUsage(categorizeRows(rows, tags)).get('std:hogar')?.total).toBe(1);
  });
});

describe('storedCategoryId', () => {
  const rows = categorizeRows(
    rowsOf([
      entry({ id: 'a', description: 'Lorem', category: 'GROCERIES' }),
      entry({ id: 'b', description: 'Ipsum' }),
      entry({ id: 'c', description: 'Dolor' }),
      entry({ id: 'd', description: 'Sit', category: 'OTHER', categoryCustom: 'Ocio' }),
    ]),
    {
      ...EMPTY_TAGS,
      nameRules: { [nameKey('Ipsum')]: 'std:ocio' },
      exceptions: { c: 'std:hogar' },
    },
  );

  it('is the category id when Tricount stores the category', () => {
    expect(storedCategoryId(rows[0] as CategorizedRow)).toBe('std:supermercado');
    expect(storedCategoryId(rows[3] as CategorizedRow)).toBe('std:ocio');
  });

  it('is null when the category comes from a rule or an exception', () => {
    expect(rows[1]?.source).toBe('rule');
    expect(rows[2]?.source).toBe('exception');
    expect(storedCategoryId(rows[1] as CategorizedRow)).toBeNull();
    expect(storedCategoryId(rows[2] as CategorizedRow)).toBeNull();
  });

  it('is null when no level decides the row', () => {
    const [row] = categorizeRows(rowsOf([entry({ id: 'z', description: 'Zzz' })]), EMPTY_TAGS);
    expect(storedCategoryId(row as CategorizedRow)).toBeNull();
  });
});

describe('writeSetForName (D-01, D-02, Pitfall 12)', () => {
  const lorem = nameKey('Lorem');
  const ids = (rows: CategorizedRow[]) => rows.map((row) => row.id);

  it('holds the rows of the name whose Tricount category differs from the target', () => {
    const rows = categorizeRows(
      rowsOf([
        entry({ id: 'none-1', description: 'Lorem' }),
        entry({ id: 'other-cat', description: 'Lorem', category: 'GROCERIES' }),
        entry({ id: 'settled', description: 'Lorem', status: 'SETTLED' }),
        entry({ id: 'on-target', description: 'Lorem', category: 'ENTERTAINMENT' }),
      ]),
      EMPTY_TAGS,
    );
    expect(ids(writeSetForName(rows, lorem, 'std:ocio'))).toEqual([
      'none-1',
      'other-cat',
      'settled',
    ]);
  });

  it('excludes income rows, settle-up rows and rows of other names', () => {
    const rows = categorizeRows(
      rowsOf([
        entry({ id: 'keep', description: 'Lorem' }),
        entry({ id: 'income', description: 'Lorem', typeTransaction: 'INCOME' }),
        entry({ id: 'settle-up', description: 'Lorem', typeTransaction: 'BALANCE' }),
        entry({ id: 'other-name', description: 'Ipsum' }),
      ]),
      EMPTY_TAGS,
    );
    expect(ids(writeSetForName(rows, lorem, 'std:ocio'))).toEqual(['keep']);
  });

  it("with target 'none' leaves out rows without a Tricount category and keeps the others", () => {
    const rows = categorizeRows(
      rowsOf([
        entry({ id: 'empty', description: 'Lorem' }),
        entry({ id: 'tagged', description: 'Lorem', category: 'GROCERIES' }),
      ]),
      EMPTY_TAGS,
    );
    expect(ids(writeSetForName(rows, lorem, 'none'))).toEqual(['tagged']);
  });

  it('keeps a row whose category comes from a local rule or exception, because Tricount does not store it', () => {
    const rows = categorizeRows(
      rowsOf([
        entry({ id: 'by-rule', description: 'Lorem' }),
        entry({ id: 'by-exception', description: 'Lorem' }),
      ]),
      {
        ...EMPTY_TAGS,
        nameRules: { [lorem]: 'std:ocio' },
        exceptions: { 'by-exception': 'std:ocio' },
      },
    );
    expect(ids(writeSetForName(rows, lorem, 'std:ocio'))).toEqual(['by-rule', 'by-exception']);
  });

  it('is empty when every row of the name already sits on the target', () => {
    const rows = categorizeRows(
      rowsOf([entry({ id: 'a', description: 'Lorem', category: 'ENTERTAINMENT' })]),
      EMPTY_TAGS,
    );
    expect(writeSetForName(rows, lorem, 'std:ocio')).toEqual([]);
  });
});
