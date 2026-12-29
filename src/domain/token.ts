import { TOKEN_PATTERN } from '../../shared/token.ts';

// Accepts a bare token or a tricount.com link; anything else is null. Case is preserved.
export function parseTricountInput(raw: string): string | null {
  const input = raw.trim();
  if (TOKEN_PATTERN.test(input)) return input;
  try {
    const url = new URL(input);
    if (url.hostname !== 'tricount.com' && url.hostname !== 'www.tricount.com') return null;
    // The last non-empty path segment tolerates a language prefix, trailing slash, query and hash.
    const last = url.pathname.split('/').filter(Boolean).at(-1) ?? '';
    return TOKEN_PATTERN.test(last) ? last : null;
  } catch {
    return null;
  }
}
