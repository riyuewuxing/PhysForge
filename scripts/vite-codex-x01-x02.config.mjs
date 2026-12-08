import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import baseConfig from '../apps/web/vite.config.ts';
import { createX01X02ImportStubPlugin } from './codex-x01-x02-module-stubs.mjs';

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(scriptDir, '..');
const webRoot = path.join(repoRoot, 'apps/web');
export default {
  ...baseConfig,
  root: webRoot,
  plugins: [...(baseConfig.plugins ?? []), createX01X02ImportStubPlugin()]
};
