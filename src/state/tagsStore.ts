import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { assignName, EMPTY_TAGS, setException, type TagsData } from '../domain/tags.ts';
import { browserStorage } from '../storage/browserStorage.ts';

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
      // Shape-only for now: 02-05 replaces this with the validating merge. zustand calls merge on
      // the first visit too, with persistedState undefined.
      merge: (persistedState, currentState) => {
        const stored =
          typeof persistedState === 'object' && persistedState !== null
            ? (persistedState as { byToken?: unknown }).byToken
            : null;
        const byToken =
          typeof stored === 'object' && stored !== null && !Array.isArray(stored)
            ? (stored as Record<string, TagsData>)
            : {};
        return { ...currentState, byToken };
      },
    },
  ),
);

// The stored object or the frozen EMPTY_TAGS, never a fresh object, so the selector is stable
// (RESEARCH Pitfall 9).
export function useTags(token: string): TagsData {
  return useTagsStore((s) => tagsFor(s.byToken, token));
}
