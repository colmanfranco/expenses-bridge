import type { StoragePort } from './snapshotCache.ts';

// D-23: the one deliberate device-only key of the theme choice. index.html reads the same string in
// its pre-paint script; tests/ui/theme.test.ts asserts they match.
export const THEME_KEY = 'eb:theme';

export type ThemeMode = 'system' | 'light' | 'dark';

// Allowlist (T-03.1-12): only the exact strings 'light' and 'dark' count; anything else is Sistema.
export function readTheme(port: StoragePort): ThemeMode {
  const stored = port.getItem(THEME_KEY);
  return stored === 'light' || stored === 'dark' ? stored : 'system';
}

// Sistema is the default, so it is stored as the absence of the key.
export function saveTheme(port: StoragePort, mode: ThemeMode): void {
  if (mode === 'system') port.removeItem(THEME_KEY);
  else port.setItem(THEME_KEY, mode);
}

// data-theme on <html> forces a mode; no attribute follows prefers-color-scheme.
export function applyTheme(root: { dataset: DOMStringMap }, mode: ThemeMode): void {
  if (mode === 'system') delete root.dataset.theme;
  else root.dataset.theme = mode;
}

export function nextTheme(mode: ThemeMode): ThemeMode {
  if (mode === 'system') return 'light';
  if (mode === 'light') return 'dark';
  return 'system';
}
