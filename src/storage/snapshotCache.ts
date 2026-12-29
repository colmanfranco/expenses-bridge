import { z } from 'zod';
import { type Snapshot, snapshotSchema } from '../../shared/snapshot.ts';

export type StoragePort = {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
};

const envelopeSchema = z.object({
  v: z.literal(1),
  data: z.object({ savedAtMs: z.number(), snapshot: snapshotSchema }),
});

const SNAPSHOT_PREFIX = 'eb:snap:';

// The token is used verbatim: share tokens are case-sensitive.
export function snapshotKey(token: string): string {
  return `${SNAPSHOT_PREFIX}${token}`;
}

// The cache is disposable (D-05): anything unreadable or invalid is dropped, never surfaced.
export function readSnapshot(
  port: StoragePort,
  token: string,
): { snapshot: Snapshot; savedAtMs: number } | null {
  const key = snapshotKey(token);
  const raw = port.getItem(key);
  if (raw === null) return null;

  let parsedJson: unknown;
  try {
    parsedJson = JSON.parse(raw);
  } catch {
    port.removeItem(key);
    return null;
  }
  const parsed = envelopeSchema.safeParse(parsedJson);
  if (!parsed.success) {
    port.removeItem(key);
    return null;
  }
  return parsed.data.data;
}

// Quota or private-mode failures must not break the app: report false, never throw.
export function writeSnapshot(
  port: StoragePort,
  token: string,
  snapshot: Snapshot,
  nowMs: number,
): boolean {
  try {
    port.setItem(
      snapshotKey(token),
      JSON.stringify({ v: 1, data: { savedAtMs: nowMs, snapshot } }),
    );
    return true;
  } catch {
    return false;
  }
}
