import { type SubmitEvent, useId, useState } from 'react';
import {
  type Category,
  defaultCustomColor,
  type LabelError,
  MAX_LABEL_LENGTH,
  PALETTE_IDS,
  type PaletteId,
  validateCategoryLabel,
} from '../../domain/categories.ts';
import { es } from '../../i18n/es.ts';
import { CheckIcon } from '../../ui/icons.tsx';

const MESSAGES: Record<LabelError, string> = {
  empty: es.labelEmpty,
  'too-long': es.labelTooLong,
  taken: es.labelTaken,
  limit: es.labelLimit,
};

// Name and color of a custom category, shared by the tagging sheet and the Categorías screen. The
// label is untrusted text: React text nodes only. The color goes through the literal class
// bg-(--cat) plus data-cat, never a class name built from data. The error is derived from the
// current text once a submit has been refused, so it follows the field while the user fixes it.
export function CategoryForm({
  initial,
  custom,
  exceptId,
  submitLabel,
  cancelLabel,
  onSubmit,
  onCancel,
}: {
  initial?: { label: string; color: PaletteId };
  custom: readonly Category[];
  exceptId?: string;
  submitLabel: string;
  cancelLabel: string;
  onSubmit(label: string, color: PaletteId): void;
  onCancel(): void;
}) {
  const [label, setLabel] = useState(initial?.label ?? '');
  const [color, setColor] = useState<PaletteId>(initial?.color ?? defaultCustomColor(custom));
  const [refused, setRefused] = useState(false);
  const inputId = useId();
  const errorId = useId();
  const groupName = useId();

  const reason = validateCategoryLabel(label, custom, exceptId);
  const error = refused && reason !== null ? MESSAGES[reason] : null;

  function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (reason !== null) {
      setRefused(true);
      return;
    }
    onSubmit(label.trim(), color);
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div className="space-y-1">
        <label htmlFor={inputId} className="block text-sm font-medium">
          {es.categoryNameLabel}
        </label>
        <input
          id={inputId}
          type="text"
          value={label}
          maxLength={MAX_LABEL_LENGTH}
          // biome-ignore lint/a11y/noAutofocus: the form appears because the user asked for a new category; the name is the only thing to type.
          autoFocus
          aria-invalid={error !== null}
          aria-describedby={error === null ? undefined : errorId}
          onChange={(event) => setLabel(event.target.value)}
          className="min-h-11 w-full rounded border border-gray-500 px-3 text-base"
        />
        {error !== null && (
          <p id={errorId} className="text-sm text-red-700">
            {error}
          </p>
        )}
      </div>
      <fieldset className="space-y-1">
        <legend className="text-sm font-medium">{es.colorLegend}</legend>
        <div className="grid grid-cols-6 gap-1">
          {PALETTE_IDS.map((id) => (
            <label key={id} className="flex size-11 items-center justify-center">
              <input
                type="radio"
                name={groupName}
                value={id}
                aria-label={es.colorName[id]}
                checked={color === id}
                onChange={() => setColor(id)}
                className="peer sr-only"
              />
              <span
                data-cat={id}
                className={`flex size-8 items-center justify-center rounded-full bg-(--cat) text-white peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-black ${color === id ? 'ring-2 ring-black ring-offset-2' : ''}`}
              >
                {color === id && <CheckIcon />}
              </span>
            </label>
          ))}
        </div>
      </fieldset>
      <div className="flex flex-wrap gap-2">
        <button
          type="submit"
          className="min-h-11 rounded bg-black px-4 font-semibold text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-black"
        >
          {submitLabel}
        </button>
        <button
          type="button"
          onClick={onCancel}
          className="min-h-11 rounded border border-gray-300 px-4 font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-black"
        >
          {cancelLabel}
        </button>
      </div>
    </form>
  );
}
