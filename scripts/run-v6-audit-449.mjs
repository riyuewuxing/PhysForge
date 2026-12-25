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

const batchArg = process.argv.find((arg) => arg.startsWith('--batch='));
const batch = batchArg ? batchArg.slice('--batch='.length).trim() : '';
if (!batch || !/^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(batch)) {
  console.error(`Missing or invalid --batch=<name> value: "${batch}". Use a single-segment name (letters, digits, '.', '_', '-').`);
  process.exit(1);
}
const allowOverwrite = process.argv.includes('--allow-overwrite');
const outFile = path.join(repoRoot, 'artifacts/v6', batch, 'matrix-91x8-and-449.json');
if (fs.existsSync(outFile) && !allowOverwrite) {
  console.error(`Refusing to overwrite existing audit report: ${path.relative(repoRoot, outFile)}. Use a new --batch or pass --allow-overwrite.`);
  process.exit(1);
}

async function main() {
  const cacheDir = fs.mkdtempSync(path.join(os.tmpdir(), 'physforge-audit-449-'));
  let server;
  try {
    process.env.PF_AUDIT_BATCH = batch;
    process.env.PF_AUDIT_ALLOW_OVERWRITE = allowOverwrite ? '1' : '0';
    server = await createServer({
      root: repoRoot,
      configFile: false,
      cacheDir,
      server: { middlewareMode: true, hmr: false, watch: null },
      optimizeDeps: { noDiscovery: true, include: [] },
      ssr: { optimizeDeps: { noDiscovery: true, include: [] } },
      appType: 'custom',
      logLevel: 'warn',
    });
    const mod = await server.ssrLoadModule('/scripts/v6-audit-449.ts');
    if (typeof mod?.runAudit449 === 'function') {
      await mod.runAudit449({ batch, allowOverwrite });
    }
  } finally {
    delete process.env.PF_AUDIT_BATCH;
    delete process.env.PF_AUDIT_ALLOW_OVERWRITE;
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
