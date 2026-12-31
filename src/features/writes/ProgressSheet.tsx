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

const percentFormat = new Intl.NumberFormat('es-ES', { style: 'percent' });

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
  const percent = state.total > 0 ? Math.round((state.processed / state.total) * 100) : 0;
  // A stopped or paused run leaves writes unsent: those are not in `failed`, so count them too.
  const canRetry =
    result !== null &&
    (result.failed.length > 0 || state.total > result.done + result.failed.length);
  // While the run is in progress the sheet blocks the page: the only way out is 'Detener'.
  return (
    <Sheet title={state.title} variant="dialog" onClose={onClose} dismissible={result !== null}>
      {result === null ? (
        <div className="space-y-3">
          <div className="flex items-center gap-3">
            <div
              role="progressbar"
              aria-label={es.bulkProgressLabel}
              aria-valuemin={0}
              aria-valuemax={state.total}
              aria-valuenow={state.processed}
              aria-valuetext={es.bulkProgress(
                Math.min(state.processed + 1, state.total),
                state.total,
              )}
              className="h-3 flex-1 overflow-hidden rounded bg-gray-200"
            >
              {/* The width is a number computed from the counts, never text from the user. */}
              <div className="h-full bg-accent" style={{ width: `${percent}%` }} />
            </div>
            <span className="w-12 text-right text-sm tabular-nums text-gray-900">
              {percentFormat.format(percent / 100)}
            </span>
          </div>
          <div className="flex justify-end">
            <button
              type="button"
              onClick={onStop}
              className="min-h-11 rounded border border-gray-400 px-4 font-semibold cursor-pointer motion-safe:transition-colors hover:bg-gray-100 active:bg-gray-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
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
                className="min-h-11 rounded border border-gray-400 px-4 font-semibold cursor-pointer motion-safe:transition-colors hover:bg-gray-100 active:bg-gray-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
              >
                {es.retry}
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="min-h-11 rounded px-4 font-semibold cursor-pointer bg-accent text-on-accent motion-safe:transition-colors hover:bg-gray-700 active:bg-gray-600 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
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
