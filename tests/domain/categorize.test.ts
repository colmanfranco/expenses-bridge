import { describe, expect, it } from 'vitest';
import { type Snapshot, snapshotSchema } from '../../shared/snapshot.ts';
import { type Category, PREDEFINED_CATEGORIES } from '../../src/domain/categories.ts';
import {
  categorizeRows,
  resolveContext,
  scopeCount,
  TRICOUNT_MAP,
  tricountCategoryId,
} from '../../src/domain/categorize.ts';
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

  it('tries the custom text before the enum', () => {
    expect(resolveOne('GROCERIES', 'Ocio')).toMatchObject({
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
    expect(scopeCount(resolved, nameKey('Lorem'))).toBe(1);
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
