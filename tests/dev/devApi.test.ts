import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { createServer, type ViteDevServer } from 'vite';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { snapshotSchema } from '../../shared/snapshot.ts';

const PROBE_DIR = resolve('.private');
const PROBE_FILE = resolve(PROBE_DIR, 'fs-deny-probe.json');
const PROBE_SECRET = 'FS-DENY-PROBE-SECRET';

describe('dev server /api/tricount (D-17 fixture mode)', () => {
  let server: ViteDevServer;
  let base: string;

  beforeAll(async () => {
    // A throwaway file under .private/ to prove the dev server refuses to serve that directory.
    mkdirSync(PROBE_DIR, { recursive: true });
    writeFileSync(PROBE_FILE, JSON.stringify({ secret: PROBE_SECRET }));

    server = await createServer({
      configFile: 'vite.config.ts',
      logLevel: 'silent',
      server: { port: 0, host: '127.0.0.1', hmr: false },
    });
    await server.listen();
    const url = server.resolvedUrls?.local[0];
    if (url === undefined) throw new Error('dev server has no local URL');
    base = url.replace(/\/$/, '');
  });

  afterAll(async () => {
    await server?.close();
    rmSync(PROBE_FILE, { force: true });
  });

  it('serves a schema-valid snapshot with no-store caching and no credentials', async () => {
    const response = await fetch(`${base}/api/tricount?token=tSYNTH12345`);
    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toContain('application/json');
    expect(response.headers.get('cache-control')).toBe('private, no-store');
    expect(snapshotSchema.safeParse(await response.json()).success).toBe(true);
  });

  it('refuses to serve files under .private/ while still serving other project files', async () => {
    // Control: an ordinary project file is served, so the refusals below come from fs.deny.
    const control = await fetch(`${base}/tests/fixtures/synthetic-snapshot.json`);
    expect(control.status).toBe(200);

    const urls = [
      '/.private/fs-deny-probe.json',
      '/.private/fs-deny-probe.json?import',
      `/@fs${PROBE_FILE}`,
      `/@fs${PROBE_FILE}?import`,
    ];
    for (const url of urls) {
      const response = await fetch(`${base}${url}`);
      const body = await response.text();
      expect(response.status, url).toBeGreaterThanOrEqual(400);
      expect(body, url).not.toContain(PROBE_SECRET);
    }

    // The API still works alongside the deny rule.
    expect((await fetch(`${base}/api/tricount?token=tSYNTH12345`)).status).toBe(200);
  });

  describe('category writes (fixture mode, in memory)', () => {
    const post = (body: unknown, contentType = 'application/json') =>
      fetch(`${base}/api/tricount`, {
        method: 'POST',
        headers: { 'Content-Type': contentType },
        body: JSON.stringify(body),
      });
    const readEntries = async () => {
      const response = await fetch(`${base}/api/tricount?token=tSYNTH12345`);
      return snapshotSchema.parse(await response.json()).entries;
    };

    it('applies a write to the in-memory snapshot and shows it in the next GET', async () => {
      const [first] = await readEntries();
      if (first === undefined) throw new Error('fixture has no entries');
      const entryId = first.id;

      const response = await post({
        token: 'tSYNTH12345',
        entryId,
        category: 'GROCERIES',
        categoryCustom: '',
      });
      expect(response.status).toBe(200);
      expect(await response.json()).toEqual({ ok: true });

      const after = (await readEntries()).find((entry) => entry.id === entryId);
      expect(after?.category).toBe('GROCERIES');
    });

    it('refuses a non-JSON media type with 415 and changes nothing', async () => {
      const before = await readEntries();
      const [first] = before;
      if (first === undefined) throw new Error('fixture has no entries');
      const response = await post(
        { token: 'tSYNTH12345', entryId: first.id, category: 'TRAVEL', categoryCustom: '' },
        'text/plain',
      );
      expect(response.status).toBe(415);
      expect(await readEntries()).toEqual(before);
    });

    it('refuses PUT with 405 and an Allow header', async () => {
      const response = await fetch(`${base}/api/tricount`, { method: 'PUT' });
      expect(response.status).toBe(405);
      expect(response.headers.get('allow')).toBe('GET, POST');
    });

    it('refuses an invalid body with 400 and an unknown entry with 404', async () => {
      const invalid = await post({ token: 'tSYNTH12345', entryId: 'x', category: 'NOPE' });
      expect(invalid.status).toBe(400);

      const unknown = await post({
        token: 'tSYNTH12345',
        entryId: 'no-such-entry',
        category: 'GROCERIES',
        categoryCustom: '',
      });
      expect(unknown.status).toBe(404);
    });
  });
});
