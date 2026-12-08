import { createRequire } from 'node:module';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '..');
const require = createRequire(path.join(repoRoot, 'apps/web/package.json'));
const vitePath = require.resolve('vite');
const { createServer } = await import(pathToFileURL(vitePath).href);

async function main() {
  // This is an SSR-only verifier, not an application dev server. Do not
  // load a frontend config, start watchers or share an optimizer cache with
  // another browser/build task. The original physics assertions are unchanged.
  const cacheDir = fs.mkdtempSync(path.join(os.tmpdir(), 'physforge-direct-parameters-'));
  let server;
  try {
    server = await createServer({
      root: repoRoot,
      configFile: false,
      cacheDir,
      server: { middlewareMode: true, hmr: false, watch: null },
      optimizeDeps: { noDiscovery: true, include: [] },
      ssr: { optimizeDeps: { noDiscovery: true, include: [] } },
      appType: 'custom',
      logLevel: 'warn'
    });
    const module = await server.ssrLoadModule('/scripts/verify-direct-parameters.ts');
    await module.enumerateDirectParameters();
  } finally {
    try {
      await server?.close();
    } finally {
      fs.rmSync(cacheDir, { recursive: true, force: true });
    }
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
