import { describe, expect, it } from 'vitest';
import { errorMessage } from '../../src/i18n/es.ts';

const FALLBACK = 'Ha ocurrido un error inesperado.';

describe('errorMessage', () => {
  it('returns the Spanish text of a known code', () => {
    expect(errorMessage('NETWORK_ERROR')).toContain('Sin conexión');
  });

  it('falls back for an unknown code', () => {
    expect(errorMessage('SOMETHING_NEW')).toBe(FALLBACK);
  });

  it.each(['constructor', 'toString', '__proto__', 'hasOwnProperty'])(
    'falls back for the inherited object key %s that a server body could carry',
    (code) => {
      expect(errorMessage(code)).toBe(FALLBACK);
    },
  );
});
