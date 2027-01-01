import { type ReactNode, useRef, useState } from 'react';
import { nowMs } from '../../../shared/clock.ts';
import { formatEur, updatedAt } from '../../domain/format.ts';
import { es } from '../../i18n/es.ts';
import { browserStorage } from '../../storage/browserStorage.ts';
import {
  applyTheme,
  nextTheme,
  readTheme,
  saveTheme,
  type ThemeMode,
} from '../../storage/theme.ts';
import { ArrowLeftIcon, MonitorIcon, MoonIcon, SunIcon } from '../../ui/icons.tsx';

// D-21: the user chose to keep this 30 s button cooldown, together with the proxy's 30 s cache,
// to avoid Tricount 429s.
export const REFRESH_COOLDOWN_MS = 30_000;

type Props = {
  title: string;
  fetchedAt: string;
  isFetching: boolean;
  onRefresh(): void;
  onChange(): void;
  totalSpentMinor: number;
  incomeExcludedCount: number;
  warnings: { unreadable: number; unknownStatus: number };
  // Extra controls in a row under the title row.
  actions?: ReactNode;
  // Injectable clock for the update time and the cooldown; tests pass one because fake timers do not
  // move Temporal.
  clock?: () => number;
};

const THEME_ICONS = { system: MonitorIcon, light: SunIcon, dark: MoonIcon } as const;

// D-22: cycles Sistema, Claro, Oscuro. The click handler writes the attribute and the device-only
// key; the initial mode was already applied before first paint by the inline script in index.html.
function ThemeButton() {
  const [mode, setMode] = useState<ThemeMode>(() => readTheme(browserStorage));
  const next = nextTheme(mode);
  const ModeIcon = THEME_ICONS[mode];

  function cycle() {
    applyTheme(document.documentElement, next);
    saveTheme(browserStorage, next);
    setMode(next);
  }

  return (
    <button
      type="button"
      onClick={cycle}
      aria-label={es.themeLabel(es.themeModes[mode], es.themeModes[next])}
      className="inline-flex min-h-11 min-w-11 shrink-0 cursor-pointer items-center justify-center rounded border border-gray-300 motion-safe:transition-colors hover:bg-gray-100 active:bg-gray-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
    >
      <ModeIcon />
    </button>
  );
}

// D-02 title, D-06 refresh and the time of the last update, D-09 phone-first.
export function Header({
  title,
  fetchedAt,
  isFetching,
  onRefresh,
  onChange,
  totalSpentMinor,
  incomeExcludedCount,
  warnings,
  actions,
  clock,
}: Props) {
  const readClock = clock ?? nowMs;
  const [lastRefreshAt, setLastRefreshAt] = useState<number | null>(null);
  const [tooSoon, setTooSoon] = useState(false);
  const hintTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const updated = updatedAt(fetchedAt, readClock());

  // The cooldown is judged at the press, against the time of the previous accepted press. A press
  // inside the window does not refresh and shows a hint instead; the hint is hidden by one timeout set
  // in this handler (not an effect) that fires when the window ends, so it never outlives the cooldown.
  function refresh() {
    const now = readClock();
    if (hintTimer.current !== null) clearTimeout(hintTimer.current);
    hintTimer.current = null;
    if (lastRefreshAt !== null && now - lastRefreshAt < REFRESH_COOLDOWN_MS) {
      setTooSoon(true);
      hintTimer.current = setTimeout(
        () => setTooSoon(false),
        REFRESH_COOLDOWN_MS - (now - lastRefreshAt),
      );
      return;
    }
    setTooSoon(false);
    setLastRefreshAt(now);
    onRefresh();
  }

  const updatedText =
    updated.day === null ? es.updatedToday(updated.time) : es.updatedOn(updated.day, updated.time);

  return (
    <header className="space-y-1">
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={onChange}
          className="-ml-2 inline-flex min-h-11 items-center gap-1 rounded px-2 text-sm text-gray-600 cursor-pointer motion-safe:transition-colors hover:bg-gray-100 hover:text-gray-900 active:bg-gray-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
        >
          <ArrowLeftIcon />
          {es.back}
        </button>
        <div className="flex min-w-0 items-center gap-2">
          <span
            title={updatedText}
            className="min-w-0 truncate whitespace-nowrap text-sm text-gray-600"
          >
            {updatedText}
          </span>
          <button
            type="button"
            onClick={refresh}
            disabled={isFetching}
            className="shrink-0 whitespace-nowrap rounded border border-gray-300 px-2 py-1 text-sm enabled:cursor-pointer motion-safe:transition-colors enabled:hover:bg-gray-100 enabled:active:bg-gray-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:opacity-50"
          >
            <span aria-hidden="true">{es.refreshGlyph}</span>{' '}
            {/* Icon only on phones so Volver, the update time and the button fit on one row; the label stays the accessible name. */}
            <span className="sr-only sm:not-sr-only">{es.refresh}</span>
          </button>
          <ThemeButton />
        </div>
      </div>
      <div className="min-w-0">
        <h1 className="text-2xl font-semibold wrap-break-word">{title}</h1>
        <p className="text-lg font-semibold">{es.totalSpent(formatEur(totalSpentMinor))}</p>
        {incomeExcludedCount >= 1 && (
          <p className="text-sm text-gray-600">{es.incomeExcluded(incomeExcludedCount)}</p>
        )}
      </div>
      {tooSoon && (
        <p role="status" className="text-sm text-amber-800">
          {es.refreshCooldown}
        </p>
      )}
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
      {warnings.unreadable > 0 && (
        <p className="text-sm text-amber-800">{es.unreadableWarning(warnings.unreadable)}</p>
      )}
      {warnings.unknownStatus > 0 && (
        <p className="text-sm text-amber-800">{es.unknownStatusWarning(warnings.unknownStatus)}</p>
      )}
    </header>
  );
}
