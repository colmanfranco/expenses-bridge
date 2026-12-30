import { describe, expect, it } from 'vitest';
import { assignName, EMPTY_TAGS } from '../../src/domain/tags.ts';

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
