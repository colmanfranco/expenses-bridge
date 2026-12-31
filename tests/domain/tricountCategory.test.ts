import { describe, expect, it } from 'vitest';
import { WRITABLE_CATEGORIES } from '../../shared/categoryWrite.ts';
import {
  type Category,
  PREDEFINED_CATEGORIES,
  UNCATEGORIZED_ID,
} from '../../src/domain/categories.ts';
import { resolveContext, TRICOUNT_MAP, tricountCategoryId } from '../../src/domain/categorize.ts';
import { toTricount } from '../../src/domain/tricountCategory.ts';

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

  it('writes a category that has a Tricount type as that type with empty custom text', () => {
    expect(toTricount('std:supermercado', 'Supermercado')).toEqual({
      category: 'GROCERIES',
      categoryCustom: '',
    });
  });

  it('writes predefined categories without a type and custom categories as OTHER with the label', () => {
    expect(toTricount('std:regalos', 'Regalos')).toEqual({
      category: 'OTHER',
      categoryCustom: 'Regalos',
    });
    expect(toTricount('std:deporte', 'Deporte').category).toBe('OTHER');
    expect(toTricount('std:otros', 'Otros').category).toBe('OTHER');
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

  it('has no duplicate id in TRICOUNT_MAP, so the inverse is a function (Pitfall 8)', () => {
    const ids = Object.values(TRICOUNT_MAP);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('reads (OTHER, "Supermercado") and (GROCERIES, "") as the same category (Pitfall 8)', () => {
    const asText = tricountCategoryId({ standard: 'OTHER', custom: 'Supermercado' }, byLabel);
    const asType = tricountCategoryId({ standard: 'GROCERIES', custom: '' }, byLabel);
    expect(asText).toBe('std:supermercado');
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

  it('reads GROCERIES over the leftover custom text "PRUEBA-1" as Supermercado', () => {
    expect(read('GROCERIES', 'PRUEBA-1')).toBe('std:supermercado');
  });

  it('ignores leftover text even when it matches a predefined or custom label', () => {
    expect(read('GROCERIES', 'Regalos')).toBe('std:supermercado');
    expect(read('TRANSPORT', 'Mascotas')).toBe('std:transporte');
    expect(read('GROCERIES', 'Ocio 🎉')).toBe('std:supermercado');
  });

  it('keeps reading the custom text of OTHER and of an empty type (the custom-text shape)', () => {
    expect(read('OTHER', 'Regalos')).toBe('std:regalos');
    expect(read('OTHER', 'Mascotas')).toBe(MASCOTAS.id);
    expect(read('', 'Regalos')).toBe('std:regalos');
  });

  it('ignores leftover custom text under UNCATEGORIZED, as the Tricount app shows no category there', () => {
    expect(read('UNCATEGORIZED', 'Regalos')).toBeNull();
    expect(read('UNCATEGORIZED', 'Mascotas')).toBeNull();
    expect(read('UNCATEGORIZED', 'PRUEBA-1')).toBeNull();
  });

  it('ignores custom text under the built-in types TRICOUNT_MAP leaves unmapped, and under unknown types', () => {
    expect(read('SHOPPING', 'Regalos')).toBeNull();
    expect(read('INSURANCE', 'Mascotas')).toBeNull();
    expect(read('WEIRD', 'Regalos')).toBeNull();
  });

  // What upstream stores after a write over an entry that already carried `leftover` custom text:
  // the new text when one is sent, otherwise the old one stays.
  const stored = (categoryId: string, label: string, leftover: string) => {
    const { category, categoryCustom } = toTricount(categoryId, label);
    return { standard: category, custom: categoryCustom !== '' ? categoryCustom : leftover };
  };
  const leftovers = ['', 'PRUEBA-1', ...[...PREDEFINED_CATEGORIES, MASCOTAS].map((c) => c.label)];

  it.each([...PREDEFINED_CATEGORIES, MASCOTAS])(
    'writes $label and reads it back as the same category over any leftover custom text',
    ({ id, label }) => {
      for (const leftover of leftovers) {
        expect(
          tricountCategoryId(stored(id, label, leftover), byLabel),
          `leftover ${leftover}`,
        ).toBe(id);
      }
    },
  );
});
