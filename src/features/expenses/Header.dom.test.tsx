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
  delete document.documentElement.dataset.theme;
  localStorage.removeItem('eb:theme');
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

  it('gives Volver and an enabled Actualizar a clickable look that a disabled Actualizar never gets (quick 261231-rlg)', () => {
    renderHeader();
    expect(screen.getByRole('button', { name: 'Actualizar' })).toHaveClass(
      'enabled:cursor-pointer',
      'enabled:hover:bg-gray-100',
      'enabled:active:bg-gray-200',
      'focus-visible:outline-2',
    );
    expect(screen.getByRole('button', { name: 'Actualizar' })).not.toHaveClass('hover:bg-gray-100');
    expect(screen.getByRole('button', { name: 'Volver' })).toHaveClass(
      'cursor-pointer',
      'hover:bg-gray-100',
      'active:bg-gray-200',
    );
  });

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

  it('renders its actions under the total, and no extra row without them', () => {
    const { container, unmount } = render(
      <Header {...baseProps} actions={<button type="button">Categorías</button>} />,
    );
    const total = screen.getByText(/^Total gastado/);
    const categories = screen.getByRole('button', { name: 'Categorías' });
    expect(
      total.compareDocumentPosition(categories) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(container.querySelectorAll('header > div')).toHaveLength(3);
    unmount();
    const { container: bare } = render(<Header {...baseProps} />);
    expect(bare.querySelectorAll('header > div')).toHaveLength(2);
  });

  it('shows the update time just left of Actualizar on the Volver row, above the title', () => {
    renderHeader();
    const heading = screen.getByRole('heading', { name: 'Casa (sintético)' });
    const back = screen.getByRole('button', { name: 'Volver' });
    const refresh = screen.getByRole('button', { name: 'Actualizar' });
    const time = screen.getByText(/^Actualizado a las \d{2}:\d{2}$/);
    expect(back.closest('header > div')).toContainElement(refresh);
    expect(time.nextElementSibling).toBe(refresh);
    expect(back.closest('header > div')).not.toContainElement(heading);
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

  it('hides the cooldown hint when the 30 s window ends, without another press', async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    renderHeader();

    const button = screen.getByRole('button', { name: 'Actualizar' });
    await user.click(button);
    advance(5_000);
    await user.click(button);
    expect(
      screen.getByText('Espera unos segundos antes de volver a actualizar'),
    ).toBeInTheDocument();

    advance(REFRESH_COOLDOWN_MS - 5_000);
    expect(screen.queryByText('Espera unos segundos antes de volver a actualizar')).toBeNull();
  });

  it('disables refresh while a fetch runs', () => {
    const { setFetching } = renderHeader({ isFetching: true });
    expect(screen.getByRole('button', { name: 'Actualizar' })).toBeDisabled();
    setFetching(false);
    expect(screen.getByRole('button', { name: 'Actualizar' })).toBeEnabled();
  });

  it('puts the theme button right after Actualizar, named for the system mode, with no data-theme', () => {
    renderHeader();
    const refresh = screen.getByRole('button', { name: 'Actualizar' });
    const theme = screen.getByRole('button', { name: 'Tema: sistema. Cambiar a claro' });
    const time = screen.getByText(/^Actualizado a las \d{2}:\d{2}$/);
    expect(refresh.nextElementSibling).toBe(theme);
    expect(time.nextElementSibling).toBe(refresh);
    expect(theme.querySelector('svg')).toHaveAttribute('aria-hidden', 'true');
    expect(document.documentElement.dataset.theme).toBeUndefined();
  });

  it('walks claro, oscuro and back to sistema, saving each choice on the device', async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    renderHeader();
    const root = document.documentElement;

    await user.click(screen.getByRole('button', { name: 'Tema: sistema. Cambiar a claro' }));
    expect(root.dataset.theme).toBe('light');
    expect(localStorage.getItem('eb:theme')).toBe('light');

    await user.click(screen.getByRole('button', { name: 'Tema: claro. Cambiar a oscuro' }));
    expect(root.dataset.theme).toBe('dark');
    expect(localStorage.getItem('eb:theme')).toBe('dark');

    await user.click(screen.getByRole('button', { name: 'Tema: oscuro. Cambiar a sistema' }));
    expect(root.dataset.theme).toBeUndefined();
    expect(localStorage.getItem('eb:theme')).toBeNull();
    expect(
      screen.getByRole('button', { name: 'Tema: sistema. Cambiar a claro' }),
    ).toBeInTheDocument();
  });

  it('starts from a stored dark choice', () => {
    localStorage.setItem('eb:theme', 'dark');
    renderHeader();
    expect(
      screen.getByRole('button', { name: 'Tema: oscuro. Cambiar a sistema' }),
    ).toBeInTheDocument();
  });

  it('reads an unknown stored value as sistema', () => {
    localStorage.setItem('eb:theme', 'purple');
    renderHeader();
    expect(
      screen.getByRole('button', { name: 'Tema: sistema. Cambiar a claro' }),
    ).toBeInTheDocument();
  });

  it('keeps the update time shrinkable so the row fits with the theme button', () => {
    renderHeader();
    const time = screen.getByText(/^Actualizado a las \d{2}:\d{2}$/);
    expect(time).toHaveClass('min-w-0', 'truncate');
    // A narrow screen can cut the visible text, so the full text is on the title (IN-03).
    expect(time).toHaveAttribute('title', time.textContent ?? '');
    expect(screen.getByRole('button', { name: 'Actualizar' })).toHaveClass('shrink-0');
  });

  it('shows the total spent directly under the title and no entry count', () => {
    renderHeader({ totalSpentMinor: 123_450 });
    const heading = screen.getByRole('heading', { name: 'Casa (sintético)' });
    expect(heading.nextElementSibling?.textContent).toMatch(/^Total gastado 1\.234,50\s€$/);
    expect(screen.queryByText(/movimiento/)).toBeNull();
  });

  it('shows a zero total for an empty tricount', () => {
    renderHeader();
    expect(screen.getByText(/^Total gastado 0,00\s€$/)).toBeInTheDocument();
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

  it('calls onChange when Volver at the top is pressed', async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    renderHeader();
    const volver = screen.getByRole('button', { name: 'Volver' });
    const heading = screen.getByRole('heading', { name: 'Casa (sintético)' });
    expect(volver.compareDocumentPosition(heading) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(volver.querySelector('svg')).toHaveAttribute('aria-hidden', 'true');
    await user.click(volver);
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('button', { name: 'Cambiar' })).toBeNull();
  });
});

describe('Volver in the app', () => {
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
    await user.click(await screen.findByRole('button', { name: 'Volver' }));

    expect(screen.getByLabelText('Pega el enlace de tu Tricount')).toBeInTheDocument();
    expect(useAppStore.getState().activeToken).toBeNull();
    expect(JSON.parse(localStorage.getItem('eb:app') as string).state.activeToken).toBeNull();
    expect(localStorage.getItem(`eb:snap:${TOKEN}`)).not.toBeNull();
  });

  it('does not re-remember the token when a background refresh finishes after Volver', async () => {
    let resolveFetch!: (response: Response) => void;
    fetchResponse = () =>
      new Promise<Response>((resolve) => {
        resolveFetch = resolve;
      });
    const user = userEvent.setup();
    renderApp();
    await user.click(await screen.findByRole('button', { name: 'Volver' }));

    await act(async () => {
      resolveFetch(new Response(JSON.stringify(syntheticSnapshot), { status: 200 }));
      await new Promise((resolve) => setTimeout(resolve, 50));
    });
    expect(useAppStore.getState().activeToken).toBeNull();
    expect(screen.getByLabelText('Pega el enlace de tu Tricount')).toBeInTheDocument();
  });
});
