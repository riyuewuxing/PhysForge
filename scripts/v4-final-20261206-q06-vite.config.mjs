import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

export default {
  root,
  base: '/',
  optimizeDeps: {
    entries: [path.resolve(root, 'scripts/v4-final-20261206-q06-capture.html')]
  },
  resolve: {
    alias: {
      '@physforge/sim-sdk': path.resolve(root, 'packages/sim-sdk/src/index.ts'),
      '@physforge/physics-core': path.resolve(root, 'packages/physics-core/src/index.ts')
    }
  },
  server: {
    host: '127.0.0.1',
    port: 4173,
    strictPort: true,
    fs: { allow: [root] }
  }
};
