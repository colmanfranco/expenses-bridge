import {
  type AnimationEvent,
  type MouseEvent,
  type ReactNode,
  type SyntheticEvent,
  useCallback,
  useId,
  useState,
} from 'react';
import { es } from '../i18n/es.ts';
import { CloseIcon } from './icons.tsx';

type Variant = 'bottom' | 'full' | 'dialog';

const VARIANT: Record<Variant, string> = {
  bottom:
    'fixed inset-x-0 top-auto bottom-0 m-0 mx-auto w-full max-w-2xl max-h-[85dvh] overflow-y-auto rounded-t-2xl bg-surface px-4 pt-0 pb-[max(1rem,env(safe-area-inset-bottom))] motion-safe:animate-[sheet-up_200ms_ease-out] motion-safe:data-closing:animate-[sheet-down_200ms_ease-in_forwards]',
  full: 'fixed inset-x-0 bottom-0 m-0 mx-auto w-full max-w-2xl h-dvh max-h-none overflow-y-auto rounded-none bg-surface px-4 pt-0 pb-[max(1rem,env(safe-area-inset-bottom))] motion-safe:animate-[sheet-up_200ms_ease-out] motion-safe:data-closing:animate-[sheet-down_200ms_ease-in_forwards]',
  dialog:
    'm-auto w-[calc(100%-2rem)] max-w-md rounded-2xl bg-surface px-4 pt-0 pb-4 motion-safe:animate-[sheet-fade-in_200ms_ease-out] motion-safe:data-closing:animate-[sheet-fade-out_200ms_ease-in_forwards]',
};

// The bottom variant sets top-auto: the browser's modal-dialog style pins both top and bottom to 0,
// which would otherwise leave a short sheet stuck to the top of the screen. The header row is
// sticky and the dialog has no top padding, so Cerrar stays visible while a long sheet scrolls.

// The exit keyframes: only their animationend closes the dialog.
const EXIT_ANIMATIONS = new Set(['sheet-down', 'sheet-fade-out']);

// The open animation's computed name tells whether an exit animation will run. It reads 'none' under
// prefers-reduced-motion (the classes are motion-safe) and wherever no stylesheet is loaded.
function animates(dialog: HTMLDialogElement): boolean {
  const name = window.getComputedStyle(dialog).animationName;
  return name !== 'none' && name !== '';
}

// Native <dialog> (RESEARCH Pattern 8): the browser traps focus, closes on Escape and returns focus
// to the opener. The parent renders the Sheet only while it is open. The ref callback opens it as
// the element attaches, and its cleanup closes it again when the parent unmounts the Sheet, so no
// effect is needed to sync an `open` prop. Opening and closing animate (quick 261231-qjx): a close
// the user asks for first sets `closing`, and the exit animation's end closes the dialog, whose
// close event then calls onClose. The parent still unmounts the Sheet in onClose; a parent that
// unmounts it by itself closes it without the exit animation.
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
  const [closing, setClosing] = useState(false);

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

  // A second request while closing closes at once, so a lost animationend can never leave an
  // invisible modal open.
  const requestClose = (dialog: HTMLDialogElement) => {
    if (closing || !animates(dialog)) dialog.close();
    else setClosing(true);
  };

  const handleCancel = (event: SyntheticEvent<HTMLDialogElement>) => {
    if (!dismissible) {
      event.preventDefault();
      return;
    }
    if (!closing && animates(event.currentTarget)) {
      event.preventDefault();
      setClosing(true);
    }
  };

  const handleAnimationEnd = (event: AnimationEvent<HTMLDialogElement>) => {
    if (closing && event.target === event.currentTarget && EXIT_ANIMATIONS.has(event.animationName))
      event.currentTarget.close();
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
    if (!inside) requestClose(event.currentTarget);
  };

  return (
    // biome-ignore lint/a11y/useKeyWithClickEvents: Escape is handled natively by the dialog; the click is the backdrop tap.
    <dialog
      ref={open}
      aria-labelledby={titleId}
      onClose={handleClose}
      onCancel={handleCancel}
      onAnimationEnd={handleAnimationEnd}
      onClick={handleClick}
      data-closing={closing ? '' : undefined}
      className={`${VARIANT[variant]} backdrop:bg-black/40 dark:backdrop:bg-black/60 motion-safe:backdrop:animate-[sheet-fade-in_200ms_ease-out] motion-safe:data-closing:backdrop:animate-[sheet-fade-out_200ms_ease-in_forwards]`}
    >
      <div className="sticky top-0 z-10 flex items-start justify-between gap-3 bg-surface pt-4">
        <h2 id={titleId} className="line-clamp-2 text-lg font-semibold leading-tight">
          {title}
        </h2>
        {dismissible && (
          <button
            type="button"
            aria-label={es.close}
            onClick={(event) => {
              const dialog = event.currentTarget.closest('dialog');
              if (dialog) requestClose(dialog);
            }}
            className="-mt-2 -mr-2 inline-flex min-h-11 min-w-11 shrink-0 cursor-pointer items-center justify-center rounded motion-safe:transition-colors hover:bg-gray-100 active:bg-gray-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
          >
            <CloseIcon />
          </button>
        )}
      </div>
      <div className="mt-3">{children}</div>
      {footer !== undefined && (
        <div className="sticky bottom-0 border-t border-gray-200 bg-surface p-4">{footer}</div>
      )}
    </dialog>
  );
}
