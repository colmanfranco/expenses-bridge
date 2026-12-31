import { useId } from 'react';
import type { Period } from '../domain/filter.ts';
import { es } from '../i18n/es.ts';

// Each date is one bordered box: a small caption on top, the native value below. The focus ring
// sits on the box, so the input drops its own outline.
const DATE_BOX_CLASS =
  'flex min-h-11 min-w-0 flex-col justify-center rounded border border-gray-500 bg-surface px-3 py-0.5 hover:border-gray-900 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-accent';
const DATE_INPUT_CLASS =
  'min-h-6 w-full min-w-0 border-0 bg-transparent p-0 text-base leading-6 outline-none [&::-webkit-date-and-time-value]:text-left';

// The Desde / Hasta pair shared by the Gastos panel and the Resumen block (D-05): a fragment of two
// label boxes for the caller's grid. Controlled; each date guides the other through min / max, which
// only steers the native picker, so a start after the end can still be typed.
export function DateRangeFields({
  value,
  onChange,
}: {
  value: Period;
  onChange(period: Period): void;
}) {
  const fromId = useId();
  const toId = useId();
  return (
    <>
      <label htmlFor={fromId} className={DATE_BOX_CLASS}>
        <span className="text-sm leading-5 text-gray-600">{es.periodFrom}</span>
        <input
          id={fromId}
          type="date"
          value={value.from ?? ''}
          max={value.to ?? undefined}
          onChange={(event) => onChange({ ...value, from: event.target.value || null })}
          className={DATE_INPUT_CLASS}
        />
      </label>
      <label htmlFor={toId} className={DATE_BOX_CLASS}>
        <span className="text-sm leading-5 text-gray-600">{es.periodTo}</span>
        <input
          id={toId}
          type="date"
          value={value.to ?? ''}
          min={value.from ?? undefined}
          onChange={(event) => onChange({ ...value, to: event.target.value || null })}
          className={DATE_INPUT_CLASS}
        />
      </label>
    </>
  );
}
