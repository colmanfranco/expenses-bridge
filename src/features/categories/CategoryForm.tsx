import { type SubmitEvent, useId, useState } from 'react';
import {
  type Category,
  type LabelError,
  MAX_LABEL_LENGTH,
  validateCategoryLabel,
} from '../../domain/categories.ts';
import { labelKey } from '../../domain/names.ts';
import { paletteFor } from '../../domain/tricountCategory.ts';
import { es } from '../../i18n/es.ts';

const MESSAGES: Record<LabelError, string> = {
  empty: es.labelEmpty,
  'too-long': es.labelTooLong,
  taken: es.labelTaken,
  limit: es.labelLimit,
};

// Name of a custom category, shared by the tagging sheet and the Categorías screen. The color is not
// chosen: it follows from the label (D-12), and the swatch previews the one the current name will get.
// The label is untrusted text: React text nodes only. The color goes through the literal class
// bg-(--cat) plus data-cat from paletteFor, never a class name built from data. The error is derived
// from the current text once a submit has been refused, so it follows the field while the user fixes it.
export function CategoryForm({
  initial,
  custom,
  exceptId,
  submitLabel,
  cancelLabel,
  onSubmit,
  onCancel,
}: {
  initial?: { label: string };
  custom: readonly Category[];
  exceptId?: string;
  submitLabel: string;
  cancelLabel: string;
  onSubmit(label: string): void;
  onCancel(): void;
}) {
  const [label, setLabel] = useState(initial?.label ?? '');
  const [refused, setRefused] = useState(false);
  const inputId = useId();
  const errorId = useId();

  const reason = validateCategoryLabel(label, custom, exceptId);
  const error = refused && reason !== null ? MESSAGES[reason] : null;

  function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (reason !== null) {
      setRefused(true);
      return;
    }
    onSubmit(label.trim());
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div className="space-y-1">
        <label htmlFor={inputId} className="flex items-center gap-2 text-sm font-semibold">
          {es.categoryNameLabel}
          {labelKey(label) !== '' && (
            <span
              data-cat={paletteFor(labelKey(label))}
              aria-hidden="true"
              className="inline-block size-4 rounded-full bg-(--cat)"
            />
          )}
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
      <div className="flex flex-wrap gap-2">
        <button
          type="submit"
          className="min-h-11 rounded px-4 font-semibold cursor-pointer bg-accent text-on-accent motion-safe:transition-colors hover:bg-gray-700 active:bg-gray-600 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
        >
          {submitLabel}
        </button>
        <button
          type="button"
          onClick={onCancel}
          className="min-h-11 rounded border border-gray-300 px-4 font-semibold cursor-pointer motion-safe:transition-colors hover:bg-gray-100 active:bg-gray-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
        >
          {cancelLabel}
        </button>
      </div>
    </form>
  );
}
