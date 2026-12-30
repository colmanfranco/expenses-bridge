import { describe, expect, it } from 'vitest';
import {
  assignName,
  EMPTY_TAGS,
  setException,
  type TagsData,
  tagsDataSchema,
} from '../../src/domain/tags.ts';
import { mergeStoredTags, tagsFor, useTagsStore } from '../../src/state/tagsStore.ts';
import type { StoragePort } from '../../src/storage/snapshotCache.ts';
import tagsV1 from '../fixtures/tags.v1.json';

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

  it('keeps what the writers produce for a long description and a long entry id', () => {
    const longName = 'a'.repeat(500);
    const longId = 'e'.repeat(300);
    const written = setException(assignName(EMPTY_TAGS, longName, 'std:ocio'), longId, 'none');
    const stored = JSON.parse(JSON.stringify({ byToken: { tLONG00001: written } }));
    const port = memoryPort();
    const result = mergeStoredTags(stored, port, stamp);
    expect(result.tLONG00001?.nameRules[longName]).toBe('std:ocio');
    expect(result.tLONG00001?.exceptions[longId]).toBe('none');
    expect(port.store.size).toBe(0);
  });

  it('has an output type assignable to TagsData', () => {
    const parsed: TagsData = tagsDataSchema.parse(validEntry);
    expect(parsed.excluded).toEqual([]);
  });
});

describe('v1 storage format', () => {
  it('loads the committed v1 fixture with equal data and no backup', () => {
    const port = memoryPort();
    const result = mergeStoredTags(tagsV1.state, port, stamp);
    expect(result).toEqual(tagsV1.state.byToken);
    expect(port.store.size).toBe(0);
  });

  it('carries version 1 and a migrate step in the persist options', () => {
    const options = useTagsStore.persist.getOptions();
    expect(options.version).toBe(1);
    expect(typeof options.migrate).toBe('function');
    const state = tagsV1.state;
    expect(options.migrate?.(state, 1)).toBe(state);
  });

  it('keeps share tokens that differ only in case as separate entries', () => {
    const port = memoryPort();
    const other = { ...validEntry, nameRules: { other: 'std:hogar' } };
    const result = mergeStoredTags(
      { byToken: { tSYNTH12345: validEntry, tsynth12345: other } },
      port,
      stamp,
    );
    expect(Object.keys(result).sort()).toEqual(['tSYNTH12345', 'tsynth12345']);
    expect(result.tsynth12345?.nameRules).toEqual({ other: 'std:hogar' });
    expect(port.store.size).toBe(0);
  });

  it('drops a __proto__ rule key and keeps constructor as an own key', () => {
    const entry = JSON.parse(
      '{"customCategories":[],"nameRules":{"__proto__":"std:ocio","constructor":"std:hogar"},"exceptions":{},"excluded":[]}',
    );
    expect(Object.hasOwn(entry.nameRules, '__proto__')).toBe(true);
    const port = memoryPort();
    const result = mergeStoredTags({ byToken: { tPROTO0001: entry } }, port, stamp);
    const rules = result.tPROTO0001?.nameRules ?? {};
    expect(Object.hasOwn(rules, '__proto__')).toBe(false);
    expect(Object.hasOwn(rules, 'constructor')).toBe(true);
    expect(rules.constructor).toBe('std:hogar');
    expect(port.store.size).toBe(0);
  });

  it('is idempotent: merging a merge result again is deep-equal and writes no backup', () => {
    const port = memoryPort();
    const once = mergeStoredTags(tagsV1.state, port, stamp);
    const twice = mergeStoredTags({ byToken: once }, port, stamp);
    expect(twice).toEqual(once);
    expect(port.store.size).toBe(0);
  });

  it('loads an entry without excluded with []', () => {
    const { excluded: _excluded, ...withoutExcluded } = validEntry;
    const result = mergeStoredTags(
      { byToken: { tOLD000001: withoutExcluded } },
      memoryPort(),
      stamp,
    );
    expect(result.tOLD000001?.excluded).toEqual([]);
  });
});

describe('store actions without storage', () => {
  it('updates state and returns EMPTY_TAGS by identity for an unknown token', () => {
    useTagsStore.setState({ byToken: {} });
    useTagsStore.getState().assignName('tACTION0001', 'lorem', 'std:ocio');
    useTagsStore.getState().setException('tACTION0001', 'e-1', 'none');
    const { byToken } = useTagsStore.getState();
    expect(byToken.tACTION0001?.nameRules).toEqual({ lorem: 'std:ocio' });
    expect(byToken.tACTION0001?.exceptions).toEqual({ 'e-1': 'none' });
    expect(tagsFor(byToken, 'tOTHER0001')).toBe(EMPTY_TAGS);
    useTagsStore.setState({ byToken: {} });
  });
});
