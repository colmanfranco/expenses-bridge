import { existsSync, readFileSync } from 'node:fs';
import type { ServerResponse } from 'node:http';
import { resolve } from 'node:path';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import type { Plugin } from 'vite';
import { defineConfig } from 'vitest/config';
import { categoryWriteSchema, patchSnapshotEntry } from './shared/categoryWrite.ts';
import type { Snapshot } from './shared/snapshot.ts';

async function readBody(req: AsyncIterable<Buffer | string>): Promise<Buffer> {
  const chunks: Buffer[] = [];
  for await (const chunk of req)
    chunks.push(typeof chunk === 'string' ? Buffer.from(chunk) : chunk);
  return Buffer.concat(chunks);
}

// Dev-only /api/tricount (D-17). Default: serve a fixture, so local work never spends the upstream
// rate limit or needs credentials. Fixture writes (POST) are validated with the shared schema and
// applied to an in-memory copy of the fixture only: no file and no upstream is ever touched, and a
// restart of the dev server resets them. TRICOUNT_LIVE=1: run the real handler with the separate dev
// installation's credentials file; the method, body, content-type and Sec-Fetch-Site header are
// forwarded, so local writes pass the same gates as production. `apply: 'serve'` keeps all of this
// out of the build, and the fixture and file-reading code lives here only, never in api/ or server/.
function tricountDevApi(): Plugin {
  return {
    name: 'tricount-dev-api',
    apply: 'serve',
    configureServer(server) {
      const root = server.config.root;
      const live = process.env.TRICOUNT_LIVE === '1';
      if (live) process.loadEnvFile(resolve(root, '.private/tricount-creds.dev.env'));

      const realSnapshot = resolve(root, '.private/snapshot.json');
      const syntheticSnapshot = resolve(root, 'tests/fixtures/synthetic-snapshot.json');

      // Fixture mode only: the snapshot copy that GETs read and POSTs patch (RESEARCH Pitfall 10).
      let fixture: Snapshot | undefined;
      const sendJson = (res: ServerResponse, status: number, body: string, headers = {}) => {
        res.statusCode = status;
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        res.setHeader('Cache-Control', 'private, no-store');
        for (const [name, value] of Object.entries(headers)) res.setHeader(name, String(value));
        res.end(body);
      };
      const sendError = (res: ServerResponse, status: number, code: string, headers = {}) =>
        sendJson(res, status, JSON.stringify({ error: { code } }), headers);

      server.middlewares.use('/api/tricount', async (req, res) => {
        try {
          if (!live) {
            fixture ??= JSON.parse(
              readFileSync(existsSync(realSnapshot) ? realSnapshot : syntheticSnapshot, 'utf8'),
            ) as Snapshot;
            if (req.method === 'GET') return sendJson(res, 200, JSON.stringify(fixture));
            if (req.method !== 'POST') {
              return sendError(res, 405, 'METHOD_NOT_ALLOWED', { Allow: 'GET, POST' });
            }
            const mediaType = (req.headers['content-type'] ?? '')
              .split(';')[0]
              ?.trim()
              .toLowerCase();
            if (mediaType !== 'application/json') {
              return sendError(res, 415, 'UNSUPPORTED_MEDIA_TYPE');
            }
            let body: unknown;
            try {
              body = JSON.parse((await readBody(req)).toString('utf8'));
            } catch {
              return sendError(res, 400, 'INVALID_REQUEST');
            }
            const parsed = categoryWriteSchema.safeParse(body);
            if (!parsed.success) return sendError(res, 400, 'INVALID_REQUEST');
            const { entryId, category, categoryCustom } = parsed.data;
            const patched = patchSnapshotEntry(fixture, entryId, { category, categoryCustom });
            if (patched === fixture) return sendError(res, 404, 'ENTRY_NOT_FOUND');
            fixture = patched;
            return sendJson(res, 200, JSON.stringify({ ok: true }));
          }
          const method = req.method ?? 'GET';
          const forwarded = new Headers();
          for (const name of ['content-type', 'sec-fetch-site']) {
            const value = req.headers[name];
            if (typeof value === 'string') forwarded.set(name, value);
          }
          const request = new Request(
            new URL(req.originalUrl ?? req.url ?? '/', 'http://localhost'),
            method === 'GET' || method === 'HEAD'
              ? { method, headers: forwarded }
              : { method, headers: forwarded, body: new Uint8Array(await readBody(req)) },
          );
          const mod = await server.ssrLoadModule('/api/tricount.ts');
          const response: Response = await mod.default.fetch(request);
          res.statusCode = response.status;
          response.headers.forEach((value, key) => {
            res.setHeader(key, value);
          });
          res.end(Buffer.from(await response.arrayBuffer()));
        } catch (error) {
          server.config.logger.error(`tricount-dev-api: ${String(error)}`);
          res.statusCode = 500;
          res.end();
        }
      });
    },
  };
}

export default defineConfig({
  plugins: [react(), tailwindcss(), tricountDevApi()],
  server: {
    fs: {
      // Setting deny replaces Vite's defaults (copied from Vite 8.4.6's server.fs.deny), so they are
      // restated in full. .private/ holds the dev credentials and a real snapshot: never servable.
      deny: [
        '.env',
        '.env.*',
        '*.{crt,pem,key,p12,pfx,cer,der}',
        '.npmrc',
        '.yarnrc.yml',
        '**/.git/**',
        '**/.private/**',
      ],
    },
  },
  test: {
    projects: [
      {
        extends: true,
        test: {
          name: 'node',
          environment: 'node',
          include: ['tests/**/*.test.ts'],
        },
      },
      {
        extends: true,
        test: {
          name: 'dom',
          environment: 'jsdom',
          include: ['src/**/*.dom.test.tsx'],
          setupFiles: ['src/test-setup.ts'],
        },
      },
    ],
  },
});
