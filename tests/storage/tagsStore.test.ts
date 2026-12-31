import { describe, expect, it } from 'vitest';
import { EMPTY_TAGS, type TagsData, tagsDataSchema } from '../../src/domain/tags.ts';
import { mergeStoredTags, tagsFor, useTagsStore } from '../../src/state/tagsStore.ts';
import type { StoragePort } from '../../src/storage/snapshotCache.ts';
import tagsV1 from '../fixtures/tags.v1.json';

// The byToken half of a load; the quarantine half has its own tests below.
const loaded = (persisted: unknown, port: StoragePort) => mergeStoredTags(persisted, port).byToken;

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

// The stored backups as [key, value] pairs for one label ('eb:tags-backup:<label>:<hash>').
const backupsOf = (port: { store: Map<string, string> }, label: string) =>
  [...port.store].filter(([key]) => key.startsWith(`eb:tags-backup:${label}:`));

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
    const result = loaded({ byToken: { tGOOD0001: validEntry, tBAD00001: bad } }, port);
    expect(Object.keys(result)).toEqual(['tGOOD0001']);
    expect(result.tGOOD0001).toEqual(validEntry);
    expect(backupsOf(port, 'tBAD00001').map(([, value]) => value)).toEqual([JSON.stringify(bad)]);
    expect(port.store.size).toBe(1);
  });

  it('backs up the whole blob when byToken is not a plain object', () => {
    const port = memoryPort();
    const blob = { byToken: [validEntry] };
    expect(loaded(blob, port)).toEqual({});
    expect(backupsOf(port, 'all').map(([, value]) => value)).toEqual([JSON.stringify(blob)]);
  });

  it('returns {} with no write for undefined, null and a string', () => {
    for (const persisted of [undefined, null, 'nope']) {
      const port = memoryPort();
      expect(loaded(persisted, port)).toEqual({});
      expect(port.store.size).toBe(0);
    }
  });

  it('backs up and drops a key that is not a valid share token', () => {
    const port = memoryPort();
    const result = loaded({ byToken: { 'not a token': validEntry } }, port);
    expect(result).toEqual({});
    expect(backupsOf(port, 'not a token').map(([, value]) => value)).toEqual([
      JSON.stringify(validEntry),
    ]);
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
    const result = loaded({ byToken: { tEMOJI0001: entry } }, port);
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

  it('keeps a long description and a long entry id of legacy tags', () => {
    const longName = 'a'.repeat(500);
    const longId = 'e'.repeat(300);
    const written: TagsData = {
      ...EMPTY_TAGS,
      nameRules: Object.fromEntries([[longName, 'std:ocio']]),
      exceptions: Object.fromEntries([[longId, 'none']]),
    };
    const stored = JSON.parse(JSON.stringify({ byToken: { tLONG00001: written } }));
    const port = memoryPort();
    const result = loaded(stored, port);
    expect(result.tLONG00001?.nameRules[longName]).toBe('std:ocio');
    expect(result.tLONG00001?.exceptions[longId]).toBe('none');
    expect(port.store.size).toBe(0);
  });

  it('keeps the backup key of a broken entry: eb:tags-backup:<token>:<8 hex digits of FNV-1a>', () => {
    const port = memoryPort();
    mergeStoredTags({ byToken: { tBAD00001: { nameRules: 1 } } }, port);
    // 'ab5903a0' is FNV-1a over '{"nameRules":1}', computed outside the app, so existing backups
    // written before the shared hash keep their keys.
    expect([...port.store.keys()]).toEqual(['eb:tags-backup:tBAD00001:ab5903a0']);
  });

  it('stores one backup when the same broken entry is loaded twice', () => {
    const port = memoryPort();
    const persisted = { byToken: { tBAD00001: { ...validEntry, nameRules: { lorem: 42 } } } };
    const first = mergeStoredTags(persisted, port);
    const second = mergeStoredTags(persisted, port);
    expect(port.store.size).toBe(1);
    expect(first).toEqual({ byToken: {}, quarantine: {} });
    expect(second).toEqual(first);
  });

  it('stores two backups for two different broken values of one token', () => {
    const port = memoryPort();
    mergeStoredTags({ byToken: { tBAD00001: { nameRules: 1 } } }, port);
    mergeStoredTags({ byToken: { tBAD00001: { nameRules: 2 } } }, port);
    expect(backupsOf(port, 'tBAD00001')).toHaveLength(2);
  });

  it('quarantines a broken entry when setItem throws, and keeps the other tokens', () => {
    const port = memoryPort();
    port.setItem = () => {
      throw new DOMException('full', 'QuotaExceededError');
    };
    const bad = { ...validEntry, nameRules: { lorem: 42 } };
    const result = mergeStoredTags({ byToken: { tGOOD0001: validEntry, tBAD00001: bad } }, port);
    expect(Object.keys(result.byToken)).toEqual(['tGOOD0001']);
    expect(Object.values(result.quarantine)).toEqual([{ label: 'tBAD00001', raw: bad }]);
    expect(port.store.size).toBe(0);
  });

  it('quarantines a broken entry when the port silently keeps nothing', () => {
    const port = memoryPort();
    port.setItem = () => {};
    const bad = { nameRules: 1 };
    const result = mergeStoredTags({ byToken: { tBAD00001: bad } }, port);
    expect(Object.values(result.quarantine)).toEqual([{ label: 'tBAD00001', raw: bad }]);
  });

  it('quarantines the whole blob when it cannot be backed up', () => {
    const port = memoryPort();
    port.setItem = () => {};
    const result = mergeStoredTags({ byToken: [validEntry] }, port);
    expect(result.byToken).toEqual({});
    expect(Object.values(result.quarantine)).toEqual([
      { label: 'all', raw: { byToken: [validEntry] } },
    ]);
  });

  it('retries a quarantined entry on the next load and releases it once the backup reads back', () => {
    const port = memoryPort();
    const bad = { nameRules: 1 };
    const failing = { ...port, setItem: () => {} };
    const held = mergeStoredTags({ byToken: { tBAD00001: bad } }, failing);
    expect(Object.keys(held.quarantine)).toHaveLength(1);

    const next = mergeStoredTags({ byToken: {}, quarantine: held.quarantine }, port);
    expect(next.quarantine).toEqual({});
    expect(backupsOf(port, 'tBAD00001').map(([, value]) => value)).toEqual([JSON.stringify(bad)]);
  });

  it('keeps a quarantined entry quarantined while the backup still fails', () => {
    const port = memoryPort();
    port.setItem = () => {};
    const bad = { nameRules: 1 };
    const first = mergeStoredTags({ byToken: { tBAD00001: bad } }, port);
    const again = mergeStoredTags({ byToken: {}, quarantine: first.quarantine }, port);
    expect(again.quarantine).toEqual(first.quarantine);
  });

  it('quarantines a malformed quarantine value instead of dropping it', () => {
    const port = memoryPort();
    port.setItem = () => {};
    const result = mergeStoredTags({ byToken: {}, quarantine: 'nope' }, port);
    expect(Object.values(result.quarantine)).toEqual([{ label: 'quarantine', raw: 'nope' }]);
  });

  it('has an output type assignable to TagsData', () => {
    const parsed: TagsData = tagsDataSchema.parse(validEntry);
    expect(parsed.excluded).toEqual([]);
  });
});

describe('v1 storage format', () => {
  it('loads the committed v1 fixture with equal data and no backup', () => {
    const port = memoryPort();
    const result = loaded(tagsV1.state, port);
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
    const result = loaded({ byToken: { tSYNTH12345: validEntry, tsynth12345: other } }, port);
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
    const result = loaded({ byToken: { tPROTO0001: entry } }, port);
    const rules = result.tPROTO0001?.nameRules ?? {};
    expect(Object.hasOwn(rules, '__proto__')).toBe(false);
    expect(Object.hasOwn(rules, 'constructor')).toBe(true);
    expect(rules.constructor).toBe('std:hogar');
    expect(port.store.size).toBe(0);
  });

  it('is idempotent: merging a merge result again is deep-equal and writes no backup', () => {
    const port = memoryPort();
    const once = loaded(tagsV1.state, port);
    const twice = loaded({ byToken: once }, port);
    expect(twice).toEqual(once);
    expect(port.store.size).toBe(0);
  });

  it('loads an entry without excluded with []', () => {
    const { excluded: _excluded, ...withoutExcluded } = validEntry;
    const result = loaded({ byToken: { tOLD000001: withoutExcluded } }, memoryPort());
    expect(result.tOLD000001?.excluded).toEqual([]);
  });
});

describe('persisted quarantine', () => {
  it('writes a quarantine only when it holds something', () => {
    const { partialize } = useTagsStore.persist.getOptions();
    const base = useTagsStore.getState();
    expect(partialize?.({ ...base, byToken: {}, quarantine: {} })).toEqual({ byToken: {} });
    const quarantine = { 'tBAD00001:00000000': { label: 'tBAD00001', raw: { a: 1 } } };
    expect(partialize?.({ ...base, byToken: {}, quarantine })).toEqual({ byToken: {}, quarantine });
  });
});

describe('store actions without storage', () => {
  const PLANTAS = {
    id: 'cus:00000000-0000-4000-8000-000000000001',
    label: 'Plantas',
    color: 'teal',
  } as const;

  it('updates state and returns EMPTY_TAGS by identity for an unknown token', () => {
    useTagsStore.setState({ byToken: {} });
    useTagsStore.getState().createCategory('tACTION0001', PLANTAS);
    const { byToken } = useTagsStore.getState();
    expect(byToken.tACTION0001?.customCategories).toEqual([PLANTAS]);
    expect(tagsFor(byToken, 'tOTHER0001')).toBe(EMPTY_TAGS);

    useTagsStore.getState().deleteCategory('tACTION0001', PLANTAS.id, 'none');
    expect(useTagsStore.getState().byToken.tACTION0001?.customCategories).toEqual([]);
    useTagsStore.setState({ byToken: {} });
  });
});

describe('clearLegacyTags (D-06, STOR-01)', () => {
  // Parsed through the stored schema, so its categories carry the palette type.
  const fixture = tagsDataSchema.parse(tagsV1.state.byToken.tSYNTH12345);

  it('empties the rules and exceptions of that token and keeps its categories and exclusions', () => {
    useTagsStore.setState({
      byToken: {
        tSYNTH12345: { ...structuredClone(fixture), excluded: ['e-9'] },
        tOTHER0001: validEntry,
      },
    });
    useTagsStore.getState().clearLegacyTags('tSYNTH12345');
    const { byToken } = useTagsStore.getState();
    expect(byToken.tSYNTH12345).toEqual({
      customCategories: fixture.customCategories,
      nameRules: {},
      exceptions: {},
      excluded: ['e-9'],
    });
    // Another tricount's tags are untouched.
    expect(byToken.tOTHER0001).toEqual(validEntry);
    useTagsStore.setState({ byToken: {} });
  });

  it('writes a value that loads back unchanged through the stored schema', () => {
    useTagsStore.setState({ byToken: { tSYNTH12345: structuredClone(fixture) } });
    useTagsStore.getState().clearLegacyTags('tSYNTH12345');
    const cleared = tagsFor(useTagsStore.getState().byToken, 'tSYNTH12345');
    expect(tagsDataSchema.parse(cleared)).toEqual(cleared);
    useTagsStore.setState({ byToken: {} });
  });

  it('leaves the other tokens as they are when the token has nothing stored', () => {
    useTagsStore.setState({ byToken: { tOTHER0001: validEntry } });
    useTagsStore.getState().clearLegacyTags('tNONE00001');
    const { byToken } = useTagsStore.getState();
    expect(byToken.tOTHER0001).toEqual(validEntry);
    expect(tagsFor(byToken, 'tNONE00001')).toEqual(EMPTY_TAGS);
    useTagsStore.setState({ byToken: {} });
  });
});
