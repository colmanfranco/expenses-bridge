import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Sheet } from './Sheet.tsx';

afterEach(cleanup);

// jsdom has no layout: give the dialog a 100x100 box at (10, 10).
function renderSheet(onClose = vi.fn()) {
  render(
    <Sheet title="Hoja" onClose={onClose}>
      <p>contenido</p>
    </Sheet>,
  );
  const dialog = screen.getByRole('dialog', { name: 'Hoja' });
  dialog.getBoundingClientRect = () => new DOMRect(10, 10, 100, 100);
  return { dialog, onClose };
}

describe('Sheet backdrop click (WR-01)', () => {
  it('does not close when the click lands on the dialog padding', () => {
    const { dialog, onClose } = renderSheet();
    fireEvent.click(dialog, { clientX: 15, clientY: 15 });
    expect(onClose).not.toHaveBeenCalled();
    expect(dialog).toHaveAttribute('open');
  });

  it('does not close when the click lands on the dialog edge', () => {
    const { dialog, onClose } = renderSheet();
    fireEvent.click(dialog, { clientX: 110, clientY: 110 });
    expect(onClose).not.toHaveBeenCalled();
  });

  it('closes when the click lands outside the dialog box (the backdrop)', () => {
    const { dialog, onClose } = renderSheet();
    fireEvent.click(dialog, { clientX: 5, clientY: 50 });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('does not close when the click targets the content', () => {
    const { onClose } = renderSheet();
    fireEvent.click(screen.getByText('contenido'), { clientX: 200, clientY: 200 });
    expect(onClose).not.toHaveBeenCalled();
  });
});

// WR-04: a sheet that must not be dismissed (the progress of a bulk write) ignores Escape, the
// backdrop and the close button.
describe('Sheet dismissible={false} (WR-04)', () => {
  function renderLocked(onClose = vi.fn()) {
    render(
      <Sheet title="Hoja" onClose={onClose} dismissible={false}>
        <p>contenido</p>
      </Sheet>,
    );
    const dialog = screen.getByRole('dialog', { name: 'Hoja' });
    dialog.getBoundingClientRect = () => new DOMRect(10, 10, 100, 100);
    return { dialog, onClose };
  }

  it('cancels the Escape request', () => {
    const { dialog, onClose } = renderLocked();
    const notPrevented = fireEvent(dialog, new Event('cancel', { cancelable: true }));
    expect(notPrevented).toBe(false);
    expect(onClose).not.toHaveBeenCalled();
    expect(dialog).toHaveAttribute('open');
  });

  it('ignores a click on the backdrop', () => {
    const { dialog, onClose } = renderLocked();
    fireEvent.click(dialog, { clientX: 5, clientY: 50 });
    expect(onClose).not.toHaveBeenCalled();
    expect(dialog).toHaveAttribute('open');
  });

  it('has no close button', () => {
    renderLocked();
    expect(screen.queryByRole('button', { name: 'Cerrar' })).not.toBeInTheDocument();
  });

  it('opens again when the browser closes it anyway (a second Escape is not cancelable)', async () => {
    const { dialog, onClose } = renderLocked();
    (dialog as HTMLDialogElement).close();
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(onClose).not.toHaveBeenCalled();
    expect(dialog).toHaveAttribute('open');
  });

  it('keeps the default: a Sheet without the prop still cancels, closes and shows its button', () => {
    const { dialog } = renderSheet();
    expect(fireEvent(dialog, new Event('cancel', { cancelable: true }))).toBe(true);
    expect(screen.getByRole('button', { name: 'Cerrar' })).toBeInTheDocument();
  });
});

// Quick 261231-qjx: with motion on, a user-initiated close plays the exit animation first. jsdom
// loads no stylesheet, so the computed animation-name is 'none' (the reduced-motion case) unless a
// test mocks it. fireEvent is used instead of userEvent: userEvent reads computed styles itself and
// would consume the mock.
describe('Sheet open/close animation (quick 261231-qjx)', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  const motionOn = () =>
    vi
      .spyOn(window, 'getComputedStyle')
      .mockReturnValueOnce({ animationName: 'sheet-up' } as CSSStyleDeclaration);

  it('closes at once when no animation runs (reduced motion, jsdom)', () => {
    const { onClose } = renderSheet();
    fireEvent.click(screen.getByRole('button', { name: 'Cerrar' }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('plays the exit first on Cerrar, then closes on the exit animationend', () => {
    const { dialog, onClose } = renderSheet();
    const close = screen.getByRole('button', { name: 'Cerrar' });
    motionOn();
    fireEvent.click(close);
    expect(dialog).toHaveAttribute('data-closing');
    expect(onClose).not.toHaveBeenCalled();

    fireEvent.animationEnd(dialog, { animationName: 'sheet-down' });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('prevents the Escape cancel, plays the exit and closes once', () => {
    const { dialog, onClose } = renderSheet();
    motionOn();
    const notPrevented = fireEvent(dialog, new Event('cancel', { cancelable: true }));
    expect(notPrevented).toBe(false);
    expect(dialog).toHaveAttribute('data-closing');
    expect(onClose).not.toHaveBeenCalled();

    fireEvent.animationEnd(dialog, { animationName: 'sheet-down' });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('plays the exit on a backdrop tap', () => {
    const { dialog, onClose } = renderSheet();
    motionOn();
    fireEvent.click(dialog, { clientX: 5, clientY: 50 });
    expect(dialog).toHaveAttribute('data-closing');
    expect(onClose).not.toHaveBeenCalled();
    fireEvent.animationEnd(dialog, { animationName: 'sheet-down' });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('closes on the fade-out of a dialog variant', () => {
    const onClose = vi.fn();
    render(
      <Sheet title="Hoja" onClose={onClose} variant="dialog">
        <p>contenido</p>
      </Sheet>,
    );
    const dialog = screen.getByRole('dialog', { name: 'Hoja' });
    const close = screen.getByRole('button', { name: 'Cerrar' });
    motionOn();
    fireEvent.click(close);
    fireEvent.animationEnd(dialog, { animationName: 'sheet-fade-out' });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('never closes on the open animation or on an animationend from a child', () => {
    const { dialog, onClose } = renderSheet();
    const close = screen.getByRole('button', { name: 'Cerrar' });
    motionOn();
    fireEvent.click(close);

    fireEvent.animationEnd(dialog, { animationName: 'sheet-up' });
    fireEvent.animationEnd(screen.getByText('contenido'), { animationName: 'sheet-down' });
    expect(onClose).not.toHaveBeenCalled();
  });

  it('ignores an animationend when no close was requested', () => {
    const { dialog, onClose } = renderSheet();
    fireEvent.animationEnd(dialog, { animationName: 'sheet-down' });
    expect(onClose).not.toHaveBeenCalled();
    expect(dialog).toHaveAttribute('open');
  });

  it('closes at once on a second request while closing (a lost animationend cannot trap the user)', () => {
    const { dialog, onClose } = renderSheet();
    const close = screen.getByRole('button', { name: 'Cerrar' });
    motionOn();
    fireEvent.click(close);
    expect(dialog).toHaveAttribute('data-closing');

    fireEvent.click(close);
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});

describe('Sheet placement (quick 261231-rlg)', () => {
  it('anchors the bottom variant to the bottom edge with rounded top corners and a scroll cap', () => {
    const { dialog } = renderSheet();
    expect(dialog).toHaveClass(
      'fixed',
      'top-auto',
      'bottom-0',
      'mx-auto',
      'rounded-t-2xl',
      'max-h-[85dvh]',
      'overflow-y-auto',
      'pb-[max(1rem,env(safe-area-inset-bottom))]',
    );
  });

  it('keeps the title row and Cerrar sticky at the top', () => {
    renderSheet();
    expect(screen.getByRole('heading', { name: 'Hoja' }).parentElement).toHaveClass(
      'sticky',
      'top-0',
      'bg-surface',
    );
  });

  it('keeps the dialog variant a centered modal', () => {
    render(
      <Sheet title="Hoja" onClose={vi.fn()} variant="dialog">
        <p>contenido</p>
      </Sheet>,
    );
    const dialog = screen.getByRole('dialog', { name: 'Hoja' });
    expect(dialog).toHaveClass('m-auto');
    expect(dialog).not.toHaveClass('top-auto');
  });
});
