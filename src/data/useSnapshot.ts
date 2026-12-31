import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useMemo } from 'react';
import { nowMs } from '../../shared/clock.ts';
import type { Snapshot } from '../../shared/snapshot.ts';
import { useAppStore } from '../state/appStore.ts';
import { browserStorage } from '../storage/browserStorage.ts';
import { readSnapshot, writeSnapshot } from '../storage/snapshotCache.ts';
import { withConfirmedWrites } from './confirmedWrites.ts';
import { type ApiError, fetchSnapshot } from './fetchSnapshot.ts';

// Stale-while-revalidate (D-05): the cached snapshot is the initial data, and staleTime 0 makes
// TanStack Query refetch on mount in the background. The cache write and the remembered token
// happen inside queryFn, so a token is remembered only after a successful load (DATA-01).
// No retries and no automatic refetches (D-08, T-01-24). Every loaded snapshot has the app's own confirmed
// writes laid over it, because the proxy instance that answers may have cached it before them (WR-02).
export function useSnapshot(token: string | null) {
  const client = useQueryClient();
  const cached = useMemo(() => (token ? readSnapshot(browserStorage, token) : null), [token]);

  return useQuery<Snapshot, ApiError>({
    queryKey: ['snapshot', token],
    queryFn: async ({ signal }) => {
      const loadedToken = token as string;
      const startedAtMs = nowMs();
      const snapshot = withConfirmedWrites(
        client,
        loadedToken,
        await fetchSnapshot(loadedToken, signal),
        startedAtMs,
      );
      // Reading `signal` makes TanStack abort it when the token is left (Cambiar) or the query cache is
      // cleared (crash recovery, D-24) while this request is in flight. That load must neither re-create
      // the snapshot recovery just deleted nor re-remember the token the user just dropped.
      if (signal.aborted) return snapshot;
      writeSnapshot(browserStorage, loadedToken, snapshot, nowMs());
      useAppStore.getState().setActiveToken(loadedToken);
      return snapshot;
    },
    initialData: cached?.snapshot,
    initialDataUpdatedAt: cached?.savedAtMs,
    staleTime: 0,
    retry: false,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    enabled: token !== null,
  });
}
