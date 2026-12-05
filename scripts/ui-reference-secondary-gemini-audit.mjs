import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(scriptDir, '..');
const distDir = path.resolve(repoRoot, 'apps/web/dist');
const outDir = path.resolve(repoRoot, 'artifacts/ui-reference-secondary-gemini');
const reportJsonPath = path.join(outDir, 'report.json');
const basePrefix = '/PhysForge/';

fs.mkdirSync(outDir, { recursive: true });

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
  '.woff2': 'font/woff2',
};

function isWithinDirectory(root, candidate) {
  const relative = path.relative(root, candidate);
  return relative === '' || (!relative.startsWith(`..${path.sep}`) && relative !== '..' && !path.isAbsolute(relative));
}

function startStaticServer() {
  return new Promise((resolve, reject) => {
    const server = http.createServer((req, res) => {
      let reqPath;
      try {
        reqPath = decodeURIComponent(new URL(req.url ?? '/', 'http://127.0.0.1').pathname);
      } catch {
        res.writeHead(400);
        res.end('Bad Request');
        return;
      }
      if (!reqPath.startsWith(basePrefix)) {
        res.writeHead(404);
        res.end('Not Found');
        return;
      }
      let rel = reqPath.slice(basePrefix.length);
      if (!rel || rel.endsWith('/')) rel += 'index.html';
      const filePath = path.resolve(distDir, rel);
      if (!isWithinDirectory(distDir, filePath) || !fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
        res.writeHead(404);
        res.end('Not Found');
        return;
      }
      res.writeHead(200, {
        'Content-Type': mimeTypes[path.extname(filePath).toLowerCase()] ?? 'application/octet-stream',
        'X-Content-Type-Options': 'nosniff',
      });
      fs.createReadStream(filePath).pipe(res);
    });
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      if (!addr || typeof addr === 'string') {
        server.close();
        reject(new Error('Failed to bind server'));
        return;
      }
      resolve({ server, origin: `http://127.0.0.1:${addr.port}${basePrefix}` });
    });
  });
}

async function launchBrowser() {
  const configuredPath = process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH?.trim();
  const attempts = [
    configuredPath ? { executablePath: configuredPath } : null,
    { channel: 'msedge' },
    { channel: 'chrome' },
    {},
  ].filter(Boolean);
  let lastErr;
  for (const opt of attempts) {
    try {
      return await chromium.launch({ ...opt, headless: true });
    } catch (e) {
      lastErr = e;
    }
  }
  throw lastErr;
}

async function ensureToolsMenuOpen(page) {
  const analysisBtn = page.getByTestId('btn-analysis-lab-menu');
  if (!(await analysisBtn.isVisible().catch(() => false))) {
    const toolsBtn = page.getByTestId('btn-tools-menu');
    if (await toolsBtn.isVisible().catch(() => false)) {
      await toolsBtn.click();
      await analysisBtn.waitFor({ state: 'visible', timeout: 5000 });
    }
  }
}

async function checkPlot(page,id) {
  const el=page.getByTestId(id);
  await el.waitFor({state:'visible'});
  await page.waitForFunction(id=>{
    const c=document.querySelector('[data-testid="'+id+'"]');
    return c&&c.width>=c.clientWidth*devicePixelRatio-2&&c.height>=c.clientHeight*devicePixelRatio-2;
  },id);
  const m=await el.evaluate(c=>({
    width:c.clientWidth,height:c.clientHeight,backingWidth:c.width,backingHeight:c.height,
    parentWidth:c.parentElement.clientWidth,samples:Number(c.dataset.sampleCount),
    dpr:devicePixelRatio,
    fullyVisible:(()=>{const r=c.getBoundingClientRect();let e=c.parentElement;let top=0,bottom=innerHeight;
      while(e){const css=getComputedStyle(e);if(/auto|scroll|hidden|clip/.test(css.overflowY)){const b=e.getBoundingClientRect();top=Math.max(top,b.top);bottom=Math.min(bottom,b.bottom);}e=e.parentElement;}
      return r.top>=top-2&&r.bottom<=bottom+2;
    })()
  }));
  if(m.width/m.parentWidth<.95||m.samples<2)throw Error('unfilled or empty real plot '+id+': '+JSON.stringify(m));
  return m;
}
async function sampleSimulation(page) {
  const play=page.getByTestId('topbar').getByTestId('btn-play-pause');
  await play.waitFor({state:'visible'});
  if(await play.getAttribute('aria-label')!=='暂停')await play.click();
  await page.waitForFunction(()=>{
    const t=document.querySelector('[data-testid="topbar"]')?.textContent?.match(/(?:t\*?\s*=|演示时间)\s*([\d.]+)/);
    return t&&Number(t[1])>=.4;
  },undefined,{timeout:15000});
  if(await play.getAttribute('aria-label')==='暂停')await play.click();
}
async function inspectShellMetrics(page, testId) {
  return page.evaluate((id) => {
    const root = document.querySelector(`[data-testid="${id}"]`);
    if (!root) return { found: false };
    const panel =
      root.querySelector('.pf-sec-modal-shell, .pf-sec-palette-shell, .pf-sec-drawer-shell, .pf-sec-annotation-bar') ||
      root;
    const rect = panel.getBoundingClientRect();
    const cs = window.getComputedStyle(panel);
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const clipped =
      rect.left < -1 ||
      rect.top < -1 ||
      rect.right > vw + 1 ||
      rect.bottom > vh + 1 ||
      panel.scrollWidth > panel.clientWidth + 2;
    return {
      found: true,
      viewport: { width: vw, height: vh },
      rect: {
        x: Math.round(rect.left),
        y: Math.round(rect.top),
        width: Math.round(rect.width),
        height: Math.round(rect.height),
        widthRatio: Number((rect.width / vw).toFixed(4)),
        heightRatio: Number((rect.height / vh).toFixed(4)),
      },
      computedStyle: {
        fontFamily: cs.fontFamily,
        fontSize: cs.fontSize,
        color: cs.color,
        backgroundColor: cs.backgroundColor,
        backgroundImage: cs.backgroundImage.slice(0, 120),
        borderColor: cs.borderColor,
        borderRadius: cs.borderRadius,
        backdropFilter: cs.backdropFilter,
      },
      scale: { referenceUnit: cs.getPropertyValue('--pf-sec-unit').trim(), bodyPx: parseFloat(cs.fontSize), controls: [...panel.querySelectorAll('button,input,select')].filter(e=>e.getClientRects().length&&e.getBoundingClientRect().width>0).slice(0,12).map(e=>({id:e.dataset.testid||e.getAttribute('aria-label')||e.textContent?.trim().slice(0,24),font:parseFloat(getComputedStyle(e).fontSize),height:e.getBoundingClientRect().height})) },
      clippedOrHorizontalOverflow: clipped,
    };
  }, testId);
}

const VIEWPORTS = [
  { id: 'ref-1024x571', width: 1024, height: 571, label: 'Original Reference Resolution (1024x571)', captureAllDrawers: true },
  { id: 'hd-1280x720', width: 1280, height: 720, label: 'HD Desktop (1280x720)', captureAllDrawers: true },
  { id: 'fhd-1920x1080', width: 1920, height: 1080, label: 'Full HD Desktop (1920x1080)', captureAllDrawers: true },
  { id: 'qhd-2560x1440', width: 2560, height: 1440, label: '2K QHD Desktop (2560x1440)', captureAllDrawers: true },
  { id: 'uhd-3840x2160', width: 3840, height: 2160, label: '4K UHD Desktop (3840x2160)', captureAllDrawers: true },
  { id: 'portrait-390x844', width: 390, height: 844, label: 'Narrow Portrait Viewport (390x844)', captureAllDrawers: true },
];

const { server, origin } = await startStaticServer();
const browser = await launchBrowser();
const auditReport = {
  generatedAtUtc: new Date().toISOString(),
  source: execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),
  result: 'PENDING',
  externalRequestsBlocked: 0,
  pageErrors: [],
  viewports: {},
  projectorThemeAudit: {},
  interactionChecks: {},
};

try {
  for (const vp of VIEWPORTS) {
    const context = await browser.newContext({
      viewport: { width: vp.width, height: vp.height },
      serviceWorkers: 'block', locale:'zh-CN', deviceScaleFactor:1,
    });
    await context.route(/^https?:\/\/(?!127\.0\.0\.1)/, (route) => {
      auditReport.externalRequestsBlocked++;
      return route.abort();
    });
    const page = await context.newPage();
    page.on('pageerror', (err) => {
      auditReport.pageErrors.push(`${vp.id}: ${err.message}`);
    });

    await page.goto(`${origin}?model=em-induction-double-rod`, { waitUntil: 'networkidle' });
    await page.getByTestId('app-shell').waitFor({ state: 'visible', timeout: 20000 });

    const vpResult = { label: vp.label, width: vp.width, height: vp.height, drawers: {} };

    await sampleSimulation(page);
    // 1. AnalysisLabDrawer (all viewports)
    await ensureToolsMenuOpen(page);
    await page.getByTestId('btn-analysis-lab-menu').click();
    await page.getByTestId('analysis-lab-drawer').waitFor({ state: 'visible' });
    vpResult.drawers.analysisLab = await inspectShellMetrics(page, 'analysis-lab-drawer');
    vpResult.phasePlot=await checkPlot(page,'lab-phase-plot');
    if(vp.width>=1000&&!vpResult.phasePlot.fullyVisible)throw Error('default phase plot axis clipped '+vp.id);
    if (vp.captureAllDrawers || vp.id === 'portrait-390x844' || vp.id === 'uhd-3840x2160') {
      await page.screenshot({ path: path.join(outDir, `${vp.id}__analysis-lab.png`), animations: 'disabled' });
    }
    if (vp.id === 'fhd-1920x1080') {
      await page.getByTestId('tab-lab-csv').click();
      await page.getByTestId('lab-csv-fit').waitFor({ state: 'visible' });
      vpResult.fitPlot=await checkPlot(page,'lab-fit-plot');
      vpResult.residualPlot=await checkPlot(page,'lab-residual-plot');
      await page.screenshot({ path: path.join(outDir, `${vp.id}__analysis-lab-csv-fit.png`), animations: 'disabled' });
      await page.getByTestId('tab-lab-sweep').click();
      await page.getByTestId('btn-lab-sweep-run').click();
      await page.getByTestId('lab-sweep-result').waitFor({ state: 'visible', timeout: 15000 });
      await page.screenshot({ path: path.join(outDir, `${vp.id}__analysis-lab-sweep.png`), animations: 'disabled' });
      auditReport.interactionChecks.analysisLabTabsAndSweep = 'PASS';
    }
    await page.getByTestId('btn-close-analysis-lab').click();
    await page.getByTestId('analysis-lab-drawer').waitFor({ state: 'hidden' });

    // 2. CommandPalette & LessonEditorPanel
    await ensureToolsMenuOpen(page);
    await page.getByTestId('btn-command-palette-menu').click();
    await page.getByTestId('command-palette-modal').waitFor({ state: 'visible' });
    vpResult.drawers.commandPalette = await inspectShellMetrics(page, 'command-palette-modal');
    if (vp.captureAllDrawers || vp.id === 'portrait-390x844' || vp.id === 'qhd-2560x1440') {
      await page.screenshot({ path: path.join(outDir, `${vp.id}__command-palette.png`), animations: 'disabled' });
    }
    if (vp.id === 'fhd-1920x1080') {
      await page.getByTestId('command-palette-input').fill('磁场');
      await page.getByTestId('btn-lesson-new').click();
      await page.getByTestId('lesson-draft-panel').waitFor({ state: 'visible' });
      await page.screenshot({ path: path.join(outDir, `${vp.id}__command-palette-lesson-editor.png`), animations: 'disabled' });
      auditReport.interactionChecks.commandPaletteSearchAndLessonEditor = 'PASS';
    }
    await page.getByRole('button',{name:'关闭搜索面板',exact:true}).click();
    await page.getByTestId('command-palette-modal').waitFor({ state: 'hidden' });

    if (vp.captureAllDrawers) {
      // 3. ExportStudioDrawer
      await ensureToolsMenuOpen(page);
      await page.getByTestId('btn-export-studio-menu').click();
      await page.getByTestId('export-studio-drawer').waitFor({ state: 'visible' });
      vpResult.drawers.exportStudio = await inspectShellMetrics(page, 'export-studio-drawer');
      vpResult.svgPreview=await page.getByTestId('svg-preview-box').locator('svg').evaluate(svg=>{
        const r=svg.getBoundingClientRect(), box=svg.closest('[data-testid="svg-preview-box"]').getBoundingClientRect();
        const v=svg.viewBox.baseVal;
        return {w:r.width,h:r.height,boxW:box.width,viewBox:[v.width,v.height],viewport:[innerWidth,innerHeight]};
      });
      const sp=vpResult.svgPreview;
      if(!sp.viewBox.every(n=>n>0)||Math.abs(sp.w/sp.h-sp.viewBox[0]/sp.viewBox[1])>.02||sp.w/Math.min(sp.boxW,.55*sp.viewport[1]*sp.viewBox[0]/sp.viewBox[1])<.85)throw Error('undersized or distorted SVG '+JSON.stringify(sp));
      await page.screenshot({ path: path.join(outDir, `${vp.id}__export-studio.png`), animations: 'disabled' });
      if (vp.id === 'fhd-1920x1080') {
        await page.getByTestId('tab-export-tikz').click();
        await page.getByTestId('tikz-code-preview').waitFor({ state: 'visible' });
        await page.getByTestId('tab-export-media').click();
        await page.getByTestId('btn-toggle-webm-record').waitFor({ state: 'visible' });
        auditReport.interactionChecks.exportStudioTabs = 'PASS';
      }
      await page.getByTestId('btn-close-export-studio').click();
      await page.getByTestId('export-studio-drawer').waitFor({ state: 'hidden' });

      // 4. AiCopilotDrawer
      await ensureToolsMenuOpen(page);
      await page.getByTestId('btn-ai-copilot-menu').click();
      await page.getByTestId('ai-copilot-drawer').waitFor({ state: 'visible' });
      vpResult.drawers.aiCopilot = await inspectShellMetrics(page, 'ai-copilot-drawer');
      await page.screenshot({ path: path.join(outDir, `${vp.id}__ai-copilot.png`), animations: 'disabled' });
      if (vp.id === 'fhd-1920x1080') {
        await page.getByTestId('btn-run-ai-copilot').click();
        await page.getByTestId('byok-result-card').waitFor({ state: 'visible', timeout: 15000 });
        await page.screenshot({ path: path.join(outDir, `${vp.id}__ai-copilot-result.png`), animations: 'disabled' });
        auditReport.interactionChecks.aiCopilotOfflineAudit = 'PASS';
      }
      await page.getByTestId('btn-close-ai-copilot').click();
      await page.getByTestId('ai-copilot-drawer').waitFor({ state: 'hidden' });

      // 5. TeachingPackDrawer
      await ensureToolsMenuOpen(page);
      await page.getByTestId('btn-teaching-pack-menu').click();
      await page.getByTestId('teaching-pack-drawer').waitFor({ state: 'visible' });
      vpResult.drawers.teachingPack = await inspectShellMetrics(page, 'teaching-pack-drawer');
      await page.screenshot({ path: path.join(outDir, `${vp.id}__teaching-pack.png`), animations: 'disabled' });
      await page.getByLabel('关闭教研面板').click();
      await page.getByTestId('teaching-pack-drawer').waitFor({ state: 'hidden' });
    }

    auditReport.viewports[vp.id] = vpResult;
    await context.close();
  }

  // 6. Projector white theme verification (1920x1080)
  {
    const context = await browser.newContext({ viewport: { width: 1920, height: 1080 }, serviceWorkers: 'block' });
    const page = await context.newPage();
    await page.goto(`${origin}?model=em-induction-double-rod`, { waitUntil: 'networkidle' });
    await page.getByTestId('app-shell').waitFor({ state: 'visible' });
    await ensureToolsMenuOpen(page);
    await page.getByTestId('btn-theme').click();
    await page.waitForFunction(() => document.documentElement.getAttribute('data-theme') === 'projector');

    await sampleSimulation(page);
    await ensureToolsMenuOpen(page);
    await page.getByTestId('btn-analysis-lab-menu').click();
    await page.getByTestId('analysis-lab-drawer').waitFor({ state: 'visible' });
    auditReport.projectorThemeAudit.analysisLab = await inspectShellMetrics(page, 'analysis-lab-drawer');
    const active=await page.getByTestId('tab-lab-phase').evaluate(e=>({fg:getComputedStyle(e).color,bg:getComputedStyle(e).backgroundColor}));
    if(active.fg!=='rgb(255, 255, 255)'||active.bg!=='rgb(7, 89, 133)')throw Error('projector selected tab contrast '+JSON.stringify(active));
    auditReport.interactionChecks.projectorActiveTab=active;
    auditReport.projectorPhasePlot=await checkPlot(page,'lab-phase-plot');
    if(!auditReport.projectorPhasePlot.fullyVisible)throw Error('projector phase plot axis clipped');
    await page.screenshot({ path: path.join(outDir, 'projector-1920x1080__analysis-lab.png'), animations: 'disabled' });
    await page.getByTestId('btn-close-analysis-lab').click();

    await ensureToolsMenuOpen(page);
    await page.getByTestId('btn-teaching-pack-menu').click();
    await page.getByTestId('teaching-pack-drawer').waitFor({ state: 'visible' });
    auditReport.projectorThemeAudit.teachingPack = await inspectShellMetrics(page, 'teaching-pack-drawer');
    await page.screenshot({ path: path.join(outDir, 'projector-1920x1080__teaching-pack.png'), animations: 'disabled' });
    await page.getByLabel('关闭教研面板').click();
    await context.close();
  }

  // Verify zero horizontal overflow across all tested drawers
  const allChecks = [
    ...Object.values(auditReport.viewports).flatMap((v) => Object.values(v.drawers)),
    ...Object.values(auditReport.projectorThemeAudit),
  ];
  const anyClipped = allChecks.some((c) => !c.found || c.clippedOrHorizontalOverflow);
  auditReport.scaleIssues=[];
  for(const vp of Object.values(auditReport.viewports)){
    if(vp.width<1000||vp.height<500||vp.width<vp.height)continue;
    const u=Math.min(vp.width/1024,vp.height/571);
    for(const [name,r] of Object.entries(vp.drawers)){
      if(!r.found||Math.abs(r.scale.bodyPx-14*u)>1.1) auditReport.scaleIssues.push({name,w:vp.width,actual:r.scale?.bodyPx,target:14*u});
      const minRatio=(name==='analysisLab'||name==='exportStudio') ? .68 : name==='commandPalette' ? .56 : .38;
      if(r.rect.width/vp.width<minRatio-.01)auditReport.scaleIssues.push({name,w:vp.width,ratio:r.rect.width/vp.width,minRatio});
    }
  }
  auditReport.result = !anyClipped && auditReport.pageErrors.length === 0 && auditReport.scaleIssues.length===0 ? 'PASS' : 'FAIL';
} catch (err) {
  auditReport.result = 'FAIL';
  auditReport.fatalError = err instanceof Error ? err.stack || err.message : String(err);
} finally {
  await browser.close();
  server.close();
  auditReport.photos=fs.readdirSync(outDir).filter(f=>f.endsWith('.png')).sort().map(file=>({file,sha256:createHash('sha256').update(fs.readFileSync(path.join(outDir,file))).digest('hex')}));
  fs.writeFileSync(reportJsonPath, JSON.stringify(auditReport, null, 2) + '\n', 'utf8');
  console.log('Saved browser audit report to:', reportJsonPath);
  console.log('Result:', auditReport.result, 'PageErrors:', auditReport.pageErrors.length);
}

if (auditReport.result !== 'PASS') {
  process.exit(1);
}
