import { useId } from 'react';

// Radio-based segmented control (UI-SPEC "Segmented control"): native radios give arrow-key
// navigation and a group name. Labels are untrusted text in places: React text nodes and the
// aria-label attribute only.
export function SegmentedControl<T extends string>({
  legend,
  value,
  options,
  onChange,
  className = '',
}: {
  legend: string;
  value: T;
  options: readonly { value: T; label: string }[];
  onChange(value: T): void;
  className?: string;
}) {
  const name = useId();
  return (
    <fieldset
      className={`inline-flex rounded-lg border border-gray-300 bg-gray-100 p-1 ${className}`}
    >
      <legend className="sr-only">{legend}</legend>
      {options.map((option) => {
        const selected = option.value === value;
        return (
          <label
            key={option.value}
            className={`flex min-h-11 min-w-0 flex-1 items-center justify-center rounded-md px-3 text-sm font-semibold has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-accent ${
              selected
                ? 'bg-accent text-on-accent'
                : 'cursor-pointer text-gray-900 motion-safe:transition-colors hover:bg-gray-200 active:bg-gray-300'
            }`}
          >
            <input
              type="radio"
              name={name}
              className="sr-only"
              checked={selected}
              aria-label={option.label}
              onChange={() => onChange(option.value)}
            />
            <span className="truncate">{option.label}</span>
          </label>
        );
      })}
    </fieldset>
  );
}
