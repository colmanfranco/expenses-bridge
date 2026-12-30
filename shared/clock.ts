// The one place that reads the clock and converts between epoch milliseconds and ISO instants,
// through Temporal. Server code uses the native Temporal of Node 26; the browser gets the same API
// from src/main.tsx (native, or a lazily loaded polyfill). Callers inject `nowMs` where a test needs
// to control time, because fake timers do not move Temporal.Now.

export function nowMs(): number {
  return Temporal.Now.instant().epochMilliseconds;
}

// Always three fractional digits ('2026-12-29T10:00:00.000Z'), the shape Date#toISOString gave the
// wire format, so snapshots and persisted entries written before Temporal stay identical.
export function toIsoInstant(ms: number): string {
  return Temporal.Instant.fromEpochMilliseconds(ms).toString({ fractionalSecondDigits: 3 });
}

// NaN for anything that is not an ISO instant with an offset, so callers can treat it as unknown.
export function isoToMs(iso: string): number {
  try {
    return Temporal.Instant.from(iso).epochMilliseconds;
  } catch {
    return Number.NaN;
  }
}

// The current plain date of the system time zone as 'YYYY-MM-DD'. Read once by the list screen and
// injected into the pure filter code, which never reads the clock itself.
export function todayIso(): string {
  return Temporal.Now.plainDateISO().toString();
}
