import { type SubmitEvent, useState } from 'react';
import { parseTricountInput } from '../../domain/token.ts';
import { es } from '../../i18n/es.ts';

type Props = { onSubmit: (token: string) => void; busy: boolean };

// D-01: one centered card, nothing else. Text is rendered as React text nodes only.
export function PasteBox({ onSubmit, busy }: Props) {
  const [value, setValue] = useState('');

  function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const token = parseTricountInput(value);
    if (token === null) return;
    onSubmit(token);
  }

  return (
    <main className="flex min-h-screen items-center justify-center p-4">
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-md space-y-4 rounded-lg border border-gray-200 p-6 shadow-sm"
      >
        <h1 className="text-2xl font-bold">{es.appName}</h1>
        <p className="text-sm text-gray-600">{es.tagline}</p>
        <div className="space-y-1">
          <label htmlFor="tricount-link" className="block text-sm font-medium">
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
        <button
          type="submit"
          disabled={busy}
          className="w-full rounded bg-black p-2 text-white disabled:opacity-50"
        >
          {busy ? es.loading : es.load}
        </button>
      </form>
    </main>
  );
}
