import { fromRange } from '../domain/amount.ts';
import type { AmountRange } from '../domain/filter.ts';
import { formatAxisEur } from '../domain/format.ts';
import { es } from '../i18n/es.ts';

// One literal class string for both range inputs: the native track is transparent and click-through,
// only the thumbs take pointer events, so the two inputs can sit on top of each other.
const THUMB_CLASS =
  'pointer-events-none absolute inset-0 h-11 w-full appearance-none bg-transparent [touch-action:pan-y] focus-visible:outline-none [&::-webkit-slider-thumb]:pointer-events-auto [&::-webkit-slider-thumb]:size-7 [&::-webkit-slider-thumb]:cursor-pointer [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:border-2 [&::-webkit-slider-thumb]:border-accent [&::-webkit-slider-thumb]:bg-surface [&::-moz-range-thumb]:pointer-events-auto [&::-moz-range-thumb]:size-7 [&::-moz-range-thumb]:cursor-pointer [&::-moz-range-thumb]:rounded-full [&::-moz-range-thumb]:border-2 [&::-moz-range-thumb]:border-accent [&::-moz-range-thumb]:bg-surface focus-visible:[&::-webkit-slider-thumb]:outline-2 focus-visible:[&::-webkit-slider-thumb]:outline-offset-2 focus-visible:[&::-webkit-slider-thumb]:outline-accent focus-visible:[&::-moz-range-thumb]:outline-2 focus-visible:[&::-moz-range-thumb]:outline-offset-2 focus-visible:[&::-moz-range-thumb]:outline-accent';

// The two-handle amount range (D-06..D-09). The handles are two native range inputs over the indexes
// of `stops`, so arrow keys work and the ladder (D-08) is the only thing that maps them to euros.
// Controlled: the draft lives in the filter sheet, nothing is stored here.
export function AmountRangeField({
  stops,
  value,
  onChange,
}: {
  stops: readonly number[];
  value: AmountRange;
  onChange(range: AmountRange): void;
}) {
  if (stops.length === 0) return null;
  const first = stops[0] as number;
  if (stops.length === 1) {
    return (
      <fieldset className="min-w-0 space-y-2 border-0 p-0">
        <legend className="text-sm leading-5 text-gray-600">{es.amountLegend}</legend>
        <p className="text-base tabular-nums">{formatAxisEur(first)}</p>
        <p className="text-sm text-gray-600">{es.amountAllSame}</p>
        {/* One stop leaves nothing to drag, so a range stored earlier can only be dropped here. */}
        {(value.min !== null || value.max !== null) && (
          <button
            type="button"
            onClick={() => onChange({ min: null, max: null })}
            className="min-h-11 -mx-2 cursor-pointer rounded px-2 text-sm font-semibold text-accent underline motion-safe:transition-colors hover:bg-gray-100 active:bg-gray-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
          >
            {es.amountClear}
          </button>
        )}
      </fieldset>
    );
  }
  const last = stops.length - 1;
  const [low, high] = fromRange(stops, value);
  // Stacking rule (RESEARCH Pitfall 3): the handle nearer the top end sits below the other one, so
  // two thumbs parked at the top can still be separated by dragging the min one left.
  const minOnTop = low > last / 2;
  return (
    <fieldset className="min-w-0 space-y-2 border-0 p-0">
      <legend className="text-sm leading-5 text-gray-600">{es.amountLegend}</legend>
      <p aria-hidden="true" className="flex justify-between text-base tabular-nums">
        <span>{formatAxisEur(stops[low] as number)}</span>
        <span>{formatAxisEur(stops[high] as number)}</span>
      </p>
      <div className="relative h-11">
        <span className="absolute inset-x-0 top-1/2 h-1 -translate-y-1/2 rounded-full bg-gray-200" />
        <span
          className="absolute top-1/2 h-1 -translate-y-1/2 rounded-full bg-accent"
          style={{ left: `${(low / last) * 100}%`, right: `${(1 - high / last) * 100}%` }}
        />
        <input
          type="range"
          min={0}
          max={last}
          step={1}
          value={low}
          aria-label={es.amountMin}
          aria-valuetext={formatAxisEur(stops[low] as number)}
          onChange={(event) => {
            // Only the moved side is rebuilt; the other bound stays exactly as stored, even when
            // it is no longer a stop (fromRange snaps it for display only). When the snapped index
            // and the raw bound disagree the handles could cross, so the other bound follows.
            const index = Math.min(Number(event.target.value), high);
            const min = index <= 0 ? null : (stops[index] as number);
            const max = value.max !== null && min !== null && min > value.max ? min : value.max;
            onChange({ min, max });
          }}
          className={`${THUMB_CLASS} ${minOnTop ? 'z-20' : 'z-10'}`}
        />
        <input
          type="range"
          min={0}
          max={last}
          step={1}
          value={high}
          aria-label={es.amountMax}
          aria-valuetext={formatAxisEur(stops[high] as number)}
          onChange={(event) => {
            const index = Math.max(Number(event.target.value), low);
            const max = index >= last ? null : (stops[index] as number);
            const min = value.min !== null && max !== null && max < value.min ? max : value.min;
            onChange({ min, max });
          }}
          className={`${THUMB_CLASS} ${minOnTop ? 'z-10' : 'z-20'}`}
        />
      </div>
    </fieldset>
  );
}
