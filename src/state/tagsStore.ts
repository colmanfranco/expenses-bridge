import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { nowMs } from '../../shared/clock.ts';
import { isValidToken } from '../../shared/token.ts';
import {
  assignName,
  EMPTY_TAGS,
  setException,
  type TagsData,
  tagsDataSchema,
} from '../domain/tags.ts';
import { browserStorage } from '../storage/browserStorage.ts';
import type { StoragePort } from '../storage/snapshotCache.ts';

type TagsState = {
  byToken: Record<string, TagsData>;
  assignName: (token: string, nameKey: string, categoryId: string, fromRowId?: string) => void;
  setException: (token: string, rowId: string, categoryId: string) => void;
};

// The token is the share token, which is untrusted text once it is a map key: it is read through
// Object.hasOwn so a token such as 'constructor' never resolves through an inherited property.
export function tagsFor(byToken: Record<string, TagsData>, token: string): TagsData {
  return Object.hasOwn(byToken, token) ? (byToken[token] as TagsData) : EMPTY_TAGS;
}

// The store hydrates synchronously while src/main.tsx is still importing modules, before its
// native-Temporal check (Phase 1 D-23), so loading this module must never require Temporal. The
// stamp only names a backup key, so 0 is acceptable without Temporal.
const backupStamp = (): number => (typeof globalThis.Temporal === 'undefined' ? 0 : nowMs());

// Validates every stored tricount entry. A broken entry is copied verbatim to
// 'eb:tags-backup:<key>:<epochMs>' and dropped, a blob whose byToken is not a plain object is
// copied whole to 'eb:tags-backup:all:<epochMs>', and nothing throws: the user's tags are never
// silently reset (STOR-01). Entries of other tokens still load.
export function mergeStoredTags(
  persisted: unknown,
  port: StoragePort,
  stampMs: () => number,
): Record<string, TagsData> {
  if (typeof persisted !== 'object' || persisted === null) return {};
  const stored = (persisted as { byToken?: unknown }).byToken;
  if (typeof stored !== 'object' || stored === null || Array.isArray(stored)) {
    port.setItem(`eb:tags-backup:all:${stampMs()}`, JSON.stringify(persisted));
    return {};
  }
  let byToken: Record<string, TagsData> = {};
  for (const [key, raw] of Object.entries(stored)) {
    const parsed = isValidToken(key) ? tagsDataSchema.safeParse(raw) : null;
    if (parsed?.success) {
      byToken = { ...byToken, [key]: parsed.data };
    } else {
      port.setItem(`eb:tags-backup:${key}:${stampMs()}`, JSON.stringify(raw));
    }
  }
  return byToken;
}

// What the user authored, per tricount (STOR-01). Nothing here writes on load, refresh or
// rehydrate: only the actions below, called from a user action, change `byToken`, and only the
// persist middleware writes storage. Hydration is synchronous (browserStorage is localStorage), so
// the first render already has the stored tags.
export const useTagsStore = create<TagsState>()(
  persist(
    (set) => ({
      byToken: {},
      assignName: (token, nameKey, categoryId, fromRowId) =>
        set((s) => ({
          byToken: {
            ...s.byToken,
            [token]: assignName(tagsFor(s.byToken, token), nameKey, categoryId, fromRowId),
          },
        })),
      setException: (token, rowId, categoryId) =>
        set((s) => ({
          byToken: {
            ...s.byToken,
            [token]: setException(tagsFor(s.byToken, token), rowId, categoryId),
          },
        })),
    }),
    {
      name: 'eb:tags',
      version: 1,
      storage: createJSONStorage(() => browserStorage),
      partialize: (state) => ({ byToken: state.byToken }),
      // Version 1 is the identity step: zustand calls migrate only when the stored version differs
      // from 1. A future version adds its step here together with a new committed fixture
      // (tests/fixtures/tags.v1.json pins the v1 shape).
      migrate: (persistedState) => persistedState as { byToken: Record<string, TagsData> },
      // zustand calls merge on the first visit too, with persistedState undefined.
      merge: (persistedState, currentState) => ({
        ...currentState,
        byToken: mergeStoredTags(persistedState, browserStorage, backupStamp),
      }),
    },
  ),
);

// The stored object or the frozen EMPTY_TAGS, never a fresh object, so the selector is stable
// (RESEARCH Pitfall 9).
export function useTags(token: string): TagsData {
  return useTagsStore((s) => tagsFor(s.byToken, token));
}
