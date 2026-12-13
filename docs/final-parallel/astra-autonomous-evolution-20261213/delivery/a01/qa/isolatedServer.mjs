// MIT. Server/launcher only from scripts/e2e-subpath-and-export.mjs:1-110; no mixed audits or entry point.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const distDir = path.resolve(scriptDir, '../apps/web/dist');
const basePrefix = process.env.PF_E2E_BASE_PATH ?? '/PhysForge/';
if (basePrefix !== '/' && basePrefix !== '/PhysForge/') {
  throw new Error('PF_E2E_BASE_PATH must be / or /PhysForge/');
}
const oppositeIndex = basePrefix === '/' ? '/PhysForge/index.html' : '/index.html';
function isAllowedRoutePath(pathname) {
  return basePrefix === '/'
    ? pathname !== '/PhysForge' && !pathname.startsWith('/PhysForge/')
    : pathname.startsWith(basePrefix);
}
function isAllowedRequest(requestUrl, origin) {
  if (requestUrl.startsWith('data:') || requestUrl.startsWith('blob:')) return true;
  const url = new URL(requestUrl);
  return url.origin === origin && isAllowedRoutePath(url.pathname);
}

const mimeTypes = {
  '.css': 'text/css; charset=utf-8',
  '.html': 'text/html; charset=utf-8',
  '.ico': 'image/x-icon',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.wasm': 'application/wasm',
  '.webmanifest': 'application/manifest+json',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2'
};

function isWithinDirectory(root, candidate) {
  const relative = path.relative(root, candidate);
  return relative === '' || (!relative.startsWith(`..${path.sep}`) && relative !== '..' && !path.isAbsolute(relative));
}

function startSubpathServer() {
  return new Promise((resolve, reject) => {
    const server = http.createServer((request, response) => {
      let requestPath;
      try {
        requestPath = decodeURIComponent(new URL(request.url ?? '/', 'http://127.0.0.1').pathname);
      } catch {
        response.writeHead(400);
        response.end('Bad request path');
        return;
      }

      if (!isAllowedRoutePath(requestPath)) {
        response.writeHead(404);
        response.end(`Forbidden cross-base path leak: ${requestPath}`);
        return;
      }

      let relativePath = requestPath.slice(basePrefix.length);
      if (!relativePath || relativePath.endsWith('/')) relativePath += 'index.html';
      const filePath = path.resolve(distDir, relativePath);
      if (!isWithinDirectory(distDir, filePath) || !fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
        response.writeHead(404);
        response.end(`Not Found: ${requestPath}`);
        return;
      }

      response.writeHead(200, {
        'Content-Type': mimeTypes[path.extname(filePath).toLowerCase()] ?? 'application/octet-stream',
        'X-Content-Type-Options': 'nosniff',
        'Permissions-Policy': 'unload=()'
      });
      fs.createReadStream(filePath).pipe(response);
    });
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const address = server.address();
      if (!address || typeof address === 'string') {
        server.close();
        reject(new Error('Unable to start the subpath static server.'));
        return;
      }
      resolve({ server, origin: `http://127.0.0.1:${address.port}` });
    });
  });
}

async function launchBrowser() {
  const configuredPath = process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH?.trim();
  const attempts = [
    configuredPath ? { executablePath: configuredPath } : null,
    { channel: 'chrome' },
    { channel: 'msedge' },
    {}
  ].filter(Boolean);
  let lastError;
  for (const options of attempts) {
    try {
      return await chromium.launch({ ...options, headless: true, args:['--disable-background-networking','--disable-component-update','--no-proxy-server','--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1, EXCLUDE localhost'] });
    } catch (error) {
      lastError = error;
    }
  }
  throw new Error(`Unable to launch Chromium, Chrome, or Edge: ${lastError instanceof Error ? lastError.message : String(lastError)}`);
}

export { basePrefix, oppositeIndex, isAllowedRequest, startSubpathServer, launchBrowser };
