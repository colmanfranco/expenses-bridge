import { describe, expect, it } from 'vitest';
import { PREDEFINED_CATEGORIES } from '../../src/domain/categories.ts';
import { nameKey } from '../../src/domain/names.ts';
import { SUGGESTION_RULES, suggestCategory } from '../../src/domain/suggest.ts';

const suggest = (name: string) => suggestCategory(nameKey(name));

describe('suggestCategory: one hit per category from the seed list', () => {
  it.each([
    ['Hotel', 'TRAVEL'],
    ['Uber', 'TRANSPORT'],
    ['Farmacia', 'HEALTHCARE'],
    ['Cine', 'ENTERTAINMENT'],
    ['Alquiler', 'RENT_AND_UTILITIES'],
    ['Pizza', 'FOOD_AND_DRINK'],
    ['Lidl', 'GROCERIES'],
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

// D-22: RENT_AND_UTILITIES keeps only the rent and bills keywords; the home-goods and cleaning ones are
// gone, and the former Otros keywords moved to SHOPPING (D-22 answer 2). No keyword was added.
describe('suggestCategory: RENT_AND_UTILITIES and SHOPPING (D-22)', () => {
  it.each([
    'Ikea',
    'Leroy Merlin',
    'Limpieza',
    'Muebles',
    'Neteja',
    'Estanterias',
    'Torradora',
    'Tostadora',
    'Deco',
    'Ventilador',
    'Ceramica',
  ])('%s -> null', (name) => {
    expect(suggest(name)).toBeNull();
  });

  it('suggests SHOPPING for Zara Home through its zara token', () => {
    expect(suggest('Zara Home')).toBe('SHOPPING');
  });

  it.each(['Alquiler', 'Luz', 'Agua', 'Internet', 'Fibra', 'Comunidad'])(
    '%s -> RENT_AND_UTILITIES',
    (name) => {
      expect(suggest(name)).toBe('RENT_AND_UTILITIES');
    },
  );

  const keywordsOf = (categoryId: string) =>
    SUGGESTION_RULES.find((rule) => rule.categoryId === categoryId)?.keywords;

  it('holds exactly the rent and bills keywords on RENT_AND_UTILITIES', () => {
    expect(keywordsOf('RENT_AND_UTILITIES')).toEqual([
      'alquiler',
      'luz',
      'agua',
      'internet',
      'fibra',
      'comunidad',
    ]);
  });

  it('holds exactly the former Otros keywords on SHOPPING', () => {
    expect(keywordsOf('SHOPPING')).toEqual([
      'temu',
      'amazon',
      'aliexpress',
      'zara',
      'shein',
      'ropa*',
      'ropit*',
      'mediamarkt',
    ]);
  });

  it('orders the rules and targets neither INSURANCE nor OTHER', () => {
    const order = SUGGESTION_RULES.map((rule) => rule.categoryId);
    expect(order).toEqual([
      'TRAVEL',
      'TRANSPORT',
      'HEALTHCARE',
      'ENTERTAINMENT',
      'RENT_AND_UTILITIES',
      'FOOD_AND_DRINK',
      'GROCERIES',
      'SHOPPING',
    ]);
  });
});

describe('suggestCategory: token matching (D-10)', () => {
  it('matches whole tokens: bar hits, barcelona does not', () => {
    expect(suggest('bar')).toBe('FOOD_AND_DRINK');
    expect(suggest('Bar Lorem')).toBe('FOOD_AND_DRINK');
    expect(suggest('Barcelona')).toBeNull();
  });

  it('matches token prefixes for keywords ending in *', () => {
    for (const name of ['birras', 'birris', 'birres']) {
      expect(suggest(name)).toBe('FOOD_AND_DRINK');
    }
  });

  it('matches through the tokens of a joined name', () => {
    expect(suggest('bonpreu+ametller')).toBe('GROCERIES');
  });

  it('is case and accent insensitive through nameKey', () => {
    for (const name of ['MERCADONA', 'Mercadoná', 'mercadona']) {
      expect(suggest(name)).toBe('GROCERIES');
    }
  });

  it('is not blocked by emoji or punctuation between words', () => {
    expect(suggest('mercadona 🛒 compra')).toBe('GROCERIES');
    expect(suggest('Lorem (Mercadona)')).toBe('GROCERIES');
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
    // 'hotel' (TRAVEL) comes before 'bar' (FOOD_AND_DRINK) in SUGGESTION_RULES.
    const order = SUGGESTION_RULES.map((rule) => rule.categoryId);
    expect(order.indexOf('TRAVEL')).toBeLessThan(order.indexOf('FOOD_AND_DRINK'));
    expect(suggest('hotel bar')).toBe('TRAVEL');
    expect(suggest('bar hotel')).toBe('TRAVEL');
  });
});

describe('SUGGESTION_RULES shape (D-14)', () => {
  const predefined = new Set<string>(PREDEFINED_CATEGORIES.map((category) => category.id));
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
