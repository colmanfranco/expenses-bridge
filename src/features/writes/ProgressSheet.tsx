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
  onStop,
  onClose,
}: {
  state: BulkState;
  onRetry(): void;
  onStop(): void;
  onClose(): void;
}) {
  const { result } = state;
  // A stopped or paused run leaves writes unsent: those are not in `failed`, so count them too.
  const canRetry =
    result !== null &&
    (result.failed.length > 0 || state.total > result.done + result.failed.length);
  // While the run is in progress the sheet blocks the page: the only way out is 'Detener'.
  return (
    <Sheet title={state.title} variant="dialog" onClose={onClose} dismissible={result !== null}>
      {result === null ? (
        <div className="space-y-3">
          <p role="status">
            {es.bulkProgress(Math.min(state.processed + 1, state.total), state.total)}
          </p>
          <div className="flex justify-end">
            <button
              type="button"
              onClick={onStop}
              className="min-h-11 rounded border border-gray-400 px-4 font-semibold"
            >
              {es.stop}
            </button>
          </div>
        </div>
      ) : (
        <div className="space-y-3">
          <p role="status">{resultLine(result)}</p>
          <div className="flex justify-end gap-3">
            {canRetry && (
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

function resultLine(result: BulkResult): string {
  if (result.stoppedBy === 'rate-limit') return es.bulkPaused(result.done);
  if (result.stoppedBy === 'aborted') return es.bulkStopped(result.done, result.failed.length);
  return es.bulkResult(result.done, result.failed.length);
}
