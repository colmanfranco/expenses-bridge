import { act, cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import fileFixture from '../../../tests/fixtures/tags-file.v1.json';
import { nameKey } from '../../domain/names.ts';
import { tagsDataSchema } from '../../domain/tags.ts';
import { tagsFileSchema } from '../../domain/tagsFile.ts';
import { useTagsStore } from '../../state/tagsStore.ts';
import { downloadText, ExportImport } from './ExportImport.tsx';

const TOKEN = 'tSYNTH12345';

beforeEach(() => {
  useTagsStore.setState({ byToken: {} });
  // After the setState: persist writes the emptied state, and a first visit has no key at all.
  localStorage.clear();
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('ExportImport export (STOR-02)', () => {
  it('downloads the dated tags file and shows the status for 4 s', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    // Testing Library only drains its async wrapper under fake timers when it sees a global `jest`.
    vi.stubGlobal('jest', { advanceTimersByTime: vi.advanceTimersByTime });
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    useTagsStore.getState().assignName(TOKEN, nameKey('Alquiler'), 'std:hogar');
    useTagsStore.getState().setException(TOKEN, 'e-1', 'std:ocio');
    const download = vi.fn<(filename: string, text: string) => void>();
    render(<ExportImport token={TOKEN} today={() => '2026-12-30'} download={download} />);

    await user.click(screen.getByRole('button', { name: 'Exportar etiquetas' }));

    expect(download).toHaveBeenCalledTimes(1);
    const [filename, text] = download.mock.calls[0] ?? [];
    expect(filename).toBe('expenses-bridge-tags-2026-12-30.json');
    const file = tagsFileSchema.parse(JSON.parse(text ?? ''));
    expect(file.data.nameRules).toEqual(useTagsStore.getState().byToken[TOKEN]?.nameRules);
    expect(screen.getByRole('status')).toHaveTextContent('Etiquetas exportadas');

    act(() => {
      vi.advanceTimersByTime(3_999);
    });
    expect(screen.getByRole('status')).toBeInTheDocument();
    act(() => {
      vi.advanceTimersByTime(1);
    });
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });
});

describe('downloadText (WR-06)', () => {
  it('revokes the object URL only after the browser had time to start the download', () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    const createObjectURL = vi.fn(() => 'blob:fake');
    const revokeObjectURL = vi.fn();
    // jsdom has neither function; they are set on the real URL class and removed again below.
    Object.assign(URL, { createObjectURL, revokeObjectURL });
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    try {
      downloadText('etiquetas.json', '{}');

      expect(click).toHaveBeenCalledTimes(1);
      expect(revokeObjectURL).not.toHaveBeenCalled();
      vi.runAllTimers();
      expect(revokeObjectURL).toHaveBeenCalledExactlyOnceWith('blob:fake');
    } finally {
      click.mockRestore();
      Reflect.deleteProperty(URL, 'createObjectURL');
      Reflect.deleteProperty(URL, 'revokeObjectURL');
    }
  });
});

describe('ExportImport status timer (WR-05)', () => {
  function fakeTimers() {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    vi.stubGlobal('jest', { advanceTimersByTime: vi.advanceTimersByTime });
    return userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
  }

  it('gives the latest status its full 4 s when two arrive back to back', async () => {
    const user = fakeTimers();
    render(<ExportImport token={TOKEN} download={() => {}} />);
    const exportButton = screen.getByRole('button', { name: 'Exportar etiquetas' });
    await user.click(exportButton);
    act(() => {
      vi.advanceTimersByTime(3_000);
    });
    await user.click(exportButton);
    act(() => {
      vi.advanceTimersByTime(3_999);
    });
    expect(screen.getByRole('status')).toBeInTheDocument();
    act(() => {
      vi.advanceTimersByTime(1);
    });
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });

  it('leaves no error behind when the timer fires after the component unmounted', async () => {
    const user = fakeTimers();
    const errors = vi.spyOn(console, 'error').mockImplementation(() => {});
    const view = render(<ExportImport token={TOKEN} download={() => {}} />);
    await user.click(screen.getByRole('button', { name: 'Exportar etiquetas' }));
    view.unmount();
    act(() => {
      vi.advanceTimersByTime(5_000);
    });
    expect(errors).not.toHaveBeenCalled();
    errors.mockRestore();
  });
});

const fixtureText = JSON.stringify(fileFixture);
const fixtureTags = tagsDataSchema.parse(fileFixture.data);

function fileOf(text: string): File {
  return new File([text], 'etiquetas.json', { type: 'application/json' });
}

function renderImport() {
  const view = render(<ExportImport token={TOKEN} download={() => {}} />);
  const input = view.container.querySelector('input[type="file"]');
  if (!(input instanceof HTMLInputElement)) throw new Error('no file input');
  return { input };
}

const stored = () => useTagsStore.getState().byToken[TOKEN];

describe('ExportImport import (STOR-02)', () => {
  it('opens the confirmation with the counts and writes nothing on No importar', async () => {
    const user = userEvent.setup();
    useTagsStore.getState().assignName(TOKEN, nameKey('Alquiler'), 'std:hogar');
    const before = stored();
    const { input } = renderImport();

    await user.upload(input, fileOf(fixtureText));

    const dialog = await screen.findByRole('dialog', { name: 'Importar etiquetas' });
    expect(dialog).toHaveTextContent(
      'Se reemplazarán las etiquetas de este tricount por 3 reglas, 1 excepción, 1 categoría. ' +
        'Las etiquetas actuales se perderán. Exporta antes si quieres conservarlas.',
    );
    expect(stored()).toBe(before);

    await user.click(screen.getByRole('button', { name: 'No importar' }));
    expect(screen.queryByRole('dialog', { name: 'Importar etiquetas' })).not.toBeInTheDocument();
    expect(stored()).toBe(before);
  });

  it('writes nothing when the backdrop closes the dialog', async () => {
    const user = userEvent.setup();
    const { input } = renderImport();
    await user.upload(input, fileOf(fixtureText));
    const dialog = await screen.findByRole('dialog', { name: 'Importar etiquetas' });
    // jsdom has no layout: a dialog box away from (0, 0) makes the pointer's (0, 0) a backdrop tap.
    dialog.getBoundingClientRect = () => new DOMRect(10, 10, 100, 100);
    await user.click(dialog);
    expect(screen.queryByRole('dialog', { name: 'Importar etiquetas' })).not.toBeInTheDocument();
    expect(stored()).toBeUndefined();
  });

  it('replaces this tricount only on Reemplazar etiquetas and shows the result for 4 s', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    vi.stubGlobal('jest', { advanceTimersByTime: vi.advanceTimersByTime });
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    useTagsStore.getState().assignName(TOKEN, nameKey('Alquiler'), 'std:hogar');
    useTagsStore.getState().assignName('tOTHER12345', 'otro', 'std:ocio');
    const other = useTagsStore.getState().byToken.tOTHER12345;
    const { input } = renderImport();

    await user.upload(input, fileOf(fixtureText));
    await user.click(await screen.findByRole('button', { name: 'Reemplazar etiquetas' }));

    expect(stored()).toEqual(fixtureTags);
    expect(useTagsStore.getState().byToken.tOTHER12345).toBe(other);
    expect(screen.queryByRole('dialog', { name: 'Importar etiquetas' })).not.toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent(
      'Etiquetas importadas: 3 reglas, 1 excepción, 1 categoría.',
    );
    act(() => {
      vi.advanceTimersByTime(4_000);
    });
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });

  it('importing the same file twice leaves deep-equal tags', async () => {
    const user = userEvent.setup();
    const { input } = renderImport();
    for (let i = 0; i < 2; i++) {
      await user.upload(input, fileOf(fixtureText));
      await user.click(await screen.findByRole('button', { name: 'Reemplazar etiquetas' }));
    }
    expect(stored()).toEqual(fixtureTags);
  });

  it('round-trips an export into another tricount', async () => {
    const user = userEvent.setup();
    useTagsStore.setState({ byToken: { [TOKEN]: fixtureTags } });
    let exported = '';
    const view = render(
      <ExportImport
        token={TOKEN}
        download={(_name, text) => {
          exported = text;
        }}
      />,
    );
    await user.click(screen.getByRole('button', { name: 'Exportar etiquetas' }));
    view.unmount();

    const partner = render(<ExportImport token="tPARTNER1234" download={() => {}} />);
    const input = partner.container.querySelector('input[type="file"]');
    if (!(input instanceof HTMLInputElement)) throw new Error('no file input');
    await user.upload(input, fileOf(exported));
    await user.click(await screen.findByRole('button', { name: 'Reemplazar etiquetas' }));
    expect(useTagsStore.getState().byToken.tPARTNER1234).toEqual(fixtureTags);
  });

  it.each([
    [
      'no es json',
      'No se pudo leer el archivo. Elige un archivo de etiquetas exportado desde esta app.',
    ],
    [
      '[]',
      'El archivo no tiene el formato esperado. Elige un archivo de etiquetas exportado desde esta app.',
    ],
    [
      JSON.stringify({ ...fileFixture, version: 2 }),
      'Este archivo viene de una versión más nueva de la app. Actualiza la app e inténtalo de nuevo.',
    ],
    [
      JSON.stringify({
        ...fileFixture,
        data: {
          ...fileFixture.data,
          nameRules: { lorem: 'cus:00000000-0000-4000-8000-0000000000ff' },
        },
      }),
      'El archivo está incompleto: hay reglas que apuntan a categorías que no existen.',
    ],
  ])('shows an alert for %#, opens no dialog and keeps the tags', async (text, message) => {
    const user = userEvent.setup();
    useTagsStore.getState().assignName(TOKEN, nameKey('Alquiler'), 'std:hogar');
    const before = stored();
    const { input } = renderImport();

    await user.upload(input, fileOf(text));

    expect(await screen.findByRole('alert')).toHaveTextContent(message);
    expect(screen.queryByRole('dialog', { name: 'Importar etiquetas' })).not.toBeInTheDocument();
    expect(stored()).toBe(before);

    await user.click(screen.getByRole('button', { name: 'Cerrar' }));
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('refuses a file over 1 MB without reading it', async () => {
    const user = userEvent.setup();
    const { input } = renderImport();
    const big = new File(['x'.repeat(1_000_001)], 'grande.json', { type: 'application/json' });
    const read = vi.spyOn(big, 'text');

    await user.upload(input, big);

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'El archivo es demasiado grande para ser un archivo de etiquetas.',
    );
    expect(read).not.toHaveBeenCalled();
    expect(stored()).toBeUndefined();
  });

  it('disables Importar etiquetas while a file is being read', async () => {
    const user = userEvent.setup();
    const { input } = renderImport();
    let finish: (text: string) => void = () => {};
    const pending = new Promise<string>((resolve) => {
      finish = resolve;
    });
    const file = fileOf(fixtureText);
    Object.defineProperty(file, 'text', { value: () => pending });

    await user.upload(input, file);
    const button = screen.getByRole('button', { name: 'Importar etiquetas' });
    expect(button).toBeDisabled();

    await act(async () => {
      finish(fixtureText);
      await pending;
    });
    expect(button).toBeEnabled();
    expect(await screen.findByRole('dialog', { name: 'Importar etiquetas' })).toBeInTheDocument();
  });
});
