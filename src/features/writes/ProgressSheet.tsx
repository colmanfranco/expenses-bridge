import type { BulkResult } from '../../data/bulkWrite.ts';
import { es } from '../../i18n/es.ts';
import { Sheet } from '../../ui/Sheet.tsx';

// What the sheet shows: `processed` of `total` writes are over while `result` is null; the result
// arrives when the run ends (D-17).
export type BulkState = {
  title: string;
  total: number;
  processed: number;
  result: BulkResult | null;
};

// Progress and result of a bulk write (D-17). The title carries an untrusted expense name and the
// rest is fixed Spanish copy: React text nodes only.
export function ProgressSheet({
  state,
  onRetry,
  onClose,
}: {
  state: BulkState;
  onRetry(): void;
  onClose(): void;
}) {
  const { result } = state;
  const paused = result?.stoppedBy === 'rate-limit';
  return (
    <Sheet title={state.title} variant="dialog" onClose={onClose}>
      {result === null ? (
        <p role="status">
          {es.bulkProgress(Math.min(state.processed + 1, state.total), state.total)}
        </p>
      ) : (
        <div className="space-y-3">
          <p role="status">
            {paused ? es.bulkPaused(result.done) : es.bulkResult(result.done, result.failed.length)}
          </p>
          <div className="flex justify-end gap-3">
            {result.failed.length > 0 && (
              <button
                type="button"
                onClick={onRetry}
                className="min-h-11 rounded border border-gray-400 px-4 font-semibold"
              >
                {es.retry}
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="min-h-11 rounded bg-black px-4 font-semibold text-white"
            >
              {es.close}
            </button>
          </div>
        </div>
      )}
    </Sheet>
  );
}
