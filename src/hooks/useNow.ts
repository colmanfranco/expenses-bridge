import { useEffect, useState } from 'react';
import { nowMs } from '../../shared/clock.ts';

// Current time in ms, refreshed every `intervalMs`. A timer subscription is a legitimate effect.
// `clock` is injectable because fake timers do not move Temporal.Now.
export function useNow(intervalMs: number, clock: () => number = nowMs): number {
  const [now, setNow] = useState(clock);

  useEffect(() => {
    const id = setInterval(() => setNow(clock()), intervalMs);
    return () => clearInterval(id);
  }, [intervalMs, clock]);

  return now;
}
