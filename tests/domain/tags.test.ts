import { describe, expect, it } from 'vitest';
import {
  assignName,
  confirmSuggestions,
  deleteCategory,
  EMPTY_TAGS,
  setException,
  type TagsData,
  updateCategory,
} from '../../src/domain/tags.ts';

describe('assignName', () => {
  it('returns a new object and leaves its input unchanged', () => {
    const before = structuredClone(EMPTY_TAGS);
    const next = assignName(EMPTY_TAGS, 'lorem', 'std:ocio');
    expect(next).not.toBe(EMPTY_TAGS);
    expect(next.nameRules).toEqual({ lorem: 'std:ocio' });
    expect(EMPTY_TAGS).toEqual(before);
  });

  it('keeps one entry holding the last category when the same name is assigned twice', () => {
    const once = assignName(EMPTY_TAGS, 'lorem', 'std:ocio');
    const twice = assignName(once, 'lorem', 'std:salud');
    expect(twice.nameRules).toEqual({ lorem: 'std:salud' });
    expect(once.nameRules).toEqual({ lorem: 'std:ocio' });
  });

  it("makes a 'constructor' key an own property", () => {
    const next = assignName(EMPTY_TAGS, 'constructor', 'std:ocio');
    expect(Object.hasOwn(next.nameRules, 'constructor')).toBe(true);
    expect(next.nameRules.constructor).toBe('std:ocio');
  });

  it("refuses a '__proto__' key, which the stored schema would drop on load (WR-03)", () => {
    const odd = assignName(EMPTY_TAGS, '__proto__', 'std:ocio');
    expect(odd).toBe(EMPTY_TAGS);
    expect(Object.getPrototypeOf(odd.nameRules)).toBe(Object.prototype);
  });
});

describe('EMPTY_TAGS', () => {
  it('is frozen with its nested maps and array', () => {
    expect(Object.isFrozen(EMPTY_TAGS)).toBe(true);
    expect(Object.isFrozen(EMPTY_TAGS.nameRules)).toBe(true);
    expect(Object.isFrozen(EMPTY_TAGS.exceptions)).toBe(true);
    expect(Object.isFrozen(EMPTY_TAGS.customCategories)).toBe(true);
    expect(Object.isFrozen(EMPTY_TAGS.excluded)).toBe(true);
  });
});

describe('setException (D-06)', () => {
  it('writes the exception as a new object and leaves its input unchanged', () => {
    const before = structuredClone(EMPTY_TAGS);
    const next = setException(EMPTY_TAGS, 'x-1', 'std:salud');
    expect(next).not.toBe(EMPTY_TAGS);
    expect(next.exceptions).toEqual({ 'x-1': 'std:salud' });
    expect(EMPTY_TAGS).toEqual(before);
  });

  it('stores the exception even when it equals the category the name rule gives', () => {
    const ruled = assignName(EMPTY_TAGS, 'lorem', 'std:ocio');
    const pinned = setException(ruled, 'x-1', 'std:ocio');
    expect(pinned.exceptions).toEqual({ 'x-1': 'std:ocio' });
  });

  it("makes a 'constructor' entry id an own exception key", () => {
    const next = setException(EMPTY_TAGS, 'constructor', 'std:ocio');
    expect(Object.hasOwn(next.exceptions, 'constructor')).toBe(true);
    expect(next.exceptions.constructor).toBe('std:ocio');
  });
});

describe('assignName with fromRowId (D-06)', () => {
  const pinnedTags = () =>
    setException(setException(EMPTY_TAGS, 'x-1', 'std:salud'), 'x-2', 'std:hogar');

  it("writes the rule and removes only that row's own exception", () => {
    const pinned = pinnedTags();
    const before = structuredClone(pinned);
    const next = assignName(pinned, 'lorem', 'std:ocio', 'x-2');
    expect(next.nameRules).toEqual({ lorem: 'std:ocio' });
    expect(next.exceptions).toEqual({ 'x-1': 'std:salud' });
    expect(pinned).toEqual(before);
  });

  it('removes a row id that is a prototype key without touching the prototype', () => {
    const odd = setException(EMPTY_TAGS, 'constructor', 'std:ocio');
    const next = assignName(odd, 'lorem', 'std:salud', 'constructor');
    expect(Object.hasOwn(next.exceptions, 'constructor')).toBe(false);
    expect(Object.getPrototypeOf(next.exceptions)).toBe(Object.prototype);
  });

  it('leaves exceptions alone when no row id is given', () => {
    const pinned = pinnedTags();
    expect(assignName(pinned, 'lorem', 'std:ocio').exceptions).toEqual(pinned.exceptions);
  });
});

describe('confirmSuggestions (D-12, CAT-06)', () => {
  const base = () => setException(assignName(EMPTY_TAGS, 'ruled', 'std:salud'), 'x-1', 'std:hogar');

  it('writes every choice and keeps the other rules and exceptions', () => {
    const next = confirmSuggestions(base(), [
      { nameKey: 'mercadona', categoryId: 'std:supermercado' },
      { nameKey: 'taxi', categoryId: 'std:transporte' },
    ]);
    expect(next.nameRules).toEqual({
      ruled: 'std:salud',
      mercadona: 'std:supermercado',
      taxi: 'std:transporte',
    });
    expect(next.exceptions).toEqual({ 'x-1': 'std:hogar' });
    expect(next.customCategories).toEqual([]);
    expect(next.excluded).toEqual([]);
  });

  it('returns a new object and leaves its input deep-equal to a copy taken before', () => {
    const input = base();
    const before = structuredClone(input);
    const next = confirmSuggestions(input, [{ nameKey: 'taxi', categoryId: 'std:transporte' }]);
    expect(next).not.toBe(input);
    expect(next.nameRules).not.toBe(input.nameRules);
    expect(input).toEqual(before);
  });

  it("keeps 'constructor' as an own key and refuses '__proto__' (WR-03)", () => {
    const next = confirmSuggestions(EMPTY_TAGS, [
      { nameKey: 'constructor', categoryId: 'std:ocio' },
      { nameKey: '__proto__', categoryId: 'std:salud' },
    ]);
    expect(Object.hasOwn(next.nameRules, 'constructor')).toBe(true);
    expect(next.nameRules.constructor).toBe('std:ocio');
    expect(Object.hasOwn(next.nameRules, '__proto__')).toBe(false);
    expect(Object.getPrototypeOf(next.nameRules)).toBe(Object.prototype);
  });

  it('gives deep-equal tags when the same choices are confirmed twice', () => {
    const choices = [{ nameKey: 'taxi', categoryId: 'std:transporte' }];
    const once = confirmSuggestions(base(), choices);
    expect(confirmSuggestions(once, choices)).toEqual(once);
  });

  it('writes an explicit none as a rule', () => {
    expect(
      confirmSuggestions(EMPTY_TAGS, [{ nameKey: 'taxi', categoryId: 'none' }]).nameRules,
    ).toEqual({ taxi: 'none' });
  });
});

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

describe('setException', () => {
  it("refuses a '__proto__' row id, which the stored schema would drop on load (WR-03)", () => {
    expect(setException(EMPTY_TAGS, '__proto__', 'std:ocio')).toBe(EMPTY_TAGS);
  });
});
