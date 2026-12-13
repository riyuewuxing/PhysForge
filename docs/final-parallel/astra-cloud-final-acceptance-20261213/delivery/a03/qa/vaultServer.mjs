// MIT. Server/launcher only from scripts/visual-audit.mjs:1-114; no mixed audits or entry point.
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { fileURLToPath,pathToFileURL } from 'node:url';
import { execFileSync } from 'node:child_process';
import { chromium } from 'playwright';

const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url));
const DIST_DIR = path.resolve(SCRIPT_DIR, '../apps/web/dist');
const OUT_DIR = path.resolve(SCRIPT_DIR, '../artifacts/ui-audit');
const VIEWPORT = { width: 1440, height: 900 };
const MIME_TYPES = {
  '.css': 'text/css; charset=utf-8',
  '.html': 'text/html; charset=utf-8',
  '.ico': 'image/x-icon',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.ttf': 'font/ttf',
  '.wasm': 'application/wasm',
  '.webmanifest': 'application/manifest+json',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2'
};

function isWithinDirectory(root, candidate) {
  const relative = path.relative(root, candidate);
  return relative === '' || (!relative.startsWith(`..${path.sep}`) && relative !== '..' && !path.isAbsolute(relative));
}

function startDistServer() {
  const realDist = fs.realpathSync(DIST_DIR);
  return new Promise((resolve, reject) => {
    const server = http.createServer((request, response) => {
      let requestPath;
      try {
        requestPath = decodeURIComponent(new URL(request.url ?? '/', 'http://127.0.0.1').pathname);
      } catch {
        response.writeHead(400).end('Bad request path');
        return;
      }

      if (requestPath === '/favicon.ico') {
        response.writeHead(204).end();
        return;
      }

      const normalizedPath = requestPath.startsWith('/PhysForge/')
        ? requestPath.slice('/PhysForge/'.length)
        : requestPath.replace(/^\/+/, '');
      const relativePath = normalizedPath && !normalizedPath.endsWith('/')
        ? normalizedPath
        : `${normalizedPath}index.html`;
      const unresolvedPath = path.resolve(DIST_DIR, relativePath);
      if (!isWithinDirectory(DIST_DIR, unresolvedPath) || !fs.existsSync(unresolvedPath)) {
        response.writeHead(404).end(`Not found: ${requestPath}`);
        return;
      }

      let filePath;
      try {
        filePath = fs.realpathSync(unresolvedPath);
      } catch {
        response.writeHead(404).end(`Not found: ${requestPath}`);
        return;
      }
      if (!isWithinDirectory(realDist, filePath) || fs.statSync(filePath).isDirectory()) {
        response.writeHead(404).end(`Not found: ${requestPath}`);
        return;
      }

      response.writeHead(200, {
        'Content-Type': MIME_TYPES[path.extname(filePath).toLowerCase()] ?? 'application/octet-stream',
        'X-Content-Type-Options': 'nosniff'
      });
      fs.createReadStream(filePath).pipe(response);
    });
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const address = server.address();
      if (!address || typeof address === 'string') {
        server.close();
        reject(new Error('Could not start the UI audit preview server.'));
        return;
      }
      resolve({ server, origin: `http://127.0.0.1:${address.port}` });
    });
  });
}

async function launchBrowser() {
  const configuredPath = process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH?.trim();
  const headless = process.env.PHYSFORGE_VISUAL_HEADFUL !== '1';
  const attempts = [
    configuredPath ? { executablePath: configuredPath } : null,
    { channel: 'chrome' },
    { channel: 'msedge' },
    {}
  ].filter(Boolean);
  let lastError;
  for (const options of attempts) {
    try {
      return await chromium.launch({ ...options, headless });
    } catch (error) {
      lastError = error;
    }
  }
  throw new Error(`Unable to launch Chromium, Chrome, or Edge: ${lastError instanceof Error ? lastError.message : String(lastError)}`);
}

export { startDistServer, launchBrowser };
