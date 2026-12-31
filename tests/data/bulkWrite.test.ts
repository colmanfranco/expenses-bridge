import { describe, expect, it, vi } from 'vitest';
import { type BulkItem, bulkTiming, runBulk } from '../../src/data/bulkWrite.ts';
import { ApiError } from '../../src/data/fetchSnapshot.ts';

function itemsOf(count: number): BulkItem[] {
  return Array.from({ length: count }, (_, i) => ({
    entryId: `e-${i + 1}`,
    category: 'OTHER',
    categoryCustom: 'Ocio',
  }));
}

function setup(post: (item: BulkItem) => Promise<void> = async () => {}) {
  const controller = new AbortController();
  const stubs = {
    post: vi.fn(post),
    sleep: vi.fn(async (_ms: number) => {}),
    onProgress: vi.fn((_done: number, _total: number) => {}),
  };
  return { controller, stubs, options: { ...stubs, gapMs: 1500, signal: controller.signal } };
}

describe('runBulk pacing and progress (D-17)', () => {
  it('sleeps gapMs before every item but the first, posts in order and reports progress', async () => {
    const { stubs, options } = setup();
    const items = itemsOf(3);

    const result = await runBulk(items, options);

    expect(result).toEqual({ done: 3, failed: [], stoppedBy: null });
    expect(stubs.sleep).toHaveBeenCalledTimes(2);
    expect(stubs.sleep).toHaveBeenNthCalledWith(1, 1500);
    expect(stubs.sleep).toHaveBeenNthCalledWith(2, 1500);
    expect(stubs.post.mock.calls.map(([item]) => item.entryId)).toEqual(['e-1', 'e-2', 'e-3']);
    expect(stubs.onProgress.mock.calls).toEqual([
      [1, 3],
      [2, 3],
      [3, 3],
    ]);
  });

  it('returns an empty result without sleeping or reporting progress for no items', async () => {
    const { stubs, options } = setup();

    const result = await runBulk([], options);

    expect(result).toEqual({ done: 0, failed: [], stoppedBy: null });
    expect(stubs.sleep).not.toHaveBeenCalled();
    expect(stubs.onProgress).not.toHaveBeenCalled();
  });
});

describe('runBulk failures (SYNC-06)', () => {
  it('records an ApiError code and still posts the next item', async () => {
    const { stubs, options } = setup(async (item) => {
      if (item.entryId === 'e-2') throw new ApiError('NETWORK_ERROR', 0);
    });

    const result = await runBulk(itemsOf(3), options);

    expect(result).toEqual({
      done: 2,
      failed: [{ entryId: 'e-2', code: 'NETWORK_ERROR' }],
      stoppedBy: null,
    });
    expect(stubs.post.mock.calls.map(([item]) => item.entryId)).toEqual(['e-1', 'e-2', 'e-3']);
    expect(stubs.onProgress.mock.calls).toEqual([
      [1, 3],
      [2, 3],
      [3, 3],
    ]);
  });

  it("records a plain Error with the code 'UNKNOWN'", async () => {
    const { options } = setup(async (item) => {
      if (item.entryId === 'e-2') throw new Error('boom');
    });

    const result = await runBulk(itemsOf(3), options);

    expect(result.failed).toEqual([{ entryId: 'e-2', code: 'UNKNOWN' }]);
    expect(result.done).toBe(2);
    expect(result.stoppedBy).toBeNull();
  });

  it('posts every item exactly once whatever the outcome (D-18, no retry)', async () => {
    const { stubs, options } = setup(async (item) => {
      if (item.entryId !== 'e-1') throw new ApiError('UPSTREAM_UNAVAILABLE', 502);
    });

    const result = await runBulk(itemsOf(3), options);

    expect(result.failed.map((f) => f.entryId)).toEqual(['e-2', 'e-3']);
    expect(stubs.post).toHaveBeenCalledTimes(3);
    for (const id of ['e-1', 'e-2', 'e-3']) {
      expect(stubs.post.mock.calls.filter(([item]) => item.entryId === id)).toHaveLength(1);
    }
  });
});

describe('runBulk stop rules (D-17, D-18)', () => {
  it('stops at the first rate-limit answer: later items are never posted and no sleep follows', async () => {
    const { stubs, options } = setup(async (item) => {
      if (item.entryId === 'e-2') throw new ApiError('UPSTREAM_RATE_LIMITED', 503);
    });

    const result = await runBulk(itemsOf(3), options);

    expect(result).toEqual({
      done: 1,
      failed: [{ entryId: 'e-2', code: 'UPSTREAM_RATE_LIMITED' }],
      stoppedBy: 'rate-limit',
    });
    expect(stubs.post.mock.calls.map(([item]) => item.entryId)).toEqual(['e-1', 'e-2']);
    expect(stubs.sleep).toHaveBeenCalledTimes(1);
  });

  it('stops with aborted before the next request when the signal aborts', async () => {
    const { controller, stubs, options } = setup(async (item) => {
      if (item.entryId === 'e-1') controller.abort();
    });

    const result = await runBulk(itemsOf(3), options);

    expect(result).toEqual({ done: 1, failed: [], stoppedBy: 'aborted' });
    expect(stubs.post).toHaveBeenCalledTimes(1);
    expect(stubs.sleep).not.toHaveBeenCalled();
    expect(stubs.onProgress.mock.calls).toEqual([[1, 3]]);
  });
});

describe('runBulk abort during the gap (WR-04)', () => {
  it('sends nothing more when the signal aborts while the gap sleep is pending', async () => {
    const { controller, stubs, options } = setup();
    stubs.sleep.mockImplementation(async () => {
      controller.abort();
    });

    const result = await runBulk(itemsOf(3), options);

    expect(result).toEqual({ done: 1, failed: [], stoppedBy: 'aborted' });
    expect(stubs.post.mock.calls.map(([item]) => item.entryId)).toEqual(['e-1']);
  });
});

describe('runBulk stopped by the user (WR-04)', () => {
  it('stops at once when the signal aborts while the gap sleep is still pending', async () => {
    const { controller, stubs, options } = setup();
    stubs.sleep.mockImplementation(() => new Promise<void>(() => {}));

    const running = runBulk(itemsOf(3), options);
    await vi.waitFor(() => expect(stubs.sleep).toHaveBeenCalledTimes(1));
    controller.abort();
    const result = await running;

    expect(result).toEqual({ done: 1, failed: [], stoppedBy: 'aborted' });
    expect(stubs.post).toHaveBeenCalledTimes(1);
  });

  it('does not count the request that was in flight when the signal aborted as a failure', async () => {
    const { controller, options } = setup(async (item) => {
      if (item.entryId === 'e-2') {
        controller.abort();
        throw new ApiError('NETWORK_ERROR', 0);
      }
    });

    const result = await runBulk(itemsOf(3), options);

    expect(result).toEqual({ done: 1, failed: [], stoppedBy: 'aborted' });
  });
});

describe('bulkTiming', () => {
  it('sleeps for the given time through a timer', async () => {
    vi.useFakeTimers();
    try {
      let resolved = false;
      const pending = bulkTiming.sleep(1500).then(() => {
        resolved = true;
      });
      await vi.advanceTimersByTimeAsync(1499);
      expect(resolved).toBe(false);
      await vi.advanceTimersByTimeAsync(1);
      await pending;
      expect(resolved).toBe(true);
    } finally {
      vi.useRealTimers();
    }
  });
});
