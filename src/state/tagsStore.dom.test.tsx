import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { EMPTY_TAGS } from '../domain/tags.ts';
import { paletteFor } from '../domain/tricountCategory.ts';
import { useTagsStore } from './tagsStore.ts';

const bad = { customCategories: [], nameRules: { lorem: 42 }, exceptions: {}, excluded: [] };

beforeEach(() => {
  useTagsStore.setState({ byToken: {}, quarantine: {} });
  localStorage.clear();
});

afterEach(() => {
  vi.restoreAllMocks();
});

// The quota case: the backup key cannot be written, while the tags key still can (the persisted
// blob is smaller once the broken entry is gone).
describe('tags storage with a full quota for backups', () => {
  it('keeps the broken entry across the next persist, then backs it up when storage works', async () => {
    localStorage.setItem(
      'eb:tags',
      JSON.stringify({ state: { byToken: { tBAD00001: bad } }, version: 1 }),
    );
    const realSetItem = Storage.prototype.setItem;
    const spy = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(function (
      this: Storage,
      key: string,
      value: string,
    ) {
      if (key.startsWith('eb:tags-backup:')) throw new DOMException('full', 'QuotaExceededError');
      realSetItem.call(this, key, value);
    });

    await useTagsStore.persist.rehydrate();
    expect(useTagsStore.getState().byToken).toEqual({});

    useTagsStore.getState().createCategory('tOTHER0001', {
      id: 'cus:00000000-0000-4000-8000-000000000001',
      label: 'Plantas',
      color: paletteFor('plantas'),
    });
    const stored = JSON.parse(localStorage.getItem('eb:tags') as string);
    expect(Object.values(stored.state.quarantine)).toEqual([{ label: 'tBAD00001', raw: bad }]);

    spy.mockRestore();
    await useTagsStore.persist.rehydrate();
    expect(useTagsStore.getState().quarantine).toEqual({});
    const backups = Object.keys(localStorage).filter((key) => key.startsWith('eb:tags-backup:'));
    expect(backups).toHaveLength(1);
    expect(JSON.parse(localStorage.getItem(backups[0] as string) as string)).toEqual(bad);
  });
});

describe('what the store writes loads back (WR-03)', () => {
  it.each(['constructor', 'toString'])(
    'keeps a legacy rule and exception keyed %s after a rehydrate',
    async (key) => {
      useTagsStore.setState((s) => ({
        byToken: {
          ...s.byToken,
          tPROTO0001: {
            ...EMPTY_TAGS,
            nameRules: Object.fromEntries([[key, 'std:ocio']]),
            exceptions: Object.fromEntries([[key, 'std:hogar']]),
          },
        },
      }));
      const written = useTagsStore.getState().byToken.tPROTO0001;

      await useTagsStore.persist.rehydrate();

      expect(useTagsStore.getState().byToken.tPROTO0001).toEqual(written);
      expect(useTagsStore.getState().quarantine).toEqual({});
    },
  );
});
