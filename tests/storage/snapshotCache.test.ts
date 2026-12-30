import { describe, expect, it } from 'vitest';
import { snapshotSchema } from '../../shared/snapshot.ts';
import {
  readSnapshot,
  type StoragePort,
  snapshotKey,
  writeSnapshot,
} from '../../src/storage/snapshotCache.ts';
import syntheticSnapshot from '../fixtures/synthetic-snapshot.json';

const snapshot = snapshotSchema.parse(syntheticSnapshot);
const TOKEN = 'tSYNTH12345';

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

describe('snapshotCache', () => {
  it('round-trips a snapshot with its save time', () => {
    const port = memoryPort();
    expect(writeSnapshot(port, TOKEN, snapshot, 1234)).toBe(true);
    expect(readSnapshot(port, TOKEN)).toEqual({ snapshot, savedAtMs: 1234 });
  });

  it('still loads an entry written by the release that used Date.now', () => {
    // Literal envelope as the previous release stored it: epoch milliseconds, version 1.
    const port = memoryPort();
    port.store.set(
      snapshotKey(TOKEN),
      `{"v":1,"data":{"savedAtMs":1798538400000,"snapshot":${JSON.stringify(snapshot)}}}`,
    );
    expect(readSnapshot(port, TOKEN)).toEqual({ snapshot, savedAtMs: 1798538400000 });
  });

  it('returns null when nothing is stored', () => {
    expect(readSnapshot(memoryPort(), TOKEN)).toBeNull();
  });

  it('removes an entry with invalid JSON and returns null', () => {
    const port = memoryPort();
    port.store.set(snapshotKey(TOKEN), '{not json');
    expect(readSnapshot(port, TOKEN)).toBeNull();
    expect(port.store.has(snapshotKey(TOKEN))).toBe(false);
  });

  it('removes an entry with a different envelope version and returns null', () => {
    const port = memoryPort();
    port.store.set(snapshotKey(TOKEN), JSON.stringify({ v: 2, data: { savedAtMs: 1, snapshot } }));
    expect(readSnapshot(port, TOKEN)).toBeNull();
    expect(port.store.has(snapshotKey(TOKEN))).toBe(false);
  });

  it('removes a schema-invalid entry and returns null', () => {
    const port = memoryPort();
    port.store.set(
      snapshotKey(TOKEN),
      JSON.stringify({ v: 1, data: { savedAtMs: 1, snapshot: { schema: 1, title: 'x' } } }),
    );
    expect(readSnapshot(port, TOKEN)).toBeNull();
    expect(port.store.has(snapshotKey(TOKEN))).toBe(false);
  });

  it('returns false and does not throw when setItem throws', () => {
    const port: StoragePort = {
      getItem: () => null,
      setItem: () => {
        throw new Error('QuotaExceededError');
      },
      removeItem: () => {},
    };
    expect(writeSnapshot(port, TOKEN, snapshot, 1)).toBe(false);
  });

  it('keys tokens verbatim, case-sensitive', () => {
    expect(snapshotKey('tAbC123456')).toBe('eb:snap:tAbC123456');
    expect(snapshotKey('tAbC123456')).not.toBe(snapshotKey('tabc123456'));
  });
});
