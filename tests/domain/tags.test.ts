import { describe, expect, it } from 'vitest';
import {
  deleteCategory,
  EMPTY_TAGS,
  type TagsData,
  updateCategory,
} from '../../src/domain/tags.ts';

describe('deleteCategory (CAT-08)', () => {
  const CUS = 'cus:00000000-0000-0000-0000-000000000001';
  const used = (): TagsData => ({
    ...EMPTY_TAGS,
    customCategories: [{ id: CUS, label: 'Mascotas', color: 'teal' }],
    nameRules: { alquiler: CUS, otro: 'std:ocio' },
    exceptions: { 'e-12': CUS, 'e-13': 'std:salud' },
  });

  it('moves every rule and exception to the target and removes the category', () => {
    const next = deleteCategory(used(), CUS, 'std:hogar');
    expect(next.customCategories).toEqual([]);
    expect(next.nameRules).toEqual({ alquiler: 'std:hogar', otro: 'std:ocio' });
    expect(next.exceptions).toEqual({ 'e-12': 'std:hogar', 'e-13': 'std:salud' });
  });

  it("stores an explicit 'none' when the target is Sin categoría", () => {
    const next = deleteCategory(used(), CUS, 'none');
    expect(next.nameRules.alquiler).toBe('none');
    expect(next.exceptions['e-12']).toBe('none');
  });

  it('keeps an exception that now equals its name rule', () => {
    const tags = { ...used(), nameRules: { alquiler: 'std:hogar' } };
    const next = deleteCategory(tags, CUS, 'std:hogar');
    expect(next.exceptions['e-12']).toBe('std:hogar');
  });

  it('is idempotent: a second delete leaves the tags deep-equal', () => {
    const once = deleteCategory(used(), CUS, 'std:hogar');
    expect(deleteCategory(once, CUS, 'std:hogar')).toEqual(once);
  });

  it('ignores a std: id, none and an unknown id', () => {
    const tags = used();
    expect(deleteCategory(tags, 'std:ocio', 'std:hogar')).toEqual(used());
    expect(deleteCategory(tags, 'none', 'std:hogar')).toEqual(used());
  });

  it('leaves its input deep-equal to a copy taken before', () => {
    const tags = used();
    const before = structuredClone(tags);
    const next = deleteCategory(tags, CUS, 'std:hogar');
    expect(next).not.toBe(tags);
    expect(tags).toEqual(before);
  });

  it("keeps a 'constructor' rule key an own key", () => {
    const tags = { ...used(), nameRules: { constructor: CUS } };
    const next = deleteCategory(tags, CUS, 'std:hogar');
    expect(Object.hasOwn(next.nameRules, 'constructor')).toBe(true);
    expect(next.nameRules.constructor).toBe('std:hogar');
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

  it('returns deep-equal tags for a std: id, none and an unknown id', () => {
    const tags = tagsWithTwo();
    const patch = { label: 'X', color: 'red' } as const;
    expect(updateCategory(tags, 'std:hogar', patch)).toEqual(tagsWithTwo());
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
