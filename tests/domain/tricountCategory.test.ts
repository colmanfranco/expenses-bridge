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
