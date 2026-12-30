import { screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { es } from './i18n/es.ts';

// main.tsx renders on its own (outside RTL's render), so each case imports it fresh into a new #root.
// With no Temporal global, a successful import also proves no statically imported module touches
// Temporal at load time (the polyfill await runs after them).
describe('boot', () => {
  beforeEach(() => {
    document.body.innerHTML = '<div id="root"></div>';
    localStorage.clear();
    vi.resetModules();
    vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.stubGlobal(
      'fetch',
      vi.fn(() => new Promise(() => {})),
    );
  });

  afterEach(() => {
    vi.doUnmock('temporal-polyfill/global');
    vi.doUnmock('./App.tsx');
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('shows a Spanish reload screen, not a blank page, when the polyfill chunk fails to download', async () => {
    vi.stubGlobal('Temporal', undefined);
    vi.doMock('temporal-polyfill/global', () => {
      throw new Error('chunk load failed');
    });

    await import('./main.tsx');

    expect((await screen.findByRole('alert')).textContent).toBe(es.startupFailed);
    expect(screen.getByRole('button', { name: es.reload })).toBeInTheDocument();
    expect(screen.queryByLabelText(es.pasteLabel)).toBeNull();
  });

  it('boots to the paste box when Temporal is native', async () => {
    await import('./main.tsx');

    expect(await screen.findByLabelText(es.pasteLabel)).toBeInTheDocument();
  });
});
