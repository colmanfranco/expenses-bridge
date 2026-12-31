import { useMutation, useQueryClient } from '@tanstack/react-query';
import { createContext, type ReactNode, useContext, useRef, useState } from 'react';
import { patchSnapshotEntry, WRITE_GAP_MS } from '../../../shared/categoryWrite.ts';
import { nowMs } from '../../../shared/clock.ts';
import type { Snapshot } from '../../../shared/snapshot.ts';
import { type BulkItem, type BulkResult, bulkTiming, runBulk } from '../../data/bulkWrite.ts';
import { recordConfirmedWrite } from '../../data/confirmedWrites.ts';
import { ApiError } from '../../data/fetchSnapshot.ts';
import { postCategoryWrite } from '../../data/writeCategory.ts';
import { toTricount } from '../../domain/tricountCategory.ts';
import { errorMessage, es } from '../../i18n/es.ts';
import { type BulkState, ProgressSheet } from './ProgressSheet.tsx';

// The optimistic single write shared by every screen (D-16). The pill changes at once by patching the
// cached snapshot; a failure puts back the category Tricount last confirmed for that entry and shows a Spanish
// alert. Nothing is queued, persisted or retried (D-18): the mutation runs with networkMode 'always'
// so an offline browser fails at once instead of pausing, and retry stays at its default of 0.

type Write = { entryId: string; category: string; categoryCustom: string };
type Before = { category: string; categoryCustom: string };

// A bulk write (D-17): `plan` turns the cached snapshot into the writes to send, so a run starts from
// the data the list shows. `onDone` hears the result of every run, the first one and each 'Reintentar'.
type BulkRequest = {
  title: string;
  plan(snapshot: Snapshot): BulkItem[];
  onDone?(result: BulkResult): void;
};

type CategoryWrites = {
  writeOne(entryId: string, categoryId: string, label: string): void;
  startBulk(request: BulkRequest): void;
  error: string | null;
  dismissError(): void;
};

const MISSING = 'CategoryWritesProvider is missing';

// A screen rendered without the provider still renders; only attempting a write throws.
const CategoryWritesContext = createContext<CategoryWrites>({
  writeOne() {
    throw new Error(MISSING);
  },
  startBulk() {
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
  const [bulk, setBulk] = useState<BulkState | null>(null);
  const snapshotKey = ['snapshot', token];
  const refreshDue = useRef(false);
  // One chain per expense with single writes queued or in flight: the category Tricount last confirmed
  // for it and the id of its newest write. `onMutate` runs at tap time, before a queued write is sent,
  // so the value it sees can be another write's optimistic value (WR-05).
  const sequence = useRef(0);
  const chains = useRef(new Map<string, { confirmed: Before | null; newest: number }>());

  const mutation = useMutation<void, Error, Write, { id: number }>({
    mutationKey: ['category-write', token],
    // Single writes run one at a time (RESEARCH Pattern 3).
    scope: { id: `category-write:${token}` },
    networkMode: 'always',
    mutationFn: (write) => postCategoryWrite(token, write),
    onMutate: async (write) => {
      const id = ++sequence.current;
      await client.cancelQueries({ queryKey: snapshotKey });
      const chain = chains.current.get(write.entryId);
      if (chain) {
        chain.newest = id;
      } else {
        const current = client.getQueryData<Snapshot>(snapshotKey);
        const found = current?.entries.find((entry) => entry.id === write.entryId);
        chains.current.set(write.entryId, {
          confirmed: found
            ? { category: found.category, categoryCustom: found.categoryCustom }
            : null,
          newest: id,
        });
      }
      client.setQueryData<Snapshot>(snapshotKey, (snapshot) =>
        snapshot ? patchSnapshotEntry(snapshot, write.entryId, write) : snapshot,
      );
      return { id };
    },
    onError: (failure, write, context) => {
      // Only this entry goes back, and to the category Tricount last confirmed for it: an earlier
      // successful write on another entry keeps its category (RESEARCH Pitfall 11), and a write that is
      // not the newest one queued leaves the newer optimistic value showing, which settles the pill (WR-05).
      const chain = chains.current.get(write.entryId);
      if (chain?.newest === context?.id && chain?.confirmed) {
        const { confirmed } = chain;
        client.setQueryData<Snapshot>(snapshotKey, (snapshot) =>
          snapshot ? patchSnapshotEntry(snapshot, write.entryId, confirmed) : snapshot,
        );
      }
      const code = failure instanceof ApiError ? failure.code : 'UPSTREAM_UNAVAILABLE';
      setError(es.writeFailed(errorMessage(code)));
    },
    onSuccess: (_, write) => {
      setError(null);
      recordConfirmedWrite(client, token, write, nowMs());
      const chain = chains.current.get(write.entryId);
      if (chain) {
        chain.confirmed = { category: write.category, categoryCustom: write.categoryCustom };
      }
      // D-08: every successful write is followed by a refresh from Tricount. Another proxy instance may
      // answer with a snapshot cached before this write, so the confirmed write is laid over whatever
      // comes back (WR-02). With writes queued the refresh waits for the last one (onSettled).
      refreshDue.current = true;
    },
    // A refresh never undoes a queued optimistic value: it runs only when this is the last single write
    // pending. A failure alone does not refresh, because an offline failure would fail the refresh too.
    onSettled: (_data, _failure, write, context) => {
      // The newest write of the expense has settled: the cache now shows what Tricount holds.
      if (chains.current.get(write.entryId)?.newest === context?.id) {
        chains.current.delete(write.entryId);
      }
      if (
        refreshDue.current &&
        client.isMutating({ mutationKey: ['category-write', token] }) === 1
      ) {
        refreshDue.current = false;
        void client.invalidateQueries({ queryKey: snapshotKey });
      }
    },
  });

  // The run in progress, if any. While it runs the progress sheet blocks the page, so it ends by
  // finishing or by 'Detener'; a run that is no longer the current one never touches the sheet's state.
  const running = useRef<{ controller: AbortController; request: BulkRequest } | null>(null);

  type Run = { controller: AbortController; request: BulkRequest };

  // A run is created and registered synchronously, before any await, so closing the sheet or starting
  // another run can always find and stop it. Only one paced loop may exist: the earlier run is aborted.
  const register = (request: BulkRequest): Run => {
    const run = { controller: new AbortController(), request };
    running.current?.controller.abort();
    running.current = run;
    return run;
  };

  // One request every WRITE_GAP_MS. Each success patches only its own entry in the cached snapshot, so
  // the list stays current without a refetch per item; one refetch follows the whole run (D-08).
  const runItems = async (items: BulkItem[], run: Run) => {
    const current = () => running.current === run;
    await client.cancelQueries({ queryKey: snapshotKey });
    // Replaced by another run while it waited: write nothing. A run the user stopped while it waited
    // is still the current one: runBulk sends nothing and the sheet shows its result.
    if (run.controller.signal.aborted && !current()) return;
    const result = await runBulk(items, {
      post: async (item) => {
        await postCategoryWrite(token, item, run.controller.signal);
        // The write landed, so it is recorded even if this run is no longer the current one (WR-02).
        recordConfirmedWrite(client, token, item, nowMs());
        client.setQueryData<Snapshot>(snapshotKey, (snapshot) =>
          snapshot ? patchSnapshotEntry(snapshot, item.entryId, item) : snapshot,
        );
      },
      gapMs: WRITE_GAP_MS,
      sleep: (ms) => bulkTiming.sleep(ms),
      signal: run.controller.signal,
      onProgress: (processed) => {
        if (current()) setBulk((state) => state && { ...state, processed });
      },
    });
    if (current()) {
      setBulk(
        (state) => state && { ...state, processed: result.done + result.failed.length, result },
      );
    }
    void client.invalidateQueries({ queryKey: snapshotKey });
    // A run the user stopped is not reported: its caller keeps what it holds, like the local tags of
    // the push, until a run completes.
    if (result.stoppedBy === 'aborted') return;
    run.request.onDone?.(result);
  };

  const startBulk = (request: BulkRequest) => {
    const snapshot = client.getQueryData<Snapshot>(snapshotKey);
    if (!snapshot) return;
    const items = request.plan(snapshot);
    if (items.length === 0) {
      // Nothing to write is a completed run: the caller's cleanup still happens (WR-06).
      request.onDone?.({ done: 0, failed: [], stoppedBy: null });
      return;
    }
    const run = register(request);
    setBulk({ title: request.title, total: items.length, processed: 0, result: null });
    void runItems(items, run);
  };

  // 'Reintentar' is a user tap: it loads Tricount's data again and plans again, so a write that landed
  // is never sent twice (D-17, D-18). Nothing is retried automatically.
  const retry = async () => {
    const last = running.current;
    if (!last) return;
    const { request } = last;
    const before = bulk;
    setBulk((state) => state && { ...state, processed: 0, result: null });
    let fresh: Snapshot;
    try {
      fresh = await client.fetchQuery<Snapshot>({ queryKey: snapshotKey, staleTime: 0 });
    } catch (failure) {
      const code = failure instanceof ApiError ? failure.code : 'UPSTREAM_UNAVAILABLE';
      if (running.current !== last) return;
      setError(es.writeFailed(errorMessage(code)));
      setBulk(before);
      return;
    }
    // The sheet was closed while the data loaded: nothing more is written.
    if (running.current !== last) return;
    const items = request.plan(fresh);
    if (items.length === 0) {
      // Every write of the run is in Tricount now, so the run is complete (WR-06).
      request.onDone?.({ done: 0, failed: [], stoppedBy: null });
      closeBulk();
      return;
    }
    setBulk((state) => state && { ...state, total: items.length });
    void runItems(items, register(request));
  };

  // 'Detener' only aborts: the run ends on its own and the sheet then shows what was saved.
  const stopBulk = () => running.current?.controller.abort();

  const closeBulk = () => {
    running.current?.controller.abort();
    running.current = null;
    setBulk(null);
  };

  const value: CategoryWrites = {
    writeOne: (entryId, categoryId, label) =>
      mutation.mutate({ entryId, ...toTricount(categoryId, label) }),
    startBulk,
    error,
    dismissError: () => setError(null),
  };

  return (
    <CategoryWritesContext.Provider value={value}>
      {children}
      {bulk !== null && (
        <ProgressSheet
          state={bulk}
          onRetry={() => void retry()}
          onStop={stopBulk}
          onClose={closeBulk}
        />
      )}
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
