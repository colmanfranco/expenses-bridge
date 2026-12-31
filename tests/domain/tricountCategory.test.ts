import { describe, expect, it } from 'vitest';
import { categoryWriteSchema, WRITABLE_CATEGORIES } from '../../shared/categoryWrite.ts';
import { type Snapshot, snapshotSchema } from '../../shared/snapshot.ts';
import {
  type Category,
  isPredefinedId,
  PALETTE_IDS,
  PREDEFINED_CATEGORIES,
  UNCATEGORIZED_ID,
  validateCategoryLabel,
} from '../../src/domain/categories.ts';
import { categorizeRows, resolveContext, tricountCategoryId } from '../../src/domain/categorize.ts';
import { fnv1a } from '../../src/domain/hash.ts';
import { labelKey } from '../../src/domain/names.ts';
import { normalize } from '../../src/domain/normalize.ts';
import {
  CUSTOM_PALETTE,
  categorizeWithDerived,
  deriveCustomCategories,
  isAssignable,
  mergeCustomCategories,
  paletteFor,
  rewriteForCategory,
  toTricount,
} from '../../src/domain/tricountCategory.ts';
import syntheticSnapshot from '../fixtures/synthetic-snapshot.json';

const MASCOTAS: Category = { id: 'cus:mascotas', label: 'Mascotas', color: 'teal' };
const { byLabel } = resolveContext([MASCOTAS]);

function readBack(categoryId: string, label: string): string | null {
  const { category, categoryCustom } = toTricount(categoryId, label);
  return tricountCategoryId({ standard: category, custom: categoryCustom }, byLabel);
}

describe('toTricount is the exact inverse of the read mapping (D-09, D-10)', () => {
  it.each([...PREDEFINED_CATEGORIES, MASCOTAS])('$label reads back as $id', ({ id, label }) => {
    expect(readBack(id, label)).toBe(id);
  });

  it('writes Sin categoría as UNCATEGORIZED with no text, which reads as no category', () => {
    expect(toTricount(UNCATEGORIZED_ID, 'Sin categoría')).toEqual({
      category: 'UNCATEGORIZED',
      categoryCustom: '',
    });
    expect(readBack(UNCATEGORIZED_ID, 'Sin categoría')).toBeNull();
  });

  it('writes a predefined category as its own code with empty custom text', () => {
    expect(toTricount('GROCERIES', 'GROCERIES')).toEqual({
      category: 'GROCERIES',
      categoryCustom: '',
    });
  });

  it('writes a custom category as OTHER with the label', () => {
    expect(toTricount(MASCOTAS.id, MASCOTAS.label)).toEqual({
      category: 'OTHER',
      categoryCustom: 'Mascotas',
    });
  });

  it('sends a custom label trimmed', () => {
    expect(toTricount(MASCOTAS.id, '  Mascotas ').categoryCustom).toBe('Mascotas');
  });

  it('only ever produces a value the shared write schema allows', () => {
    for (const { id, label } of [...PREDEFINED_CATEGORIES, MASCOTAS]) {
      expect(WRITABLE_CATEGORIES).toContain(toTricount(id, label).category);
    }
  });

  it('reads (OTHER, "groceries") and (GROCERIES, "") as the same category (Pitfall 8)', () => {
    const asText = tricountCategoryId({ standard: 'OTHER', custom: 'groceries' }, byLabel);
    const asType = tricountCategoryId({ standard: 'GROCERIES', custom: '' }, byLabel);
    expect(asText).toBe('GROCERIES');
    expect(asType).toBe(asText);
  });
});

// The upstream API cannot clear `category_custom` (02.1-SPIKE.md): a write with '' keeps whatever text
// was there, and the Tricount app hides that leftover while the category is a built-in type. The read
// mapping must therefore let a mapped built-in type win over any custom text (D-20), and the app
// shows custom text only when the category is OTHER, so every other type hides it too.
describe('custom text is read only under OTHER or an empty type (SPIKE App display, D-20)', () => {
  const read = (standard: string, custom: string) =>
    tricountCategoryId({ standard, custom }, byLabel);

  it('reads GROCERIES over the leftover custom text "PRUEBA-1" as GROCERIES', () => {
    expect(read('GROCERIES', 'PRUEBA-1')).toBe('GROCERIES');
  });

  it('ignores leftover text even when it matches a predefined or custom label', () => {
    expect(read('GROCERIES', 'Entertainment')).toBe('GROCERIES');
    expect(read('TRANSPORT', 'Mascotas')).toBe('TRANSPORT');
    expect(read('GROCERIES', 'Entertainment 🎉')).toBe('GROCERIES');
  });

  it('keeps reading the custom text of OTHER and of an empty type (the custom-text shape)', () => {
    expect(read('OTHER', 'Entertainment')).toBe('ENTERTAINMENT');
    expect(read('OTHER', 'Mascotas')).toBe(MASCOTAS.id);
    expect(read('', 'Entertainment')).toBe('ENTERTAINMENT');
    // A former Spanish label is ordinary text now, so it reads as none without such a custom category.
    expect(read('OTHER', 'Regalos')).toBeNull();
  });

  it('ignores leftover custom text under UNCATEGORIZED, as the Tricount app shows no category there', () => {
    expect(read('UNCATEGORIZED', 'Entertainment')).toBeNull();
    expect(read('UNCATEGORIZED', 'Mascotas')).toBeNull();
    expect(read('UNCATEGORIZED', 'PRUEBA-1')).toBeNull();
  });

  it('reads leftover text under SHOPPING and INSURANCE as those codes, and ignores it under unknown types', () => {
    expect(read('SHOPPING', 'Regalos')).toBe('SHOPPING');
    expect(read('INSURANCE', 'Mascotas')).toBe('INSURANCE');
    expect(read('WEIRD', 'Regalos')).toBeNull();
  });

  // What upstream stores after a write over an entry that already carried `leftover` custom text:
  // the new text when one is sent, otherwise the old one stays.
  const stored = (categoryId: string, label: string, leftover: string) => {
    const { category, categoryCustom } = toTricount(categoryId, label);
    return { standard: category, custom: categoryCustom !== '' ? categoryCustom : leftover };
  };
  const leftovers = ['', 'PRUEBA-1', ...[...PREDEFINED_CATEGORIES, MASCOTAS].map((c) => c.label)];

  // OTHER plus non-empty leftover text reads as that text's category (Task 4 keeps OTHER from being
  // written over text), so OTHER is checked over no leftover only.
  it.each([...PREDEFINED_CATEGORIES, MASCOTAS])(
    'writes $label and reads it back as the same category over any leftover custom text',
    ({ id, label }) => {
      for (const leftover of id === 'OTHER' ? [''] : leftovers) {
        expect(
          tricountCategoryId(stored(id, label, leftover), byLabel),
          `leftover ${leftover}`,
        ).toBe(id);
      }
    },
  );
});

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
    category: 'OTHER',
    categoryCustom: '',
    ...overrides,
  };
}

function rowsOf(entries: Entry[]) {
  return normalize({
    ...snapshot,
    entries,
    diagnostics: { dropped: 0, totalUpstreamEntries: entries.length },
  }).rows;
}

// An expense Tricount stores as OTHER with `text`, the shape the partner's app writes.
const typed = (id: string, text: string, date = '2026-12-01 10:00:00.000000') =>
  entry({ id, categoryCustom: text, date });

describe('deriveCustomCategories (D-11, RESEARCH Pitfall 9)', () => {
  it('folds case, accents, surrounding spaces and emoji into one category with the most frequent text', () => {
    const derived = deriveCustomCategories(
      rowsOf([
        typed('a', 'Mascotas'),
        typed('b', 'Mascotas'),
        typed('c', 'mascotas '),
        typed('d', 'Mascotas 🐶'),
      ]),
    );
    expect(derived).toEqual([
      { id: 'cus:mascotas', label: 'Mascotas', color: paletteFor('mascotas') },
    ]);
  });

  it('breaks a tie with the newest row, then the smaller text, whatever the row order', () => {
    const tie = [
      typed('a', 'Plantas', '2026-12-01 10:00:00.000000'),
      typed('b', 'plantas', '2026-12-02 10:00:00.000000'),
    ];
    expect(deriveCustomCategories(rowsOf(tie))[0]?.label).toBe('plantas');
    expect(deriveCustomCategories(rowsOf([...tie].reverse()))[0]?.label).toBe('plantas');

    const sameDay = [typed('a', 'Plantas'), typed('b', 'plantas')];
    // 'P' sorts before 'p' by code point.
    expect(deriveCustomCategories(rowsOf(sameDay))[0]?.label).toBe('Plantas');
    expect(deriveCustomCategories(rowsOf([...sameDay].reverse()))[0]?.label).toBe('Plantas');
  });

  it('sorts the categories by label', () => {
    const derived = deriveCustomCategories(
      rowsOf([typed('a', 'Zapatos'), typed('b', 'Árboles'), typed('c', 'Mascotas')]),
    );
    expect(derived.map((c) => c.label)).toEqual(['Árboles', 'Mascotas', 'Zapatos']);
  });

  it('makes no category of a predefined label, of an emoji alone or of Sin categoría', () => {
    expect(
      deriveCustomCategories(
        rowsOf([
          typed('a', 'GROCERIES'),
          typed('b', '🐶'),
          typed('c', 'Sin categoría'),
          typed('d', '  '),
        ]),
      ),
    ).toEqual([]);
  });

  it('ignores income and settle-up rows', () => {
    expect(
      deriveCustomCategories(
        rowsOf([
          entry({ id: 'a', typeTransaction: 'INCOME', categoryCustom: 'Plantas' }),
          entry({ id: 'b', typeTransaction: 'BALANCE', categoryCustom: 'Plantas' }),
        ]),
      ),
    ).toEqual([]);
  });

  // The Tricount app shows custom text only under OTHER (or an empty type), and the API cannot clear
  // it, so leftover text must neither create a category nor keep one alive (SPIKE App display).
  it.each(['UNCATEGORIZED', 'GROCERIES', 'SHOPPING', 'INSURANCE', 'WEIRD'])(
    'makes no category of leftover text under %s',
    (category) => {
      expect(
        deriveCustomCategories(rowsOf([entry({ category, categoryCustom: 'Plantas' })])),
      ).toEqual([]);
    },
  );

  it('reads text under an empty type, the custom-text shape', () => {
    expect(
      deriveCustomCategories(rowsOf([entry({ category: '', categoryCustom: 'Plantas' })])),
    ).toHaveLength(1);
  });

  it('lets Sin categoría reset a custom category: the text left behind no longer keeps it alive', () => {
    const before = deriveCustomCategories(rowsOf([typed('a', 'Plantas'), typed('b', 'Plantas')]));
    expect(before).toHaveLength(1);
    // One expense goes back to Sin categoría (UNCATEGORIZED, text stays upstream), one is rewritten.
    const after = deriveCustomCategories(
      rowsOf([
        entry({ id: 'a', category: 'UNCATEGORIZED', categoryCustom: 'Plantas' }),
        entry({ id: 'b', category: 'GROCERIES', categoryCustom: 'Plantas' }),
      ]),
    );
    expect(after).toEqual([]);
  });

  it('never changes its input', () => {
    const rows = rowsOf([typed('a', 'Plantas')]);
    const copy = structuredClone(rows);
    deriveCustomCategories(rows);
    expect(rows).toEqual(copy);
  });
});

describe('paletteFor and fnv1a (D-12)', () => {
  it('matches the FNV-1a test vectors', () => {
    expect(fnv1a('')).toBe(0x811c9dc5);
    expect(fnv1a('a')).toBe(0xe40c292c);
  });

  it('returns a palette id, the same one for the same key', () => {
    for (const key of ['mascotas', 'plantas', 'x', '']) {
      expect(PALETTE_IDS).toContain(paletteFor(key));
      expect(paletteFor(key)).toBe(paletteFor(key));
    }
    expect(paletteFor('mascotas')).toBe(CUSTOM_PALETTE[fnv1a('mascotas') % CUSTOM_PALETTE.length]);
  });
});

// A custom category never wears the color of a predefined one, so a pill's color says which kind it is.
describe('the custom-only palette', () => {
  const predefinedColors = new Set(PREDEFINED_CATEGORIES.map((category) => category.color));

  it('is the palette minus every color a predefined category uses, in palette order', () => {
    expect(CUSTOM_PALETTE).toEqual(PALETTE_IDS.filter((id) => !predefinedColors.has(id)));
    for (const color of CUSTOM_PALETTE) expect(predefinedColors.has(color)).toBe(false);
  });

  it('keeps teal and lime, which no predefined category uses, and has enough colors to tell apart', () => {
    expect(CUSTOM_PALETTE).toContain('teal');
    expect(CUSTOM_PALETTE).toContain('lime');
    expect(CUSTOM_PALETTE.length).toBeGreaterThanOrEqual(10);
    expect(new Set(CUSTOM_PALETTE).size).toBe(CUSTOM_PALETTE.length);
  });

  it('never gives a label a predefined color, and gives the same label the same color', () => {
    const seen = new Set<string>();
    for (let i = 0; i < 3000; i++) {
      const key = labelKey(`categoria ${i} ${(i * 7919).toString(36)}`);
      const color = paletteFor(key);
      expect(predefinedColors.has(color)).toBe(false);
      expect(paletteFor(key)).toBe(color);
      seen.add(color);
    }
    // The hash spreads over the whole custom palette.
    expect([...seen].sort()).toEqual([...CUSTOM_PALETTE].sort());
  });

  it('gives a derived custom category the color of its label', () => {
    const [derived] = deriveCustomCategories(rowsOf([typed('a', 'Plantas')]));
    expect(derived?.color).toBe(paletteFor('plantas'));
    expect(predefinedColors.has(derived?.color as never)).toBe(false);
  });
});

describe('mergeCustomCategories (D-11, D-12)', () => {
  const derived: Category[] = [{ id: 'cus:mascotas', label: 'Mascotas', color: 'pink' }];

  it('hides a local category that is already derived and keeps one that is not', () => {
    const local: Category[] = [
      { id: 'cus:00000000-0000-4000-8000-000000000001', label: 'mascotas 🐶', color: 'teal' },
      { id: 'cus:00000000-0000-4000-8000-000000000002', label: 'Plantas', color: 'teal' },
    ];
    expect(mergeCustomCategories(derived, local).map((c) => c.label)).toEqual([
      'Mascotas',
      'Plantas',
    ]);
  });

  it('recolors a local category by its label, as the derived one will be', () => {
    const [plantas] = mergeCustomCategories(
      [],
      [{ id: 'cus:00000000-0000-4000-8000-000000000002', label: 'Plantas', color: 'teal' }],
    );
    expect(plantas?.color).toBe(paletteFor('plantas'));
    expect(plantas?.id).toBe('cus:00000000-0000-4000-8000-000000000002');
  });
});

// D-11, RESEARCH A7: the app offers a category as a write target only when Tricount's write path takes
// its text, which is exactly what the write schema decides.
describe('isAssignable matches the write schema', () => {
  const base = 'Ñandú 🐶';
  const text40 = base + 'x'.repeat(40 - [...base].length);
  const cases: [string, Category][] = [
    ...PREDEFINED_CATEGORIES.map((c): [string, Category] => [`predefined ${c.label}`, c]),
    ['40 code points with an emoji and accents', { id: 'cus:a', label: text40, color: 'teal' }],
    ['41 code points', { id: 'cus:b', label: `${text40}x`, color: 'teal' }],
    ['a control character', { id: 'cus:c', label: 'Pla\u0007ntas', color: 'teal' }],
  ];

  it('counts the emoji text as 40 code points', () => {
    expect([...text40]).toHaveLength(40);
  });

  it.each(cases)('agrees with the schema for %s', (_name, category) => {
    const parsed = categoryWriteSchema.safeParse({
      token: 'tSYNTH12345',
      entryId: 'e-1',
      ...toTricount(category.id, category.label),
    });
    expect(isAssignable(category)).toBe(parsed.success);
  });

  it('says yes to 40 code points and no to 41 or a control character', () => {
    expect(isAssignable({ id: 'cus:a', label: text40 })).toBe(true);
    expect(isAssignable({ id: 'cus:b', label: `${text40}x` })).toBe(false);
    expect(isAssignable({ id: 'cus:c', label: 'Pla\u0007ntas' })).toBe(false);
  });
});

// D-13, D-03, D-17: the write set of renaming or deleting a category is exactly the expense rows
// Tricount stores as it, minus the rows that already carry the target.
describe('rewriteForCategory', () => {
  const rewrite = (entries: Entry[], toId: string, toLabel: string) =>
    rewriteForCategory(categorizeWithDerived(rowsOf(entries), []), 'cus:mascotas', toId, toLabel);

  it('skips a row that already carries the exact target pair', () => {
    const items = rewrite(
      [typed('a', 'Mascotas'), typed('b', 'mascotas ')],
      'cus:mascotas',
      'Mascotas',
    );
    expect(items).toEqual([{ entryId: 'b', category: 'OTHER', categoryCustom: 'Mascotas' }]);
  });

  it('never returns a suggestion, another category, income or a settle-up, but returns a SETTLED expense, in input order', () => {
    const entries = [
      entry({ id: 'a', description: 'Lorem', categoryCustom: 'Mascotas' }),
      // No category of its own: the history of 'Lorem' only suggests 'Mascotas' for it.
      entry({ id: 'b', description: 'Lorem', category: 'UNCATEGORIZED' }),
      entry({
        id: 'c',
        description: 'Otro',
        typeTransaction: 'INCOME',
        categoryCustom: 'Mascotas',
      }),
      entry({
        id: 'd',
        description: 'Otro',
        typeTransaction: 'BALANCE',
        categoryCustom: 'Mascotas',
      }),
      entry({ id: 'e', description: 'Otro', status: 'SETTLED', categoryCustom: 'Mascotas' }),
      entry({ id: 'f', description: 'Otro', category: 'GROCERIES' }),
    ];
    const rows = categorizeWithDerived(rowsOf(entries), []);
    expect(rows.find((row) => row.id === 'b')).toMatchObject({
      categoryId: 'cus:mascotas',
      source: 'suggestion',
    });
    expect(
      rewriteForCategory(rows, 'cus:mascotas', 'cus:mascotas', 'Animales').map((i) => i.entryId),
    ).toEqual(['a', 'e']);
    expect(
      rewriteForCategory([...rows].reverse(), 'cus:mascotas', 'cus:mascotas', 'Animales').map(
        (i) => i.entryId,
      ),
    ).toEqual(['e', 'a']);
  });

  it('writes the target of a delete as the read mapping expects', () => {
    const entries = [typed('a', 'Mascotas')];
    const only = (toId: string, toLabel: string) => rewrite(entries, toId, toLabel);
    expect(only(UNCATEGORIZED_ID, '')).toEqual([
      { entryId: 'a', category: 'UNCATEGORIZED', categoryCustom: '' },
    ]);
    expect(only('GROCERIES', 'GROCERIES')).toEqual([
      { entryId: 'a', category: 'GROCERIES', categoryCustom: '' },
    ]);
    // The delete dialog never offers OTHER (D-22 answer 1); the pair is still the built-in OTHER.
    expect(only('OTHER', 'OTHER')).toEqual([
      { entryId: 'a', category: 'OTHER', categoryCustom: '' },
    ]);
    expect(only('cus:plantas', 'Plantas')).toEqual([
      { entryId: 'a', category: 'OTHER', categoryCustom: 'Plantas' },
    ]);
  });

  it('returns nothing when no row is stored as the category', () => {
    expect(
      rewrite([entry({ id: 'a', category: 'GROCERIES' })], 'cus:mascotas', 'Mascotas'),
    ).toEqual([]);
  });
});

// D-22: the app's predefined categories are Tricount's own built-in categories. The id is the code,
// so reading and writing are the identity and no table translates between the two; the label is only
// the Spanish name the UI shows.
describe('Tricount built-in categories, 1-to-1 (D-22)', () => {
  const CODES = [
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
  ];
  const LABELS = [
    'Compras',
    'Comida y bebida',
    'Transporte',
    'Viajes',
    'Ocio',
    'Salud',
    'Alquiler y cargos',
    'Shopping',
    'Seguros',
    'Otros',
  ];
  const COLORS = [
    'green',
    'orange',
    'blue',
    'cyan',
    'purple',
    'red',
    'amber',
    'pink',
    'indigo',
    'stone',
  ];
  const read = (standard: string, custom: string, context = byLabel) =>
    tricountCategoryId({ standard, custom }, context);

  it('has the ten codes as ids and readable Spanish names as labels, in catalog order, with distinct colors', () => {
    expect(PREDEFINED_CATEGORIES.map((c) => c.id)).toEqual(CODES);
    expect(PREDEFINED_CATEGORIES.map((c) => c.label)).toEqual(LABELS);
    expect(PREDEFINED_CATEGORIES.map((c) => c.color)).toEqual(COLORS);
    expect(new Set(COLORS).size).toBe(10);
  });

  it('is exactly what the proxy accepts, plus UNCATEGORIZED', () => {
    const ids = [...PREDEFINED_CATEGORIES.map((c) => c.id), 'UNCATEGORIZED'];
    expect(new Set(ids)).toEqual(new Set(WRITABLE_CATEGORIES));
    expect(ids).toHaveLength(WRITABLE_CATEGORIES.length);
  });

  it('isPredefinedId holds for the ten codes and for nothing else, labels included', () => {
    for (const code of CODES) expect(isPredefinedId(code)).toBe(true);
    for (const other of [
      ...LABELS,
      'UNCATEGORIZED',
      'none',
      'cus:x',
      'Supermercado',
      'constructor',
      '__proto__',
    ]) {
      expect(isPredefinedId(other)).toBe(false);
    }
  });

  it.each(CODES)('reads %s with no text as itself', (code) => {
    expect(read(code, '')).toBe(code);
  });

  it.each(CODES.filter((code) => code !== 'OTHER'))(
    'reads %s over leftover text as itself',
    (code) => {
      expect(read(code, 'PRUEBA-1')).toBe(code);
    },
  );

  it('reads OTHER with blank text as OTHER', () => {
    expect(read('OTHER', '   ')).toBe('OTHER');
  });

  it.each(['UNCATEGORIZED', 'WEIRD', '', 'constructor', '__proto__'])(
    'reads %j with no text as no category',
    (standard) => {
      expect(read(standard, '')).toBeNull();
    },
  );

  const entry1 = (overrides: Partial<Entry>) => entry({ id: 'k-1', ...overrides });

  it.each([
    ['OTHER', 'GROCERIES', 'GROCERIES'],
    ['OTHER', ' groceries ', 'GROCERIES'],
    ['OTHER', 'Food and drink', 'FOOD_AND_DRINK'],
    ['', 'SHOPPING', 'SHOPPING'],
    ['OTHER', 'other', 'OTHER'],
  ])('custom text spelling a code reads as that code: %s + %j', (category, text, expected) => {
    const rows = rowsOf([entry1({ category, categoryCustom: text })]);
    expect(deriveCustomCategories(rows)).toEqual([]);
    const [row] = categorizeRows(rows, { customCategories: [] });
    expect(row).toMatchObject({ categoryId: expected, source: 'tricount' });
  });

  it('refuses a custom label that spells a code', () => {
    expect(validateCategoryLabel('groceries', [])).toBe('taken');
    expect(validateCategoryLabel('Rent and utilities', [])).toBe('taken');
  });

  // The name shown in the UI and the code both spell the category: text written by the previous build
  // (the raw code) and text typed with the Spanish name read as the same category.
  it.each(CODES.map((code, index) => [code, LABELS[index] as string]))(
    'custom text spelling %s or its name %s reads as that category and is refused as a custom label',
    (code, label) => {
      for (const text of [code, label, ` ${label.toUpperCase()} 🎉`]) {
        const rows = rowsOf([entry1({ category: 'OTHER', categoryCustom: text })]);
        expect(deriveCustomCategories(rows)).toEqual([]);
        const [row] = categorizeRows(rows, { customCategories: [] });
        expect(row).toMatchObject({ categoryId: code, source: 'tricount' });
        expect(validateCategoryLabel(text, [])).toBe('taken');
      }
    },
  );

  it('writes a predefined category as its code whatever label is passed', () => {
    PREDEFINED_CATEGORIES.forEach((category, index) => {
      expect(toTricount(category.id, LABELS[index] as string)).toEqual({
        category: category.id,
        categoryCustom: '',
      });
      expect(readBack(category.id, category.label)).toBe(category.id);
    });
  });

  it('hides a device-only category whose label is the Spanish name of a built-in', () => {
    expect(mergeCustomCategories([], [{ id: 'cus:y', label: 'Compras', color: 'teal' }])).toEqual(
      [],
    );
  });

  it('turns the former Spanish labels that are not a name now into ordinary custom categories', () => {
    const derived = deriveCustomCategories(
      rowsOf([typed('a', 'Supermercado'), typed('b', 'Regalos'), typed('c', 'Otros')]),
    );
    // 'Otros' is the name of OTHER now, so it is no custom category.
    expect(derived.map((c) => c.label).sort()).toEqual(['Regalos', 'Supermercado']);
    expect(validateCategoryLabel('Regalos', [])).toBeNull();
    expect(validateCategoryLabel('Otros', [])).toBe('taken');
  });

  it.each(CODES)('writes %s as itself with empty custom text and reads it back', (code) => {
    expect(toTricount(code, code)).toEqual({ category: code, categoryCustom: '' });
    expect(readBack(code, code)).toBe(code);
  });

  it('hides a device-only category whose label spells a code', () => {
    expect(mergeCustomCategories([], [{ id: 'cus:x', label: 'Shopping', color: 'teal' }])).toEqual(
      [],
    );
  });
});
