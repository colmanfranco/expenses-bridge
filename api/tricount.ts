import { createProxy } from '../server/handler.ts';

// Closures only: no login happens at module load.
const proxy = createProxy({ env: process.env, fetch: globalThis.fetch });

export default { fetch: (request: Request) => proxy.handle(request) };
