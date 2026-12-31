import { describe, expect, it } from 'vitest';
import { type Snapshot, snapshotSchema } from '../../shared/snapshot.ts';
import { categorizeRows } from '../../src/domain/categorize.ts';
import { nameKey } from '../../src/domain/names.ts';
import { normalize } from '../../src/domain/normalize.ts';
import { planPush } from '../../src/domain/pushPlan.ts';
import { EMPTY_TAGS, type TagsData } from '../../src/domain/tags.ts';
import { categorizeWithDerived } from '../../src/domain/tricountCategory.ts';
import syntheticSnapshot from '../fixtures/synthetic-snapshot.json';

const snapshot = snapshotSchema.parse(syntheticSnapshot);

type Entry = Snapshot['entries'][number];

function entry(overrides: Partial<Entry> = {}): Entry {
  return {
    id: 'x-1',
    date: '2026-12-01 10:00:00.000000',
    description: 'Concepto',
    typeTransaction: 'NORMAL',
    status: 'ACTIVE',
    amount: { value: '-10.00', currency: 'EUR' },
    payerUuid: 'mem-a',
    category: '',
    categoryCustom: '',
    ...overrides,
  };
}

// The legacy tags are written as literals: the reducers that used to build them are being removed.
const MASCOTAS = 'cus:00000000-0000-4000-8000-000000000001';
const withTags = (tags: Partial<TagsData>): TagsData => ({ ...EMPTY_TAGS, ...tags });

// The rows the list holds: resolved with the same legacy tags the plan reads.
function plan(entries: Entry[], legacy: TagsData) {
  const rows = categorizeRows(
    normalize({
      ...snapshot,
      entries,
      diagnostics: { dropped: 0, totalUpstreamEntries: entries.length },
    }).rows,
    legacy,
  );
  return planPush(rows, legacy);
}

describe('planPush precedence (D-06)', () => {
  it('lets an exception beat its name rule and applies the rule to every other expense of the name', () => {
    const legacy = withTags({
      nameRules: { [nameKey('Lorem')]: 'ENTERTAINMENT' },
      exceptions: { b: 'RENT_AND_UTILITIES' },
    });
    expect(
      plan(
        [
          entry({ id: 'a', description: 'Lorem' }),
          entry({ id: 'b', description: 'lorém ' }),
          entry({ id: 'c', description: 'Ipsum' }),
        ],
        legacy,
      ),
    ).toEqual([
      { entryId: 'a', categoryId: 'ENTERTAINMENT' },
      { entryId: 'b', categoryId: 'RENT_AND_UTILITIES' },
    ]);
  });

  it('plans an exception on a name with no rule and a rule to a custom category', () => {
    const legacy = withTags({
      customCategories: [{ id: MASCOTAS, label: 'Mascotas', color: 'teal' }],
      nameRules: { [nameKey('Dolor')]: MASCOTAS },
      exceptions: { c: 'HEALTHCARE' },
    });
    expect(
      plan(
        [entry({ id: 'a', description: 'Dolor' }), entry({ id: 'c', description: 'Ipsum' })],
        legacy,
      ),
    ).toEqual([
      { entryId: 'a', categoryId: MASCOTAS },
      { entryId: 'c', categoryId: 'HEALTHCARE' },
    ]);
  });
});

describe('planPush skips (D-06)', () => {
  const rule = withTags({ nameRules: { [nameKey('Lorem')]: 'ENTERTAINMENT' } });

  it('leaves out rows that already have a Tricount category', () => {
    expect(
      plan(
        [
          entry({ id: 'a', description: 'Lorem', category: 'GROCERIES' }),
          entry({ id: 'b', description: 'Lorem' }),
        ],
        rule,
      ),
    ).toEqual([{ entryId: 'b', categoryId: 'ENTERTAINMENT' }]);
  });

  it('plans a row whose only trace in Tricount is leftover custom text under Sin categoría (SPIKE App display)', () => {
    // The Tricount app shows no category there, so the row is uncategorized and the rule applies.
    expect(
      plan(
        [
          entry({
            id: 'a',
            description: 'Lorem',
            category: 'UNCATEGORIZED',
            categoryCustom: 'ENTERTAINMENT',
          }),
          entry({
            id: 'b',
            description: 'Lorem',
            category: 'OTHER',
            categoryCustom: 'ENTERTAINMENT',
          }),
        ],
        rule,
      ),
    ).toEqual([{ entryId: 'a', categoryId: 'ENTERTAINMENT' }]);
  });

  it('leaves out a row whose text the partner typed in Tricount, a category of its own (D-06, D-11)', () => {
    const entries = [
      entry({ id: 'a', description: 'Lorem', category: 'OTHER', categoryCustom: 'Plantas' }),
      entry({ id: 'b', description: 'Lorem' }),
    ];
    const rows = categorizeWithDerived(
      normalize({
        ...snapshot,
        entries,
        diagnostics: { dropped: 0, totalUpstreamEntries: entries.length },
      }).rows,
      [],
    );
    expect(planPush(rows, rule)).toEqual([{ entryId: 'b', categoryId: 'ENTERTAINMENT' }]);
  });

  it('leaves out income and settle-up rows', () => {
    expect(
      plan(
        [
          entry({ id: 'a', description: 'Lorem', typeTransaction: 'INCOME' }),
          entry({ id: 'b', description: 'Lorem', typeTransaction: 'BALANCE' }),
        ],
        rule,
      ),
    ).toEqual([]);
  });

  it('leaves out a dangling rule id, and a dangling exception id falls back to the rule', () => {
    const legacy = withTags({
      nameRules: { [nameKey('Lorem')]: 'ENTERTAINMENT', [nameKey('Ipsum')]: 'cus:gone' },
      exceptions: { a: 'cus:gone' },
    });
    expect(
      plan(
        [entry({ id: 'a', description: 'Lorem' }), entry({ id: 'b', description: 'Ipsum' })],
        legacy,
      ),
    ).toEqual([{ entryId: 'a', categoryId: 'ENTERTAINMENT' }]);
  });

  it('leaves out an explicit Sin categoría, from a rule and from an exception over a rule', () => {
    const legacy = withTags({
      nameRules: { [nameKey('Lorem')]: 'ENTERTAINMENT', [nameKey('Ipsum')]: 'none' },
      exceptions: { a: 'none' },
    });
    expect(
      plan(
        [
          entry({ id: 'a', description: 'Lorem' }),
          entry({ id: 'b', description: 'Lorem' }),
          entry({ id: 'c', description: 'Ipsum' }),
        ],
        legacy,
      ),
    ).toEqual([{ entryId: 'b', categoryId: 'ENTERTAINMENT' }]);
  });

  it('plans nothing for a name that only has a keyword suggestion', () => {
    expect(plan([entry({ id: 'a', description: 'Restaurante' })], withTags({}))).toEqual([]);
  });

  it('reads the tags through own keys: a name or an id such as constructor is not a rule', () => {
    expect(
      plan(
        [
          entry({ id: 'constructor', description: 'Lorem' }),
          entry({ id: 'b', description: 'constructor' }),
          entry({ id: 'c', description: 'toString' }),
        ],
        withTags({ nameRules: { [nameKey('Ipsum')]: 'ENTERTAINMENT' } }),
      ),
    ).toEqual([]);
  });
});

describe('planPush is resumable and pure (D-06)', () => {
  it('returns only the rest once some planned rows have a Tricount category', () => {
    const legacy = withTags({ nameRules: { [nameKey('Lorem')]: 'ENTERTAINMENT' } });
    const entries = [
      entry({ id: 'a', description: 'Lorem' }),
      entry({ id: 'b', description: 'Lorem' }),
      entry({ id: 'c', description: 'Lorem' }),
    ];
    expect(plan(entries, legacy).map((item) => item.entryId)).toEqual(['a', 'b', 'c']);
    const written = entries.map((e) => (e.id === 'a' ? { ...e, category: 'ENTERTAINMENT' } : e));
    expect(plan(written, legacy).map((item) => item.entryId)).toEqual(['b', 'c']);
  });

  it('never changes its inputs', () => {
    const legacy = withTags({
      nameRules: { [nameKey('Lorem')]: 'ENTERTAINMENT' },
      exceptions: { b: 'RENT_AND_UTILITIES' },
    });
    const rows = categorizeRows(
      normalize({
        ...snapshot,
        entries: [
          entry({ id: 'a', description: 'Lorem' }),
          entry({ id: 'b', description: 'Lorem' }),
        ],
        diagnostics: { dropped: 0, totalUpstreamEntries: 2 },
      }).rows,
      legacy,
    );
    const rowsBefore = structuredClone(rows);
    const legacyBefore = structuredClone(legacy);
    planPush(rows, legacy);
    expect(rows).toEqual(rowsBefore);
    expect(legacy).toEqual(legacyBefore);
  });
});

// D-22 answer 1: OTHER with empty text would show the old text again over an entry that keeps text.
describe('planPush never writes OTHER over custom text (D-22 answer 1, SYNC-04)', () => {
  const rows = (): Entry[] => [
    entry({ id: 'x-1', description: 'Lorem', category: 'UNCATEGORIZED', categoryCustom: 'Viejo' }),
    entry({ id: 'x-2', description: 'Lorem', category: 'UNCATEGORIZED' }),
  ];

  it('skips the row that keeps text when the rule is OTHER', () => {
    const legacy = withTags({ nameRules: { [nameKey('Lorem')]: 'OTHER' } });
    expect(plan(rows(), legacy)).toEqual([{ entryId: 'x-2', categoryId: 'OTHER' }]);
  });

  it('still plans both rows for any other code', () => {
    const legacy = withTags({ nameRules: { [nameKey('Lorem')]: 'GROCERIES' } });
    expect(plan(rows(), legacy)).toEqual([
      { entryId: 'x-1', categoryId: 'GROCERIES' },
      { entryId: 'x-2', categoryId: 'GROCERIES' },
    ]);
  });
});
