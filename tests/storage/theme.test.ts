import { describe, expect, it } from 'vitest';
import type { StoragePort } from '../../src/storage/snapshotCache.ts';
import {
  applyTheme,
  nextTheme,
  readTheme,
  saveTheme,
  THEME_KEY,
  type ThemeMode,
} from '../../src/storage/theme.ts';

function memoryPort(): StoragePort & { store: Map<string, string> } {
  const store = new Map<string, string>();
  return {
    store,
    getItem: (key) => store.get(key) ?? null,
    setItem: (key, value) => {
      store.set(key, value);
    },
    removeItem: (key) => {
      store.delete(key);
    },
  };
}

describe('theme storage', () => {
  it('uses the eb: key family', () => {
    expect(THEME_KEY).toBe('eb:theme');
  });

  it('reads nothing stored as system', () => {
    expect(readTheme(memoryPort())).toBe('system');
  });

  it.each(['light', 'dark'] as const)('reads a stored %s', (mode) => {
    const port = memoryPort();
    port.setItem(THEME_KEY, mode);
    expect(readTheme(port)).toBe(mode);
  });

  it.each(['purple', 'LIGHT', 'Dark', '', ' light', 'system', '{"a":1}'])(
    'reads the unknown value %j as system',
    (garbage) => {
      const port = memoryPort();
      port.setItem(THEME_KEY, garbage);
      expect(readTheme(port)).toBe('system');
    },
  );

  it('saves light and dark under eb:theme', () => {
    const port = memoryPort();
    saveTheme(port, 'light');
    expect(port.store.get('eb:theme')).toBe('light');
    saveTheme(port, 'dark');
    expect(port.store.get('eb:theme')).toBe('dark');
  });

  it('removes the key for system', () => {
    const port = memoryPort();
    saveTheme(port, 'dark');
    saveTheme(port, 'system');
    expect(port.store.has('eb:theme')).toBe(false);
  });
});

describe('applyTheme', () => {
  it('sets data-theme for light and dark', () => {
    const root = { dataset: {} as DOMStringMap };
    applyTheme(root, 'light');
    expect(root.dataset.theme).toBe('light');
    applyTheme(root, 'dark');
    expect(root.dataset.theme).toBe('dark');
  });

  it('deletes data-theme for system', () => {
    const root = { dataset: { theme: 'dark' } as DOMStringMap };
    applyTheme(root, 'system');
    expect('theme' in root.dataset).toBe(false);
  });
});

describe('nextTheme', () => {
  it('cycles system, light, dark, system', () => {
    const seen: ThemeMode[] = ['system'];
    for (let i = 0; i < 3; i += 1) seen.push(nextTheme(seen[i] as ThemeMode));
    expect(seen).toEqual(['system', 'light', 'dark', 'system']);
  });
});
