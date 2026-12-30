import { type ChangeEvent, useRef, useState } from 'react';
import { nowMs, todayIso, toIsoInstant } from '../../../shared/clock.ts';
import type { TagsData } from '../../domain/tags.ts';
import {
  exportFileName,
  importCounts,
  type ParseFailure,
  parseTagsFile,
  serializeTags,
  TAGS_FILE_MAX_BYTES,
} from '../../domain/tagsFile.ts';
import { es } from '../../i18n/es.ts';
import { useTags, useTagsStore } from '../../state/tagsStore.ts';
import { Sheet } from '../../ui/Sheet.tsx';

const STATUS_MS = 4_000;
const REVOKE_DELAY_MS = 10_000;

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
  // Safari and Firefox start the download after click() returns; revoking the URL in the same task
  // can leave a missing or empty file. The Blob is small, so holding the URL for a while is free.
  setTimeout(() => URL.revokeObjectURL(url), REVOKE_DELAY_MS);
}

// `reason` is typed, but the message is read like errorMessage does, so an unexpected value never
// reaches an inherited key.
function failureMessage(reason: ParseFailure): string {
  return Object.hasOwn(es.importError, reason) ? es.importError[reason] : es.importError.shape;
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
  const replaceTags = useTagsStore((s) => s.replaceTags);
  const [status, setStatus] = useState<string | null>(null);
  const [reading, setReading] = useState(false);
  const [failure, setFailure] = useState<ParseFailure | null>(null);
  // Validated file data waiting for the user's confirmation; nothing is stored until then.
  const [pendingImport, setPendingImport] = useState<TagsData | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);

  // A status line is one setTimeout started here, in the handler that shows it; the previous one is
  // cleared first so the latest message always gets its full 4 s. Nothing clears it on unmount: a
  // late setStatus on an unmounted component is a no-op in React 19.
  const showStatus = (message: string) => {
    if (timer.current !== null) clearTimeout(timer.current);
    setStatus(message);
    timer.current = setTimeout(() => setStatus(null), STATUS_MS);
  };

  const exportTags = () => {
    download(exportFileName(today()), serializeTags(tags, toIsoInstant(now())));
    showStatus(es.exported);
  };

  // Picking a file is the user event; reading and validating it happen right here, not in an
  // effect. The button stays disabled until the result is known, so a second import cannot start.
  const readFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    // Reset so choosing the same file again fires onChange again.
    event.target.value = '';
    if (!file) return;
    setReading(true);
    setFailure(null);
    try {
      if (file.size > TAGS_FILE_MAX_BYTES) {
        setFailure('too-large');
        return;
      }
      const result = parseTagsFile(await file.text());
      if (result.ok) setPendingImport(result.data);
      else setFailure(result.reason);
    } catch {
      setFailure('unreadable');
    } finally {
      setReading(false);
    }
  };

  const confirmImport = () => {
    if (pendingImport === null) return;
    const { rules, exceptions, categories } = importCounts(pendingImport);
    replaceTags(token, pendingImport);
    setPendingImport(null);
    showStatus(es.imported(rules, exceptions, categories));
  };

  const counts = pendingImport === null ? null : importCounts(pendingImport);
  const buttonClass = 'min-h-11 rounded border border-gray-300 px-3 text-sm font-semibold';

  return (
    <>
      <button type="button" onClick={exportTags} className={buttonClass}>
        {es.exportTags}
      </button>
      <button
        type="button"
        onClick={() => fileInput.current?.click()}
        disabled={reading}
        className={`${buttonClass} disabled:opacity-50`}
      >
        {es.importTags}
      </button>
      <input
        ref={fileInput}
        type="file"
        accept="application/json,.json"
        onChange={readFile}
        className="hidden"
      />
      {status !== null && (
        <p role="status" className="basis-full text-sm text-gray-600">
          {status}
        </p>
      )}
      {failure !== null && (
        <div
          role="alert"
          className="basis-full rounded border border-red-300 bg-red-50 p-3 text-sm text-red-800"
        >
          <p>{failureMessage(failure)}</p>
          <button
            type="button"
            onClick={() => setFailure(null)}
            className="mt-2 min-h-11 rounded border border-red-300 px-3 font-semibold"
          >
            {es.close}
          </button>
        </div>
      )}
      {counts !== null && (
        <Sheet
          variant="dialog"
          title={es.importTitle}
          onClose={() => setPendingImport(null)}
          footer={
            <div className="flex flex-wrap justify-end gap-2">
              <button
                type="button"
                onClick={() => setPendingImport(null)}
                className="min-h-11 rounded border border-gray-300 px-4 font-semibold"
              >
                {es.dontImport}
              </button>
              <button
                type="button"
                onClick={confirmImport}
                className="min-h-11 rounded bg-red-700 px-4 font-semibold text-white"
              >
                {es.replaceTags}
              </button>
            </div>
          }
        >
          <p>{es.importBody(counts.rules, counts.exceptions, counts.categories)}</p>
        </Sheet>
      )}
    </>
  );
}
