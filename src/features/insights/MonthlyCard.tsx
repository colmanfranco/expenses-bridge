import { type KeyboardEvent, useState } from 'react';
import { Bar, BarChart, LabelList, usePlotArea, XAxis, YAxis } from 'recharts';
import type { Category } from '../../domain/categories.ts';
import {
  formatAxisEur,
  formatEur,
  monthLabel,
  monthName,
  shortMonth,
} from '../../domain/format.ts';
import {
  type MonthBucket,
  type MonthStatus,
  type YearSlot,
  yearSlots,
} from '../../domain/insights.ts';
import { es } from '../../i18n/es.ts';
import { ChevronLeftIcon, ChevronRightIcon } from '../../ui/icons.tsx';
import { fadeOpacity, sentence, TICK } from './chartParts.tsx';
import { MonthSheet } from './MonthSheet.tsx';

// Room to the right of the plot area for the amount label at the end of the longest bar.
const LABEL_ROOM = 72;

// The same step button as the month sheet's stepper.
const STEP_BUTTON =
  'inline-flex size-11 shrink-0 cursor-pointer items-center justify-center rounded motion-safe:transition-colors enabled:hover:bg-gray-100 enabled:active:bg-gray-200 disabled:opacity-50 disabled:cursor-not-allowed focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent';

type BarBox = { x?: number; y?: number; width?: number; height?: number };

// A slot is running from the current month on, whatever the axis says, so a month the axis does not
// reach is still marked.
function slotStatus(slot: YearSlot, current: string): MonthStatus {
  return slot.month === current ? 'running' : (slot.bucket?.status ?? 'full');
}

// One <rect> per datum. Class names are literals, never assembled from data (T-03-02); `month` is a
// 'YYYY-MM' key built by Temporal and `year` a number.
function YearRect({
  x = 0,
  y = 0,
  width = 0,
  height = 0,
  year,
  month,
  opacity,
  tone,
}: BarBox & { year: number; month: string; opacity: number; tone: 'a' | 'b' }) {
  if (width <= 0) return null;
  return (
    <rect
      x={x}
      y={y}
      width={width}
      height={height}
      data-year={String(year)}
      data-month={month}
      className={tone === 'a' ? 'fill-year-a' : 'fill-year-b'}
      opacity={opacity}
    />
  );
}

// The amount at the end of a bar as whole euros; a zero month draws no label (D-15). Literal
// classes (text-base 16px, or text-sm 14px when two years are compared), never built from data.
function BarEndLabel({
  x,
  y,
  width,
  height,
  value,
  small,
}: {
  small: boolean;
  x?: number | string;
  y?: number | string;
  width?: number | string;
  height?: number | string;
  value?: unknown;
}) {
  const total = Number(value);
  if (!(total > 0)) return null;
  return (
    <text
      x={Number(x ?? 0) + Number(width ?? 0) + 5}
      y={Number(y ?? 0) + Number(height ?? 0) / 2}
      dy="0.355em"
      textAnchor="start"
      data-bar-label=""
      className={small ? 'fill-gray-900 text-sm' : 'fill-gray-900 text-base'}
    >
      {formatAxisEur(total)}
    </text>
  );
}

// One transparent keyboard button per row with data, over the whole row so the end label is inside.
// In compare mode a second button sits on top of the lower half of the compare bar and opens the
// compare year's month (D-18); a tap anywhere else on the row opens the main year's month. Each rect
// carries its own month in its handlers: a tap never reads the chart-level click index, which goes
// stale on touch (RESEARCH Pitfall 1).
function YearHits({
  slots,
  compareSlots,
  max,
  current,
  onOpen,
}: {
  slots: readonly YearSlot[];
  compareSlots: readonly YearSlot[] | null;
  max: number;
  current: string;
  onOpen(month: string): void;
}) {
  const area = usePlotArea();
  if (area === undefined) return null;
  const band = area.height / slots.length;
  // An SVG rect cannot be a <button>; role, tabIndex and key handling make it one.
  const hitProps = (slot: YearSlot, total: number) => ({
    role: 'button',
    tabIndex: 0,
    'aria-label': es.monthBarLabel(
      monthLabel(slot.month),
      formatEur(total),
      slotStatus(slot, current) === 'running',
    ),
    className:
      'cursor-pointer fill-transparent outline-none active:fill-gray-500/20 focus-visible:stroke-accent focus-visible:stroke-2',
    onClick: () => onOpen(slot.month),
    onKeyDown: (event: KeyboardEvent<SVGRectElement>) => {
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        onOpen(slot.month);
      }
    },
  });
  return (
    <g>
      {slots.map((slot, index) => {
        if (slot.bucket === null) return null;
        return (
          <rect
            key={slot.month}
            {...hitProps(slot, slot.bucket.totalMinor)}
            x={area.x}
            y={area.y + index * band}
            width={area.width + LABEL_ROOM}
            height={band}
          />
        );
      })}
      {compareSlots?.map((slot, index) => {
        const total = slot.bucket?.totalMinor ?? 0;
        if (total <= 0) return null;
        return (
          <rect
            key={slot.month}
            {...hitProps(slot, total)}
            x={area.x}
            y={area.y + index * band + band / 2}
            width={(total / max) * area.width}
            height={band / 2}
          />
        );
      })}
    </g>
  );
}

// Gasto por mes (INS-01): the 12 months of one year as horizontal one-colour bars, Ene at the top.
// Chart data keys are the literals 'label' and 'a' (T-03-01). The year only picks which 12 slots of
// the already filtered month axis are drawn (D-05); the MonthSheet keeps the whole axis.
export function MonthlyCard({
  months,
  year,
  years,
  compareYear,
  onYear,
  onCompare,
  today,
  custom,
  onMonthDrill,
}: {
  months: readonly MonthBucket[];
  year: number;
  years: readonly number[];
  compareYear: number | null;
  onYear(year: number): void;
  onCompare(year: number | null): void;
  today: string;
  custom: readonly Category[];
  onMonthDrill(month: string): void;
}) {
  const [openMonth, setOpenMonth] = useState<string | null>(null);
  if (months.length === 0) return null;

  const current = today.slice(0, 7);
  const slots = yearSlots(months, year);
  const compareSlots = compareYear === null ? null : yearSlots(months, compareYear);
  const rows = slots.map((slot, index) => ({
    label: shortMonth(slot.month, false),
    a: slot.bucket?.totalMinor ?? 0,
    b: compareSlots?.[index]?.bucket?.totalMinor ?? 0,
  }));
  // One shared maximum for both series, so the two years are drawn to the same scale.
  const largest = Math.max(...rows.map((row) => Math.max(row.a, row.b)));
  const max = Math.max(1, largest);
  const compareHasSpending = rows.some((row) => row.b > 0);
  const barSize = compareYear === null ? 20 : 14;

  const yearIndex = years.indexOf(year);
  const before = years[yearIndex - 1];
  const after = years[yearIndex + 1];

  // One sentence per incomplete month drawn for the shown year, in month order, then the faded note.
  const caption = slots.flatMap((slot) => {
    if (slot.bucket === null) return [];
    const status = slotStatus(slot, current);
    return status === 'running'
      ? [sentence(es.monthRunning(monthName(slot.month)))]
      : status === 'cut'
        ? [sentence(es.monthCut(monthName(slot.month)))]
        : [];
  });

  return (
    <section className="rounded-lg border border-gray-300 bg-surface p-4">
      <h2 className="text-lg font-semibold leading-tight">{es.monthlyTitle}</h2>
      <div className="mt-2 flex items-center justify-between gap-2">
        <button
          type="button"
          aria-label={es.prevYear}
          disabled={before === undefined}
          onClick={() => before !== undefined && onYear(before)}
          className={STEP_BUTTON}
        >
          <ChevronLeftIcon />
        </button>
        <span aria-live="polite" className="text-lg font-semibold tabular-nums">
          {year}
        </span>
        <button
          type="button"
          aria-label={es.nextYear}
          disabled={after === undefined}
          onClick={() => after !== undefined && onYear(after)}
          className={STEP_BUTTON}
        >
          <ChevronRightIcon />
        </button>
      </div>
      {years.length > 1 && (
        <label className="mt-2 flex items-center justify-between gap-3 text-sm text-gray-600">
          {es.compareWith}
          <select
            value={compareYear ?? ''}
            onChange={(event) =>
              onCompare(event.target.value === '' ? null : Number(event.target.value))
            }
            className="min-h-11 min-w-0 cursor-pointer rounded border border-gray-500 bg-surface px-3 text-base text-gray-900 hover:border-gray-900"
          >
            <option value="">{es.compareNone}</option>
            {[...years]
              .reverse()
              .filter((candidate) => candidate !== year)
              .map((candidate) => (
                <option key={candidate} value={candidate}>
                  {candidate}
                </option>
              ))}
          </select>
        </label>
      )}
      {compareYear !== null && largest > 0 && (
        <p className="mt-2 flex gap-4 text-sm">
          <span className="inline-flex items-center gap-1">
            <span aria-hidden="true" className="size-3 rounded-sm bg-year-a" />
            {year}
          </span>
          <span className="inline-flex items-center gap-1">
            <span aria-hidden="true" className="size-3 rounded-sm bg-year-b" />
            {compareYear}
            {!compareHasSpending && ` · ${es.compareEmpty}`}
          </span>
        </p>
      )}
      {largest === 0 ? (
        <p className="mt-3 text-sm text-gray-600">{es.yearEmpty(year)}</p>
      ) : (
        // biome-ignore lint/a11y/useSemanticElements: a fieldset is a form control group; this names a chart whose rows are the buttons.
        <div role="group" aria-label={es.yearChartLabel(year, compareYear)} className="mt-3 h-108">
          <BarChart
            layout="vertical"
            responsive
            width="100%"
            height={432}
            data={rows}
            accessibilityLayer={false}
            barGap={2}
            margin={{ top: 0, right: LABEL_ROOM, bottom: 0, left: 0 }}
          >
            <XAxis type="number" hide domain={[0, max]} />
            <YAxis
              type="category"
              dataKey="label"
              width={48}
              interval={0}
              tick={TICK}
              tickLine={false}
              axisLine={false}
            />
            <Bar
              dataKey="a"
              barSize={barSize}
              isAnimationActive={false}
              shape={(props) => {
                const slot = slots[props.index];
                return (
                  <YearRect
                    {...props}
                    tone="a"
                    year={year}
                    month={slot?.month ?? ''}
                    opacity={slot === undefined ? 1 : fadeOpacity(slotStatus(slot, current))}
                  />
                );
              }}
            >
              <LabelList
                dataKey="a"
                position="right"
                content={(props) => <BarEndLabel {...props} small={compareYear !== null} />}
              />
            </Bar>
            {compareYear !== null && (
              <Bar
                dataKey="b"
                barSize={barSize}
                isAnimationActive={false}
                shape={(props) => {
                  const slot = compareSlots?.[props.index];
                  return (
                    <YearRect
                      {...props}
                      tone="b"
                      year={compareYear}
                      month={slot?.month ?? ''}
                      opacity={slot === undefined ? 1 : fadeOpacity(slotStatus(slot, current))}
                    />
                  );
                }}
              >
                <LabelList
                  dataKey="b"
                  position="right"
                  content={(props) => <BarEndLabel {...props} small />}
                />
              </Bar>
            )}
            <YearHits
              slots={slots}
              compareSlots={compareSlots}
              max={max}
              current={current}
              onOpen={setOpenMonth}
            />
          </BarChart>
        </div>
      )}
      {caption.length > 0 && (
        <p className="mt-3 text-sm text-gray-600">{[...caption, es.fadedMonthsNote].join(' ')}</p>
      )}
      {openMonth !== null && (
        <MonthSheet
          months={months}
          month={openMonth}
          custom={custom}
          onStep={setOpenMonth}
          onSeeExpenses={(month) => {
            setOpenMonth(null);
            onMonthDrill(month);
          }}
          onClose={() => setOpenMonth(null)}
        />
      )}
    </section>
  );
}
