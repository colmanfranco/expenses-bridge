import { type SubmitEvent, useState } from 'react';
import { parseTricountInput } from '../../domain/token.ts';
import { errorMessage, es } from '../../i18n/es.ts';

type Props = { onSubmit: (token: string) => void; busy: boolean; error: string | null };

// D-01: one centered card, nothing else. Text is rendered as React text nodes only.
export function PasteBox({ onSubmit, busy, error }: Props) {
  const [value, setValue] = useState('');
  const [localError, setLocalError] = useState<string | null>(null);

  function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const token = parseTricountInput(value);
    if (token === null) {
      setLocalError(errorMessage('MALFORMED_INPUT'));
      return;
    }
    setLocalError(null);
    onSubmit(token);
  }

  return (
    <main className="flex min-h-screen items-center justify-center p-4">
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-md space-y-4 rounded-lg border border-gray-200 p-6 shadow-sm"
      >
        <h1 className="text-2xl font-semibold">{es.appName}</h1>
        <p className="text-sm text-gray-600">{es.tagline}</p>
        <div className="space-y-1">
          <label htmlFor="tricount-link" className="block text-sm font-semibold">
            {es.pasteLabel}
          </label>
          <input
            id="tricount-link"
            type="text"
            value={value}
            onChange={(event) => setValue(event.target.value)}
            className="w-full rounded border border-gray-300 p-2"
          />
        </div>
        <p role="alert" className="text-sm text-red-700">
          {localError ?? error}
        </p>
        <button
          type="submit"
          disabled={busy}
          className="w-full cursor-pointer rounded bg-accent p-2 text-on-accent motion-safe:transition-colors enabled:hover:bg-gray-700 enabled:active:bg-gray-600 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:cursor-not-allowed disabled:opacity-50"
        >
          {busy ? es.loading : es.load}
        </button>
      </form>
    </main>
  );
}
