import { useEffect, useState } from 'react';

// Current time in ms, refreshed every `intervalMs`. A timer subscription is a legitimate effect.
export function useNow(intervalMs: number): number {
  const [now, setNow] = useState(Date.now);

  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), intervalMs);
    return () => clearInterval(id);
  }, [intervalMs]);

  return now;
}
