import { describe, expect, it } from 'vitest';
import type { TagsData } from '../../src/domain/tags.ts';
import { tagsDataSchema } from '../../src/domain/tags.ts';
import { mergeStoredTags } from '../../src/state/tagsStore.ts';
import type { StoragePort } from '../../src/storage/snapshotCache.ts';

const STAMP = 1_700_000_000_000;
const stamp = () => STAMP;

function memoryPort(): StoragePort & { store: Map<string, string> } {
  const store = new Map<string, string>();
  return {
    store,
    getItem: (key) => store.get(key) ?? null,
    setItem: (key, value) => {
      store.set(key, value);
    },
    removeItem: (key) => {
      store.delete(key);
    },
  };
}

const validEntry = {
  customCategories: [],
  nameRules: { lorem: 'std:ocio' },
  exceptions: { 'e-1': 'none' },
  excluded: [],
};

describe('mergeStoredTags', () => {
  it('keeps a valid entry and backs up and drops an invalid one', () => {
    const port = memoryPort();
    const bad = { ...validEntry, nameRules: { lorem: 42 } };
    const result = mergeStoredTags(
      { byToken: { tGOOD0001: validEntry, tBAD00001: bad } },
      port,
      stamp,
    );
    expect(Object.keys(result)).toEqual(['tGOOD0001']);
    expect(result.tGOOD0001).toEqual(validEntry);
    expect(port.store.get(`eb:tags-backup:tBAD00001:${STAMP}`)).toBe(JSON.stringify(bad));
    expect(port.store.size).toBe(1);
  });

  it('backs up the whole blob when byToken is not a plain object', () => {
    const port = memoryPort();
    const blob = { byToken: [validEntry] };
    expect(mergeStoredTags(blob, port, stamp)).toEqual({});
    expect(port.store.get(`eb:tags-backup:all:${STAMP}`)).toBe(JSON.stringify(blob));
  });

  it('returns {} with no write for undefined, null and a string', () => {
    for (const persisted of [undefined, null, 'nope']) {
      const port = memoryPort();
      expect(mergeStoredTags(persisted, port, stamp)).toEqual({});
      expect(port.store.size).toBe(0);
    }
  });

  it('backs up and drops a key that is not a valid share token', () => {
    const port = memoryPort();
    const result = mergeStoredTags({ byToken: { 'not a token': validEntry } }, port, stamp);
    expect(result).toEqual({});
    expect(port.store.get(`eb:tags-backup:not a token:${STAMP}`)).toBe(JSON.stringify(validEntry));
  });

  it('keeps a custom label of 40 code points that includes an emoji', () => {
    const label = `${'a'.repeat(38)}🐶🐱`;
    expect([...label]).toHaveLength(40);
    expect(label.length).toBeGreaterThan(40);
    const entry = {
      ...validEntry,
      customCategories: [{ id: 'cus:00000000-0000-4000-8000-000000000001', label, color: 'teal' }],
    };
    const port = memoryPort();
    const result = mergeStoredTags({ byToken: { tEMOJI0001: entry } }, port, stamp);
    expect(result.tEMOJI0001?.customCategories[0]?.label).toBe(label);
    expect(port.store.size).toBe(0);
  });

  it('rejects a custom label of 41 code points', () => {
    const entry = {
      ...validEntry,
      customCategories: [
        {
          id: 'cus:00000000-0000-4000-8000-000000000001',
          label: 'a'.repeat(41),
          color: 'teal',
        },
      ],
    };
    expect(tagsDataSchema.safeParse(entry).success).toBe(false);
  });

  it('has an output type assignable to TagsData', () => {
    const parsed: TagsData = tagsDataSchema.parse(validEntry);
    expect(parsed.excluded).toEqual([]);
  });
});
