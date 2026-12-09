import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { execFileSync, spawnSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { launchBrowser, startDistServer } from './visual-audit.mjs';

const root = process.cwd();
const modelId = 'em-eddy-vortex-field';
const presetId = 'eddy-solid-vs-slotted-pendulum';
const baseCommit = 'da5aebd6285fb578c65372c0c8f48601c9626daa';
const out = path.join(root, 'artifacts/dot-direct-e06-responsive-owner');
const exportDir = path.join(out, 'singlefile');
const htmlFile = path.join(exportDir, 'e06-eddy-solid-vs-slotted.html');
const allSizes = [
  { key: 'compact-1280x720', width: 1280, height: 720 },
  { key: 'portrait-390x844', width: 390, height: 844 },
  { key: 'uhd-3840x2160', width: 3840, height: 2160 }
];
const sizes=process.env.PF_E06_PORTRAIT_ONLY==='1'?allSizes.filter(s=>s.key==='portrait-390x844'):allSizes;
const groupIds = ['solid-board-damping', 'slotted-board-damping'];
const labels = {
  'solid-board-damping': '整块铜板 · 等效阻尼率 γ',
  'slotted-board-damping': '开槽铜板 · 等效阻尼率 γ'
};
const sourcePins = {
  'simulations/em-eddy-vortex-field/plugin.ts': ['90a3b60a156e9930782d8bf528515bdfc60236d2'],
  'simulations/em-eddy-vortex-field/engine.ts': ['66e8c86d846492e00967091471f3ac9937ae900f'],
  'simulations/em-eddy-vortex-field/presets.ts': ['e52f5a8645c13ce93680733e958f8f12a548490d'],
  'apps/web/src/components/SimulationStage.tsx': ['43f77395234a3bdb571c3477398b4ff2d3c4c285'],
  'apps/web/src/components/RightControlPanel.tsx': ['c5e93d85ab46b2ac8a8898e209e775639122d23e'],
  'apps/web/src/components/DirectScalarControls.tsx': ['ecaa74fd710cc2bfd2ca9d33a8425302ed532eb8'],
  'apps/web/src/index.css': ['a50d601152c5f906aef2a2725f907eb4f9eb9ac1'],
  'apps/singlefile-exporter/src/SingleFileApp.tsx': ['b43cf71fe6dc4d9c624666b791a3cab1f9fadd8c'],
  'apps/singlefile-exporter/export.mjs': ['0e8099e5bec793ccf75c72a2d57f983a6eec17bc'],
  'scripts/visual-audit.mjs': ['d16be8bfe52288d66dd30804c570b8ebee7d2c45']
};
const report = {
  status: 'RUNNING',
  sourceCommit: null,
  baseCommit,
  createdAt: new Date().toISOString(),
  scope: 'Only the benign classroom eddy-damping comparison, eddy-solid-vs-slotted-pendulum. Responsive 1280x720, 390x844 portrait, and 3840x2160 presentation plus actual particle-layer ownership on Web and disconnected file hosts. No particle-trajectory mode, physics edit, camera gesture, or hardware.',
  physicalReuse: 'R432 run 48175950594 already established the solid-board 2.4→1.6 s^-1 native parameter and paired independent damping/energy evidence; R470/R504/R534 other authored physics rows are not repeated here.',
  presentationGate: {
    sizes: sizes.map(s => ({ key: s.key, width: s.width, height: s.height })),
    groups: groupIds.map(id => ({ id, visibleText: labels[id], requiredOwnerLayer: 'particle' })),
    minTriggerHeightCssPx: 30,
    triggerMaxWidthCssPx: 114,
    actualMeasuredWidthsAreRecorded: true,
    cameraAndPointerCancel: 'NOT_TESTED by this focused candidate; no E06-specific prior camera/cancel receipt was found in the inspected R432, R470, R504, R520 and R533 direct-lane records.'
  },
  sourcePins: {},
  exports: {},
  hosts: {},
  screenshots: [],
  failures: [],
  pageErrors: [],
  externalRequests: [],
  failedResponses: []
};
const sha256 = data => createHash('sha256').update(data).digest('hex');
function pinSources() {
  for (const [file, accepted] of Object.entries(sourcePins)) {
    const actual = execFileSync('git', ['rev-parse', 'HEAD:' + file], { cwd: root, encoding: 'utf8' }).trim();
    assert.ok(accepted.includes(actual), 'unreviewed source dependency ' + file + ': ' + actual);
    report.sourcePins[file] = actual;
  }
  report.sourceCommit = process.env.GITHUB_SHA ||
    execFileSync('git', ['rev-parse', 'HEAD'], { cwd: root, encoding: 'utf8' }).trim();
}
function exportFixture() {
  fs.mkdirSync(exportDir, { recursive: true });
  const result = spawnSync(process.execPath, [
    'apps/singlefile-exporter/export.mjs', '--model', modelId, '--preset', presetId, '--out', htmlFile
  ], { cwd: root, encoding: 'utf8', timeout: 240000, maxBuffer: 8 * 1024 * 1024 });
  if (result.error || result.status !== 0) {
    throw new Error('E06 exact single-file export failed: ' +
      String(result.stderr || result.stdout || result.error || 'unknown').slice(-2500));
  }
  const bytes = fs.readFileSync(htmlFile);
  report.exports.offline = {
    path: path.relative(root, htmlFile),
    bytes: bytes.length,
    sha256: sha256(bytes)
  };
}
function canvasId(host) { return host === 'offline' ? 'sf-canvas' : 'simulation-canvas'; }
function readSurface(page, host) {
  return page.getByTestId(canvasId(host)).evaluate(canvas => ({
    canvas: {
      width: canvas.clientWidth,
      height: canvas.clientHeight,
      rect: (() => { const r = canvas.getBoundingClientRect(); return { left:r.left, top:r.top, right:r.right, bottom:r.bottom }; })()
    },
    rendered: JSON.parse(canvas.dataset.eddyRendered || 'null'),
    view: JSON.parse(canvas.dataset.eddyView || 'null')
  }));
}
async function waitForSurface(page, host) {
  await page.waitForFunction(id => {
    const canvas = document.querySelector('[data-testid="' + id + '"]');
    if (!canvas) return false;
    let view, frame;
    try { view = JSON.parse(canvas.dataset.eddyView || 'null'); frame = JSON.parse(canvas.dataset.eddyRendered || 'null'); }
    catch { return false; }
    return frame && frame.mode === 'eddy-damping-compare' && frame.t === 0 &&
      view && Math.abs(view.width - canvas.clientWidth) <= 1 &&
      Math.abs(view.height - canvas.clientHeight) <= 1;
  }, canvasId(host), { timeout: 15000 });
}
async function capture(page, host, sizeKey) {
  const name = host + '-' + sizeKey + '.png';
  const file = path.join(out, name);
  const bytes = await page.screenshot({ path: file, animations: 'disabled' });
  report.screenshots.push({ file: path.relative(root, file), bytes: bytes.length, sha256: sha256(bytes) });
}
async function openHost(browser, site, host) {
  const offline = host === 'offline';
  const context = await browser.newContext({
    // Select the exact stock in a regular viewport before applying live portrait dimensions.
    viewport: { width: 1280, height: 720 },
    locale: 'zh-CN',
    offline,
    serviceWorkers: 'block',
    deviceScaleFactor: 1
  });
  const page = await context.newPage();
  page.setDefaultTimeout(15000);
  await page.addInitScript(() => {
    window.__pfE06OwnerEvents = [];
    for (const type of ['pointerdown', 'pointerup', 'click']) {
      document.addEventListener(type, event => {
        const target = event.target instanceof Element ? event.target.closest('[data-testid]') : null;
        window.__pfE06OwnerEvents.push({
          type, trusted: event.isTrusted,
          testid: target ? target.getAttribute('data-testid') : null,
          x: event.clientX, y: event.clientY
        });
      }, true);
    }
  });
  page.on('pageerror', error => report.pageErrors.push(host + ': ' + error.message));
  page.on('console', message => {
    if (message.type() === 'error') report.pageErrors.push(host + ': ' + message.text());
  });
  page.on('request', request => {
    const url = request.url();
    if ((url.startsWith('http://') || url.startsWith('https://')) &&
        (offline || !url.startsWith(site.origin + '/'))) report.externalRequests.push(host + ': ' + url);
  });
  page.on('response', response => {
    if (response.status() >= 400) report.failedResponses.push(host + ': ' + response.status() + ' ' + response.url());
  });
  if (offline) {
    await page.goto(pathToFileURL(htmlFile).href, { waitUntil: 'domcontentloaded' });
    await page.getByTestId('singlefile-shell').waitFor();
    assert.equal(await page.getByTestId('singlefile-shell').getAttribute('data-model-id'), modelId);
    await page.locator('[data-preset-id="' + presetId + '"]').click();
  } else {
    await page.goto(site.origin + '/PhysForge/?model=' + modelId, { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(id => document.querySelector('[data-testid="app-shell"]')?.dataset.modelId === id, modelId);
    await page.getByTestId('preset-select').selectOption(presetId);
  }
  await waitForSurface(page, host);
  return { host, page, context, offline };
}
async function verifyOwnerGate(run) {
  const { host, page } = run;
  const panel = host === 'offline' ? null : page.getByTestId('right-control-panel');
  let layer;
  if (host === 'offline') {
    layer = page.getByTestId('sf-layer-particle');
  } else {
    const summary = panel.locator('summary').filter({ hasText: '更多参数与图层' }).first();
    const isOpen = await summary.evaluate(element => element.parentElement?.open === true);
    if (!isOpen) await summary.click();
    layer = panel.locator('label').filter({ hasText: '试探粒子轨迹 / 双摆' }).locator('input[type="checkbox"]').first();
  }
  assert.ok(await layer.isVisible(), host + ' actual particle-layer owner toggle is visible');
  assert.equal(await layer.isChecked(), true, host + ' particle layer is active in authored classroom stock');

  for (const group of groupIds) {
    const button = page.getByTestId('direct-scalar-' + group);
    assert.ok(await button.isVisible(), host + ' visible local owner button ' + group);
    const text = (await button.innerText()).trim();
    assert.equal(text, labels[group], host + ' actual model-specific group label ' + group);
  }

  const solid = page.getByTestId('direct-scalar-solid-board-damping');
  await solid.click();
  const input = page.getByTestId('direct-scalar-value-solidDampingGamma');
  await input.waitFor({ state: 'visible' });
  assert.equal(await input.inputValue(), '2.4', host + ' actual local editor reflects the authored value');
  await layer.uncheck();
  await page.waitForFunction(ids => ids.every(id => {
    const button = document.querySelector('[data-testid="direct-scalar-' + id + '"]');
    return !!button && button.closest('[data-scalar-group]')?.hidden === true;
  }), groupIds);
  for (const group of groupIds) {
    assert.equal(await page.getByTestId('direct-scalar-' + group).isVisible(), false,
      host + ' non-owner layer hides ' + group);
  }
  assert.equal(await input.isVisible(), false, host + ' hidden owner cannot expose editable local form');

  const afterOff = await readSurface(page, host);
  assert.equal(afterOff.rendered.mode, 'eddy-damping-compare');
  assert.equal(afterOff.rendered.t, 0, host + ' layer visibility toggle did not advance time');
  assert.equal(afterOff.rendered.solidDampingGamma, 2.4, host + ' layer toggle preserved solid damping input');
  assert.equal(afterOff.rendered.slottedDampingGamma, 0.06, host + ' layer toggle preserved slotted damping input');

  const offPath = path.join(out, host + '-owner-off-1280x720.png');
  const offBytes = await page.screenshot({ path: offPath, animations: 'disabled' });
  report.screenshots.push({
    file: path.relative(root, offPath), bytes: offBytes.length, sha256: sha256(offBytes),
    note: 'actual particle owner layer disabled; both local owner controls must be hidden'
  });

  await layer.check();
  await page.waitForFunction(ids => ids.every(id => {
    const button = document.querySelector('[data-testid="direct-scalar-' + id + '"]');
    return !!button && !button.closest('[data-scalar-group]')?.hidden;
  }), groupIds);
  for (const group of groupIds) {
    const button = page.getByTestId('direct-scalar-' + group);
    assert.ok(await button.isVisible(), host + ' owner restoration exposes ' + group);
    if (await button.getAttribute('aria-expanded') === 'true') await button.click();
  }
  await input.waitFor({ state: 'hidden' });
  assert.equal(await input.isVisible(), false, host + ' editor closes after owner is restored');
  const events = await page.evaluate(() => window.__pfE06OwnerEvents);
  assert.ok(events.some(e => e.type === 'click' && e.trusted &&
    e.testid === 'direct-scalar-solid-board-damping'), host + ' true native user-event trace opened the owner-local editor');
  return {
    ownerLayer: 'particle',
    groups: groupIds,
    inputOpenedByTrustedClick: true,
    bothHiddenWhenOwnerDisabled: true,
    editorHiddenWhenOwnerDisabled: true,
    timeAndParametersPreserved: true,
    restoredAfterOwnerReenabled: true,
    trustedEvents: events.filter(e => e.trusted)
  };
}
async function auditHost(browser, site, host) {
  let run;
  const hostResult = { status: 'RUNNING', viewports: {}, ownerGate: null, errors: [] };
  report.hosts[host] = hostResult;
  try {
    run = await openHost(browser, site, host);
    const surface = await readSurface(run.page, host);
    for (const [key, expected] of Object.entries({
      mode: 'eddy-damping-compare',
      t: 0,
      solidDampingGamma: 2.4,
      slottedDampingGamma: 0.06,
      initialAngleDeg: 35
    })) assert.equal(surface.rendered[key], expected, host + ' exact authored stock ' + key);

    for (const size of sizes) {
      const entry = { viewport: size, status: 'RUNNING' };
      hostResult.viewports[size.key] = entry;
      try {
        await run.page.setViewportSize({ width: size.width, height: size.height });
        await waitForSurface(run.page, host);
        if(size.key==='portrait-390x844'){
          if(host==='offline'){
            const toggle=run.page.getByTestId('sf-toggle-parameters');
            if((await toggle.getAttribute('aria-expanded'))==='true')await toggle.click();
            assert.equal(await toggle.getAttribute('aria-expanded'),'false','actual offline preset/parameter drawer is closed before canvas interaction');
            entry.drawers={fileParamPanel:'closed via actual button'};
          }else{
            const close=run.page.getByTestId('btn-close-parameter-panel');
            if(await close.isVisible().catch(()=>false))await close.click();
            await close.waitFor({state:'hidden'});
            entry.drawers={webRightInspector:'hidden before model-owned touch controls'};
          }
          await waitForSurface(run.page, host);
          await run.page.evaluate(async()=>{for(let i=0;i<5;i++)await new Promise(requestAnimationFrame);});
        }
        const snapshot = await readSurface(run.page, host);
        assert.ok(snapshot.view && Number.isFinite(snapshot.view.scale) && snapshot.view.scale > 0,
          host + ' finite actual fitted camera at ' + size.key);
        assert.equal(snapshot.view.width, snapshot.canvas.width, host + ' rendered model width tracks actual canvas at ' + size.key);
        assert.equal(snapshot.view.height, snapshot.canvas.height, host + ' rendered model height tracks actual canvas at ' + size.key);
        assert.equal(snapshot.rendered.mode, 'eddy-damping-compare');
        assert.equal(snapshot.rendered.t, 0, host + ' no playback at ' + size.key);
        const measured = {};
        entry.preAssertionGroups=measured;
        const portraitShot=path.join(out,host+'-'+size.key+'-painted-before-assertions.png');
        const portraitBytes=await run.page.screenshot({path:portraitShot});
        entry.beforeHitScreenshot={file:path.basename(portraitShot),bytes:portraitBytes.length,sha256:sha256(portraitBytes)};
        for (const group of groupIds) {
          const button = run.page.getByTestId('direct-scalar-' + group);
          assert.ok(await button.isVisible(), host + ' visible direct owner at ' + size.key + ': ' + group);
          const m = await button.evaluate(element => {
            const r = element.getBoundingClientRect();
            const canvas = document.querySelector('[data-testid="' + (element.ownerDocument.querySelector('[data-testid="sf-canvas"]') ? 'sf-canvas' : 'simulation-canvas') + '"]');
            const c = canvas.getBoundingClientRect();
            const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
            return {
              text: element.textContent?.trim(),
              rect: { left:r.left, top:r.top, right:r.right, bottom:r.bottom, width:r.width, height:r.height },
              canvas: { left:c.left, top:c.top, right:c.right, bottom:c.bottom },
              owner: element.closest('[data-scalar-group]')?.getAttribute('data-scalar-group'),
              ownerHidden: element.closest('[data-scalar-group]')?.hidden,
              buttonMinHeight: getComputedStyle(element).minHeight,
              centerHit: hit === element || element.contains(hit),
              realHit:{testId:hit?.getAttribute('data-testid')??null,tag:hit?.tagName??null,group:hit?.closest('[data-scalar-group]')?.getAttribute('data-scalar-group')??null,text:hit?.textContent?.trim().slice(0,50)??null},
              scrollWidth: element.scrollWidth,
              clientWidth: element.clientWidth,
              scrollHeight: element.scrollHeight,
              clientHeight: element.clientHeight
            };
          });
          measured[group] = m;
          assert.equal(m.owner, group, host + ' local DOM group identity ' + group);
          assert.equal(m.ownerHidden, false, host + ' visible group is not hidden ' + group);
          assert.ok(m.rect.left >= m.canvas.left - 1 && m.rect.top >= m.canvas.top - 1 &&
            m.rect.right <= m.canvas.right + 1 && m.rect.bottom <= m.canvas.bottom + 1,
            host + ' real control stays inside canvas draw area ' + size.key + ' ' + group + ' ' + JSON.stringify(m.rect));
          assert.ok(m.rect.height >= 30, host + ' actual button height satisfies local-control CSS contract ' + group);
          assert.ok(m.rect.width > 40 && m.rect.width <= 114,
            host + ' record actual button width (not the wrapper width) ' + group + ' got ' + m.rect.width);
          assert.equal(m.centerHit, true, host + ' actual center is unobstructed and hit-tests to native button ' + group);
          assert.ok(m.scrollWidth <= m.clientWidth + 1 && m.scrollHeight <= m.clientHeight + 1,
            host + ' actual label is not clipped ' + group);
          measured[group] = m;
        }
        const a = measured[groupIds[0]].rect, b = measured[groupIds[1]].rect;
        const overlapW = Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left));
        const overlapH = Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top));
        assert.ok(overlapW * overlapH <= 0.5,
          host + ' local damping controls do not overlap at ' + size.key);
        entry.status = 'PASS_SCOPED_VIEWPORT';
        entry.actual = {
          canvas: snapshot.canvas,
          eddyView: snapshot.view,
          eddyRendered: {
            mode: snapshot.rendered.mode,
            t: snapshot.rendered.t,
            solidDampingGamma: snapshot.rendered.solidDampingGamma,
            slottedDampingGamma: snapshot.rendered.slottedDampingGamma,
            initialAngleDeg: snapshot.rendered.initialAngleDeg
          },
          controls: measured
        };
        await capture(run.page, host, size.key);
      } catch (error) {
        entry.status = 'HOLD';
        entry.error = String(error?.stack || error);
        hostResult.errors.push(size.key + ': ' + String(error?.message || error));
        report.failures.push({ host, scope: size.key, error: String(error?.message || error) });
      }
      if (size.key === 'compact-1280x720') {
        try {
          hostResult.ownerGate = { status: 'RUNNING', ...await verifyOwnerGate(run) };
          hostResult.ownerGate.status = 'PASS_SCOPED_OWNER_LAYER';
        } catch (error) {
          hostResult.ownerGate = { status: 'HOLD', error: String(error?.stack || error) };
          hostResult.errors.push('owner gate: ' + String(error?.message || error));
          report.failures.push({ host, scope: 'active-owner-layer', error: String(error?.message || error) });
        }
      }
    }
    hostResult.status = hostResult.errors.length === 0 ? 'PASS_SCOPED_PRESENTATION_AND_OWNER' : 'HOLD';
  } catch (error) {
    hostResult.status = 'HOLD';
    hostResult.errors.push('host startup: ' + String(error?.stack || error));
    report.failures.push({ host, scope: 'startup', error: String(error?.message || error) });
  } finally {
    if (run?.context) await run.context.close();
  }
}
async function main() {
  fs.mkdirSync(out, { recursive: true });
  pinSources();
  exportFixture();
  const site = await startDistServer();
  let browser;
  try {
    browser = await launchBrowser();
    await auditHost(browser, site, 'web');
    await auditHost(browser, site, 'offline');
  } finally {
    if (browser) await browser.close();
    if (site) await new Promise(resolve => site.server.close(resolve));
  }
  if (report.pageErrors.length) report.failures.push({ scope: 'page-errors', items: report.pageErrors });
  if (report.externalRequests.length) report.failures.push({ scope: 'external-requests', items: report.externalRequests });
  if (report.failedResponses.length) report.failures.push({ scope: 'failed-responses', items: report.failedResponses });
  const complete = Object.values(report.hosts).length === 2 &&
    Object.values(report.hosts).every(h => h.status === 'PASS_SCOPED_PRESENTATION_AND_OWNER');
  report.status = complete && report.failures.length === 0 ? 'PASS_SCOPED_PRESENTATION_AND_OWNER' : 'HOLD';
  report.completedAt = new Date().toISOString();
  fs.writeFileSync(path.join(out, 'summary-e06-responsive-owner.json'), JSON.stringify(report, null, 2));
  process.stdout.write(JSON.stringify(report, null, 2) + '\n');
  if (report.status !== 'PASS_SCOPED_PRESENTATION_AND_OWNER') process.exitCode = 1;
}
main().catch(error => {
  report.status = 'HOLD';
  report.failures.push({ scope: 'fatal', error: String(error?.stack || error) });
  fs.mkdirSync(out, { recursive: true });
  fs.writeFileSync(path.join(out, 'summary-e06-responsive-owner.json'), JSON.stringify(report, null, 2));
  process.stderr.write(JSON.stringify(report, null, 2) + '\n');
  process.exitCode = 1;
});
