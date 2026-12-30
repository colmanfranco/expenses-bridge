// Last-resort screen: fixed copy, never the error's own text; the way out is optional.
export function ErrorScreen({
  message,
  actionLabel,
  onAction,
}: {
  message: string;
  actionLabel?: string;
  onAction?: () => void;
}) {
  return (
    <main className="mx-auto max-w-2xl space-y-3 p-4">
      <p role="alert" className="rounded border border-red-300 bg-red-50 p-3 text-red-800">
        {message}
      </p>
      {actionLabel && onAction && (
        <button type="button" onClick={onAction} className="rounded bg-black px-3 py-2 text-white">
          {actionLabel}
        </button>
      )}
    </main>
  );
}
