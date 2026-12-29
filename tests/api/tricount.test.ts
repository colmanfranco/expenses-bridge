import { afterEach, describe, expect, it, vi } from 'vitest';

describe('deployed entry api/tricount.ts', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
    vi.resetModules();
  });

  it('rejects a well-formed token that is not allowlisted with zero upstream calls', async () => {
    vi.stubEnv('TRICOUNT_ALLOWED_TOKENS', 'tSYNTH12345');
    vi.stubEnv('TRICOUNT_APP_ID', 'APPID-FAKE-111');
    vi.stubEnv('TRICOUNT_DEVICE_TOKEN', 'DEVICE-FAKE-222');
    vi.spyOn(console, 'error').mockImplementation(() => {});
    // The spy goes in before the import: the entry captures globalThis.fetch at module load.
    const spy = vi.spyOn(globalThis, 'fetch');
    vi.resetModules();
    const { default: entry } = await import('../../api/tricount.ts');

    const response = await entry.fetch(
      new Request('http://localhost/api/tricount?token=tOTHER99999'),
    );

    expect(response.status).toBe(403);
    expect(((await response.json()) as { error: { code: string } }).error.code).toBe(
      'TOKEN_NOT_ALLOWED',
    );
    expect(spy).not.toHaveBeenCalled();
  });

  it('rejects malformed tokens and extra parameters with zero upstream calls', async () => {
    vi.stubEnv('TRICOUNT_ALLOWED_TOKENS', 'tSYNTH12345');
    vi.stubEnv('TRICOUNT_APP_ID', 'APPID-FAKE-111');
    vi.stubEnv('TRICOUNT_DEVICE_TOKEN', 'DEVICE-FAKE-222');
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const spy = vi.spyOn(globalThis, 'fetch');
    vi.resetModules();
    const { default: entry } = await import('../../api/tricount.ts');

    for (const query of ['?token=tBAD', '?token=tSYNTH12345&x=1', '']) {
      const response = await entry.fetch(new Request(`http://localhost/api/tricount${query}`));
      expect(response.status, query).toBe(400);
    }
    expect(spy).not.toHaveBeenCalled();
  });

  it('fails closed with zero upstream calls when the allowlist env var is unset', async () => {
    vi.stubEnv('TRICOUNT_ALLOWED_TOKENS', '');
    vi.stubEnv('TRICOUNT_APP_ID', 'APPID-FAKE-111');
    vi.stubEnv('TRICOUNT_DEVICE_TOKEN', 'DEVICE-FAKE-222');
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const spy = vi.spyOn(globalThis, 'fetch');
    vi.resetModules();
    const { default: entry } = await import('../../api/tricount.ts');

    const response = await entry.fetch(
      new Request('http://localhost/api/tricount?token=tSYNTH12345'),
    );

    expect(response.status).toBe(500);
    expect(spy).not.toHaveBeenCalled();
  });
});
