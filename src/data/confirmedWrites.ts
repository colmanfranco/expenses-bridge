import type { QueryClient } from '@tanstack/react-query';
import { patchSnapshotEntry } from '../../shared/categoryWrite.ts';
import type { Snapshot } from '../../shared/snapshot.ts';

// WR-02: each proxy instance caches the snapshot per tricount, so a refresh right after a write can be
// answered by an instance that cached it before the write, and the pill would flip back. The app
// remembers the writes the proxy answered 200 to and lays them over any snapshot whose request started
// shortly after. Records live in memory only, per query client and tricount, and are never persisted
// (D-18). Only confirmed writes are recorded, never optimistic or failed ones.

// Equals SNAPSHOT_TTL_MS in server/handler.ts (checked by tests/data/confirmedWrites.test.ts): another
// instance can answer with a snapshot it cached up to that long before the write, never longer.
export const CONFIRMED_WRITE_WINDOW_MS = 30_000;

type Confirmed = { category: string; categoryCustom: string; atMs: number };

const records = new WeakMap<QueryClient, Map<string, Map<string, Confirmed>>>();

export function recordConfirmedWrite(
  client: QueryClient,
  token: string,
  write: { entryId: string; category: string; categoryCustom: string },
  atMs: number,
): void {
  const byToken = records.get(client) ?? new Map<string, Map<string, Confirmed>>();
  records.set(client, byToken);
  const byEntry = byToken.get(token) ?? new Map<string, Confirmed>();
  byToken.set(token, byEntry);
  byEntry.set(write.entryId, {
    category: write.category,
    categoryCustom: write.categoryCustom,
    atMs,
  });
}

// Returns the snapshot with every still-relevant confirmed write laid over it, or the very same object
// when none applies. A record whose window ended is dropped: no later request can need it.
export function withConfirmedWrites(
  client: QueryClient,
  token: string,
  snapshot: Snapshot,
  requestStartedAtMs: number,
): Snapshot {
  const byEntry = records.get(client)?.get(token);
  if (byEntry === undefined) return snapshot;
  let result = snapshot;
  for (const [entryId, record] of byEntry) {
    if (requestStartedAtMs < record.atMs + CONFIRMED_WRITE_WINDOW_MS) {
      result = patchSnapshotEntry(result, entryId, record);
    } else {
      byEntry.delete(entryId);
    }
  }
  return result;
}
