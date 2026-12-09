import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { execFileSync, spawnSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { launchBrowser, startDistServer } from './visual-audit.mjs';

const ROOT = process.cwd();
const DIST = path.join(ROOT, 'apps/web/dist');
const OUT = path.join(ROOT, 'artifacts/dot-direct-c03-current-owner-context-r654');
const EXPORTS = path.join(OUT, 'singlefile');
const MODEL = 'comp-relativity-quantum-tunneling';
const PRESET = 'minkowski-lorentz-twins';
const SAFE = { mode: 'minkowski-relativity', lorentzBeta: 0.6, eventX: 3, eventCt: 5 };
const VIEWPORT = { width: 390, height: 844 };
const CONTROL_ID = 'direct-scalar-minkowski-boost-speed';
const CANVAS_IDS = { web: 'simulation-canvas', file: 'sf-canvas' };
const PINS = {
  'simulations/comp-relativity-quantum-tunneling/plugin.ts': 'c3da6c32e419719a966bd72b4c6e340f23b6c781',
  'simulations/comp-relativity-quantum-tunneling/presets.ts': '4a79915b641ebfda776f15d72b053c598978e247',
  'simulations/comp-relativity-quantum-tunneling/geometry.ts': 'f03629853373fce11ee15f174727d898da864c24',
  'apps/web/src/App.tsx': '474fb402dd40d8d87cb23c1f59dbfb0173e62480',
  'apps/web/src/store/useClassroomStore.ts': '4fd6cc3af64a23ca680c89a3ae60fd7134877d4b',
  'apps/web/src/components/SimulationStage.tsx': '93f8643189ac67289b023a465b6768d25eb6dd9b',
  'apps/web/src/components/DirectScalarControls.tsx': 'd945bda06657007561fe8df7c890d5403dbf86a3',
  'apps/web/src/components/RightControlPanel.tsx': 'c5e93d85ab46b2ac8a8898e209e775639122d23e',
  'apps/web/src/index.css': 'a50d601152c5f906aef2a2725f907eb4f9eb9ac1',
  'apps/singlefile-exporter/src/SingleFileApp.tsx': '4401a0823a47147bdc50f016e666bd500affbd9f',
  'apps/singlefile-exporter/export.mjs': '0e8099e5bec793ccf75c72a2d57f983a6eec17bc',
  'scripts/visual-audit.mjs': 'd16be8bfe52288d66dd30804c570b8ebee7d2c45'
};
const report = {
  schema: 'physforge.dot-direct.c03-minkowski-compact-keyboard.v1',
  status: 'RUNNING',
  baseCommit: '2692a7bdd016b207514ff245c5ff356857eab767',
  sourceCommit: null,
  createdAt: new Date().toISOString(),
  scope: 'Real native keyboard-open, draft-cancel and focus-return compact witness for the exact authored Minkowski preset only; no time advance, event edit, mode switch, physics recalculation, TDSE/quantum mode, or clock-trajectory inspection.',
  model: MODEL,
  preset: PRESET,
  mode: SAFE.mode,
  viewport: VIEWPORT,
  sourcePins: {},
  export: null,
  cases: {},
  screenshots: [],
  errors: [],
  consoleErrors: [],
  externalRequests: [],
  failedResponses: [],
  failures: [],
  actions: { presetChanges: 0, directEdits: 0, play: 0, step: 0, reset: 0, modeChanges: 0 }
};

const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');
function pinSources() {
  for (const [file, expected] of Object.entries(PINS)) {
    const actual = execFileSync('git', ['rev-parse', 'HEAD:' + file], { cwd: ROOT, encoding: 'utf8' }).trim();
    assert.equal(actual, expected, 'unreviewed C03 compact-owner dependency ' + file + ': ' + actual);
    report.sourcePins[file] = actual;
  }
  report.sourceCommit = process.env.GITHUB_SHA ||
    execFileSync('git', ['rev-parse', 'HEAD'], { cwd: ROOT, encoding: 'utf8' }).trim();
}
function close(actual, expected, tolerance, label) {
  assert.ok(Number.isFinite(actual) && Math.abs(actual - expected) <= tolerance,
    label + ': expected ' + expected + ', got ' + actual);
}
function safeFrameValue(value) {
  if (!value || value.mode !== SAFE.mode || !value.params || value.params.mode !== SAFE.mode) return null;
  // Deliberately project only the allowed static inputs. Do not inspect rendered
  // Lorentz outputs, analytic worldlines, clock paths, or quantum fields.
  const p = value.params;
  return {
    t: value.t,
    mode: value.mode,
    params: {
      mode: p.mode,
      lorentzBeta: p.lorentzBeta,
      eventX: p.eventX,
      eventCt: p.eventCt
    }
  };
}
function parseViewportValue(value) {
  if (!value) return null;
  return {
    width: value.width, height: value.height, scale: value.scale,
    offsetX: value.offsetX, offsetY: value.offsetY
  };
}
async function exportSafeFile(file) {
  const result = spawnSync(process.execPath, [
    'apps/singlefile-exporter/export.mjs',
    '--model', MODEL,
    '--preset', PRESET,
    '--out', file
  ], { cwd: ROOT, encoding: 'utf8', timeout: 240000, maxBuffer: 8 * 1024 * 1024 });
  if (result.error || result.status !== 0) {
    throw new Error('exact static Minkowski single-file export failed: ' +
      String(result.stderr || result.stdout || result.error || 'unknown export failure').slice(-3000));
  }
  const bytes = fs.readFileSync(file);
  assert.ok(bytes.length<=2500000,'standalone HTML cap');
  return { file: path.relative(ROOT, file), bytes: bytes.length, sha256: sha256(bytes) };
}
async function capture(page, key) {
  const file = key + '.png';
  const bytes = await page.screenshot({
    path: path.join(OUT, file), animations: 'disabled', fullPage: false
  });
  report.screenshots.push({ file, bytes: bytes.length, sha256: sha256(bytes) });
}
async function runCompactCase(browser, site, html, host) {
  const offline = host === 'file';
  const key = host + '-390x844';
  const canvasId = CANVAS_IDS[host];
  const context = await browser.newContext({
    viewport: offline ? VIEWPORT : {width:1440,height:900}, deviceScaleFactor: 1, locale: 'zh-CN', hasTouch: true,
    serviceWorkers: 'block', offline
  });
  const page = await context.newPage();
  page.setDefaultTimeout(15000);
  page.on('pageerror', error => report.errors.push(key + ': ' + error.message));
  page.on('console', message => {
    if (message.type() === 'error') report.consoleErrors.push(key + ': ' + message.text());
  });
  page.on('request', request => {
    if (/^https?:/i.test(request.url()) &&
      (offline || !request.url().startsWith(site.origin + '/'))) {
      report.externalRequests.push(key + ': ' + request.url());
    }
  });
  page.on('response', response => {
    if (response.status() >= 400) report.failedResponses.push(key + ': ' + response.status() + ' ' + response.url());
  });
  await page.route('**/*', route => {
    const url = route.request().url();
    return /^https?:/i.test(url) && (offline || !url.startsWith(site.origin + '/'))
      ? route.abort() : route.continue();
  });

  try {
    if (offline) {
      await page.goto(pathToFileURL(html).href, { waitUntil: 'domcontentloaded' });
      await page.getByTestId('singlefile-shell').waitFor({ state: 'visible' });
      assert.equal(await page.getByTestId('singlefile-shell').getAttribute('data-model-id'), MODEL);
      const activePreset = page.locator('[data-testid="sf-preset-list"] [data-preset-id="' + PRESET + '"]');
      assert.equal(await activePreset.getAttribute('aria-pressed'), 'true',
        key + ': exporter must initialize the sole allowlisted preset directly without selecting another row');
    } else {
      // The route applies the exact safe preset; this audit never changes a preset in-page.
      await page.goto(site.origin + '/PhysForge/?model=' + MODEL + '&preset=' + PRESET,
        { waitUntil: 'domcontentloaded' });
      await page.waitForFunction(id =>
        document.querySelector('[data-testid="app-shell"]')?.dataset.modelId === id, MODEL);
      assert.equal(await page.getByTestId('preset-select').inputValue(), PRESET,
        key + ': Web route must initialize the sole allowlisted preset directly');
      await page.setViewportSize(VIEWPORT);
      const close=page.getByTestId('btn-close-parameter-panel');
      if(await close.isVisible()) await close.click();
    }

    const canvas = page.getByTestId(canvasId);
    await page.waitForFunction(({ id, mode, beta, eventX, eventCt }) => {
      const node = document.querySelector('[data-testid="' + id + '"]');
      try {
        const value = JSON.parse(node?.dataset.relativityQuantumRendered || 'null');
        const p = value?.params;
        return value && value.mode === mode && value.t === 0 &&
          p?.mode === mode && p.lorentzBeta === beta && p.eventX === eventX && p.eventCt === eventCt;
      } catch { return false; }
    }, { id: canvasId, mode: SAFE.mode, beta: SAFE.lorentzBeta,
      eventX: SAFE.eventX, eventCt: SAFE.eventCt });

    const readSafeFrame = async () => safeFrameValue(
      await canvas.evaluate(el => JSON.parse(el.dataset.relativityQuantumRendered || 'null'))
    );
    const frame = await readSafeFrame();
    assert.deepEqual(frame, {
      t: 0, mode: SAFE.mode,
      params: { mode: SAFE.mode, lorentzBeta: SAFE.lorentzBeta, eventX: SAFE.eventX, eventCt: SAFE.eventCt }
    }, key + ': only authored static Minkowski initial inputs are read');

    const camera = parseViewportValue(await canvas.evaluate(el =>
      JSON.parse(el.dataset.relativityQuantumViewport || 'null')
    ));
    assert.ok(camera && [camera.width, camera.height, camera.scale, camera.offsetX, camera.offsetY]
      .every(Number.isFinite) && camera.width > 0 && camera.height > 0 && camera.scale > 0,
      key + ': actual static Minkowski canvas viewport is finite');
    const canvasBox = await canvas.boundingBox();
    assert.ok(canvasBox && canvasBox.width > 0 && canvasBox.height > 0 &&
      canvasBox.x >= 0 && canvasBox.y >= 0 &&
      canvasBox.x + canvasBox.width <= VIEWPORT.width + 1 &&
      canvasBox.y + canvasBox.height <= VIEWPORT.height + 1,
      key + ': actual drawing canvas remains within the compact viewport');

    const button = page.getByTestId(CONTROL_ID);
    await button.waitFor({ state: 'visible' });
    const buttonBox = await button.boundingBox();
    const buttonInfo = await button.evaluate(el => {
      const style = getComputedStyle(el);
      const group = el.closest('[data-scalar-group]');
      const rect = el.getBoundingClientRect();
      return {
        tag: el.tagName, text: (el.innerText || '').trim(),
        fontSizePx: parseFloat(style.fontSize), minHeightPx: parseFloat(style.minHeight),
        visibility: style.visibility, opacity: Number(style.opacity),
        pointerEvents: style.pointerEvents, ariaExpanded: el.getAttribute('aria-expanded'),
        groupId: group?.getAttribute('data-scalar-group') || null,
        groupHidden: group?.hidden ?? null,
        center: { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 }
      };
    });
    assert.equal(buttonInfo.tag, 'BUTTON', key + ': model local control is a native button');
    assert.equal(buttonInfo.text, '参考系速度 β', key + ': only the safe model-local beta label is present');
    assert.equal(buttonInfo.groupId, 'minkowski-boost-speed', key + ': control belongs to the declared local scalar group');
    assert.equal(buttonInfo.groupHidden, false, key + ': required main-layer owner is actually visible');
    assert.equal(buttonInfo.ariaExpanded, 'false', key + ': control is observed without opening/editing it');
    assert.ok(buttonInfo.fontSizePx >= 12 && buttonInfo.minHeightPx >= 30 &&
      buttonInfo.visibility === 'visible' && buttonInfo.opacity > 0 &&
      buttonInfo.pointerEvents !== 'none',
      key + ': measured native control satisfies its pinned CSS contract');
    assert.ok(buttonBox && buttonBox.width > 0 && buttonBox.height >= 29.5 &&
      buttonBox.x >= 0 && buttonBox.y >= 0 &&
      buttonBox.x + buttonBox.width <= VIEWPORT.width + 1 &&
      buttonBox.y + buttonBox.height <= VIEWPORT.height + 1,
      key + ': complete native beta control fits the compact viewport');

    // Start neutral (not at the owner), then use only browser keyboard events.
    await page.evaluate(()=>{if(document.activeElement instanceof HTMLElement)document.activeElement.blur();window.scrollTo(0,0)});
    await page.evaluate(()=>{
      window.__c03Keys=[];
      document.addEventListener('keydown',e=>window.__c03Keys.push({key:e.key,trusted:e.isTrusted,target:e.target?.getAttribute?.('data-testid')||null}),true);
    });
    let tabs=0;
    const ownerFocused=()=>button.evaluate(el=>el===document.activeElement);
    while(tabs<110&&!(await ownerFocused())){await page.keyboard.press('Tab');tabs++}
    assert.ok(await ownerFocused(),key+': actual browser Tab order never reached the model-local β owner');
    await page.keyboard.press('Enter');
    const field=page.getByTestId('direct-scalar-value-lorentzBeta');
    await field.waitFor({state:'visible'});assert.equal(await button.getAttribute('aria-expanded'),'true');
    let fieldTabs=0;
    const fieldFocused=()=>field.evaluate(el=>el===document.activeElement);
    while(fieldTabs<6&&!(await fieldFocused())){await page.keyboard.press('Tab');fieldTabs++}
    assert.ok(await fieldFocused(),key+': beta draft is not in the real keyboard tab order');
    assert.equal(await field.inputValue(),'0.6');
    await page.keyboard.press('ArrowUp');
    const unsubmittedDraft=await field.inputValue();
    assert.ok(Number.isFinite(Number(unsubmittedDraft))&&Number(unsubmittedDraft)>0.6,key+': native draft should change on keyboard without applying');
    assert.deepEqual(await readSafeFrame(),frame,key+': unsubmitted keyboard draft leaked to physics');
    const css=await button.evaluate(el=>{const a=el.parentElement?.style;return {capacity:parseFloat(a?.getPropertyValue('--pf-direct-local-editor-height')),rise:a?.getPropertyValue('--pf-direct-local-rise')}});
    assert.ok(css.capacity>=66&&css.capacity<185,key+': exact safe compact rail did not activate');
    const fieldBox=await field.boundingBox();
    const popup=page.locator('[id='+JSON.stringify(await button.getAttribute('aria-controls'))+']');
    const popupBox=await popup.boundingBox();
    assert.ok(popupBox&&popupBox.x>=canvasBox.x&&popupBox.x+popupBox.width<=canvasBox.x+canvasBox.width&&popupBox.y>=canvasBox.y&&popupBox.y+popupBox.height<=canvasBox.y+canvasBox.height,'popup fits its model canvas');
    assert.ok(fieldBox&&await field.evaluate(el=>{const b=el.getBoundingClientRect();return document.elementFromPoint(b.x+b.width/2,b.y+b.height/2)===el}),key+': input center is native and reachable');
    const apply=popup.getByRole('button',{name:'应用',exact:true});
    const applyBox=await apply.boundingBox();
    assert.ok(applyBox&&applyBox.y>=popupBox.y&&applyBox.y+applyBox.height<=popupBox.y+popupBox.height+.5,
      key+': the native Apply button should fit without clipping');
    assert.ok(await apply.evaluate(el=>{const b=el.getBoundingClientRect();return document.elementFromPoint(b.x+b.width/2,b.y+b.height/2)===el}),key+': native Apply center truly reachable; not actuated');
    const pixels=await canvas.evaluate((c,rs)=>{
      const g=c.getContext('2d'),cr=c.getBoundingClientRect();
      return rs.map(([kind,r])=>{
        const u=c.width/cr.width,v=c.height/cr.height, x=Math.ceil((r.x-cr.x+1)*u),y=Math.ceil((r.y-cr.y+1)*v);
        const w=Math.floor((r.width-2)*u),h=Math.floor((r.height-2)*v);
        const arr=g.getImageData(x,y,w,h).data;
        let active=0,bright=0,max=0,colored=0;
        for(let k=0;k<arr.length;k+=4){if(arr[k+3]<20)continue;
          active++;const a=Math.max(arr[k],arr[k+1],arr[k+2]),lo=Math.min(arr[k],arr[k+1],arr[k+2]);
          if(a>=70)bright++;if(a>=46&&a-lo>=26)colored++;max=Math.max(max,a);
        }
        return {kind,samples:w*h,active,bright,colored,max};
      });
    },[['button',buttonBox],['opened-editor',popupBox]]);
    assert.ok(pixels.every(p=>p.bright===0&&p.colored===0),key+': model ink still under owner/editor '+JSON.stringify(pixels));
    await capture(page,key+'-draft-focused');
    await page.keyboard.press('Escape');
    assert.ok(await field.isHidden(),key+': Escape must close the native editor');
    assert.ok(await ownerFocused(),key+': Escape must return focus to the native owner');
    assert.deepEqual(await readSafeFrame(),frame,key+': Escape must not apply the draft');
    const nativeKeys=await page.evaluate(()=>window.__c03Keys);
    assert.ok(nativeKeys.filter(e=>['Enter','ArrowUp','Escape'].includes(e.key)).every(e=>e.trusted));
    assert.ok(nativeKeys.some(e=>e.key==='Escape'&&e.target==='direct-scalar-value-lorentzBeta'&&e.trusted));
    await capture(page, key);
    report.cases[key] = {
      status: 'PASS_SCOPED_C03_MINKOWSKI_COMPACT_EDITOR_CLEAR',
      host, preset: PRESET, viewport: VIEWPORT, camera, canvasBox, frame,
      nativeControl: { ...buttonInfo, bounds: buttonBox }, keyboard: {tabs,fieldTabs,unsubmittedDraft,nativeKeys,focusReturned:true,unchanged:true}, popupBox, applyBox, pixels, css, screenshot: key + '.png'
    };
  } catch (error) {
    try{await capture(page,key+'-HOLD')}catch{}
    report.failures.push({ case: key, error: String(error.stack || error) });
    report.cases[key] = { status: 'HOLD', host, preset: PRESET, viewport: VIEWPORT,
      error: String(error.stack || error) };
  } finally {
    await context.close();
  }
}
async function main() {
  assert.ok(fs.existsSync(path.join(DIST, 'index.html')),
    'approved existing Web dist is required; this audit does not build or start Actions');
  pinSources();
  fs.mkdirSync(OUT, { recursive: true });
  fs.mkdirSync(EXPORTS, { recursive: true });
  const html = path.join(EXPORTS, PRESET + '.html');
  report.export = await exportSafeFile(html);
  const site = await startDistServer();
  const browser = await launchBrowser();
  try {
    await runCompactCase(browser, site, html, 'web');
    await runCompactCase(browser, site, html, 'file');
    if (report.errors.length || report.consoleErrors.length ||
        report.externalRequests.length || report.failedResponses.length) {
      report.failures.push({ case: 'browser-health', error: JSON.stringify({
        errors: report.errors, consoleErrors: report.consoleErrors,
        externalRequests: report.externalRequests, failedResponses: report.failedResponses
      }) });
    }
    report.summary = {
      expected: 2,
      passed: Object.values(report.cases).filter(item =>
        item.status === 'PASS_SCOPED_C03_MINKOWSKI_COMPACT_EDITOR_CLEAR').length,
      fullModelAcceptanceClaimed: false,
      reusedEvidence: {
        webReadOnlyOwnerR587: 'existing 1440x900 only; no event/β or analytic replay',
        fileReadOnlyOwnerR590: 'existing 1440x900 only; R594 handoff records the C03 static owner as paired',
        pairedStaticPhysicsRun: 48024875442
      }
    };
    report.status = report.failures.length === 0 && report.summary.passed === report.summary.expected
      ? 'PASS_SCOPED_C03_MINKOWSKI_COMPACT_EDITOR_CLEAR' : 'HOLD';
    report.notes = report.status === 'PASS_SCOPED_C03_MINKOWSKI_COMPACT_EDITOR_CLEAR'
      ? 'Compact Web/file keyboard-focus native owner proof only. Reuses existing analytic/event/β and time-lock evidence; C03 whole model remains OPEN.'
      : 'Keep the exact Web/file compact HOLD; no physics, time, mode, or preset changes were attempted.';
    if (report.status !== 'PASS_SCOPED_C03_MINKOWSKI_COMPACT_EDITOR_CLEAR') process.exitCode = 1;
  } finally {
    await browser.close();
    await new Promise((resolve, reject) =>
      site.server.close(error => error ? reject(error) : resolve()));
    fs.writeFileSync(path.join(OUT, 'report.json'), JSON.stringify(report, null, 2) + '\n');
  }
}
main().catch(error => {
  report.status = 'FAIL';
  report.error = String(error.stack || error);
  fs.mkdirSync(OUT, { recursive: true });
  fs.writeFileSync(path.join(OUT, 'report.json'), JSON.stringify(report, null, 2) + '\n');
  console.error(error);
  process.exitCode = 1;
});
