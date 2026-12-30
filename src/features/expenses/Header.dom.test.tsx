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

  function renderHeader(props: { fetchedAt?: string; isFetching?: boolean } = {}) {
    const element = (isFetching: boolean) => (
      <Header
        title="Casa (sintético)"
        memberNames={['Persona A', 'Persona B']}
        fetchedAt={props.fetchedAt ?? toIsoInstant(START - 5 * 60_000)}
        isFetching={isFetching}
        onRefresh={onRefresh}
        onChange={onChange}
        clock={clock}
      />
    );
    const view = render(element(props.isFetching ?? false));
    return { ...view, setFetching: (value: boolean) => view.rerender(element(value)) };
  }

  it('shows the title and both member names', () => {
    renderHeader();
    expect(screen.getByRole('heading', { name: 'Casa (sintético)' })).toBeInTheDocument();
    expect(screen.getByText('Persona A y Persona B')).toBeInTheDocument();
  });

  it('shows how long ago the data was fetched', () => {
    renderHeader();
    expect(screen.getByText('Actualizado hace 5 min')).toBeInTheDocument();
  });

  it('disables refresh for exactly 30 s after a press that falls between two clock ticks', async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    renderHeader();
    advance(400);

    const button = screen.getByRole('button', { name: '↻ Actualizar' });
    await user.click(button);
    expect(onRefresh).toHaveBeenCalledTimes(1);
    expect(button).toBeDisabled();
    expect(button).toHaveAttribute('title', 'Espera unos segundos antes de volver a actualizar');

    advance(REFRESH_COOLDOWN_MS - 1);
    expect(button).toBeDisabled();
    advance(1);
    expect(button).toBeEnabled();
  });

  it('disables refresh while a fetch runs', () => {
    const { setFetching } = renderHeader({ isFetching: true });
    expect(screen.getByRole('button', { name: '↻ Actualizar' })).toBeDisabled();
    setFetching(false);
    expect(screen.getByRole('button', { name: '↻ Actualizar' })).toBeEnabled();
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
