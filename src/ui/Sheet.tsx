import { type MouseEvent, type ReactNode, type SyntheticEvent, useCallback, useId } from 'react';
import { es } from '../i18n/es.ts';
import { CloseIcon } from './icons.tsx';

type Variant = 'bottom' | 'full' | 'dialog';

const VARIANT: Record<Variant, string> = {
  bottom:
    'fixed inset-x-0 bottom-0 m-0 mx-auto w-full max-w-2xl max-h-[85dvh] overflow-y-auto rounded-t-2xl bg-white p-4 motion-safe:animate-[sheet-up_200ms_ease-out]',
  full: 'fixed inset-x-0 bottom-0 m-0 mx-auto w-full max-w-2xl h-dvh max-h-none overflow-y-auto rounded-none bg-white p-4',
  dialog: 'm-auto w-[calc(100%-2rem)] max-w-md rounded-2xl bg-white p-4',
};

// Native <dialog> (RESEARCH Pattern 8): the browser traps focus, closes on Escape and returns focus
// to the opener. The parent renders the Sheet only while it is open. The ref callback opens it as
// the element attaches, and its cleanup closes it again when the parent unmounts the Sheet, so no
// effect is needed to sync an `open` prop.
export function Sheet({
  title,
  onClose,
  variant = 'bottom',
  dismissible = true,
  footer,
  children,
}: {
  title: string;
  onClose(): void;
  variant?: Variant;
  // false: Escape, the backdrop and the close button do nothing; the parent unmounts the Sheet.
  dismissible?: boolean;
  footer?: ReactNode;
  children: ReactNode;
}) {
  const titleId = useId();

  // Stable on purpose: a new callback each render would close and reopen the dialog every time.
  const open = useCallback((dialog: HTMLDialogElement) => {
    if (!dialog.open) dialog.showModal();
    return () => {
      if (dialog.open) dialog.close();
    };
  }, []);

  // A close event that arrives while the dialog is open again is the one the cleanup above queued
  // before StrictMode re-attached the ref; it must not close the sheet.
  const handleClose = (event: SyntheticEvent<HTMLDialogElement>) => {
    const dialog = event.currentTarget;
    if (dialog.open) return;
    // A browser may close a locked dialog on a second Escape (that cancel is not cancelable): open
    // it again. A dialog the parent has already unmounted is no longer connected.
    if (!dismissible && dialog.isConnected) {
      dialog.showModal();
      return;
    }
    onClose();
  };

  // The dialog's own padding also targets the <dialog>, so the target alone cannot tell it from the
  // backdrop: close only when the point lies outside the dialog's box.
  const handleClick = (event: MouseEvent<HTMLDialogElement>) => {
    if (!dismissible) return;
    if (event.target !== event.currentTarget) return;
    const box = event.currentTarget.getBoundingClientRect();
    const inside =
      event.clientX >= box.left &&
      event.clientX <= box.right &&
      event.clientY >= box.top &&
      event.clientY <= box.bottom;
    if (!inside) event.currentTarget.close();
  };

  return (
    // biome-ignore lint/a11y/useKeyWithClickEvents: Escape is handled natively by the dialog; the click is the backdrop tap.
    <dialog
      ref={open}
      aria-labelledby={titleId}
      onClose={handleClose}
      onCancel={dismissible ? undefined : (event) => event.preventDefault()}
      onClick={handleClick}
      className={`${VARIANT[variant]} backdrop:bg-black/40`}
    >
      <div className="flex items-start justify-between gap-3">
        <h2 id={titleId} className="line-clamp-2 text-lg font-semibold leading-tight">
          {title}
        </h2>
        {dismissible && (
          <button
            type="button"
            aria-label={es.close}
            onClick={(event) => {
              const dialog = event.currentTarget.closest('dialog');
              dialog?.close();
            }}
            className="-mt-2 -mr-2 inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-black"
          >
            <CloseIcon />
          </button>
        )}
      </div>
      <div className="mt-3">{children}</div>
      {footer !== undefined && (
        <div className="sticky bottom-0 border-t border-gray-200 bg-white p-4">{footer}</div>
      )}
    </dialog>
  );
}
