import { describe, expect, it } from 'vitest';
import { defaultCustomColor, validateCategoryLabel } from '../../src/domain/categories.ts';
import { createCategory, EMPTY_TAGS } from '../../src/domain/tags.ts';

describe('validateCategoryLabel', () => {
  it.each([
    ['empty', ''],
    ['blank', '   '],
    ['only an emoji', '🐶'],
    ['only punctuation', '+++'],
  ])('refuses a label that is %s as empty', (_case, label) => {
    expect(validateCategoryLabel(label, [])).toBe('empty');
  });

  it('accepts an ordinary label', () => {
    expect(validateCategoryLabel('Mascotas', [])).toBeNull();
  });
});

describe('defaultCustomColor', () => {
  it('starts with the first palette color no category uses, teal', () => {
    expect(defaultCustomColor([])).toBe('teal');
  });
});

describe('createCategory', () => {
  it('appends the category and leaves its input unchanged', () => {
    const before = structuredClone(EMPTY_TAGS);
    const category = {
      id: 'cus:00000000-0000-4000-8000-000000000001',
      label: 'Mascotas',
      color: 'teal',
    } as const;
    const next = createCategory(EMPTY_TAGS, category);
    expect(next.customCategories).toEqual([category]);
    expect(next).not.toBe(EMPTY_TAGS);
    expect(EMPTY_TAGS).toEqual(before);
  });
});
