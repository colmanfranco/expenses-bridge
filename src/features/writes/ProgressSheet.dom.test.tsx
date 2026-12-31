import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ProgressSheet } from './ProgressSheet.tsx';

afterEach(cleanup);

function renderRunning(processed: number, total: number) {
  render(
    <ProgressSheet
      state={{ title: 'Café', total, processed, result: null }}
      onRetry={vi.fn()}
      onStop={vi.fn()}
      onClose={vi.fn()}
    />,
  );
  return screen.getByRole('progressbar', { name: 'Progreso' });
}

describe('bulk progress bar', () => {
  it('exposes the finished writes and shows the percentage', () => {
    const bar = renderRunning(3, 4);
    expect(bar).toHaveAttribute('aria-valuemin', '0');
    expect(bar).toHaveAttribute('aria-valuemax', '4');
    expect(bar).toHaveAttribute('aria-valuenow', '3');
    expect(screen.getByText(/^75\s%$/)).toBeVisible();
  });

  it('keeps the Spanish count as the value text for screen readers', () => {
    const bar = renderRunning(3, 4);
    expect(bar).toHaveAttribute('aria-valuetext', 'Guardando 4 de 4…');
  });

  it('starts at 0 % with the first write as the current one', () => {
    const bar = renderRunning(0, 3);
    expect(bar).toHaveAttribute('aria-valuenow', '0');
    expect(bar).toHaveAttribute('aria-valuetext', 'Guardando 1 de 3…');
    expect(screen.getByText(/^0\s%$/)).toBeVisible();
  });

  it('does not divide by zero when there is nothing to write', () => {
    const bar = renderRunning(0, 0);
    expect(bar).toHaveAttribute('aria-valuenow', '0');
    expect(screen.getByText(/^0\s%$/)).toBeVisible();
  });
});
