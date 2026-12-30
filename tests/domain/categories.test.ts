import { describe, expect, it } from 'vitest';
import {
  type Category,
  defaultCustomColor,
  MAX_CUSTOM_CATEGORIES,
  validateCategoryLabel,
} from '../../src/domain/categories.ts';
import { createCategory, EMPTY_TAGS, tagsDataSchema } from '../../src/domain/tags.ts';

function custom(id: number, label: string): Category {
  return {
    id: `cus:${String(id).padStart(8, '0')}-0000-4000-8000-000000000000`,
    label,
    color: 'teal',
  };
}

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

  it('refuses more than 40 code points and accepts exactly 40, counting an emoji as one', () => {
    expect(validateCategoryLabel('a'.repeat(41), [])).toBe('too-long');
    expect(validateCategoryLabel(`${'a'.repeat(39)}🐶`, [])).toBeNull();
    expect(validateCategoryLabel(`${'a'.repeat(40)}🐶`, [])).toBe('too-long');
  });

  it.each(['ocio', ' OCIO ', 'Ócio 🎉'])('refuses %j as the predefined Ocio', (label) => {
    expect(validateCategoryLabel(label, [])).toBe('taken');
  });

  it.each(['sin categoria', 'Sin Categoría'])(
    'refuses %j as the reserved Sin categoría',
    (label) => {
      expect(validateCategoryLabel(label, [])).toBe('taken');
    },
  );

  it('refuses a custom label already in use unless it is the one being edited', () => {
    const existing = [custom(1, 'Mascotas')];
    expect(validateCategoryLabel('mascotas', existing)).toBe('taken');
    expect(validateCategoryLabel('mascotas', existing, existing[0]?.id)).toBeNull();
  });

  it('refuses a new category beyond the cap the stored schema accepts, but not an edit', () => {
    const full = Array.from({ length: MAX_CUSTOM_CATEGORIES }, (_, i) =>
      custom(i, `Categoría ${i}`),
    );
    expect(tagsDataSchema.safeParse({ ...EMPTY_TAGS, customCategories: full }).success).toBe(true);
    expect(validateCategoryLabel('Una más', full)).toBe('limit');
    expect(validateCategoryLabel('Categoría 3 bis', full, full[3]?.id)).toBeNull();
    const withOneLess = full.slice(1);
    expect(validateCategoryLabel('Una más', withOneLess)).toBeNull();
  });

  it('accepts as a stored label whatever it accepts as a new one', () => {
    const label = `${'a'.repeat(39)}🐶`;
    expect(validateCategoryLabel(label, [])).toBeNull();
    const stored = tagsDataSchema.safeParse({
      ...EMPTY_TAGS,
      customCategories: [{ ...custom(1, label) }],
    });
    expect(stored.success).toBe(true);
  });
});

describe('defaultCustomColor', () => {
  it('starts with the first palette color no category uses, teal', () => {
    expect(defaultCustomColor([])).toBe('teal');
  });

  it('gives indigo once a teal custom category exists', () => {
    expect(defaultCustomColor([custom(1, 'Mascotas')])).toBe('indigo');
  });

  it('cycles the palette when every color is in use', () => {
    const all = [custom(1, 'Uno'), { ...custom(2, 'Dos'), color: 'indigo' as const }];
    expect(defaultCustomColor(all)).toBe('amber');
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
