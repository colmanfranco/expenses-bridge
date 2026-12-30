import { act, cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { nameKey } from '../../domain/names.ts';
import { tagsFileSchema } from '../../domain/tagsFile.ts';
import { useTagsStore } from '../../state/tagsStore.ts';
import { ExportImport } from './ExportImport.tsx';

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
