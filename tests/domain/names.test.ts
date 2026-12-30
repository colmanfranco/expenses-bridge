import { describe, expect, it } from 'vitest';
import { labelKey, nameKey } from '../../src/domain/names.ts';

describe('nameKey (D-09)', () => {
  it('ignores case', () => {
    expect(nameKey('BonArea')).toBe(nameKey('Bonarea'));
  });

  it('ignores accents', () => {
    expect(nameKey('Cafè')).toBe(nameKey('Cafe'));
  });

  it('collapses whitespace runs and trims', () => {
    expect(nameKey('  Merca   Fruita ')).toBe('merca fruita');
  });

  it("never gives '__proto__', a key the stored schema drops on load (WR-03)", () => {
    expect(nameKey('__proto__')).not.toBe('__proto__');
    expect(nameKey(' __PROTO__ ')).toBe(nameKey('__proto__'));
    expect(nameKey(nameKey('__proto__'))).toBe(nameKey('__proto__'));
  });

  it('keeps digits, so a numbered name is a different name', () => {
    expect(nameKey('Nafta2')).not.toBe(nameKey('Nafta'));
  });

  it('keeps emoji', () => {
    expect(nameKey('Birras 🍺')).toBe('birras 🍺');
  });

  it('lower-cases without depending on the device locale', () => {
    expect(nameKey('ISIK')).toBe('isik');
  });
});

describe('labelKey (D-04)', () => {
  it.each([
    ['Coffee ☕️', 'coffee'],
    ['  Ocio 🎉 ', 'ocio'],
    ['Viajes y alojamiento', 'viajes y alojamiento'],
    ['Cafè', 'cafe'],
    ['🎉', ''],
  ])('%j gives %j', (label, expected) => {
    expect(labelKey(label)).toBe(expected);
  });

  it('keeps emoji out of the label key but inside the name key', () => {
    expect(nameKey('Ocio 🎉')).not.toBe(nameKey('Ocio'));
    expect(labelKey('Ocio 🎉')).toBe(labelKey('Ocio'));
  });
});
