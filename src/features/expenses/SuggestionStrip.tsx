import { es } from '../../i18n/es.ts';
import { ChevronRightIcon } from '../../ui/icons.tsx';

// D-12: N counts names with a pending suggestion, not expenses. Nothing is rendered at 0.
export function SuggestionStrip({ count, onOpen }: { count: number; onOpen(): void }) {
  if (count === 0) return null;
  return (
    <button
      type="button"
      aria-label={es.reviewLabel}
      onClick={onOpen}
      className="flex min-h-11 w-full items-center justify-between cursor-pointer rounded border border-gray-300 bg-gray-50 px-4 text-left text-sm motion-safe:transition-colors hover:bg-gray-200 active:bg-gray-300 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
    >
      <span>
        {es.pendingStrip(count)}
        <span className="font-semibold">{es.reviewAction}</span>
      </span>
      <ChevronRightIcon />
    </button>
  );
}
