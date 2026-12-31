import { formatEur } from '../../domain/format.ts';
import type { monthStats } from '../../domain/insights.ts';
import { es } from '../../i18n/es.ts';

// One non-interactive tile: label, value, sub-line. `min-w-0` and `wrap-break-word` let a long
// figure wrap inside the tile instead of overflowing it.
function Tile({
  label,
  value,
  sub,
  large = false,
  wide = false,
}: {
  label: string;
  value: string;
  sub: string;
  large?: boolean;
  wide?: boolean;
}) {
  return (
    <div className={`min-w-0 rounded-lg bg-gray-50 p-3${wide ? ' col-span-2 sm:col-span-4' : ''}`}>
      <p className="text-sm text-gray-600">{label}</p>
      <p
        className={`tabular-nums font-semibold leading-tight wrap-break-word text-gray-900 ${large ? 'text-2xl' : 'text-lg'}`}
      >
        {value}
      </p>
      <p className="text-sm text-gray-600">{sub}</p>
    </div>
  );
}

// The stats row under the Resumen filters (D-07). Every figure arrives already derived from the one
// counted row set; amounts are formatted once, here.
export function StatsRow({
  totalMinor,
  count,
  stats,
}: {
  totalMinor: number;
  count: number;
  stats: ReturnType<typeof monthStats>;
}) {
  const { fullCount, averageMinor, medianMinor } = stats;
  return (
    <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
      <Tile
        wide
        large
        label={es.statTotal}
        value={formatEur(totalMinor)}
        sub={es.statCount(count)}
      />
      <Tile
        label={es.statAverage}
        value={averageMinor === null ? es.notAvailable : formatEur(averageMinor)}
        sub={averageMinor === null ? es.naNoFullMonth : es.fullMonths(fullCount)}
      />
      <Tile
        label={es.statMedian}
        value={medianMinor === null ? es.notAvailable : formatEur(medianMinor)}
        sub={medianMinor === null ? es.naNoFullMonth : es.medianOf(fullCount)}
      />
    </div>
  );
}
