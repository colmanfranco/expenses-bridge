import { describe, expect, it } from 'vitest';
import { nameKey } from '../../src/domain/names.ts';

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
