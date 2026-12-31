import { describe, expect, it } from 'vitest';
import { PREDEFINED_CATEGORIES } from '../../src/domain/categories.ts';
import { nameKey } from '../../src/domain/names.ts';
import { SUGGESTION_RULES, suggestCategory } from '../../src/domain/suggest.ts';

const suggest = (name: string) => suggestCategory(nameKey(name));

describe('suggestCategory: one hit per category from the seed list', () => {
  it.each([
    ['Hotel', 'std:viajes-alojamiento'],
    ['Uber', 'std:transporte'],
    ['Farmacia', 'std:salud'],
    ['Padel', 'std:deporte'],
    ['Cine', 'std:ocio'],
    ['Regalo', 'std:regalos'],
    ['Alquiler', 'std:hogar'],
    ['Pizza', 'std:restaurantes'],
    ['Lidl', 'std:supermercado'],
    ['Amazon', 'SHOPPING'],
  ])('%s -> %s', (name, categoryId) => {
    expect(suggest(name)).toBe(categoryId);
  });
});

// D-22: Regalos and Deporte are not categories any more, so their keywords suggest nothing.
describe('suggestCategory: removed categories (D-22)', () => {
  it.each(['Regalo', 'Cumpleaños', 'Padel', 'Gym', 'Decathlon'])('%s -> null', (name) => {
    expect(suggest(name)).toBeNull();
  });
});

describe('suggestCategory: token matching (D-10)', () => {
  it('matches whole tokens: bar hits, barcelona does not', () => {
    expect(suggest('bar')).toBe('std:restaurantes');
    expect(suggest('Bar Lorem')).toBe('std:restaurantes');
    expect(suggest('Barcelona')).toBeNull();
  });

  it('matches token prefixes for keywords ending in *', () => {
    for (const name of ['birras', 'birris', 'birres']) {
      expect(suggest(name)).toBe('std:restaurantes');
    }
  });

  it('matches through the tokens of a joined name', () => {
    expect(suggest('bonpreu+ametller')).toBe('std:supermercado');
  });

  it('is case and accent insensitive through nameKey', () => {
    for (const name of ['MERCADONA', 'Mercadoná', 'mercadona']) {
      expect(suggest(name)).toBe('std:supermercado');
    }
  });

  it('is not blocked by emoji or punctuation between words', () => {
    expect(suggest('mercadona 🛒 compra')).toBe('std:supermercado');
    expect(suggest('Lorem (Mercadona)')).toBe('std:supermercado');
  });

  it('leaves generic words that misfire out of the table', () => {
    expect(suggest('dia')).toBeNull();
    expect(suggest('pa')).toBeNull();
    expect(suggest('normal')).toBeNull();
  });
});

describe('suggestCategory: names without a usable token never throw', () => {
  it.each(['(sin concepto)', '🍺🍺', '+++', '', '   '])('%j -> null', (name) => {
    expect(suggest(name)).toBeNull();
  });
});

describe('suggestCategory: priority', () => {
  it('resolves a name matching two categories to the earlier one in table order', () => {
    // 'hotel' (Viajes y alojamiento) comes before 'bar' (Restaurantes) in SUGGESTION_RULES.
    const order = SUGGESTION_RULES.map((rule) => rule.categoryId);
    expect(order.indexOf('std:viajes-alojamiento')).toBeLessThan(order.indexOf('std:restaurantes'));
    expect(suggest('hotel bar')).toBe('std:viajes-alojamiento');
    expect(suggest('bar hotel')).toBe('std:viajes-alojamiento');
  });
});

describe('SUGGESTION_RULES shape (D-14)', () => {
  const predefined = new Set(PREDEFINED_CATEGORIES.map((category) => category.id));
  const allKeywords = SUGGESTION_RULES.flatMap((rule) => rule.keywords);

  it('targets only predefined categories', () => {
    for (const rule of SUGGESTION_RULES) expect(predefined.has(rule.categoryId)).toBe(true);
  });

  it('holds only lower-case ASCII letters, digits and single spaces, with an optional trailing star', () => {
    expect(allKeywords.length).toBeGreaterThan(0);
    for (const keyword of allKeywords) expect(keyword).toMatch(/^[a-z0-9]+( [a-z0-9]+)*\*?$/);
  });

  it('does not repeat a keyword', () => {
    expect(new Set(allKeywords).size).toBe(allKeywords.length);
  });
});
