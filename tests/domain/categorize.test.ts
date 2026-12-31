import { describe, expect, it } from 'vitest';
import { type Snapshot, snapshotSchema } from '../../shared/snapshot.ts';
import { type Category, PREDEFINED_CATEGORIES } from '../../src/domain/categories.ts';
import {
  type CategorizedRow,
  categorizeRows,
  categoryUsage,
  historySuggestions,
  keepsCustomText,
  pendingSuggestions,
  resolveContext,
  scopeCount,
  storedCategoryId,
  tricountCategoryId,
  writeSetForName,
} from '../../src/domain/categorize.ts';
import { displayLabel } from '../../src/domain/list.ts';
import { nameKey } from '../../src/domain/names.ts';
import { type LedgerRow, normalize } from '../../src/domain/normalize.ts';
import { EMPTY_TAGS, type TagsData } from '../../src/domain/tags.ts';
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
      'GROCERIES',
      'FOOD_AND_DRINK',
      'TRANSPORT',
      'TRAVEL',
      'ENTERTAINMENT',
      'HEALTHCARE',
      'RENT_AND_UTILITIES',
      'SHOPPING',
      'INSURANCE',
      'OTHER',
    ]);
  });
});

// Local tags as a Phase 2 device may still hold them (they are only push input now, D-06).
const LEGACY_TAGS: TagsData = {
  ...EMPTY_TAGS,
  nameRules: { [nameKey('Lorem')]: 'ENTERTAINMENT' },
  exceptions: { a: 'HEALTHCARE' },
};

describe('categorizeRows reads the category Tricount stores (D-01, D-07, CAT-04)', () => {
  const rows = rowsOf([
    entry({ id: 'a', description: 'Lorem', category: 'TRANSPORT' }),
    entry({ id: 'b', description: 'lorém ', category: 'ENTERTAINMENT' }),
    entry({ id: 'c', description: 'Ipsum' }),
  ]);

  it('gives each row the category Tricount stores for it, whatever the local rules and exceptions say', () => {
    for (const tags of [EMPTY_TAGS, LEGACY_TAGS]) {
      expect(categorizeRows(rows, tags).map((r) => [r.id, r.categoryId, r.source])).toEqual([
        ['a', 'TRANSPORT', 'tricount'],
        ['b', 'ENTERTAINMENT', 'tricount'],
        ['c', 'none', 'none'],
      ]);
    }
  });

  it('ignores a rule or an exception on a row without a Tricount category', () => {
    const untagged = rowsOf([entry({ id: 'a', description: 'Lorem' })]);
    expect(categorizeRows(untagged, LEGACY_TAGS)[0]).toMatchObject({
      categoryId: 'none',
      source: 'none',
    });
  });

  it('resolves a row that only shows up in a later snapshot', () => {
    const later = rowsOf([entry({ id: 'd', description: 'LOREM', category: 'HEALTHCARE' })]);
    expect(categorizeRows(later, EMPTY_TAGS)[0]).toMatchObject({
      categoryId: 'HEALTHCARE',
      source: 'tricount',
    });
  });

  it("never resolves 'constructor' or '__proto__' through an inherited property", () => {
    const odd = rowsOf([
      entry({ id: 'p', description: 'constructor' }),
      entry({ id: 'q', description: '__proto__' }),
      entry({ id: 'constructor', description: 'Lorem' }),
    ]);
    expect(categorizeRows(odd, EMPTY_TAGS).map((r) => [r.categoryId, r.source])).toEqual([
      ['none', 'none'],
      ['none', 'none'],
      ['none', 'none'],
    ]);
  });

  it('resolves income and settle-up rows to none and a SETTLED expense through its Tricount category', () => {
    const synthetic = normalize(snapshot).rows;
    const byId = new Map(categorizeRows(synthetic, EMPTY_TAGS).map((r) => [r.id, r]));
    expect(synthetic.find((r) => r.id === 'e-07')?.status).toBe('SETTLED');
    expect(byId.get('e-04')).toMatchObject({ kind: 'income', categoryId: 'none', source: 'none' });
    expect(byId.get('e-05')).toMatchObject({
      kind: 'transfer',
      categoryId: 'none',
      source: 'none',
    });
    expect(byId.get('e-07')?.source).not.toBe('tricount');
    const settled = rowsOf([entry({ id: 's', status: 'SETTLED', category: 'GROCERIES' })]);
    expect(categorizeRows(settled, EMPTY_TAGS)[0]).toMatchObject({
      categoryId: 'GROCERIES',
      source: 'tricount',
    });
  });

  it('keeps input order and leaves rows and tags unchanged', () => {
    const rowsCopy = structuredClone(rows);
    const tagsCopy = structuredClone(LEGACY_TAGS);
    const resolved = categorizeRows(rows, LEGACY_TAGS);
    expect(resolved.map((r) => r.id)).toEqual(rows.map((r) => r.id));
    expect(rows).toEqual(rowsCopy);
    expect(LEGACY_TAGS).toEqual(tagsCopy);
  });
});

describe('historySuggestions (D-03, D-04, SYNC-03, RESEARCH Pitfall 13)', () => {
  const { byLabel } = resolveContext([]);
  // `count` rows of one name stored under one Tricount category, newest on `newest` (a date).
  const stored = (
    prefix: string,
    description: string,
    category: string,
    count: number,
    newest: string,
    categoryCustom = '',
  ): Entry[] =>
    Array.from({ length: count }, (_, index) =>
      entry({
        id: `${prefix}-${index}`,
        description,
        category,
        categoryCustom,
        // The newest row of the group lands on `newest`; the others are earlier days.
        date:
          index === 0
            ? `${newest} 10:00:00.000000`
            : `2026-01-${String(index + 1).padStart(2, '0')} 10:00:00.000000`,
      }),
    );
  const suggestionOf = (entries: Entry[], name = 'Lorem') =>
    historySuggestions(rowsOf(entries), byLabel).get(nameKey(name));

  it("suggests the most used category: 'Mercadona' with 20 supermercado and 3 hogar", () => {
    const entries = [
      ...stored('s', 'Mercadona', 'GROCERIES', 20, '2026-12-01'),
      ...stored('h', 'Mercadona', 'RENT_AND_UTILITIES', 3, '2026-12-09'),
      entry({ id: 'new', description: 'Mercadona', date: '2026-12-10 10:00:00.000000' }),
    ];
    expect(suggestionOf(entries, 'Mercadona')).toBe('GROCERIES');
    const resolved = categorizeRows(rowsOf(entries), EMPTY_TAGS).find((r) => r.id === 'new');
    expect(resolved).toMatchObject({ categoryId: 'GROCERIES', source: 'suggestion' });
  });

  it('breaks a tie by the category whose newest expense is newer', () => {
    const entries = [
      ...stored('s', 'Lorem', 'GROCERIES', 10, '2026-12-05'),
      ...stored('h', 'Lorem', 'RENT_AND_UTILITIES', 10, '2026-12-06'),
    ];
    expect(suggestionOf(entries)).toBe('RENT_AND_UTILITIES');
    const flipped = [
      ...stored('s', 'Lorem', 'GROCERIES', 10, '2026-12-07'),
      ...stored('h', 'Lorem', 'RENT_AND_UTILITIES', 10, '2026-12-06'),
    ];
    expect(suggestionOf(flipped)).toBe('GROCERIES');
  });

  it('breaks a tie of equal newest rows by the smaller category id, whichever row comes first', () => {
    const grocery = stored('s', 'Lorem', 'GROCERIES', 2, '2026-12-05');
    const home = stored('h', 'Lorem', 'RENT_AND_UTILITIES', 2, '2026-12-05');
    // Code-point order: 'GROCERIES' < 'RENT_AND_UTILITIES'.
    expect(suggestionOf([...grocery, ...home])).toBe('GROCERIES');
    expect(suggestionOf([...home, ...grocery])).toBe('GROCERIES');
  });

  it('never changes with the row order', () => {
    const entries = [
      ...stored('s', 'Lorem', 'GROCERIES', 3, '2026-12-05'),
      ...stored('h', 'Lorem', 'RENT_AND_UTILITIES', 3, '2026-12-05'),
      ...stored('t', 'Lorem', 'TRANSPORT', 3, '2026-12-04'),
    ];
    const expected = suggestionOf(entries);
    expect(expected).toBe('GROCERIES');
    // Deterministic shuffles: rotations and the reverse of the list.
    for (let shift = 0; shift < entries.length; shift++) {
      const rotated = [...entries.slice(shift), ...entries.slice(0, shift)];
      expect(suggestionOf(rotated)).toBe(expected);
      expect(suggestionOf([...rotated].reverse())).toBe(expected);
    }
  });

  it('counts (OTHER, "groceries") and (GROCERIES, "") as the same category', () => {
    const entries = [
      entry({ id: 'a', description: 'Lorem', category: 'OTHER', categoryCustom: 'groceries' }),
      entry({ id: 'b', description: 'Lorem', category: 'GROCERIES' }),
      entry({ id: 'c', description: 'Lorem', category: 'RENT_AND_UTILITIES' }),
    ];
    expect(suggestionOf(entries)).toBe('GROCERIES');
  });

  it('matches a name ignoring case, accents and spaces, and keeps other names apart', () => {
    const entries = [
      entry({ id: 'a', description: 'Lorém ', category: 'TRANSPORT' }),
      entry({ id: 'b', description: 'Ipsum', category: 'GROCERIES' }),
    ];
    const history = historySuggestions(rowsOf(entries), byLabel);
    expect(history.get(nameKey('LOREM'))).toBe('TRANSPORT');
    expect(history.get(nameKey('Ipsum'))).toBe('GROCERIES');
    expect(history.get(nameKey('Dolor'))).toBeUndefined();
  });

  it('counts only expense rows with a Tricount category', () => {
    const entries = [
      entry({ id: 'a', description: 'Lorem', typeTransaction: 'INCOME', category: 'GROCERIES' }),
      entry({ id: 'b', description: 'Lorem', typeTransaction: 'BALANCE', category: 'GROCERIES' }),
      entry({ id: 'c', description: 'Lorem', category: 'UNCATEGORIZED' }),
      entry({ id: 'd', description: 'Lorem', category: 'WEIRD' }),
      entry({ id: 'e', description: 'Lorem', category: '' }),
    ];
    expect(historySuggestions(rowsOf(entries), byLabel).size).toBe(0);
  });

  it('counts a SETTLED expense (D-17)', () => {
    const entries = [
      entry({ id: 'a', description: 'Lorem', status: 'SETTLED', category: 'HEALTHCARE' }),
    ];
    expect(suggestionOf(entries)).toBe('HEALTHCARE');
  });

  it('reads a custom label through the live custom categories', () => {
    const mascotas: Category = { id: 'cus:1', label: 'Mascotas', color: 'teal' };
    const entries = [
      entry({ id: 'a', description: 'Lorem', category: 'OTHER', categoryCustom: 'Mascotas 🐶' }),
    ];
    expect(
      historySuggestions(rowsOf(entries), resolveContext([mascotas]).byLabel).get('lorem'),
    ).toBe('cus:1');
    expect(historySuggestions(rowsOf(entries), byLabel).size).toBe(0);
  });

  it('suggests only on a row with no stored category, and a stored row keeps its own category', () => {
    const resolved = categorizeRows(
      rowsOf([
        entry({ id: 'a', description: 'Lorem', category: 'GROCERIES' }),
        entry({ id: 'b', description: 'Lorem', category: 'GROCERIES' }),
        entry({ id: 'c', description: 'Lorem', category: 'TRANSPORT' }),
        entry({ id: 'd', description: 'Lorem' }),
      ]),
      EMPTY_TAGS,
    );
    expect(resolved.map((r) => [r.id, r.categoryId, r.source])).toEqual([
      ['a', 'GROCERIES', 'tricount'],
      ['b', 'GROCERIES', 'tricount'],
      ['c', 'TRANSPORT', 'tricount'],
      ['d', 'GROCERIES', 'suggestion'],
    ]);
  });

  it('shows the suggestion again on an expense written back as Sin categoría (RESEARCH Pitfall 7)', () => {
    // UNCATEGORIZED with '' is what Tricount stores for Sin categoría; it reads as no stored category.
    const resolved = categorizeRows(
      rowsOf([
        entry({ id: 'a', description: 'Lorem', category: 'GROCERIES' }),
        entry({ id: 'b', description: 'Lorem', category: 'UNCATEGORIZED', categoryCustom: '' }),
      ]),
      EMPTY_TAGS,
    );
    expect(resolved[1]).toMatchObject({ categoryId: 'GROCERIES', source: 'suggestion' });
    expect(storedCategoryId(resolved[1] as CategorizedRow)).toBeNull();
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

describe('Tricount category (D-01, D-04, D-14, D-15)', () => {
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
    ['GROCERIES', 'GROCERIES'],
    ['FOOD_AND_DRINK', 'FOOD_AND_DRINK'],
    ['TRANSPORT', 'TRANSPORT'],
    ['TRAVEL', 'TRAVEL'],
    ['ENTERTAINMENT', 'ENTERTAINMENT'],
    ['HEALTHCARE', 'HEALTHCARE'],
    ['RENT_AND_UTILITIES', 'RENT_AND_UTILITIES'],
    ['SHOPPING', 'SHOPPING'],
    ['INSURANCE', 'INSURANCE'],
  ])('reads %s as %s with source tricount, whatever the local tags say', (standard, id) => {
    expect(resolveOne(standard)).toMatchObject({ categoryId: id, source: 'tricount' });
    expect(resolveOne(standard, '', LEGACY_TAGS)).toMatchObject({
      categoryId: id,
      source: 'tricount',
    });
  });

  it('reads OTHER with no custom text as the category OTHER (D-22)', () => {
    expect(resolveOne('OTHER')).toMatchObject({ categoryId: 'OTHER', source: 'tricount' });
    expect(resolveOne('OTHER', '', LEGACY_TAGS)).toMatchObject({
      categoryId: 'OTHER',
      source: 'tricount',
    });
  });

  it.each(['UNCATEGORIZED', 'WEIRD', ''])(
    'reads %j with no custom text as no stored category',
    (standard) => {
      expect(resolveOne(standard)).toMatchObject({ categoryId: 'none', source: 'none' });
      // A rule or an exception on the device decides nothing any more (D-01).
      expect(resolveOne(standard, '', LEGACY_TAGS)).toMatchObject({
        categoryId: 'none',
        source: 'none',
      });
    },
  );

  it('matches custom text to a predefined label ignoring case, accents, emoji and spaces', () => {
    expect(resolveOne('OTHER', 'Entertainment 🎉')).toMatchObject({
      categoryId: 'ENTERTAINMENT',
      source: 'tricount',
    });
    expect(resolveOne('OTHER', '  ENTERTAINMENT ')).toMatchObject({
      categoryId: 'ENTERTAINMENT',
      source: 'tricount',
    });
  });

  it('matches custom text to the Spanish name of a predefined category too', () => {
    expect(resolveOne('OTHER', ' ocio 🎉')).toMatchObject({
      categoryId: 'ENTERTAINMENT',
      source: 'tricount',
    });
    expect(resolveOne('OTHER', 'Alquiler y cargos')).toMatchObject({
      categoryId: 'RENT_AND_UTILITIES',
      source: 'tricount',
    });
    expect(resolveOne('', 'Compras')).toMatchObject({
      categoryId: 'GROCERIES',
      source: 'tricount',
    });
  });

  it('lets a mapped built-in type win over leftover custom text, as the Tricount app shows it (D-20)', () => {
    expect(resolveOne('GROCERIES', 'Entertainment')).toMatchObject({
      categoryId: 'GROCERIES',
      source: 'tricount',
    });
    expect(resolveOne('GROCERIES', 'PRUEBA-1')).toMatchObject({
      categoryId: 'GROCERIES',
      source: 'tricount',
    });
    expect(resolveOne('OTHER', 'Entertainment')).toMatchObject({
      categoryId: 'ENTERTAINMENT',
      source: 'tricount',
    });
    // A former Spanish label is ordinary custom text now, so with no such custom category it reads
    // as none (D-22).
    expect(resolveOne('OTHER', 'Regalos')).toMatchObject({ categoryId: 'none', source: 'none' });
  });

  it('falls back to the enum when the custom text matches no label', () => {
    expect(resolveOne('GROCERIES', 'Nada parecido')).toMatchObject({
      categoryId: 'GROCERIES',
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

  it('keeps every expense of a name on its own stored category (no name level above it)', () => {
    const rows = rowsOf([
      entry({ id: 'a', description: 'Lorem', category: 'TRANSPORT' }),
      entry({ id: 'b', description: 'Lorem' }),
    ]);
    const resolved = categorizeRows(rows, LEGACY_TAGS);
    expect(resolved[0]).toMatchObject({ categoryId: 'TRANSPORT', source: 'tricount' });
    expect(resolved[1]).toMatchObject({ categoryId: 'TRANSPORT', source: 'suggestion' });
    expect(scopeCount(resolved, nameKey('Lorem'))).toBe(2);
  });

  it("maps an upstream standard of 'constructor' or '__proto__' to no category", () => {
    const { byLabel } = resolveContext([]);
    expect(tricountCategoryId({ standard: 'constructor', custom: '' }, byLabel)).toBeNull();
    expect(tricountCategoryId({ standard: '__proto__', custom: '' }, byLabel)).toBeNull();
    expect(resolveOne('constructor')).toMatchObject({ categoryId: 'none', source: 'none' });
  });
});

describe('keyword suggestion level (CAT-05, D-04)', () => {
  const resolveOne = (
    description: string,
    tags: TagsData = EMPTY_TAGS,
    category = '',
  ): ReturnType<typeof categorizeRows>[number] | undefined =>
    categorizeRows(rowsOf([entry({ id: 's-1', description, category })]), tags)[0];

  it('gives a name with no stored category anywhere its keyword id with source suggestion', () => {
    expect(resolveOne('Mercadona')).toMatchObject({
      categoryId: 'GROCERIES',
      source: 'suggestion',
    });
  });

  it('resolves a name without a keyword to none when nothing is stored for it', () => {
    expect(resolveOne('Lorem')).toMatchObject({ categoryId: 'none', source: 'none' });
  });

  it('sits below a Tricount category', () => {
    expect(resolveOne('Mercadona', EMPTY_TAGS, 'TRANSPORT')).toMatchObject({
      categoryId: 'TRANSPORT',
      source: 'tricount',
    });
  });

  it('sits below the history of the name: the keyword only decides when the name has none', () => {
    const rows = rowsOf([
      entry({ id: 'a', description: 'Mercadona', category: 'TRANSPORT' }),
      entry({ id: 'b', description: 'Mercadona' }),
    ]);
    expect(categorizeRows(rows, EMPTY_TAGS)[1]).toMatchObject({
      categoryId: 'TRANSPORT',
      source: 'suggestion',
    });
  });

  it('ignores local rules and exceptions', () => {
    const tags: TagsData = {
      ...EMPTY_TAGS,
      nameRules: { [nameKey('Mercadona')]: 'ENTERTAINMENT' },
      exceptions: { 's-1': 'HEALTHCARE' },
    };
    expect(resolveOne('Mercadona', tags)).toMatchObject({
      categoryId: 'GROCERIES',
      source: 'suggestion',
    });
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
        categoryId: 'GROCERIES',
        count: 3,
        totalMinor: 1_575,
      },
    ]);
  });

  it('counts a SETTLED row that shows a suggestion in count but not in totalMinor (D-17)', () => {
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

  it('counts only the expenses that show a suggestion: two stored rows and one suggested row make 1', () => {
    const result = pending([
      entry({ id: 'a', description: 'Mercadona', category: 'GROCERIES' }),
      entry({ id: 'b', description: 'Mercadona', category: 'GROCERIES' }),
      entry({ id: 'c', description: 'Mercadona' }),
    ]);
    expect(result).toHaveLength(1);
    // `totalMinor` keeps its meaning: the sum of the name's rows that count.
    expect(result[0]).toMatchObject({ nameKey: 'mercadona', count: 1, totalMinor: 3_000 });
  });

  it('counts every expense of a name whose rows all show a suggestion', () => {
    const [only] = pending([
      entry({ id: 'a', description: 'Mercadona' }),
      entry({ id: 'b', description: 'Mercadona' }),
      entry({ id: 'c', description: 'Mercadona' }),
    ]);
    expect(only).toMatchObject({ count: 3, totalMinor: 3_000 });
  });

  it('leaves out a name with no history and no keyword, and ignores local rules and exceptions', () => {
    const legacy: TagsData = {
      ...EMPTY_TAGS,
      nameRules: { [nameKey('Lorem')]: 'ENTERTAINMENT' },
      exceptions: { a: 'ENTERTAINMENT' },
    };
    expect(pending([entry({ id: 'a', description: 'Lorem' })])).toEqual([]);
    expect(pending([entry({ id: 'a', description: 'Lorem' })], legacy)).toEqual([]);
  });

  it('lists a name whose suggestion comes from its Tricount history, not only from the keyword table', () => {
    expect(
      pending([
        entry({ id: 'a', description: 'Lorem', category: 'FOOD_AND_DRINK' }),
        entry({ id: 'b', description: 'Lorem' }),
      ]),
    ).toMatchObject([{ nameKey: 'lorem', categoryId: 'FOOD_AND_DRINK', count: 1 }]);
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
  it('counts the expense rows of each category: stored and suggested alike', () => {
    const rows = rowsOf([
      entry({ id: 'a', description: 'Lorem', category: 'ENTERTAINMENT' }),
      entry({ id: 'b', description: 'Lorem' }),
      entry({ id: 'c', description: 'Ipsum', category: 'OTHER', categoryCustom: 'ENTERTAINMENT' }),
      entry({ id: 'd', description: 'Mercadona' }),
      entry({ id: 'e', description: 'Otro', category: 'GROCERIES' }),
    ]);
    const usage = categoryUsage(categorizeRows(rows, EMPTY_TAGS));
    expect(usage.get('ENTERTAINMENT')).toBe(3);
    expect(usage.get('GROCERIES')).toBe(2);
    expect([...usage.keys()].sort()).toEqual(['ENTERTAINMENT', 'GROCERIES']);
  });

  it('ignores income rows and rows resolved to none, Sin categoría included', () => {
    const rows = rowsOf([
      entry({ id: 'a', description: 'Lorem' }),
      entry({ id: 'b', description: 'Ipsum', category: 'UNCATEGORIZED' }),
      entry({ id: 'c', description: 'Salario', typeTransaction: 'INCOME', category: 'GROCERIES' }),
    ]);
    expect([...categoryUsage(categorizeRows(rows, LEGACY_TAGS)).keys()]).toEqual([]);
  });

  it('counts a SETTLED expense', () => {
    const rows = rowsOf([
      entry({ id: 'a', description: 'Lorem', status: 'SETTLED', category: 'RENT_AND_UTILITIES' }),
    ]);
    expect(categoryUsage(categorizeRows(rows, EMPTY_TAGS)).get('RENT_AND_UTILITIES')).toBe(1);
  });
});

describe('storedCategoryId', () => {
  const rows = categorizeRows(
    rowsOf([
      entry({ id: 'a', description: 'Lorem', category: 'GROCERIES' }),
      entry({ id: 'b', description: 'Mercadona' }),
      entry({ id: 'c', description: 'Dolor' }),
      entry({ id: 'd', description: 'Sit', category: 'OTHER', categoryCustom: 'ENTERTAINMENT' }),
    ]),
    LEGACY_TAGS,
  );

  it('is the category id when Tricount stores the category', () => {
    expect(storedCategoryId(rows[0] as CategorizedRow)).toBe('GROCERIES');
    expect(storedCategoryId(rows[3] as CategorizedRow)).toBe('ENTERTAINMENT');
  });

  it('is null when the category is only a suggestion', () => {
    expect(rows[1]?.source).toBe('suggestion');
    expect(storedCategoryId(rows[1] as CategorizedRow)).toBeNull();
  });

  it('is null when no level decides the row', () => {
    expect(rows[2]?.source).toBe('none');
    expect(storedCategoryId(rows[2] as CategorizedRow)).toBeNull();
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
    expect(ids(writeSetForName(rows, lorem, 'ENTERTAINMENT'))).toEqual([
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
    expect(ids(writeSetForName(rows, lorem, 'ENTERTAINMENT'))).toEqual(['keep']);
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

  it('keeps a row that only shows a suggestion of the target, because Tricount does not store it', () => {
    const rows = categorizeRows(
      rowsOf([
        entry({ id: 'stored', description: 'Lorem', category: 'ENTERTAINMENT' }),
        entry({ id: 'suggested', description: 'Lorem' }),
      ]),
      EMPTY_TAGS,
    );
    expect(rows[1]).toMatchObject({ categoryId: 'ENTERTAINMENT', source: 'suggestion' });
    expect(ids(writeSetForName(rows, lorem, 'ENTERTAINMENT'))).toEqual(['suggested']);
  });

  it('is empty when every row of the name already sits on the target', () => {
    const rows = categorizeRows(
      rowsOf([entry({ id: 'a', description: 'Lorem', category: 'ENTERTAINMENT' })]),
      EMPTY_TAGS,
    );
    expect(writeSetForName(rows, lorem, 'ENTERTAINMENT')).toEqual([]);
  });
});

// D-22 answer 1: Tricount never clears custom text and shows it whenever the category is OTHER, so OTHER
// with empty text over an entry that carries text would show the old text. The app never plans or
// suggests it for such a row.
describe('OTHER over custom text (D-22 answer 1)', () => {
  const textOf = (standard: string, custom: string) => ({ tricount: { standard, custom } });

  it.each(['OTHER', 'UNCATEGORIZED', 'SHOPPING'])(
    'keepsCustomText is true for text under %s, and false for none or blanks',
    (standard) => {
      expect(keepsCustomText(textOf(standard, 'Regalos'))).toBe(true);
      expect(keepsCustomText(textOf(standard, ' x '))).toBe(true);
      expect(keepsCustomText(textOf(standard, ''))).toBe(false);
      expect(keepsCustomText(textOf(standard, '   '))).toBe(false);
    },
  );

  // 'Regalo cumple' has no keyword (D-22), so only the history can suggest for it.
  it('never suggests OTHER from the history for a row that keeps text (SYNC-03)', () => {
    const rows = categorizeRows(
      rowsOf([
        entry({
          id: 'k-1',
          description: 'Regalo cumple',
          category: 'UNCATEGORIZED',
          categoryCustom: 'Regalos',
        }),
        entry({ id: 'k-2', description: 'Regalo cumple', category: 'OTHER' }),
        entry({ id: 'k-3', description: 'Regalo cumple', category: 'UNCATEGORIZED' }),
      ]),
      EMPTY_TAGS,
    );
    const byId = (id: string) => rows.find((row) => row.id === id);
    expect(byId('k-3')).toMatchObject({ categoryId: 'OTHER', source: 'suggestion' });
    expect(byId('k-1')).toMatchObject({ categoryId: 'none', source: 'none' });
  });

  it('still suggests another category from the history for a row that keeps text', () => {
    const rows = categorizeRows(
      rowsOf([
        entry({ id: 'a', description: 'Lorem', category: 'GROCERIES' }),
        entry({
          id: 'b',
          description: 'Lorem',
          category: 'UNCATEGORIZED',
          categoryCustom: 'Viejo',
        }),
      ]),
      EMPTY_TAGS,
    );
    expect(rows.find((row) => row.id === 'b')).toMatchObject({
      categoryId: 'GROCERIES',
      source: 'suggestion',
    });
  });
});
