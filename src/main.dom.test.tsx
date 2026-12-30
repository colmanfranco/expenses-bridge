import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ComponentType } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import syntheticSnapshot from '../tests/fixtures/synthetic-snapshot.json';
import { es } from './i18n/es.ts';

// Stands in for App: throws while `crash` holds, then renders the real App (set by the mock factory).
const app: { crash: boolean; Real: ComponentType | null } = { crash: true, Real: null };
function FlakyApp() {
  if (app.crash) throw new Error('render failed tSYNTH12345');
  return app.Real ? <app.Real /> : null;
}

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

  it('shows a Spanish fallback on a render crash and Volver al inicio returns to the paste box', async () => {
    const seededSnapshot = JSON.stringify({
      v: 1,
      data: { savedAtMs: 1798538400000, snapshot: syntheticSnapshot },
    });
    localStorage.setItem(
      'eb:app',
      JSON.stringify({ state: { activeToken: 'tSYNTH12345' }, version: 1 }),
    );
    localStorage.setItem('eb:snap:tSYNTH12345', seededSnapshot);

    app.crash = true;
    vi.doMock('./App.tsx', async () => {
      const actual = await vi.importActual<typeof import('./App.tsx')>('./App.tsx');
      app.Real = actual.App;
      return { App: FlakyApp };
    });

    await import('./main.tsx');

    expect((await screen.findByRole('alert')).textContent).toBe(es.crashed);
    expect(document.body.textContent).not.toContain('render failed');

    app.crash = false;
    await userEvent.setup().click(screen.getByRole('button', { name: es.backToStart }));

    expect(await screen.findByLabelText(es.pasteLabel)).toBeInTheDocument();
    expect(localStorage.getItem('eb:app')).not.toContain('tSYNTH12345');
    // D-03: only the remembered token is cleared; the stored snapshot stays byte for byte.
    expect(localStorage.getItem('eb:snap:tSYNTH12345')).toBe(seededSnapshot);
  });
});
