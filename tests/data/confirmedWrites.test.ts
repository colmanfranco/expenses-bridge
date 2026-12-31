import { QueryClient } from '@tanstack/react-query';
import { describe, expect, it } from 'vitest';
import { SNAPSHOT_TTL_MS } from '../../server/handler.ts';
import { type Snapshot, snapshotSchema } from '../../shared/snapshot.ts';
import {
  CONFIRMED_WRITE_WINDOW_MS,
  recordConfirmedWrite,
  withConfirmedWrites,
} from '../../src/data/confirmedWrites.ts';
import syntheticSnapshot from '../fixtures/synthetic-snapshot.json';

// WR-02: the writes the proxy confirmed are laid over a snapshot that another proxy instance may have
// cached before them.

const TOKEN = 'tSYNTH12345';
const base = snapshotSchema.parse(syntheticSnapshot);
const first = base.entries[0];
if (first === undefined) throw new Error('the fixture has no entries');

const entry = (id: string): Snapshot['entries'][number] => ({
  ...first,
  id,
  category: 'UNCATEGORIZED',
  categoryCustom: '',
});

const snapshot: Snapshot = { ...base, entries: [entry('x-1'), entry('x-2')] };

const ocio = { entryId: 'x-1', category: 'ENTERTAINMENT', categoryCustom: '' };

describe('the confirmed-write window', () => {
  it('equals the proxy snapshot cache window', () => {
    expect(CONFIRMED_WRITE_WINDOW_MS).toBe(SNAPSHOT_TTL_MS);
  });
});

describe('withConfirmedWrites', () => {
  it('lays a write over a snapshot whose request started inside the window', () => {
    const client = new QueryClient();
    recordConfirmedWrite(client, TOKEN, ocio, 1000);

    const result = withConfirmedWrites(
      client,
      TOKEN,
      snapshot,
      1000 + CONFIRMED_WRITE_WINDOW_MS - 1,
    );

    expect(result.entries[0]).toMatchObject({ id: 'x-1', category: 'ENTERTAINMENT' });
    expect(result.entries[1]).toBe(snapshot.entries[1]);
    expect({ ...result, entries: [] }).toEqual({ ...snapshot, entries: [] });
  });

  it('returns the same snapshot once the window has passed, and forgets the write', () => {
    const client = new QueryClient();
    recordConfirmedWrite(client, TOKEN, ocio, 1000);

    expect(withConfirmedWrites(client, TOKEN, snapshot, 1000 + CONFIRMED_WRITE_WINDOW_MS)).toBe(
      snapshot,
    );
    expect(withConfirmedWrites(client, TOKEN, snapshot, 1000)).toBe(snapshot);
  });

  it('keeps the newest confirmation of an entry', () => {
    const client = new QueryClient();
    recordConfirmedWrite(
      client,
      TOKEN,
      { entryId: 'x-1', category: 'OTHER', categoryCustom: 'Regalos' },
      1000,
    );
    recordConfirmedWrite(
      client,
      TOKEN,
      { entryId: 'x-1', category: 'GROCERIES', categoryCustom: '' },
      2000,
    );

    const result = withConfirmedWrites(client, TOKEN, snapshot, 2500);

    expect(result.entries[0]).toMatchObject({ category: 'GROCERIES', categoryCustom: '' });
  });

  it('leaves the snapshot alone for another client, another token or an absent entry', () => {
    const client = new QueryClient();
    recordConfirmedWrite(client, TOKEN, ocio, 1000);
    recordConfirmedWrite(client, TOKEN, { ...ocio, entryId: 'gone' }, 1000);

    expect(withConfirmedWrites(new QueryClient(), TOKEN, snapshot, 1500)).toBe(snapshot);
    expect(withConfirmedWrites(client, 'tOTHER12345', snapshot, 1500)).toBe(snapshot);
    const onlyAbsent = new QueryClient();
    recordConfirmedWrite(onlyAbsent, TOKEN, { ...ocio, entryId: 'gone' }, 1000);
    expect(withConfirmedWrites(onlyAbsent, TOKEN, snapshot, 1500)).toBe(snapshot);
  });
});
