// Offline classroom / USB turnkey kit builder for PhysForge V5.1.
// Usage:
//   pnpm build:offline-kit [--sync-phet=12] [--out=artifacts/offline-classroom-kit]
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(SCRIPT_DIR, '..');

function parseArgs(argv) {
  let syncPhet = 0;
  let out = 'artifacts/offline-classroom-kit';
  let webDistOverride = '';
  for (const token of argv) {
    if (token.startsWith('--sync-phet=')) {
      syncPhet = Math.max(0, Number(token.slice('--sync-phet='.length)) || 0);
    } else if (token.startsWith('--out=')) {
      out = token.slice('--out='.length).trim() || out;
    } else if (token.startsWith('--web-dist=')) {
      webDistOverride = token.slice('--web-dist='.length).trim();
    }
  }
  return { syncPhet, out, webDistOverride };
}

function copyDirRecursive(src, dst) {
  fs.mkdirSync(dst, { recursive: true });
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    const srcPath = path.join(src, entry.name);
    const dstPath = path.join(dst, entry.name);
    if (entry.isDirectory()) {
      copyDirRecursive(srcPath, dstPath);
    } else if (entry.isFile()) {
      fs.copyFileSync(srcPath, dstPath);
    }
  }
}

const LAUNCHER_SOURCE = `// Zero-dependency offline local server for PhysForge classroom kit.
// Usage: node launch-offline.mjs [--port=4173] [--no-open]
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { exec } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const WEB_DIR = path.join(__dirname, 'web');

const args = process.argv.slice(2);
const portArg = args.find((a) => a.startsWith('--port='));
const requestedPort = portArg ? Number(portArg.slice('--port='.length)) : 4173;
const noOpen = args.includes('--no-open');

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.otf': 'font/otf',
  '.wasm': 'application/wasm',
  '.map': 'application/json; charset=utf-8',
};

function openBrowser(url) {
  if (noOpen) return;
  const cmd =
    process.platform === 'win32'
      ? \`start "" "\${url}"\`
      : process.platform === 'darwin'
        ? \`open "\${url}"\`
        : \`xdg-open "\${url}"\`;
  exec(cmd, () => {});
}

function createStaticServer() {
  return http.createServer((req, res) => {
    const rawUrl = req.url || '/';
    const urlPath = decodeURIComponent(rawUrl.split('?')[0] || '/');
    const safeRel = path.normalize(urlPath).replace(/^(\\.\\.[/\\\\])+/, '');
    let filePath = path.join(WEB_DIR, safeRel === '/' ? 'index.html' : safeRel);

    if (!filePath.startsWith(WEB_DIR)) {
      res.writeHead(403);
      res.end('Forbidden');
      return;
    }

    if (fs.existsSync(filePath) && fs.statSync(filePath).isDirectory()) {
      filePath = path.join(filePath, 'index.html');
    }

    // SPA fallback for client-side routes without file extensions
    if (!fs.existsSync(filePath) || !fs.statSync(filePath).isFile()) {
      if (!path.extname(urlPath)) {
        filePath = path.join(WEB_DIR, 'index.html');
      } else {
        res.writeHead(404);
        res.end('Not Found');
        return;
      }
    }

    const ext = path.extname(filePath).toLowerCase();
    const contentType = MIME[ext] || 'application/octet-stream';
    res.writeHead(200, { 'Content-Type': contentType, 'Cache-Control': 'no-store' });
    fs.createReadStream(filePath).pipe(res);
  });
}

function listenWithFallback(port) {
  const server = createStaticServer();
  server.on('error', (err) => {
    if (err && err.code === 'EADDRINUSE' && port !== 0 && port < requestedPort + 20) {
      listenWithFallback(port + 1);
      return;
    }
    console.error('启动失败:', err);
    process.exit(1);
  });
  server.listen(port, '127.0.0.1', () => {
    const addr = server.address();
    const actualPort = typeof addr === 'object' && addr ? addr.port : port;
    const url = \`http://127.0.0.1:\${actualPort}/\`;
    console.log('=====================================================');
    console.log('  PhysForge 离线教室工作台已启动！');
    console.log(\`  LISTENING: \${url}\`);
    console.log('  关闭本窗口即可停止本地服务。');
    console.log('=====================================================');
    openBrowser(url);
  });
}

if (!fs.existsSync(path.join(WEB_DIR, 'index.html'))) {
  console.error('未找到 web/index.html，请确认已完整拷贝离线工作台文件夹！');
  process.exit(1);
}

listenWithFallback(Number.isFinite(requestedPort) ? requestedPort : 4173);
`;

const BAT_CONTENT = [
  '@echo off',
  'chcp 65001 >nul',
  'title PhysForge 离线教室工作台',
  'where node >nul 2>nul',
  'if %errorlevel% neq 0 (',
  '  echo [错误] 未检测到 Node.js 环境！',
  '  echo 请先安装 Node.js 22+（https://nodejs.org）后再双击启动。',
  '  pause',
  '  exit /b 1',
  ')',
  'echo 正在启动 PhysForge 离线教室工作台...',
  'node "%~dp0launch-offline.mjs"',
  'if %errorlevel% neq 0 (',
  '  echo [错误] 服务异常退出。',
  '  pause',
  ')',
  '',
].join('\r\n');

const README_CONTENT = `PhysForge V5.1 离线教室 / U 盘开箱即用包说明
================================================

一、快速启动（完全无需联网）
1. 将本文件夹整个拷贝到教室一体机电脑或 U 盘根目录。
2. 确保电脑已安装 Node.js 22+。
3. 双击运行「启动离线工作台.bat」。
4. 程序会自动分配本机空闲端口（默认 4173）并自动打开默认浏览器进入工作台。
5. 下课时直接关闭命令行窗口即可停止本地服务。

二、已内置的核心离线能力
- 全部 84 台 PhysForge 原生物理仿真（含 5 台 V5 声明式 SVG 压轴旗舰）100% 离线运行。
- KaTeX 数学公式字体、Excalidraw 教学白板资源、本地图标均已离线内置，零外网 CDN 请求。
- 随包包含 web/vendor-sims/ 下已同步的开源 HTML5 离线镜像（如有）。

三、如何补充同步更多 PhET 中文单文件实验（需在有网电脑操作）
在 PhysForge 源码仓库根目录执行：
  pnpm build:offline-kit --sync-phet=12
或单独同步后重新打包：
  pnpm sync:offline-sims --source=phet --limit=20
  pnpm build:offline-kit

四、在完全无网教室中导入本地单文件实验与白板批注
1. 打开左侧模型目录 -> 点击「导入本地 HTML」按钮 -> 选择任意 .html 单文件实验（如 PhET 中文离线文件或 PhysForge 导出的单文件切片），即可在隔离沙箱舞台离线运行。
2. 点击顶栏「白板批注」即可在任何物理模型或外部 HTML 上叠加透明 Excalidraw 白板自由圈画板书。

五、高级启动参数
  node launch-offline.mjs --port=5180       指定端口
  node launch-offline.mjs --port=0 --no-open 随机空闲端口且不自动开浏览器
`;

function main() {
  const { syncPhet, out, webDistOverride } = parseArgs(process.argv.slice(2));
  const outDir = path.isAbsolute(out) ? out : path.resolve(ROOT, out);

  if (syncPhet > 0) {
    console.log(`[offline-kit] Syncing top ${syncPhet} PhET zh_CN simulations...`);
    execFileSync(
      process.execPath,
      [path.resolve(ROOT, 'scripts/sync-offline-vendor-sims.mjs'), '--source=phet', `--limit=${syncPhet}`],
      { cwd: ROOT, stdio: 'inherit' }
    );
  }

  let webDist = path.resolve(ROOT, 'apps/web/dist');
  if (webDistOverride) {
    webDist = path.isAbsolute(webDistOverride) ? webDistOverride : path.resolve(ROOT, webDistOverride);
    console.log(`[offline-kit] Reusing prebuilt root web dist at ${webDist}`);
  } else {
    console.log('[offline-kit] Building @physforge/web with VITE_BASE_PATH=/ ...');
    const pnpmCmd = process.platform === 'win32' ? 'pnpm.cmd' : 'pnpm';
    execFileSync(pnpmCmd, ['--filter', '@physforge/web', 'build'], {
      cwd: ROOT,
      env: { ...process.env, VITE_BASE_PATH: '/' },
      stdio: 'inherit',
      shell: process.platform === 'win32',
    });
  }
  if (!fs.existsSync(path.join(webDist, 'index.html'))) {
    throw new Error(`Expected built web dist missing at ${webDist}`);
  }

  fs.rmSync(outDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  const targetWeb = path.join(outDir, 'web');
  copyDirRecursive(webDist, targetWeb);

  // Merge vendor-sims mirror if present in public/
  const publicVendor = path.resolve(ROOT, 'apps/web/public/vendor-sims');
  if (fs.existsSync(publicVendor)) {
    copyDirRecursive(publicVendor, path.join(targetWeb, 'vendor-sims'));
  }

  fs.writeFileSync(path.join(outDir, 'launch-offline.mjs'), LAUNCHER_SOURCE, 'utf8');
  fs.writeFileSync(path.join(outDir, '启动离线工作台.bat'), BAT_CONTENT, 'utf8');
  fs.writeFileSync(path.join(outDir, '离线教室使用说明.txt'), README_CONTENT, 'utf8');

  console.log(`[offline-kit] Ready: ${outDir}`);
}

main();
