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
        <button
          type="button"
          onClick={onAction}
          className="min-h-11 rounded px-3 cursor-pointer bg-accent text-on-accent motion-safe:transition-colors hover:bg-gray-700 active:bg-gray-600 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
        >
          {actionLabel}
        </button>
      )}
    </main>
  );
}
