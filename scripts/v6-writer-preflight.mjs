/** Extra acceptance checks. Run from the worktree root after building /PhysForge/. */
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium } from 'playwright';
import { measureModelStage, startServer } from './v6-audit-all-models-browser.mjs';

const arg = key => process.argv.find(a => a.startsWith('--' + key + '='))?.split('=')[1];
const batch = arg('batch');
const source = arg('source') ?? batch;
for (const name of [batch, source]) {
  if (!name || !/^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(name)) throw Error('Invalid batch or source');
}
const base = '/PhysForge/';
const optics = 'optics-wave-interference';
const slice = path.resolve('artifacts/v6', source, 'singlefile', optics + '.html');
if (!fs.existsSync(slice) || !fs.readFileSync('apps/web/dist/index.html', 'utf8').includes(base + 'assets/')) {
  throw Error('Build /PhysForge/ and export ' + slice + ' first');
}
const out = path.join('artifacts/ui-audit/v6', batch, 'preflight');
fs.mkdirSync(path.dirname(out), {recursive:true});
fs.mkdirSync(out);
const report = {batch, source, layouts: [], opticsExtraLayouts: [], angles: [], failures: []};
const fail = message => report.failures.push(message);
const shot = (page, name) => page.screenshot({path:path.join(out, name + '.png')});
const watch = page => {
  page.setDefaultTimeout(8000);
  page.on('pageerror', e => fail(e.message));
  page.on('console', m => { if (m.type() === 'error') fail(m.text()); });
};
async function theme(page, expected) {
  if (await page.locator('html').getAttribute('data-theme') !== expected) {
    await page.getByTestId('btn-rail-settings').click();
    await page.getByTestId('btn-rail-theme').click();
  }
  await page.waitForFunction(t => document.documentElement.dataset.theme === t, expected);
}
async function angles(page, mode) {
  const slider = page.locator(mode === 'offline' ? '[data-testid="sf-param-wedgeAngleDeg"]' : '#param-wedgeAngleDeg');
  for (let i = 0; i <= 15; i++) {
    const deg = i / 500;
    await slider.evaluate((el, v) => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(el, String(v));
      for (const evt of ['input','change']) el.dispatchEvent(new Event(evt,{bubbles:true}));
    }, deg);
    await page.waitForTimeout(180);
    const raw = await slider.evaluate(el => ({
      input: el.value, label: el.parentElement.innerText,
      text: document.body.innerText.split('\n').filter(s => /^\s*[\d.]+\s*mm\s*$/.test(s))
    }));
    const expected = i ? 0.000589 / (2 * Math.tan(deg * Math.PI / 180)) : null;
    const actual = raw.text.length === 1 ? parseFloat(raw.text[0]) : null;
    const value = raw.label.match(/([\d.]+)\s*°/);
    const ok = raw.input !== '' && Number(raw.input) === deg && Number(value?.[1]) === deg &&
      (i ? Number.isFinite(actual) && Math.abs(actual - expected) <= 0.0000051 : raw.text.length === 0);
    report.angles.push({mode,deg,...raw,expected,actual,ok});
    if (!ok) fail(mode + ' angle ' + deg);
    if (!ok || i <= 2) await shot(page, mode + '-angle-' + i);
  }
}
const fallback = 'D:/DevCache/ms-playwright/chromium_headless_shell-1228/chrome-headless-shell-win64/chrome-headless-shell.exe';
const {server,origin} = await startServer(base);
let browser;
try {
  browser = await chromium.launch({headless:true,executablePath:process.env.PF_CHROMIUM_PATH || (fs.existsSync(fallback) ? fallback : undefined)});
  const ctx = await browser.newContext({serviceWorkers:'block',viewport:{width:1280,height:720}});
  await ctx.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.origin === origin || ['data:','blob:'].includes(url.protocol)) return route.continue();
    fail('External request ' + url.origin);
    return route.abort();
  });
  const page = await ctx.newPage();
  watch(page);
  for (const [id,count] of [['mech-block-conveyor',4],[optics,11],['gk-mech-instant-cut-acceleration',4]]) {
    await page.goto(origin + base + '?model=' + id);
    const select = page.getByTestId('preset-select');
    await page.waitForFunction(model => document.querySelector('[data-testid="app-shell"]')?.dataset.modelId === model,id);
    await select.waitFor();
    await page.waitForTimeout(400);
    const ids = await select.locator('option').evaluateAll(list => list.map(o=>o.value).filter(Boolean));
    if (new Set(ids).size < count || ids.length !== new Set(ids).size) fail('Missing/duplicate presets ' + id);
    for (const t of ['chalkboard','projector']) {
      await theme(page,t);
      for (const pid of ids) {
        await select.selectOption(pid);
        await page.waitForTimeout(250);
        const active = await page.getByTestId('app-shell').getAttribute('data-active-preset');
        const selected = await select.inputValue();
        const row = await measureModelStage(page,id === optics);
        const ok = selected === pid && active === pid && row.theme === t && row.meetsAreaThreshold &&
          row.threshold === (id === optics ? 0.85 : 0.72) && row.meetsShellSizes &&
          !row.formulaClipped && !row.presetCloseOverlap && row.noBannerTextOverlap !== false;
        report.layouts.push({id,pid,active,selected,...row,ok});
        if (!ok) fail([id,pid,t].join('/'));
        await shot(page,'layout-' + report.layouts.length);
      }
    }
  }
  await page.goto(origin + base + '?model=' + optics);
  const opticsSelect = page.getByTestId('preset-select');
  await page.waitForFunction(model => document.querySelector('[data-testid="app-shell"]')?.dataset.modelId === model, optics);
  await opticsSelect.waitFor();
  const opticsIds = await opticsSelect.locator('option').evaluateAll(list => list.map(o => o.value).filter(Boolean));
  for (const vp of [{width:1440,height:900},{width:1920,height:1080}]) {
    await page.setViewportSize(vp);
    await page.waitForTimeout(160);
    for (const t of ['chalkboard','projector']) {
      await theme(page,t);
      for (const pid of opticsIds) {
        await opticsSelect.selectOption(pid);
        await page.waitForTimeout(250);
        const active = await page.getByTestId('app-shell').getAttribute('data-active-preset');
        const selected = await opticsSelect.inputValue();
        const row = await measureModelStage(page,true);
        const ok = selected === pid && active === pid && row.theme === t && row.meetsAreaThreshold &&
          row.threshold === 0.85 && row.meetsShellSizes &&
          !row.formulaClipped && !row.presetCloseOverlap && row.noBannerTextOverlap !== false;
        report.opticsExtraLayouts.push({id:optics,pid,active,selected,...row,ok});
        if (!ok) fail([optics,pid,t,`${vp.width}x${vp.height}`].join('/'));
        await shot(page,'optics-extra-' + report.opticsExtraLayouts.length);
      }
    }
  }
  await page.setViewportSize({width:1280,height:720});
  await opticsSelect.selectOption('air-wedge-flat-fringes');
  await page.waitForFunction(() => document.querySelector('[data-testid="app-shell"]')?.getAttribute('data-active-preset') === 'air-wedge-flat-fringes');
  await page.waitForTimeout(200);
  for (const t of ['chalkboard','projector']) {
    await theme(page,t);
    await angles(page,t);
  }
  const local = await browser.newContext({offline:true,serviceWorkers:'block',viewport:{width:1280,height:720}});
  const sf = await local.newPage();
  watch(sf);
  sf.on('request', req => { if (/^https?:/.test(req.url())) fail('Offline HTTP attempt'); });
  await sf.goto(pathToFileURL(slice).href);
  await angles(sf,'offline');
} catch(e) {
  fail(String(e));
} finally {
  await browser?.close();
  server.close();
  const layouts = report.layouts.length, opticsExtraLayouts = report.opticsExtraLayouts.length, angles = report.angles.length;
  if (layouts < 38 || opticsExtraLayouts !== 44 || angles !== 48) fail('Incomplete sweep');
  fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(report,null,2));
  console.log({out,layouts,opticsExtraLayouts,angles,failures:report.failures});
  if (report.failures.length) process.exitCode = 1;
}
