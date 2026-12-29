import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import type { Plugin } from 'vite';
import { defineConfig } from 'vitest/config';

// Dev-only /api/tricount (D-17). Default: serve a fixture, so local work never spends the upstream
// rate limit or needs credentials. TRICOUNT_LIVE=1: run the real handler with the separate dev
// installation's credentials file. `apply: 'serve'` keeps all of this out of the build, and the
// fixture and file-reading code lives here only, never in api/ or server/.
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

      server.middlewares.use('/api/tricount', async (req, res) => {
        try {
          if (!live) {
            res.statusCode = 200;
            res.setHeader('Content-Type', 'application/json; charset=utf-8');
            res.setHeader('Cache-Control', 'private, no-store');
            res.end(readFileSync(existsSync(realSnapshot) ? realSnapshot : syntheticSnapshot));
            return;
          }
          const request = new Request(
            new URL(req.originalUrl ?? req.url ?? '/', 'http://localhost'),
            {
              method: req.method,
            },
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
