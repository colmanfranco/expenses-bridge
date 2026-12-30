import { useEffect, useRef, useState } from 'react';
import { formatAge } from '../../domain/format.ts';
import { useNow } from '../../hooks/useNow.ts';
import { es } from '../../i18n/es.ts';

// D-21: the user chose to keep this 30 s button cooldown, together with the proxy's 30 s cache,
// to avoid Tricount 429s.
export const REFRESH_COOLDOWN_MS = 30_000;

type Props = {
  title: string;
  memberNames: string[];
  fetchedAt: string;
  isFetching: boolean;
  onRefresh(): void;
  onChange(): void;
  // Injectable clock for the age label; tests pass one because fake timers do not move Temporal.
  clock?: () => number;
};

// D-02 title and members, D-06 refresh and "Actualizado hace X", D-09 phone-first.
export function Header({
  title,
  memberNames,
  fetchedAt,
  isFetching,
  onRefresh,
  onChange,
  clock,
}: Props) {
  // The clock only drives the age label; the cooldown below does not depend on its ticks.
  const now = useNow(1_000, clock);
  const [coolingDown, setCoolingDown] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Re-enabling is a timeout scheduled at the press, so it lands exactly REFRESH_COOLDOWN_MS later
  // even when the press falls between two clock ticks.
  function refresh() {
    onRefresh();
    setCoolingDown(true);
    if (timer.current !== null) clearTimeout(timer.current);
    timer.current = setTimeout(() => setCoolingDown(false), REFRESH_COOLDOWN_MS);
  }

  useEffect(
    () => () => {
      if (timer.current !== null) clearTimeout(timer.current);
    },
    [],
  );

  return (
    <header className="space-y-1">
      <h1 className="text-2xl font-bold">{title}</h1>
      <p className="text-sm text-gray-600">{memberNames.join(' y ')}</p>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
        <button
          type="button"
          onClick={refresh}
          disabled={isFetching || coolingDown}
          title={coolingDown ? es.refreshCooldown : undefined}
          aria-label={coolingDown ? es.refreshCooldown : undefined}
          className="rounded border border-gray-300 px-2 py-1 disabled:opacity-50"
        >
          {es.refresh}
        </button>
        <span className="text-gray-600">{es.updated(formatAge(fetchedAt, now))}</span>
        <button type="button" onClick={onChange} className="text-blue-700 underline">
          {es.change}
        </button>
      </div>
    </header>
  );
}
