import { describe, expect, it } from 'vitest';
import { assignName, confirmSuggestions, EMPTY_TAGS, setException } from '../../src/domain/tags.ts';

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

  it("makes a '__proto__' key an own property without touching the prototype", () => {
    const next = assignName(EMPTY_TAGS, '__proto__', 'std:ocio');
    expect(Object.hasOwn(next.nameRules, '__proto__')).toBe(true);
    expect(Object.getPrototypeOf(next.nameRules)).toBe(Object.prototype);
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

  it("keeps 'constructor' and '__proto__' as own keys without touching the prototype", () => {
    const next = confirmSuggestions(EMPTY_TAGS, [
      { nameKey: 'constructor', categoryId: 'std:ocio' },
      { nameKey: '__proto__', categoryId: 'std:salud' },
    ]);
    expect(Object.hasOwn(next.nameRules, 'constructor')).toBe(true);
    expect(next.nameRules.constructor).toBe('std:ocio');
    expect(Object.hasOwn(next.nameRules, '__proto__')).toBe(true);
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
