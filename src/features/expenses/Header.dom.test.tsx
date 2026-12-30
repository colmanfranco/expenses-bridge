import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, type Mock, vi } from 'vitest';
import { isoToMs, nowMs, toIsoInstant } from '../../../shared/clock.ts';
import syntheticSnapshot from '../../../tests/fixtures/synthetic-snapshot.json';
import { App } from '../../App.tsx';
import { useAppStore } from '../../state/appStore.ts';
import { Header, REFRESH_COOLDOWN_MS } from './Header.tsx';

const TOKEN = 'tSYNTH12345';
const START = isoToMs('2026-12-29T12:00:00.000Z');

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

// Fake timers move setTimeout and setInterval but not Temporal.Now, so Header gets this clock.
let elapsedMs = 0;
const clock = () => START + elapsedMs;

function advance(ms: number) {
  elapsedMs += ms;
  act(() => {
    vi.advanceTimersByTime(ms);
  });
}

// The plan 01-06 props plus the plan 01-07 ones; every direct render spreads it and overrides only
// what its case tests.
const baseProps = {
  title: 'Casa (sintético)',
  fetchedAt: toIsoInstant(START - 5 * 60_000),
  isFetching: false,
  onRefresh: () => {},
  onChange: () => {},
  clock,
  totalSpentMinor: 0,
  entryCount: 0,
  incomeExcludedCount: 0,
  warnings: { unreadable: 0, unknownStatus: 0 },
};

describe('Header', () => {
  let onRefresh: Mock<() => void>;
  let onChange: Mock<() => void>;

  beforeEach(() => {
    vi.useFakeTimers();
    elapsedMs = 0;
    // Testing Library only drains its async wrapper under fake timers when it sees a global `jest`.
    vi.stubGlobal('jest', { advanceTimersByTime: vi.advanceTimersByTime });
    onRefresh = vi.fn<() => void>();
    onChange = vi.fn<() => void>();
  });

  function renderHeader(
    props: { fetchedAt?: string; isFetching?: boolean } & Partial<typeof baseProps> = {},
  ) {
    const { isFetching: initiallyFetching = false, ...overrides } = props;
    const element = (isFetching: boolean) => (
      <Header
        {...baseProps}
        {...overrides}
        isFetching={isFetching}
        onRefresh={onRefresh}
        onChange={onChange}
      />
    );
    const view = render(element(initiallyFetching));
    return { ...view, setFetching: (value: boolean) => view.rerender(element(value)) };
  }

  it('shows the title without the member names', () => {
    renderHeader();
    expect(screen.getByRole('heading', { name: 'Casa (sintético)' })).toBeInTheDocument();
    expect(screen.queryByText('Persona A y Persona B')).not.toBeInTheDocument();
  });

  it('hides the refresh glyph from screen readers', () => {
    renderHeader();
    const button = screen.getByRole('button', { name: 'Actualizar' });
    const glyph = button.querySelector('[aria-hidden="true"]');
    expect(glyph?.textContent).toBe('↻');
  });

  it('renders its actions under the count line, and no extra row without them', () => {
    const { unmount } = render(
      <Header {...baseProps} actions={<button type="button">Categorías</button>} />,
    );
    const count = screen.getByText('0 movimientos').parentElement;
    expect(count?.nextElementSibling).toContainElement(
      screen.getByRole('button', { name: 'Categorías' }),
    );
    unmount();
    const { container: bare } = render(<Header {...baseProps} />);
    expect(bare.querySelectorAll('header > div')).toHaveLength(1);
  });

  it('shows the time of the last update when it was today', () => {
    renderHeader({ fetchedAt: toIsoInstant(START - 5 * 60_000) });
    expect(screen.getByText(/^Actualizado a las \d{2}:\d{2}$/)).toBeInTheDocument();
  });

  it('shows the day and time of the last update when it was another day', () => {
    renderHeader({ fetchedAt: toIsoInstant(START - 3 * 24 * 60 * 60_000) });
    expect(screen.getByText(/^Actualizado el \d{1,2} \p{L}+, \d{2}:\d{2}$/u)).toBeInTheDocument();
  });

  it('ignores a second press within 30 s, shows a hint, and refreshes again after 30 s', async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    renderHeader();

    const button = screen.getByRole('button', { name: 'Actualizar' });
    await user.click(button);
    expect(onRefresh).toHaveBeenCalledTimes(1);
    expect(screen.queryByText('Espera unos segundos antes de volver a actualizar')).toBeNull();

    advance(REFRESH_COOLDOWN_MS - 1);
    await user.click(button);
    expect(onRefresh).toHaveBeenCalledTimes(1);
    expect(
      screen.getByText('Espera unos segundos antes de volver a actualizar'),
    ).toBeInTheDocument();

    advance(1);
    await user.click(button);
    expect(onRefresh).toHaveBeenCalledTimes(2);
    expect(screen.queryByText('Espera unos segundos antes de volver a actualizar')).toBeNull();
  });

  it('disables refresh while a fetch runs', () => {
    const { setFetching } = renderHeader({ isFetching: true });
    expect(screen.getByRole('button', { name: 'Actualizar' })).toBeDisabled();
    setFetching(false);
    expect(screen.getByRole('button', { name: 'Actualizar' })).toBeEnabled();
  });

  it('shows the total spent and the entry count', () => {
    renderHeader({ totalSpentMinor: 123_450, entryCount: 12 });
    // queryBy + not.toBeNull keeps the failure message on one line, which RED-evidence parsing needs.
    expect(screen.queryByText(/^Total gastado 1\.234,50\s€$/)).not.toBeNull();
    expect(screen.queryByText('12 movimientos')).not.toBeNull();
  });

  it('uses the singular for one entry', () => {
    renderHeader({ entryCount: 1 });
    expect(screen.getByText('1 movimiento')).toBeInTheDocument();
  });

  it('shows a zero total and no entries for an empty tricount', () => {
    renderHeader();
    expect(screen.getByText(/^Total gastado 0,00\s€$/)).toBeInTheDocument();
    expect(screen.getByText('0 movimientos')).toBeInTheDocument();
  });

  it.each([
    [0, null],
    [1, '1 ingreso excluido'],
    [3, '3 ingresos excluidos'],
  ])('shows %i excluded income as %j', (count, text) => {
    renderHeader({ incomeExcludedCount: count });
    if (text === null) expect(screen.queryByText(/excluido/)).toBeNull();
    else expect(screen.getByText(text)).toBeInTheDocument();
  });

  it('warns about entries that could not be read and do not count', () => {
    renderHeader({ warnings: { unreadable: 2, unknownStatus: 0 } });
    expect(
      screen.getByText(
        'Atención: 2 movimientos no se han podido leer o no se reconocen y no cuentan en el total.',
      ),
    ).toBeInTheDocument();
    expect(screen.queryByText(/estado nuevo/)).toBeNull();
  });

  it('uses the singular when exactly one entry is unreadable', () => {
    renderHeader({ warnings: { unreadable: 1, unknownStatus: 0 } });
    expect(
      screen.getByText(
        'Atención: 1 movimiento no se ha podido leer o no se reconoce y no cuenta en el total.',
      ),
    ).toBeInTheDocument();
  });

  it('warns about entries with a new status that do count', () => {
    renderHeader({ warnings: { unreadable: 0, unknownStatus: 3 } });
    expect(
      screen.getByText('3 movimientos tienen un estado nuevo y sí cuentan en el total.'),
    ).toBeInTheDocument();
    expect(screen.queryByText(/Atención/)).toBeNull();
  });

  it('shows no warning when everything was read', () => {
    renderHeader();
    expect(screen.queryByText(/Atención/)).toBeNull();
    expect(screen.queryByText(/estado nuevo/)).toBeNull();
  });

  it('calls onChange when Cambiar is pressed', async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    renderHeader();
    await user.click(screen.getByRole('button', { name: 'Cambiar' }));
    expect(onChange).toHaveBeenCalledTimes(1);
  });
});

describe('Cambiar in the app', () => {
  let fetchResponse: () => Promise<Response>;

  beforeEach(() => {
    localStorage.clear();
    useAppStore.setState({ activeToken: null });
    localStorage.setItem('eb:app', JSON.stringify({ state: { activeToken: TOKEN }, version: 1 }));
    localStorage.setItem(
      `eb:snap:${TOKEN}`,
      JSON.stringify({ v: 1, data: { savedAtMs: nowMs(), snapshot: syntheticSnapshot } }),
    );
    void useAppStore.persist.rehydrate();
    fetchResponse = async () => new Response(JSON.stringify(syntheticSnapshot), { status: 200 });
    vi.stubGlobal('fetch', () => fetchResponse());
  });

  function renderApp() {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={client}>
        <App />
      </QueryClientProvider>,
    );
  }

  it('returns to the paste box and keeps every stored key of the previous token', async () => {
    const user = userEvent.setup();
    renderApp();
    await user.click(await screen.findByRole('button', { name: 'Cambiar' }));

    expect(screen.getByLabelText('Pega el enlace de tu Tricount')).toBeInTheDocument();
    expect(useAppStore.getState().activeToken).toBeNull();
    expect(JSON.parse(localStorage.getItem('eb:app') as string).state.activeToken).toBeNull();
    expect(localStorage.getItem(`eb:snap:${TOKEN}`)).not.toBeNull();
  });

  it('does not re-remember the token when a background refresh finishes after Cambiar', async () => {
    let resolveFetch!: (response: Response) => void;
    fetchResponse = () =>
      new Promise<Response>((resolve) => {
        resolveFetch = resolve;
      });
    const user = userEvent.setup();
    renderApp();
    await user.click(await screen.findByRole('button', { name: 'Cambiar' }));

    await act(async () => {
      resolveFetch(new Response(JSON.stringify(syntheticSnapshot), { status: 200 }));
      await new Promise((resolve) => setTimeout(resolve, 50));
    });
    expect(useAppStore.getState().activeToken).toBeNull();
    expect(screen.getByLabelText('Pega el enlace de tu Tricount')).toBeInTheDocument();
  });
});
