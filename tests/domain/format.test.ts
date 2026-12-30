import { describe, expect, it } from 'vitest';
import { isoToMs, toIsoInstant } from '../../shared/clock.ts';
import { formatAge } from '../../src/domain/format.ts';

const NOW = isoToMs('2026-12-29T12:00:00.000Z');
const SECOND = 1_000;
const MINUTE = 60 * SECOND;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

function ago(ms: number): string {
  return toIsoInstant(NOW - ms);
}

describe('formatAge', () => {
  it.each([
    ['30 s', 30 * SECOND, 'hace unos segundos'],
    ['45 s', 45 * SECOND, 'hace unos segundos'],
    ['59 999 ms', 59_999, 'hace unos segundos'],
    ['60 000 ms', 60_000, 'hace 1 min'],
    ['5 min', 5 * MINUTE, 'hace 5 min'],
    ['59 min 59 s', 59 * MINUTE + 59 * SECOND, 'hace 59 min'],
    ['1 h 59 min', 1 * HOUR + 59 * MINUTE, 'hace 1 h'],
    ['2 h', 2 * HOUR, 'hace 2 h'],
    ['26 h', 26 * HOUR, 'ayer'],
    ['3 days', 3 * DAY, 'hace 3 d'],
  ])('%s gives "%s"', (_name, elapsedMs, expected) => {
    expect(formatAge(ago(elapsedMs), NOW)).toBe(expected);
  });

  it('treats a timestamp in the future as just now', () => {
    expect(formatAge(toIsoInstant(NOW + 5 * MINUTE), NOW)).toBe('hace unos segundos');
  });

  it('never reads "hace 0 min"', () => {
    for (let ms = 0; ms <= 2 * HOUR; ms += 997) {
      expect(formatAge(ago(ms), NOW)).not.toContain('hace 0');
    }
  });
});
