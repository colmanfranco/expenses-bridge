import { describe, expect, it } from 'vitest';
import { PALETTE_IDS } from '../../src/domain/categories.ts';
import {
  deleteCategory,
  EMPTY_TAGS,
  type TagsData,
  tagsDataSchema,
  updateCategory,
} from '../../src/domain/tags.ts';

describe('deleteCategory (CAT-08)', () => {
  const CUS = 'cus:00000000-0000-0000-0000-000000000001';
  const used = (): TagsData => ({
    ...EMPTY_TAGS,
    customCategories: [{ id: CUS, label: 'Mascotas', color: 'teal' }],
    nameRules: { alquiler: CUS, otro: 'ENTERTAINMENT' },
    exceptions: { 'e-12': CUS, 'e-13': 'HEALTHCARE' },
  });

  it('moves every rule and exception to the target and removes the category', () => {
    const next = deleteCategory(used(), CUS, 'RENT_AND_UTILITIES');
    expect(next.customCategories).toEqual([]);
    expect(next.nameRules).toEqual({ alquiler: 'RENT_AND_UTILITIES', otro: 'ENTERTAINMENT' });
    expect(next.exceptions).toEqual({ 'e-12': 'RENT_AND_UTILITIES', 'e-13': 'HEALTHCARE' });
  });

  it("stores an explicit 'none' when the target is Sin categoría", () => {
    const next = deleteCategory(used(), CUS, 'none');
    expect(next.nameRules.alquiler).toBe('none');
    expect(next.exceptions['e-12']).toBe('none');
  });

  it('keeps an exception that now equals its name rule', () => {
    const tags = { ...used(), nameRules: { alquiler: 'RENT_AND_UTILITIES' } };
    const next = deleteCategory(tags, CUS, 'RENT_AND_UTILITIES');
    expect(next.exceptions['e-12']).toBe('RENT_AND_UTILITIES');
  });

  it('is idempotent: a second delete leaves the tags deep-equal', () => {
    const once = deleteCategory(used(), CUS, 'RENT_AND_UTILITIES');
    expect(deleteCategory(once, CUS, 'RENT_AND_UTILITIES')).toEqual(once);
  });

  it('ignores a predefined id, none and an unknown id', () => {
    const tags = used();
    expect(deleteCategory(tags, 'ENTERTAINMENT', 'RENT_AND_UTILITIES')).toEqual(used());
    expect(deleteCategory(tags, 'none', 'RENT_AND_UTILITIES')).toEqual(used());
  });

  it('leaves its input deep-equal to a copy taken before', () => {
    const tags = used();
    const before = structuredClone(tags);
    const next = deleteCategory(tags, CUS, 'RENT_AND_UTILITIES');
    expect(next).not.toBe(tags);
    expect(tags).toEqual(before);
  });

  it("keeps a 'constructor' rule key an own key", () => {
    const tags = { ...used(), nameRules: { constructor: CUS } };
    const next = deleteCategory(tags, CUS, 'RENT_AND_UTILITIES');
    expect(Object.hasOwn(next.nameRules, 'constructor')).toBe(true);
    expect(next.nameRules.constructor).toBe('RENT_AND_UTILITIES');
  });
});

describe('updateCategory (CAT-07)', () => {
  const A = 'cus:00000000-0000-0000-0000-000000000001';
  const B = 'cus:00000000-0000-0000-0000-000000000002';
  const tagsWithTwo = (): TagsData => ({
    ...EMPTY_TAGS,
    customCategories: [
      { id: A, label: 'Mascotas', color: 'teal' },
      { id: B, label: 'Plantas', color: 'lime' },
    ],
    nameRules: { alquiler: A },
    exceptions: { 'e-12': A },
  });

  it('changes label and color of one category, keeping its id, position and the rules', () => {
    const next = updateCategory(tagsWithTwo(), A, { label: 'Animales', color: 'pink' });
    expect(next.customCategories).toEqual([
      { id: A, label: 'Animales', color: 'pink' },
      { id: B, label: 'Plantas', color: 'lime' },
    ]);
    expect(next.nameRules).toEqual({ alquiler: A });
    expect(next.exceptions).toEqual({ 'e-12': A });
  });

  it('returns deep-equal tags for a predefined id, none and an unknown id', () => {
    const tags = tagsWithTwo();
    const patch = { label: 'X', color: 'red' } as const;
    expect(updateCategory(tags, 'RENT_AND_UTILITIES', patch)).toEqual(tagsWithTwo());
    expect(updateCategory(tags, 'none', patch)).toEqual(tagsWithTwo());
    expect(updateCategory(tags, 'cus:00000000-0000-0000-0000-0000000000ff', patch)).toEqual(
      tagsWithTwo(),
    );
  });

  it('leaves its input deep-equal to a copy taken before', () => {
    const tags = tagsWithTwo();
    const before = structuredClone(tags);
    updateCategory(tags, A, { label: 'Animales', color: 'pink' });
    expect(tags).toEqual(before);
  });
});

// The stored color of a custom category is any palette id: the ids of the first palette stay valid
// next to the ones added for custom categories only, so no stored tags need a migration.
describe('stored custom category colors', () => {
  const CUS = 'cus:00000000-0000-0000-0000-000000000001';
  const FIRST_PALETTE = [
    'red',
    'orange',
    'amber',
    'lime',
    'green',
    'teal',
    'cyan',
    'blue',
    'indigo',
    'purple',
    'pink',
    'stone',
  ];
  const withColor = (color: string) => ({
    ...EMPTY_TAGS,
    customCategories: [{ id: CUS, label: 'Mascotas', color }],
  });

  it('accepts every color stored before and every palette id', () => {
    for (const color of [...FIRST_PALETTE, ...PALETTE_IDS]) {
      expect(tagsDataSchema.safeParse(withColor(color)).success).toBe(true);
    }
    expect(PALETTE_IDS.length).toBeGreaterThan(FIRST_PALETTE.length);
  });

  it('refuses a color that is no palette id', () => {
    expect(tagsDataSchema.safeParse(withColor('chartreuse')).success).toBe(false);
  });
});
