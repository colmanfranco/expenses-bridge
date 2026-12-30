import { describe, expect, it } from 'vitest';
import { projectRegistry } from '../../server/project.ts';
import syntheticRegistry from '../fixtures/synthetic-registry.json';
import syntheticSnapshot from '../fixtures/synthetic-snapshot.json';

const FETCHED_AT = '2026-12-01T10:00:00.000Z';

type Wrapped = { RegistryEntry: Record<string, unknown> };

function entryFixture(overrides: Record<string, unknown>): Wrapped {
  return {
    RegistryEntry: {
      uuid: 'x-1',
      date: '2026-12-01 00:00:00.000000',
      description: 'x',
      amount: { value: '-1.00', currency: 'EUR' },
      type_transaction: 'NORMAL',
      status: 'ACTIVE',
      membership_uuid_owner: 'mem-a',
      ...overrides,
    },
  };
}

describe('projectRegistry', () => {
  const projected = projectRegistry(syntheticRegistry, FETCHED_AT);

  it('deep-equals the committed synthetic snapshot', () => {
    expect(projected).toEqual(syntheticSnapshot);
  });

  it('drops the one entry without a uuid and counts it', () => {
    expect(projected.diagnostics).toEqual({ dropped: 1, totalUpstreamEntries: 13 });
    expect(projected.entries).toHaveLength(12);
  });

  it('keeps amount values as the upstream decimal strings, unchanged', () => {
    const value = (id: string) => projected.entries.find((e) => e.id === id)?.amount.value;
    expect(value('e-01')).toBe('-395.00');
    expect(value('e-02')).toBe('-507');
    expect(value('e-03')).toBe('15.5');
  });

  it('resolves the payer for a flat owner and for a nested membership_owned owner', () => {
    const payer = (id: string) => projected.entries.find((e) => e.id === id)?.payerUuid;
    expect(payer('e-01')).toBe('mem-a');
    expect(payer('e-02')).toBe('mem-b');
  });

  it("copies Tricount's category and custom text into the entries (D-01)", () => {
    const category = (id: string) => {
      const found = projected.entries.find((e) => e.id === id);
      return [found?.category, found?.categoryCustom];
    };
    expect(category('e-01')).toEqual(['GROCERIES', '']);
    expect(category('e-11')).toEqual(['OTHER', 'Mascotas 🐶']);
  });

  it('projects absent, non-string or null category values to empty strings', () => {
    const absent = projected.entries.find((e) => e.id === 'e-02');
    expect([absent?.category, absent?.categoryCustom]).toEqual(['', '']);
    const registry = { all_registry_entry: [entryFixture({ category: 5, category_custom: null })] };
    const [odd] = projectRegistry(registry, FETCHED_AT).entries;
    expect([odd?.category, odd?.categoryCustom]).toEqual(['', '']);
  });

  it('uses the member uuid as name when display_name is missing', () => {
    const registry = {
      memberships: [{ RegistryMembership: { uuid: 'mem-z', status: 'ACTIVE', alias: {} } }],
      all_registry_entry: [],
    };
    expect(projectRegistry(registry, FETCHED_AT).members).toEqual([
      { uuid: 'mem-z', name: 'mem-z', status: 'ACTIVE' },
    ]);
  });

  it('carries no alias pointer, email or attachment into the output', () => {
    const serialized = JSON.stringify(projected);
    expect(serialized).not.toContain('pointer');
    expect(serialized).not.toContain('@example.invalid');
    expect(serialized).not.toContain('attachment');
  });

  it('projects an empty all_registry_entry to no entries and zero dropped', () => {
    const projectedEmpty = projectRegistry(
      { ...syntheticRegistry, all_registry_entry: [] },
      FETCHED_AT,
    );
    expect(projectedEmpty.entries).toEqual([]);
    expect(projectedEmpty.diagnostics).toEqual({ dropped: 0, totalUpstreamEntries: 0 });
  });

  it.each([
    ['uuid', { uuid: undefined }],
    ['date', { date: undefined }],
    ['amount.value', { amount: { currency: 'EUR' } }],
  ])('drops an entry missing %s and counts it', (_label, overrides) => {
    const registry = { all_registry_entry: [entryFixture(overrides)] };
    const result = projectRegistry(registry, FETCHED_AT);
    expect(result.entries).toEqual([]);
    expect(result.diagnostics).toEqual({ dropped: 1, totalUpstreamEntries: 1 });
  });

  it('counts a wrapper under another key, or a malformed item, as dropped instead of losing it', () => {
    const registry = {
      all_registry_entry: [
        entryFixture({}),
        { RegistryEntryV2: { uuid: 'y-1' } },
        { RegistryEntry: 'not an object' },
        'not a wrapper',
        null,
      ],
    };
    const result = projectRegistry(registry, FETCHED_AT);
    expect(result.entries).toHaveLength(1);
    expect(result.diagnostics).toEqual({ dropped: 4, totalUpstreamEntries: 5 });
  });

  it('survives a payload that is not an object', () => {
    for (const bad of [null, undefined, 'x', 42, []]) {
      const result = projectRegistry(bad, FETCHED_AT);
      expect(result.entries).toEqual([]);
      expect(result.members).toEqual([]);
    }
  });
});
