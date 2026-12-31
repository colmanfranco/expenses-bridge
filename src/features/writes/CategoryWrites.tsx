import { useMutation, useQueryClient } from '@tanstack/react-query';
import { createContext, type ReactNode, useContext, useState } from 'react';
import { patchSnapshotEntry } from '../../../shared/categoryWrite.ts';
import type { Snapshot } from '../../../shared/snapshot.ts';
import { ApiError } from '../../data/fetchSnapshot.ts';
import { postCategoryWrite } from '../../data/writeCategory.ts';
import { toTricount } from '../../domain/tricountCategory.ts';
import { errorMessage, es } from '../../i18n/es.ts';

// The optimistic single write shared by every screen (D-16). The pill changes at once by patching the
// cached snapshot; a failure puts back only that entry's own previous category and shows a Spanish
// alert. Nothing is queued, persisted or retried (D-18): the mutation runs with networkMode 'always'
// so an offline browser fails at once instead of pausing, and retry stays at its default of 0.

type Write = { entryId: string; category: string; categoryCustom: string };
type Before = { category: string; categoryCustom: string };

type CategoryWrites = {
  writeOne(entryId: string, categoryId: string, label: string): void;
  error: string | null;
  dismissError(): void;
};

const MISSING = 'CategoryWritesProvider is missing';

// A screen rendered without the provider still renders; only attempting a write throws.
const CategoryWritesContext = createContext<CategoryWrites>({
  writeOne() {
    throw new Error(MISSING);
  },
  error: null,
  dismissError() {
    throw new Error(MISSING);
  },
});

export function useCategoryWrites(): CategoryWrites {
  return useContext(CategoryWritesContext);
}

export function CategoryWritesProvider({
  token,
  children,
}: {
  token: string;
  children: ReactNode;
}) {
  const client = useQueryClient();
  const [error, setError] = useState<string | null>(null);
  const snapshotKey = ['snapshot', token];

  const mutation = useMutation<void, Error, Write, { before: Before | null }>({
    mutationKey: ['category-write', token],
    // Single writes run one at a time (RESEARCH Pattern 3).
    scope: { id: `category-write:${token}` },
    networkMode: 'always',
    mutationFn: (write) => postCategoryWrite(token, write),
    onMutate: async (write) => {
      await client.cancelQueries({ queryKey: snapshotKey });
      const current = client.getQueryData<Snapshot>(snapshotKey);
      const found = current?.entries.find((entry) => entry.id === write.entryId);
      const before = found
        ? { category: found.category, categoryCustom: found.categoryCustom }
        : null;
      client.setQueryData<Snapshot>(snapshotKey, (snapshot) =>
        snapshot ? patchSnapshotEntry(snapshot, write.entryId, write) : snapshot,
      );
      return { before };
    },
    onError: (failure, write, context) => {
      // Only this entry goes back: an earlier successful write on another entry keeps its category
      // (RESEARCH Pitfall 11).
      if (context?.before) {
        const { before } = context;
        client.setQueryData<Snapshot>(snapshotKey, (snapshot) =>
          snapshot ? patchSnapshotEntry(snapshot, write.entryId, before) : snapshot,
        );
      }
      const code = failure instanceof ApiError ? failure.code : 'UPSTREAM_UNAVAILABLE';
      setError(es.writeFailed(errorMessage(code)));
    },
    onSuccess: () => {
      setError(null);
      // D-08: the proxy writes the change through its cache, so this refetch returns it.
      void client.invalidateQueries({ queryKey: snapshotKey });
    },
  });

  const value: CategoryWrites = {
    writeOne: (entryId, categoryId, label) =>
      mutation.mutate({ entryId, ...toTricount(categoryId, label) }),
    error,
    dismissError: () => setError(null),
  };

  return (
    <CategoryWritesContext.Provider value={value}>
      {children}
      {error !== null && (
        <div
          role="alert"
          className="fixed inset-x-4 bottom-4 z-50 mx-auto flex max-w-2xl items-center justify-between gap-3 rounded border border-red-300 bg-red-50 p-3 text-red-800 shadow"
        >
          <p>{error}</p>
          <button
            type="button"
            onClick={() => setError(null)}
            className="min-h-11 shrink-0 rounded border border-red-300 px-3 text-sm font-semibold"
          >
            {es.close}
          </button>
        </div>
      )}
    </CategoryWritesContext.Provider>
  );
}
