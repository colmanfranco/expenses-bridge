import { ApiError } from './fetchSnapshot.ts';

export type BulkItem = { entryId: string; category: string; categoryCustom: string };

export type BulkResult = {
  done: number;
  failed: { entryId: string; code: string }[];
  stoppedBy: 'rate-limit' | 'aborted' | null;
};

// One request per item, a fixed gap before every item but the first (D-17). The runner never retries
// an item (D-18): 'Reintentar' plans a new run from freshly loaded data. The first rate-limit answer
// stops the run, so nothing after it is sent.
export async function runBulk<T extends { entryId: string }>(
  items: readonly T[],
  options: {
    post(item: T): Promise<void>;
    gapMs: number;
    sleep(ms: number): Promise<void>;
    signal: AbortSignal;
    onProgress(done: number, total: number): void;
  },
): Promise<BulkResult> {
  const result: BulkResult = { done: 0, failed: [], stoppedBy: null };
  for (const [index, item] of items.entries()) {
    if (options.signal.aborted) {
      result.stoppedBy = 'aborted';
      break;
    }
    if (index > 0) {
      await options.sleep(options.gapMs);
      // The run may have been stopped while it waited: send nothing more.
      if (options.signal.aborted) {
        result.stoppedBy = 'aborted';
        break;
      }
    }
    try {
      await options.post(item);
      result.done += 1;
    } catch (error) {
      const code = error instanceof ApiError ? error.code : 'UNKNOWN';
      result.failed.push({ entryId: item.entryId, code });
      if (code === 'UPSTREAM_RATE_LIMITED') {
        result.stoppedBy = 'rate-limit';
        break;
      }
    }
    options.onProgress(result.done + result.failed.length, items.length);
  }
  return result;
}

// The one seam callers pass through, so DOM tests can spy on the real wait.
export const bulkTiming = {
  sleep: (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms)),
};
