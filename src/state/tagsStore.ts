import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { isValidToken } from '../../shared/token.ts';
import {
  type Category,
  type PaletteId,
  UNCATEGORIZED_ID,
  validateCategoryLabel,
} from '../domain/categories.ts';
import { fnv1a } from '../domain/hash.ts';
import {
  createCategory,
  deleteCategory,
  EMPTY_TAGS,
  type TagsData,
  tagsDataSchema,
  updateCategory,
} from '../domain/tags.ts';
import { browserStorage } from '../storage/browserStorage.ts';
import type { StoragePort } from '../storage/snapshotCache.ts';

// Raw values whose backup copy could not be confirmed, keyed '<label>:<hash>'. They are written back
// with the blob so the next persist never replaces the only copy of a broken entry (STOR-01).
type Quarantine = Record<string, { label: string; raw: unknown }>;

type TagsState = {
  byToken: Record<string, TagsData>;
  quarantine: Quarantine;
  createCategory: (token: string, category: Category) => void;
  deleteCategory: (token: string, id: string, targetId: string) => void;
  updateCategory: (token: string, id: string, patch: { label: string; color: PaletteId }) => void;
  clearLegacyTags: (token: string) => void;
};

// The token is the share token, which is untrusted text once it is a map key: it is read through
// Object.hasOwn so a token such as 'constructor' never resolves through an inherited property.
export function tagsFor(byToken: Record<string, TagsData>, token: string): TagsData {
  return Object.hasOwn(byToken, token) ? (byToken[token] as TagsData) : EMPTY_TAGS;
}

const BACKUP_PREFIX = 'eb:tags-backup:';

// A short key derived from the content (FNV-1a), so the same broken value is stored once however
// many loads see it. Not a security hash.
function contentHash(text: string): string {
  return fnv1a(text).toString(16).padStart(8, '0');
}

// True only when a read-back returns the text: a quota error, a blocked storage and a port that
// silently keeps nothing (browserStorage swallows setItem errors) all count as "not backed up".
function backUp(port: StoragePort, key: string, text: string): boolean {
  try {
    if (port.getItem(key) !== text) port.setItem(key, text);
    return port.getItem(key) === text;
  } catch {
    return false;
  }
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

export type StoredTags = { byToken: Record<string, TagsData>; quarantine: Quarantine };

// Validates every stored tricount entry. A broken entry is copied verbatim to
// 'eb:tags-backup:<key>:<content hash>' and dropped only once the copy reads back; a blob whose
// byToken is not a plain object is copied whole under 'all'. A value whose backup cannot be
// confirmed is returned in `quarantine`, which the store persists, and is retried on every load.
// Nothing throws, so the user's tags are never silently reset (STOR-01). Entries of other tokens
// still load. The key has no timestamp: it is what makes a repeated load idempotent, and the
// store hydrates before main.tsx checks Temporal (Phase 1 D-23), so the clock is not used here.
export function mergeStoredTags(persisted: unknown, port: StoragePort): StoredTags {
  const none: StoredTags = { byToken: {}, quarantine: {} };
  if (!isRecord(persisted)) return none;
  const { quarantine: held, ...blob } = persisted;
  let quarantine: Quarantine = {};
  const settle = (label: string, raw: unknown): void => {
    const text = JSON.stringify(raw);
    const hash = contentHash(text);
    if (!backUp(port, `${BACKUP_PREFIX}${label}:${hash}`, text)) {
      quarantine = { ...quarantine, [`${label}:${hash}`]: { label, raw } };
    }
  };

  if (held !== undefined) {
    for (const item of isRecord(held) ? Object.values(held) : [held]) {
      if (isRecord(item) && typeof item.label === 'string' && 'raw' in item) {
        settle(item.label, item.raw);
      } else {
        settle('quarantine', item);
      }
    }
  }

  const stored = blob.byToken;
  if (!isRecord(stored)) {
    settle('all', blob);
    return { byToken: {}, quarantine };
  }
  let byToken: Record<string, TagsData> = {};
  for (const [key, raw] of Object.entries(stored)) {
    const parsed = isValidToken(key) ? tagsDataSchema.safeParse(raw) : null;
    if (parsed?.success) {
      byToken = { ...byToken, [key]: parsed.data };
    } else {
      settle(key, raw);
    }
  }
  return { byToken, quarantine };
}

// The only place the version-1 category ids exist (D-22). The stored rules and exceptions of a device
// that predates D-22 are rewritten once, to the codes that are now the ids. Regalos and Deporte are no
// categories any more, so they become Sin categoría and the one-time push writes nothing for them.
const V1_CATEGORY_IDS: Readonly<Record<string, string>> = Object.freeze({
  'std:supermercado': 'GROCERIES',
  'std:restaurantes': 'FOOD_AND_DRINK',
  'std:transporte': 'TRANSPORT',
  'std:viajes-alojamiento': 'TRAVEL',
  'std:ocio': 'ENTERTAINMENT',
  'std:salud': 'HEALTHCARE',
  'std:hogar': 'RENT_AND_UTILITIES',
  'std:otros': 'OTHER',
  'std:regalos': UNCATEGORIZED_ID,
  'std:deporte': UNCATEGORIZED_ID,
});

const migrateIds = (map: Record<string, string>): Record<string, string> =>
  Object.fromEntries(
    Object.entries(map).map(([key, id]) => [
      key,
      Object.hasOwn(V1_CATEGORY_IDS, id) ? (V1_CATEGORY_IDS[id] as string) : id,
    ]),
  );

// Version 1 to 2 (D-22): rewrites the category ids in `nameRules` and `exceptions`, but only of an
// entry that `tagsDataSchema` accepts under a valid share token. Everything else (a refused entry, a
// bad key, the quarantine, a blob that is not an object) is returned by reference, so the merge that
// follows backs up and quarantines the original bytes. Never throws (STOR-01).
export function migrateStoredTags(persisted: unknown, version: number): unknown {
  if (version >= 2 || !isRecord(persisted) || !isRecord(persisted.byToken)) return persisted;
  const byToken: Record<string, unknown> = {};
  for (const [key, raw] of Object.entries(persisted.byToken)) {
    const parsed = isValidToken(key) ? tagsDataSchema.safeParse(raw) : null;
    byToken[key] = parsed?.success
      ? {
          ...parsed.data,
          nameRules: migrateIds(parsed.data.nameRules),
          exceptions: migrateIds(parsed.data.exceptions),
        }
      : raw;
  }
  return { ...persisted, byToken };
}

// What the user authored, per tricount (STOR-01). Nothing here writes on load, refresh or
// rehydrate: only the actions below, called from a user action, change `byToken`, and only the
// persist middleware writes storage. Hydration is synchronous (browserStorage is localStorage), so
// the first render already has the stored tags.
export const useTagsStore = create<TagsState>()(
  persist(
    (set) => ({
      byToken: {},
      quarantine: {},
      // One `set`. The form already refuses a bad label; the store keeps the same bounds as the stored
      // schema even for a caller that skips it, so what is written is always what loads back.
      createCategory: (token, category) =>
        set((s) => {
          const current = tagsFor(s.byToken, token);
          if (validateCategoryLabel(category.label, current.customCategories) !== null) return s;
          return {
            byToken: {
              ...s.byToken,
              [token]: createCategory(current, { ...category, label: category.label.trim() }),
            },
          };
        }),
      // One `set`: the moved rules, the moved exceptions and the removed category are persisted
      // together, so a reload never sees a half-applied delete (CAT-08).
      deleteCategory: (token, id, targetId) =>
        set((s) => ({
          byToken: {
            ...s.byToken,
            [token]: deleteCategory(tagsFor(s.byToken, token), id, targetId),
          },
        })),
      // One `set`. The label is validated against the other custom categories (exceptId skips the
      // count cap and the category's own label), like the form, so what is written loads back.
      updateCategory: (token, id, patch) =>
        set((s) => {
          const current = tagsFor(s.byToken, token);
          if (validateCategoryLabel(patch.label, current.customCategories, id) !== null) return s;
          return {
            byToken: {
              ...s.byToken,
              [token]: updateCategory(current, id, { ...patch, label: patch.label.trim() }),
            },
          };
        }),
      // After the one-time push (D-06): one `set` empties this token's rules and exceptions and keeps
      // its custom categories and exclusions (STOR-01).
      clearLegacyTags: (token) =>
        set((s) => ({
          byToken: {
            ...s.byToken,
            [token]: { ...tagsFor(s.byToken, token), nameRules: {}, exceptions: {} },
          },
        })),
    }),
    {
      name: 'eb:tags',
      version: 2,
      storage: createJSONStorage(() => browserStorage),
      // The quarantine is written only when something is in it, so the stored shape of a healthy
      // blob stays exactly the stored shape.
      partialize: (state) =>
        Object.keys(state.quarantine).length === 0
          ? { byToken: state.byToken }
          : { byToken: state.byToken, quarantine: state.quarantine },
      // Version 2 is D-22's id rewrite: zustand calls migrate only when the stored version differs
      // from 2, and then writes the blob back at version 2. tests/fixtures/tags.v1.json pins the
      // version-1 input and tags.v2.json the version-2 shape. A future version adds its step here
      // together with a new committed fixture.
      migrate: (persistedState, version) =>
        migrateStoredTags(persistedState, version) as {
          byToken: Record<string, TagsData>;
          quarantine?: Quarantine;
        },
      // zustand calls merge on the first visit too, with persistedState undefined.
      merge: (persistedState, currentState) => ({
        ...currentState,
        ...mergeStoredTags(persistedState, browserStorage),
      }),
    },
  ),
);

// The stored object or the frozen EMPTY_TAGS, never a fresh object, so the selector is stable
// (RESEARCH Pitfall 9).
export function useTags(token: string): TagsData {
  return useTagsStore((s) => tagsFor(s.byToken, token));
}
