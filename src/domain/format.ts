import { isoToMs } from '../../shared/clock.ts';

const relative = new Intl.RelativeTimeFormat('es', { numeric: 'auto', style: 'short' });

const MINUTE_MS = 60_000;
const HOUR_MS = 60 * MINUTE_MS;
const DAY_MS = 24 * HOUR_MS;

// Age of data as a Spanish label ("hace 2 h"), floored. The seconds band ends exactly where the
// minutes band starts, so no non-negative age reads "hace 0 min". Pure: the caller passes the clock
// and the text for "less than a minute" (es.justNow), so the domain holds no UI string.
export function formatAge(fromIso: string, nowMs: number, justNow: string): string {
  const elapsed = nowMs - isoToMs(fromIso);
  // Also catches NaN (unparseable date) and a timestamp in the future.
  if (!(elapsed >= MINUTE_MS)) return justNow;
  if (elapsed < HOUR_MS) return relative.format(-Math.floor(elapsed / MINUTE_MS), 'minute');
  if (elapsed < DAY_MS) return relative.format(-Math.floor(elapsed / HOUR_MS), 'hour');
  return relative.format(-Math.floor(elapsed / DAY_MS), 'day');
}

// es-ES leaves four-digit numbers ungrouped unless asked (Pitfall 3); a non-breaking space
// precedes the euro sign.
const eur = new Intl.NumberFormat('es-ES', {
  style: 'currency',
  currency: 'EUR',
  useGrouping: 'always',
});

// Minor units to text through an exact decimal string, so no float division is involved.
export function formatEur(minor: number): string {
  const abs = Math.abs(minor);
  const sign = minor < 0 ? '-' : '';
  const decimal = `${sign}${Math.trunc(abs / 100)}.${String(abs % 100).padStart(2, '0')}`;
  return eur.format(decimal as `${number}`);
}

// The long es-ES month name alone ('diciembre'). A PlainDate (ISO calendar) formats without any
// time zone.
export function monthName(yearMonth: string): string {
  const { year, month } = Temporal.PlainYearMonth.from(yearMonth);
  return Temporal.PlainDate.from({ year, month, day: 1 }).toLocaleString('es-ES', {
    month: 'long',
  });
}

// Month name plus the year ('diciembre 2026'): the long month-and-year pattern of es-ES reads
// 'diciembre de 2026' (Pitfall 4).
export function monthLabel(yearMonth: string): string {
  return `${monthName(yearMonth)} ${Temporal.PlainYearMonth.from(yearMonth).year}`;
}

// 'YYYY-MM-DD' as '29 dic'.
export function dayLabel(day: string): string {
  return Temporal.PlainDate.from(day).toLocaleString('es-ES', { day: 'numeric', month: 'short' });
}

// 'YYYY-MM-DD' as '29/12/2025' (dd/mm/aaaa). Text only: no Date, so no time zone is involved.
export function numericDay(day: string): string {
  const [year, month, date] = day.split('-');
  return `${date}/${month}/${year}`;
}

// When the data was fetched, in a time zone (the local one by default): the time alone when that
// was today there ('17:42'), plus the day otherwise ('28 dic'). Pure: the caller passes the clock.
// An unparseable instant gives an unknown time ('--:--'), the way formatAge treats it as unknown.
export function updatedAt(
  fromIso: string,
  nowMs: number,
  timeZone: string = Temporal.Now.timeZoneId(),
): { day: string | null; time: string } {
  const fromMs = isoToMs(fromIso);
  if (Number.isNaN(fromMs)) return { day: null, time: '--:--' };
  const at = Temporal.Instant.fromEpochMilliseconds(fromMs).toZonedDateTimeISO(timeZone);
  const today = Temporal.Instant.fromEpochMilliseconds(nowMs).toZonedDateTimeISO(timeZone);
  // Built by hand: es-ES drops the leading zero of the hour at midnight ('0:30').
  const time = `${String(at.hour).padStart(2, '0')}:${String(at.minute).padStart(2, '0')}`;
  const date = at.toPlainDate();
  return { day: date.equals(today.toPlainDate()) ? null : dayLabel(date.toString()), time };
}

// A signed share of change, es-ES ('+12 %', '-3 %', '0 %'): one decimal below 10 %, none above.
const deltaFine = new Intl.NumberFormat('es-ES', {
  style: 'percent',
  signDisplay: 'exceptZero',
  maximumFractionDigits: 1,
});
const deltaWhole = new Intl.NumberFormat('es-ES', {
  style: 'percent',
  signDisplay: 'exceptZero',
  maximumFractionDigits: 0,
});

export function formatDelta(ratio: number): string {
  return (Math.abs(ratio) < 0.1 ? deltaFine : deltaWhole).format(ratio);
}

// Y-axis amounts in whole euros ('1.500 €'); grouping is forced because es-ES leaves four-digit
// numbers ungrouped (Pitfall 3). Chart ticks only: amounts shown as figures use formatEur.
const axisEur = new Intl.NumberFormat('es-ES', {
  style: 'currency',
  currency: 'EUR',
  maximumFractionDigits: 0,
  useGrouping: 'always',
});

export function formatAxisEur(minor: number): string {
  return axisEur.format(minor / 100);
}

// 'YYYY-MM' as 'ene' or, with the year, 'ene 26' (two-digit year). A trailing period, if the
// runtime adds one, is dropped.
export function shortMonth(yearMonth: string, withYear: boolean): string {
  return Temporal.PlainYearMonth.from(yearMonth)
    .toPlainDate({ day: 1 })
    .toLocaleString('es-ES', withYear ? { month: 'short', year: '2-digit' } : { month: 'short' })
    .replace('.', '');
}

// A share of a total as es-ES text ('58 %'; the non-breaking space comes from Intl). Strictly between
// 0 and 1 % it reads '<1 %' so a small category is never shown as 0 %; null (a Total of 0) is '—'.
const sharePercent = new Intl.NumberFormat('es-ES', { style: 'percent' });

export function formatShare(value: number | null): string {
  if (value === null) return '—';
  if (value > 0 && value < 0.01) return `<${sharePercent.format(0.01)}`;
  return sharePercent.format(value);
}

// Whole euros with grouping and no symbol ('1.500'), for the amount range parts of a summary line;
// the caller adds ' €'. Grouping is forced for the same reason as formatAxisEur.
const wholeEuros = new Intl.NumberFormat('es-ES', {
  maximumFractionDigits: 0,
  useGrouping: 'always',
});

export function formatWholeEuros(minor: number): string {
  return wholeEuros.format(minor / 100);
}
