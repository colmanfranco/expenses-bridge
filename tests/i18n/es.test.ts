import { describe, expect, it } from 'vitest';
import { errorMessage } from '../../src/i18n/es.ts';

const FALLBACK = 'Ha ocurrido un error inesperado.';

describe('errorMessage', () => {
  it('returns the Spanish text of a known code', () => {
    expect(errorMessage('NETWORK_ERROR')).toContain('Sin conexión');
  });

  it('tells the user a refused write was not saved and to refresh, never to register again', () => {
    const text = errorMessage('WRITE_REFUSED');
    expect(text).not.toBe(FALLBACK);
    expect(text).toContain('no se ha guardado');
    expect(text).toContain('Actualizar');
    expect(text).not.toMatch(/register|join:tricount|instalación/);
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
