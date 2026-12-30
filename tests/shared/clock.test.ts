import { describe, expect, it } from 'vitest';
import { isoToMs, nowMs, toIsoInstant } from '../../shared/clock.ts';

describe('clock', () => {
  it('formats an instant with exactly three fractional digits', () => {
    expect(toIsoInstant(0)).toBe('1970-01-01T00:00:00.000Z');
    expect(toIsoInstant(1_798_538_400_001)).toBe('2026-12-29T10:00:00.001Z');
  });

  it('round-trips ISO text and milliseconds', () => {
    const iso = '2026-12-29T10:00:00.250Z';
    expect(toIsoInstant(isoToMs(iso))).toBe(iso);
  });

  it('reads offsets and a missing fraction the way an ISO parser does', () => {
    expect(isoToMs('2026-12-29T11:00:00+01:00')).toBe(isoToMs('2026-12-29T10:00:00Z'));
  });

  it('gives NaN for text that is not an instant', () => {
    expect(Number.isNaN(isoToMs('not a date'))).toBe(true);
    expect(Number.isNaN(isoToMs(''))).toBe(true);
  });

  it('reads the real clock in milliseconds', () => {
    const before = Temporal.Now.instant().epochMilliseconds;
    const read = nowMs();
    expect(read).toBeGreaterThanOrEqual(before);
    expect(Number.isInteger(read)).toBe(true);
  });
});
