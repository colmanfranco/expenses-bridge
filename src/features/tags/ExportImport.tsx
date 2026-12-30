import { useCallback, useRef, useState } from 'react';
import { nowMs, todayIso, toIsoInstant } from '../../../shared/clock.ts';
import { exportFileName, serializeTags } from '../../domain/tagsFile.ts';
import { es } from '../../i18n/es.ts';
import { useTags } from '../../state/tagsStore.ts';

const STATUS_MS = 4_000;

// The only DOM-download code: a Blob behind an object URL, opened by a temporary <a download>.
// Called from a click handler, never from an effect.
export function downloadText(filename: string, text: string): void {
  const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.append(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

// Export and import controls for the header actions row (STOR-02). Safari can evict browser storage,
// so these stay visible next to 'Categorías'.
export function ExportImport({
  token,
  now = nowMs,
  today = todayIso,
  download = downloadText,
}: {
  token: string;
  now?: () => number;
  today?: () => string;
  download?: (filename: string, text: string) => void;
}) {
  const tags = useTags(token);
  const [status, setStatus] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // A status line is one setTimeout started here, in the handler that shows it; the previous one is
  // cleared first so the latest message always gets its full 4 s.
  const showStatus = (message: string) => {
    if (timer.current !== null) clearTimeout(timer.current);
    setStatus(message);
    timer.current = setTimeout(() => setStatus(null), STATUS_MS);
  };

  // The ref cleanup of the always-mounted control stops a pending timeout on unmount, so no effect
  // is needed (the browser timer is the only external system involved).
  const attach = useCallback(() => {
    return () => {
      if (timer.current !== null) clearTimeout(timer.current);
    };
  }, []);

  const exportTags = () => {
    download(exportFileName(today()), serializeTags(tags, toIsoInstant(now())));
    showStatus(es.exported);
  };

  return (
    <>
      <button
        ref={attach}
        type="button"
        onClick={exportTags}
        className="min-h-11 rounded border border-gray-300 px-3 text-sm font-semibold"
      >
        {es.exportTags}
      </button>
      {status !== null && (
        <p role="status" className="basis-full text-sm text-gray-600">
          {status}
        </p>
      )}
    </>
  );
}
