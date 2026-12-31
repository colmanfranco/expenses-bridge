// RED skeleton (02.1-16): signatures only, behavior arrives in the GREEN commit.
export type BulkItem = { entryId: string; category: string; categoryCustom: string };

export type BulkResult = {
  done: number;
  failed: { entryId: string; code: string }[];
  stoppedBy: 'rate-limit' | 'aborted' | null;
};

export async function runBulk<T extends { entryId: string }>(
  _items: readonly T[],
  _options: {
    post(item: T): Promise<void>;
    gapMs: number;
    sleep(ms: number): Promise<void>;
    signal: AbortSignal;
    onProgress(done: number, total: number): void;
  },
): Promise<BulkResult> {
  return { done: 0, failed: [], stoppedBy: null };
}

export const bulkTiming = { sleep: async (_ms: number): Promise<void> => {} };
