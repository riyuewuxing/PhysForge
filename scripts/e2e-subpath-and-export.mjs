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
      return await chromium.launch({ ...options, headless: true });
    } catch (error) {
      lastError = error;
    }
  }
  throw new Error(`Unable to launch Chromium, Chrome, or Edge: ${lastError instanceof Error ? lastError.message : String(lastError)}`);
}

async function auditV3Morph(page, origin, screenshot) {
  const cases = [
    ['E10', 'em-3d-magnetic-fields'], ['E04', 'em-induction-double-rod'],
    ['B1', 'builder-composite-em-field'], ['S02', 'stse-em-devices-suite'],
    ['S01', 'stse-tokamak-magnetic-mirror'], ['M10', 'astro-orbital-mechanics']
  ];
  const report = [];
  for (const [code, id] of cases) {
    const url = new URL(origin);
    url.searchParams.set('model', id);
    await page.goto(url.toString(), { waitUntil: 'networkidle' });
    await page.waitForFunction(modelId => document.querySelector('[data-testid="app-shell"]')?.getAttribute('data-model-id') === modelId, id, { timeout: 20000 });
    const enter = page.getByTestId('btn-fullscreen-speech');
    if (await enter.isVisible()) await enter.click();
    const toggle = page.getByTestId('btn-view-3d-fullscreen');
    await toggle.waitFor({ state: 'visible' });
    if ((await toggle.textContent())?.includes('3D 空间')) await toggle.click();
    const spatial = page.getByTestId('three-stage-container');
    await spatial.waitFor({ state: 'visible', timeout: 20000 });
    await page.waitForFunction(() => Number(document.querySelector('[data-testid="three-stage-container"]')?.getAttribute('data-morph-t') ?? 'NaN') === 0, null, { timeout: 15000 });
    if (screenshot) await screenshot(code + '_3d');
    // Capture a genuine intermediate frame, not just the button label.
    await toggle.click();
    await page.waitForFunction(() => {
      const v = Number(document.querySelector('[data-testid="three-stage-container"]')?.getAttribute('data-morph-t') ?? 'NaN');
      return v > 0 && v < 1;
    }, null, { timeout: 10000 });
    await spatial.waitFor({ state: 'detached', timeout: 15000 });
    await page.getByTestId('simulation-canvas').waitFor({ state: 'visible' });
    if (screenshot) await screenshot(code + '_flat');
    await toggle.click();
    await spatial.waitFor({ state: 'visible', timeout: 20000 });
    await page.waitForFunction(() => Number(document.querySelector('[data-testid="three-stage-container"]')?.getAttribute('data-morph-t') ?? 'NaN') === 0, null, { timeout: 15000 });
    await toggle.click();
    await spatial.waitFor({ state: 'detached', timeout: 15000 });
    await page.getByTestId('simulation-canvas').waitFor({ state: 'visible' });
    report.push({ model: id, intermediateMorph: true, flatCanvas: true, roundTrip: true });
  }
  return report;
}

async function main() {
  if (!fs.existsSync(path.join(distDir, 'index.html'))) {
    throw new Error('apps/web/dist/index.html 不存在，请先运行 VITE_BASE_PATH=/PhysForge/ pnpm build');
  }

  const { server, origin } = await startSubpathServer();
  let browser;
  const consoleErrors = [];
  const pageErrors = [];
  const failedResponses = [];
  const externalRequests = [];

  try {
    const rootLeakResponse = await fetch(origin + oppositeIndex);
    if (rootLeakResponse.status !== 404) {
      throw new Error(`Opposite base path ${oppositeIndex} must be rejected with 404, received ${rootLeakResponse.status}`);
    }

    browser = await launchBrowser();
    // This pass validates subpath routing and exports; service-worker lifecycle is exercised separately from the static preview server.
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true, serviceWorkers: 'block' });
    const page = await context.newPage();
    page.on('console', (message) => {
      if (message.type() === 'error') consoleErrors.push(message.text());
    });
    page.on('pageerror', (error) => pageErrors.push(error.message));
    page.on('response', (response) => {
      if (response.status() >= 400) failedResponses.push(`${response.status()} ${response.url()}`);
    });
    page.on('request', (request) => {
      const requestUrl = request.url();
      if (!isAllowedRequest(requestUrl, origin)) {
        externalRequests.push(requestUrl);
      }
    });

    await page.addInitScript(() => {
      window.__CAPTURED_BLOBS = [];
      const add=EventTarget.prototype.addEventListener,remove=EventTarget.prototype.removeEventListener;
      const rows=[];
      window.__PF_LIFECYCLE=rows;
      EventTarget.prototype.addEventListener=function(type,listener,...options){
        if(this===window&&(type==='pagehide'||type==='unload'))rows.push({type,listener,active:true,stack:new Error().stack});
        return Reflect.apply(add,this,[type,listener,...options]);
      };
      EventTarget.prototype.removeEventListener=function(type,listener,...options){
        if(this===window&&(type==='pagehide'||type==='unload'))for(const row of rows)if(row.type===type&&row.listener===listener)row.active=false;
        return Reflect.apply(remove,this,[type,listener,...options]);
      };
      const createObjectURL = URL.createObjectURL.bind(URL);
      URL.createObjectURL = (value) => {
        if (value instanceof Blob) window.__CAPTURED_BLOBS.push(value);
        return createObjectURL(value);
      };
    });

    const initialResponse=await page.goto(`${origin}${basePrefix}`, { waitUntil: 'networkidle' });
    if(initialResponse?.headers()['permissions-policy']!=='unload=()')throw new Error('Explicit unload deny policy missing');
    await page.waitForSelector('[data-testid="simulation-canvas"]', { timeout: 15000 });
    // Start the fixed-step loop so the canvas produces advancing frames in headless browsers.
    await page.getByTestId('btn-play-pause').click();
    await page.waitForTimeout(500);

    const directRecorderCheck = await page.evaluate(async () => {
      const canvas = document.querySelector('[data-testid="simulation-canvas"]');
      if (!(canvas instanceof HTMLCanvasElement)) throw new Error('未找到主 Canvas');
      const candidates = ['video/webm', 'video/webm;codecs=vp9', 'video/webm;codecs=vp8', '']
        .filter((candidate) => !candidate || MediaRecorder.isTypeSupported(candidate));
      if (candidates.length === 0) throw new Error('浏览器不支持 WebM MediaRecorder');

      let lastResult = null;
      for (const mimeType of candidates) {
        const stream = canvas.captureStream(30);
        const chunks = [];
        const recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
        const videoTrack = stream.getVideoTracks()[0];
        let dataEvents = 0;
        recorder.ondataavailable = (event) => {
          dataEvents++;
          if (event.data.size > 0) chunks.push(event.data);
        };
        const stopped = new Promise((resolve) => { recorder.onstop = resolve; });
        recorder.start(100);
        if (videoTrack && typeof videoTrack.requestFrame === 'function') videoTrack.requestFrame();
        await new Promise((resolve) => setTimeout(resolve, 800));
        if (recorder.state === 'recording') {
          if (videoTrack && typeof videoTrack.requestFrame === 'function') videoTrack.requestFrame();
          recorder.requestData();
        }
        recorder.stop();
        await stopped;
        for (const track of stream.getTracks()) track.stop();

        const blob = new Blob(chunks, { type: mimeType || recorder.mimeType || 'video/webm' });
        const bytes = new Uint8Array(await blob.arrayBuffer());
        lastResult = {
          size: blob.size,
          mimeType: mimeType || recorder.mimeType || 'default',
          isEbml: bytes.length >= 4 && bytes[0] === 0x1a && bytes[1] === 0x45 && bytes[2] === 0xdf && bytes[3] === 0xa3,
          dataEvents,
          track: videoTrack ? {
            kind: videoTrack.kind,
            readyState: videoTrack.readyState,
            muted: videoTrack.muted,
            width: videoTrack.getSettings().width,
            height: videoTrack.getSettings().height,
            supportsRequestFrame: typeof videoTrack.requestFrame === 'function'
          } : null,
          canvas: { width: canvas.width, height: canvas.height, pixels: canvas.toDataURL().length }
        };
        if (lastResult.size > 0 && lastResult.isEbml) return lastResult;
      }
      return lastResult;
    });
    if (directRecorderCheck.size <= 0 || !directRecorderCheck.isEbml) {
      throw new Error(`Canvas WebM 非空/EBML 校验失败: ${JSON.stringify(directRecorderCheck)}`);
    }

    await page.getByTestId('btn-export-studio').click();
    await page.waitForSelector('[data-testid="export-studio-drawer"]');
    await page.getByTestId('tab-export-media').click();

    const pngDownloadPromise = page.waitForEvent('download');
    await page.getByTestId('btn-strobe-composite').click();
    const pngDownload = await pngDownloadPromise;
    if (!pngDownload.suggestedFilename().endsWith('.png')) {
      throw new Error(`频闪导出文件扩展名错误: ${pngDownload.suggestedFilename()}`);
    }
    const pngCheck = await page.evaluate(async () => {
      const blob = [...window.__CAPTURED_BLOBS].reverse().find((entry) => entry.type === 'image/png');
      if (!blob) return { found: false, size: 0, signature: [] };
      return {
        found: true,
        size: blob.size,
        signature: [...new Uint8Array(await blob.slice(0, 4).arrayBuffer())]
      };
    });
    if (!pngCheck.found || pngCheck.size <= 500 || pngCheck.signature.join(',') !== '137,80,78,71') {
      throw new Error(`频闪 PNG 魔数/大小校验失败: ${JSON.stringify(pngCheck)}`);
    }

    await page.getByTestId('btn-toggle-webm-record').click();
    await page.waitForFunction(() => document.querySelector('[data-testid="btn-toggle-webm-record"]')?.textContent?.includes('停止'));
    await page.waitForTimeout(800);
    const webmDownloadPromise = page.waitForEvent('download');
    await page.getByTestId('btn-toggle-webm-record').click();
    const webmDownload = await webmDownloadPromise;
    if (!webmDownload.suggestedFilename().endsWith('.webm')) {
      throw new Error(`WebM 录屏导出扩展名错误: ${webmDownload.suggestedFilename()}`);
    }
    const webmCheck = await page.evaluate(async () => {
      const blob = [...window.__CAPTURED_BLOBS].reverse().find((entry) => entry.type.startsWith('video/webm'));
      if (!blob) return { found: false, size: 0, type: '', isEbml: false };
      const bytes = new Uint8Array(await blob.slice(0, 4).arrayBuffer());
      return {
        found: true,
        size: blob.size,
        type: blob.type,
        isEbml: bytes.length >= 4 && bytes[0] === 0x1a && bytes[1] === 0x45 && bytes[2] === 0xdf && bytes[3] === 0xa3
      };
    });
    if (!webmCheck.found || webmCheck.size <= 0 || !webmCheck.isEbml) {
      throw new Error(`导出工坊 WebM Blob 为空或缺少 EBML 头: ${JSON.stringify(webmCheck)}`);
    }

    await page.getByTestId('tab-export-svg').click();
    const svgDownloadPromise = page.waitForEvent('download');
    await page.getByTestId('btn-download-svg').click();
    const svgDownload = await svgDownloadPromise;
    const svgText = await page.evaluate(async () => {
      const blob = [...window.__CAPTURED_BLOBS].reverse().find((entry) => entry.type.startsWith('image/svg+xml'));
      return blob ? blob.text() : null;
    });
    if (!svgDownload.suggestedFilename().endsWith('.svg')) throw new Error(`SVG export filename is ${svgDownload.suggestedFilename()}`);
    if (typeof svgText !== 'string' || !svgText.includes('<svg') || !svgText.includes('</svg>')) {
      throw new Error('SVG 导出内容缺失或无效');
    }

    await page.getByTestId('tab-export-tikz').click();
    const tikzDownloadPromise = page.waitForEvent('download');
    await page.getByTestId('btn-download-tikz').click();
    const tikzDownload = await tikzDownloadPromise;
    const tikzText = await page.evaluate(async () => {
      const blob = [...window.__CAPTURED_BLOBS].reverse().find((entry) => entry.type.startsWith('text/plain'));
      return blob ? blob.text() : null;
    });
    if (!tikzDownload.suggestedFilename().endsWith('.tex')) throw new Error(`TikZ export filename is ${tikzDownload.suggestedFilename()}`);
    if (typeof tikzText !== 'string' || !tikzText.includes('\\begin{tikzpicture}') || !tikzText.includes('\\end{tikzpicture}')) {
      throw new Error('TikZ 导出内容缺失或无效');
    }

    await page.getByTestId('btn-close-export-studio').click();

    // Regression: the tools popup must not obscure the annotation toolbar.
    const lifecycleBefore=await page.evaluate(()=>window.__PF_LIFECYCLE.length);
    await page.getByTestId('btn-tools-menu').click();
    await page.getByTestId('btn-annotation').click();
    const annotation = page.getByTestId('excalidraw-overlay');
    await annotation.waitFor({ state: 'visible', timeout: 30000 });
    await page.waitForFunction(before=>window.__PF_LIFECYCLE.slice(before).some(row=>row.type==='pagehide'&&row.active),lifecycleBefore);
    const lifecycleAfter=await page.evaluate(before=>window.__PF_LIFECYCLE.slice(before).map(({type,active,stack})=>({type,active,stack})),lifecycleBefore);
    if(lifecycleAfter.some(row=>row.type==='unload'))throw new Error('Deprecated unload registered during annotation mount');
    // Dispatch the lifecycle callback, then verify the actual editor/export still works.
    await page.evaluate(()=>window.dispatchEvent(new PageTransitionEvent('pagehide',{persisted:false})));
    await page.getByTestId('tools-menu').waitFor({ state: 'detached' });
    if (await page.getByTestId('btn-tools-menu').getAttribute('aria-expanded') !== 'false') {
      throw new Error('Annotation opened without closing the tools popup');
    }
    const annotationExport = annotation.getByTestId('export-annotated-png');
    const [annotationDownload] = await Promise.all([
      page.waitForEvent('download', { timeout: 30000 }),
      annotationExport.click({ timeout: 30000 })
    ]);
    const annotationPng = fs.readFileSync(await annotationDownload.path());
    if (!annotationDownload.suggestedFilename().endsWith('-annotated.png') ||
        annotationPng.length <= 500 ||
        !annotationPng.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) {
      throw new Error('Annotation export did not produce an actual PNG');
    }
    await annotation.getByRole('button', { name: '退出板书', exact: true }).click();
    await annotation.waitFor({ state: 'detached' });
    await page.waitForFunction(before=>window.__PF_LIFECYCLE.slice(before).every(row=>!row.active),lifecycleBefore);
    console.log('ANNOTATION_LIFECYCLE: PASS',JSON.stringify(lifecycleAfter));
    if (await page.getByTestId('tools-menu').count()) throw new Error('Annotation exit restored the obscuring tools popup');
    console.log('ANNOTATION_MENU_EXPORT: PASS', { pngBytes: annotationPng.length });
    await page.getByTestId('rail-btn-catalog').click();
    await page.getByTestId('model-card-stse-tokamak-magnetic-mirror').click();
    await page.waitForSelector('[data-testid="three-stage-container"]', { timeout: 15000 });
    // Switch directly between two differently shaped 3D engine states, without reloading the page.
    await page.getByTestId('rail-btn-catalog').click();
    await page.getByTestId('model-card-em-3d-magnetic-fields').click();
    await page.waitForFunction(() => {
      const shell = document.querySelector('[data-testid="app-shell"]');
      const stage = document.querySelector('[data-testid="three-stage-container"]');
      const time = stage?.getAttribute('data-sim-time');
      const speed = stage?.getAttribute('data-speed');
      return shell?.getAttribute('data-model-id') === 'em-3d-magnetic-fields' &&
        time !== null && time !== undefined && Number(time) === 0 &&
        speed !== null && speed !== undefined && Number.isFinite(Number(speed)) && Number(speed) > 0;
    }, null, { timeout: 20000 });
    await page.getByTestId('rail-btn-catalog').click();
    await page.getByTestId('model-card-stse-em-devices-suite').click();
    await page.waitForSelector('[data-testid="three-stage-container"]', { state: 'detached', timeout: 15000 });

    // Select the actual velocity-selector experiment before manipulating its law.
    await page.getByTestId('preset-select').selectOption('velocity-selector-spectrometer');
    // Actual pointer gesture: formula token identity survives parameter changes.
    const fieldSlider = page.getByTestId('param-slider-eFieldVPerM');
    await fieldSlider.waitFor({ timeout: 15000 });
    const beforeField = Number(await fieldSlider.inputValue());
    await page.getByTestId('btn-fullscreen-speech').click();
    const fieldToken = page.locator('[data-testid="live-formula-velocity-selector"] [data-param="eFieldVPerM"]').first();
    await fieldToken.waitFor({ timeout: 15000 });
    const formulaReadout = page.locator('[data-testid="stage-formula-values"] [data-readout-id="em-devices-law"]');
    await formulaReadout.waitFor({ state: 'visible', timeout: 15000 });
    const beforeReadout = await formulaReadout.textContent();
    await fieldToken.evaluate(node => { window.__PF_TEST_TOKEN = node; });
    const tokenBox = await fieldToken.boundingBox();
    if (!tokenBox) throw new Error('Live formula token not visible');
    const x = tokenBox.x + tokenBox.width / 2, y = tokenBox.y + tokenBox.height / 2;
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + (beforeField > 300000 ? -60 : 60), y, { steps: 6 });
    await page.locator('[data-testid="live-formula-hud"]:visible').waitFor({ state: 'visible' });
    if (!await fieldToken.evaluate(node => node === window.__PF_TEST_TOKEN)) throw new Error('Live formula token was replaced during pointer capture');
    await page.mouse.up();
    await page.locator('[data-testid="live-formula-hud"]:visible').waitFor({ state: 'detached' });
    await page.waitForFunction(before => {
      const text = document.querySelector('[data-testid="stage-formula-values"] [data-readout-id="em-devices-law"]')?.textContent;
      return typeof text === 'string' && text.length > 0 && text !== before;
    }, beforeReadout);
    if (!await fieldToken.evaluate(node => node === window.__PF_TEST_TOKEN)) throw new Error('Numeric readout replaced the interactive token');
    await page.getByTestId('btn-stage-readouts').click();
    await page.getByTestId('stage-formula-values').waitFor({ state: 'detached' });
    await page.getByTestId('btn-stage-readouts').click();
    await formulaReadout.waitFor({ state: 'visible' });
    await page.getByTestId('btn-exit-fullscreen-speech').click();
    await fieldSlider.waitFor({ timeout: 15000 });
    const afterField = Number(await fieldSlider.inputValue());
    if (!Number.isFinite(afterField) || afterField === beforeField) throw new Error('Live formula did not update actual model parameter');
    await page.getByTestId('btn-fullscreen-speech').click();
    await fieldToken.dblclick();
    await page.getByTestId('btn-exit-fullscreen-speech').click();
    if (Number(await fieldSlider.inputValue()) !== 200000) throw new Error('Live formula double click did not restore schema default');

    // Presenter is a second page in the same origin/profile. It must not mount another simulation.
    await page.getByTestId('btn-fullscreen-speech').click();
    await page.getByTestId('btn-toggle-story').click();
    await page.getByTestId('story-caption').waitFor({ timeout: 15000 });
    const presenterPopup = page.waitForEvent('popup');
    await page.getByTestId('btn-presenter').click();
    const presenter = await presenterPopup;
    presenter.on('pageerror', (error) => pageErrors.push(error.message));
    presenter.on('console', (message) => { if (message.type() === 'error') consoleErrors.push(message.text()); });
    presenter.on('response', (response) => { if (response.status() >= 400) failedResponses.push(`${response.status()} ${response.url()}`); });
    presenter.on('request', (request) => { if (!isAllowedRequest(request.url(), origin)) externalRequests.push(request.url()); });
    await presenter.getByTestId('presenter-view').waitFor({ timeout: 15000 });
    await presenter.waitForFunction(() => document.querySelector('[data-testid="presenter-connection"]')?.textContent === '主屏已连接');
    if (new URL(presenter.url()).pathname !== basePrefix || await presenter.getByTestId('simulation-canvas').count() || await presenter.getByTestId('three-stage-container').count()) {
      throw new Error('Presenter path incorrect or second simulation mounted');
    }
    const originalBeat = await page.getByTestId('story-progress').textContent();
    await presenter.getByTestId('presenter-next').click();
    await page.waitForFunction((old) => document.querySelector('[data-testid="story-progress"]')?.textContent !== old, originalBeat);
    // S02 second beat is the light isotope comparison. Replay must restore its authored mass,
    // not merely reset time with the manually altered parameters.
    await presenter.waitForFunction(() => document.querySelector('[data-testid="presenter-beat"]')?.textContent?.startsWith('2/5'));
    const massSlider = presenter.locator('label').filter({ hasText: '粒子质量 m' }).locator('input[type="range"]');
    await massSlider.waitFor({ state: 'visible' });
    const originalMass = Number(await massSlider.inputValue());
    const spectrumReadout = page.locator('[data-testid="stage-formula-values"] [data-readout-id="em-devices-law"]');
    await spectrumReadout.waitFor({ state: 'visible' });
    const originalSpectrum = await spectrumReadout.textContent();
    await massSlider.focus();
    await massSlider.press('End');
    await page.waitForFunction(before => {
      const result = document.querySelector('[data-testid="stage-formula-values"] [data-readout-id="em-devices-law"]')?.textContent;
      return typeof result === 'string' && result.length > 0 && result !== before;
    }, originalSpectrum);
    await page.getByTestId('fullscreen-controls').getByTestId('btn-reset').click();
    await page.waitForFunction(before => document.querySelector('[data-testid="stage-formula-values"] [data-readout-id="em-devices-law"]')?.textContent === before, originalSpectrum);
    if (await page.getByTestId('story-progress').textContent() !== '2/5') throw new Error('Story replay changed beat');
    await presenter.waitForFunction(before => {
      const label = [...document.querySelectorAll('label')].find(node => node.textContent?.includes('粒子质量 m'));
      const slider = label?.querySelector('input[type="range"]');
      return slider && Math.abs(Number(slider.value) - before) <= 1e-28;
    }, originalMass);
    await presenter.getByTestId('presenter-blackout').click();
    await page.getByTestId('story-blackout').waitFor({ timeout: 5000 });
    await presenter.getByTestId('presenter-blackout').click();
    await page.getByTestId('story-blackout').waitFor({ state: 'detached', timeout: 5000 });
    await presenter.close();
    await page.getByTestId('btn-exit-fullscreen-speech').click();

    const morphReport = await auditV3Morph(page, `${origin}${basePrefix}`);
    console.log('V3_MORPH_ROUND_TRIPS', morphReport);

    if (consoleErrors.length || pageErrors.length || failedResponses.length || externalRequests.length) {
      throw new Error(JSON.stringify({ consoleErrors, pageErrors, failedResponses, externalRequests }, null, 2));
    }

    const report={candidate:process.env.CANDIDATE_SHA??null,basePath:basePrefix,oppositeIndexStatus:rootLeakResponse.status,directWebmBytes:directRecorderCheck.size,pngBytes:pngCheck.size,drawerWebmBytes:webmCheck.size,annotationPngBytes:annotationPng.length,morphReport,lifecycleAfter,consoleErrors,pageErrors,failedResponses,externalRequests};
    if(process.env.PHYSFORGE_DELIVERY_REPORT){fs.mkdirSync(path.dirname(process.env.PHYSFORGE_DELIVERY_REPORT),{recursive:true});fs.writeFileSync(process.env.PHYSFORGE_DELIVERY_REPORT,JSON.stringify(report,null,2));}
    console.log('E2E_SUBPATH_AND_EXPORT: PASS',report);
    await context.close();
  } finally {
    if (browser) await browser.close();
    await new Promise((resolve, reject) => {
      server.close((error) => error ? reject(error) : resolve());
    });
  }
}

export { basePrefix, oppositeIndex, isAllowedRequest, startSubpathServer, launchBrowser };

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((error) => {
    console.error(error);
    process.exitCode = 1;
  });
}
