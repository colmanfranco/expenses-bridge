import { describe, expect, it } from 'vitest';
import { isoToMs, toIsoInstant } from '../../shared/clock.ts';
import {
  dayLabel,
  formatAge,
  formatAxisEur,
  formatDelta,
  formatEur,
  formatShare,
  formatWholeEuros,
  monthLabel,
  monthName,
  shortMonth,
  updatedAt,
} from '../../src/domain/format.ts';

const NOW = isoToMs('2026-12-29T12:00:00.000Z');
const SECOND = 1_000;
const MINUTE = 60 * SECOND;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

function ago(ms: number): string {
  return toIsoInstant(NOW - ms);
}

// The domain does not own the "just now" text: the caller passes it (the UI passes es.justNow).
const JUST_NOW = 'justo ahora';

describe('formatAge', () => {
  it.each([
    ['30 s', 30 * SECOND, JUST_NOW],
    ['45 s', 45 * SECOND, JUST_NOW],
    ['59 999 ms', 59_999, JUST_NOW],
    ['60 000 ms', 60_000, 'hace 1 min'],
    ['5 min', 5 * MINUTE, 'hace 5 min'],
    ['59 min 59 s', 59 * MINUTE + 59 * SECOND, 'hace 59 min'],
    ['1 h 59 min', 1 * HOUR + 59 * MINUTE, 'hace 1 h'],
    ['2 h', 2 * HOUR, 'hace 2 h'],
    ['26 h', 26 * HOUR, 'ayer'],
    ['3 days', 3 * DAY, 'hace 3 d'],
  ])('%s gives "%s"', (_name, elapsedMs, expected) => {
    expect(formatAge(ago(elapsedMs), NOW, JUST_NOW)).toBe(expected);
  });

  it('treats a timestamp in the future as just now', () => {
    expect(formatAge(toIsoInstant(NOW + 5 * MINUTE), NOW, JUST_NOW)).toBe(JUST_NOW);
  });

  it('treats an unparseable timestamp as just now', () => {
    expect(formatAge('not a date', NOW, JUST_NOW)).toBe(JUST_NOW);
  });

  it('never reads "hace 0 min"', () => {
    for (let ms = 0; ms <= 2 * HOUR; ms += 997) {
      expect(formatAge(ago(ms), NOW, JUST_NOW)).not.toContain('hace 0');
    }
  });
});

describe('formatEur', () => {
  it.each([
    [123_450, '1.234,50\u00a0€'],
    [1_234_550, '12.345,50\u00a0€'],
    [5, '0,05\u00a0€'],
    [0, '0,00\u00a0€'],
    [-5, '-0,05\u00a0€'],
    [-123_450, '-1.234,50\u00a0€'],
  ])('%i gives %j', (minor, expected) => {
    expect(formatEur(minor)).toBe(expected);
  });
});

describe('updatedAt', () => {
  const MADRID = 'Europe/Madrid';
  // 2026-12-29 16:42 UTC is 17:42 in Madrid (UTC+1 in winter).
  const FETCHED = '2026-12-29T16:42:00.000Z';

  it('gives only the time when the fetch was today in the zone', () => {
    const now = isoToMs('2026-12-29T20:00:00.000Z');
    expect(updatedAt(FETCHED, now, MADRID)).toEqual({ day: null, time: '17:42' });
  });

  it('adds the day when the fetch was on another day', () => {
    const now = isoToMs('2026-12-30T08:00:00.000Z');
    expect(updatedAt(FETCHED, now, MADRID)).toEqual({ day: '29 dic', time: '17:42' });
  });

  it('pads the hour and minute to two digits', () => {
    const now = isoToMs('2026-12-29T20:00:00.000Z');
    expect(updatedAt('2026-12-29T07:05:00.000Z', now, MADRID)).toEqual({
      day: null,
      time: '08:05',
    });
  });

  it('decides today in the given zone, not in UTC', () => {
    // 23:30 UTC on the 29th is already the 30th in Madrid; 00:10 UTC on the 30th is too.
    const fetched = '2026-12-29T23:30:00.000Z';
    const now = isoToMs('2026-12-30T00:10:00.000Z');
    expect(updatedAt(fetched, now, MADRID)).toEqual({ day: null, time: '00:30' });
    expect(updatedAt(fetched, now, 'UTC')).toEqual({ day: '29 dic', time: '23:30' });
  });

  it('degrades to an unknown time on an unparseable instant instead of throwing', () => {
    const now = isoToMs('2026-12-29T20:00:00.000Z');
    expect(updatedAt('not a date', now, MADRID)).toEqual({ day: null, time: '--:--' });
  });
});

describe('monthLabel and dayLabel', () => {
  it('names the month and year without "de"', () => {
    expect(monthLabel('2026-12')).toBe('diciembre 2026');
    expect(monthLabel('2025-05')).toBe('mayo 2025');
  });

  it('names the month alone', () => {
    expect(monthName('2026-12')).toBe('diciembre');
    expect(monthName('2025-05')).toBe('mayo');
    expect(monthName('2026-01')).toBe('enero');
  });

  it('writes a short day label', () => {
    expect(dayLabel('2026-12-29')).toBe('29 dic');
    expect(dayLabel('2025-05-07')).toBe('7 may');
  });

  it('does not move with the process time zone', () => {
    const original = process.env.TZ;
    try {
      for (const zone of ['Pacific/Kiritimati', 'Pacific/Pago_Pago']) {
        process.env.TZ = zone;
        expect(monthLabel('2026-12')).toBe('diciembre 2026');
        expect(monthName('2026-12')).toBe('diciembre');
        expect(dayLabel('2026-12-01')).toBe('1 dic');
      }
    } finally {
      if (original === undefined) delete process.env.TZ;
      else process.env.TZ = original;
    }
  });
});

describe('formatDelta', () => {
  it.each([
    [0.25, '+25 %'],
    [-0.034, '-3,4 %'],
    [0, '0 %'],
    [0.1, '+10 %'],
    [0.0999, '+10 %'],
    [0.034, '+3,4 %'],
    [-0.5, '-50 %'],
  ])('prints %s as %s', (ratio, text) => {
    // Intl puts a non-breaking space before the percent sign and a real minus sign.
    expect(formatDelta(ratio).replace(/\u00a0/g, ' ')).toBe(text);
  });
});

describe('chart axis formats', () => {
  it('prints whole euros with a thousands separator', () => {
    expect(formatAxisEur(150000)).toBe('1.500\u00a0€');
    expect(formatAxisEur(1000000)).toBe('10.000\u00a0€');
    expect(formatAxisEur(0)).toBe('0\u00a0€');
  });

  it('prints whole euros with grouping and no symbol', () => {
    expect(formatWholeEuros(2000)).toBe('20');
    expect(formatWholeEuros(150000)).toBe('1.500');
    expect(formatWholeEuros(1250000)).toBe('12.500');
  });

  it('prints a short month, with a two-digit year when asked', () => {
    expect(shortMonth('2026-01', true)).toBe('ene 26');
    expect(shortMonth('2026-02', false)).toBe('feb');
    expect(shortMonth('2025-09', true)).toBe('sept 25');
  });
});

describe('formatShare', () => {
  // Intl puts a non-breaking space before the percent sign.
  const text = (value: number | null) => formatShare(value).replace(/\u00a0/g, ' ');

  it('prints below one percent as <1 % and exactly one percent as 1 %', () => {
    expect(text(0.0099)).toBe('<1 %');
    expect(formatShare(0.01).replace(/\u00a0/g, ' ')).toBe('1 %');
  });

  it('prints zero, null (a zero Total) and an ordinary share', () => {
    expect(text(0)).toBe('0 %');
    expect(text(null)).toBe('—');
    expect(text(0.58)).toBe('58 %');
  });
});
