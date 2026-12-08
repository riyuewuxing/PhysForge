// Scoped real-host test for B4's object-local incline-angle scalar.
// This deliberately does not replay B4 collisions, ideal spring, Atwood, camera, or the older incline geometry handle.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { launchBrowser, startDistServer } from './visual-audit.mjs';

const BASE_SHA = 'b0b166cd004daa59a3c44b380681be8d0747f4c7';
const MODEL = 'builder-mechanics-lab';
const PRESET = 'incline-slide-impact';
const RUN_MODE = process.argv[2] || 'both';
if (!['web', 'offline', 'both'].includes(RUN_MODE)) {
  throw new Error('Usage: node scripts/audit-dot-direct-b4-incline-scalar-r450.mjs [web|offline|both]');
}
const HOSTS = RUN_MODE === 'both' ? ['web', 'offline'] : [RUN_MODE];
const ROOT = process.cwd();
const OUT = path.resolve(ROOT, 'artifacts/dot-direct-b4-incline-scalar-r450');
const SHOTS = path.join(OUT, 'screenshots');
const FIXTURES = path.join(OUT, 'fixtures');
const EXPECTED_SOURCE_BLOBS = {
  'simulations/mech-free-sandbox/plugin.ts': '45c1d8134c1b5e2e28d4e6c48237266fc3552807',
  'simulations/mech-free-sandbox/engine.ts': '3cc2ea8708f7de962913bb5e4b024c220b8d212e',
  'apps/web/src/components/SimulationStage.tsx': '8f6f0c4ab4693862befe564236cf733295c02d83',
  'apps/web/src/components/DirectScalarControls.tsx': 'ecaa74fd710cc2bfd2ca9d33a8425302ed532eb8',
  'apps/singlefile-exporter/src/SingleFileApp.tsx': '61c3b962cc10f0b5bacf73eb25a4c34b05448349'
};
const report = {
  schema: 'physforge.dot-direct-b4-incline-scalar-r450.v1',
  baseSha: BASE_SHA,
  sourceHead: null,
  sourceBlobs: {},
  webDist: null,
  browserVersion: null,
  scope: {
    model: MODEL,
    preset: PRESET,
    hosts: HOSTS,
    directInput: 'source-declared object-local scalar group incline-apparatus: inclineDeg 30° -> 35° at true initial time',
    constraints: 'native number input schema min 15, max 45, step 5; only the selected angle is changed',
    excluded: [
      'B4 equal-mass and inelastic collision physics and geometry handles (retained existing scoped evidence)',
      'B4 ideal spring oscillator scalar/dynamics and Atwood analytic input (retained existing scoped evidence)',
      'older incline canvas mass-ratio handle, camera gestures, viewport/fullscreen, and previous incline animation/visual coverage (retained where applicable)',
      'newtons-cradle-chain (separate still-open row)',
      'all non-B4 models, projectiles, hazardous apparatus, device/hardware, and formal whole-model signoff'
    ],
    acceptanceLimit: 'Scoped object-local incline scalar and initial-state readback only. This does not close the B4 preset or model, A-G, camera, animation, or strict acceptance gates.'
  },
  rows: [],
  parity: null,
  startedAt: new Date().toISOString(),
  status: 'NOT_RUN'
};
fs.mkdirSync(SHOTS, { recursive: true });
fs.mkdirSync(FIXTURES, { recursive: true });

const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');
const hashFile = file => fs.existsSync(file) ? sha256(fs.readFileSync(file)) : null;
const canvasId = host => host === 'web' ? 'simulation-canvas' : 'sf-canvas';
const inspectorId = (host, key) => (host === 'web' ? 'param-slider-' : 'sf-param-') + key;
const close = (actual, expected, tolerance) =>
  Number.isFinite(actual) && Number.isFinite(expected) && Math.abs(actual - expected) <= tolerance;

function persist() {
  report.updatedAt = new Date().toISOString();
  const file = path.join(OUT, 'report.json');
  const temp = file + '.tmp';
  fs.writeFileSync(temp, JSON.stringify(report, null, 2));
  fs.renameSync(temp, file);
}

async function readFrame(page, host) {
  return page.getByTestId(canvasId(host)).evaluate(el => {
    const r = el.getBoundingClientRect();
    return {
      frame: JSON.parse(el.dataset.b4Rendered || 'null'),
      rect: { x: r.x, y: r.y, width: r.width, height: r.height },
      cssCanvas: { width: el.clientWidth, height: el.clientHeight },
      backing: { width: el.width, height: el.height }
    };
  });
}

async function readParam(page, host, key) {
  return Number(await page.getByTestId(inspectorId(host, key)).inputValue());
}

async function screenshot(page, host, phase, row) {
  const filename = host + '-' + PRESET + '-' + phase + '.png';
  const target = path.join(SHOTS, filename);
  const bytes = await page.screenshot({ path: target, fullPage: false, animations: 'disabled' });
  const item = { path: path.relative(ROOT, target), bytes: bytes.length, sha256: sha256(bytes) };
  row.screenshots.push({ phase, ...item });
  persist();
  return item;
}

async function makeOfflineFixture() {
  const envName = 'PF_B4_INCLINE_SCALAR_HTML';
  const override = process.env[envName];
  const file = path.resolve(ROOT, override || path.join(FIXTURES, PRESET + '.html'));
  if (!override && !fs.existsSync(file)) {
    execFileSync(process.execPath, [
      path.resolve(ROOT, 'apps/singlefile-exporter/export.mjs'),
      '--model', MODEL, '--preset', PRESET, '--out', file
    ], { cwd: ROOT, stdio: 'inherit', timeout: 240000 });
  }
  if (!fs.existsSync(file)) throw new Error('Missing standalone fixture: ' + file);
  const bytes = fs.readFileSync(file);
  return { file, bytes: bytes.length, sha256: sha256(bytes), url: pathToFileURL(file).href };
}

function expectedInitial(angleDeg, gravity, massRatio) {
  const theta = angleDeg * Math.PI / 180;
  const floorY = -1.2;
  const sliderX = -1.6 - 1.15 * Math.cos(theta) + 0.28 * Math.sin(theta);
  const sliderY = floorY + 2.95 * Math.sin(theta) + 0.18 * Math.cos(theta);
  const targetY = floorY + 0.2;
  const potentialEnergy = gravity * ((sliderY - floorY) + massRatio * (targetY - floorY));
  return {
    thetaRad: theta,
    primaryX: sliderX,
    sliderY,
    sliderAngle: -theta,
    kineticEnergy: 0,
    primaryVx: 0,
    totalMomentumX: 0,
    potentialEnergy
  };
}

async function installEventTrace(page, host) {
  await page.evaluate(({ id, groupId }) => {
    window.__dotB4InclineScalarEvents = [];
    const types = ['pointerdown', 'pointerup', 'click', 'focusin', 'keydown', 'input', 'change', 'submit'];
    for (const type of types) {
      document.addEventListener(type, e => {
        const target = e.target;
        const r = target && target.getBoundingClientRect ? target.getBoundingClientRect() : null;
        window.__dotB4InclineScalarEvents.push({
          type,
          isTrusted: e.isTrusted,
          tag: target?.tagName || null,
          testId: target?.getAttribute?.('data-testid') || null,
          name: target?.getAttribute?.('name') || null,
          group: target?.closest?.('[data-scalar-group]')?.getAttribute('data-scalar-group') || null,
          pointerType: 'pointerType' in e ? e.pointerType : null,
          key: 'key' in e ? e.key : null,
          clientX: 'clientX' in e ? e.clientX : null,
          clientY: 'clientY' in e ? e.clientY : null,
          rect: r ? { x: r.x, y: r.y, width: r.width, height: r.height } : null,
          protocol: location.protocol,
          canvas: id,
          time: performance.now()
        });
      }, true);
    }
  }, { id: canvasId(host), groupId: 'incline-apparatus' });
}

async function runHost(browser, site, host, fixture) {
  const row = {
    host,
    model: MODEL,
    preset: PRESET,
    status: 'RUNNING',
    location: null,
    sourceBlobs: report.sourceBlobs,
    offlineFixture: fixture ? { path: path.relative(ROOT, fixture.file), bytes: fixture.bytes, sha256: fixture.sha256 } : null,
    initial: null,
    directControl: null,
    edited: null,
    screenshots: [],
    nativeEvents: [],
    pageErrors: [],
    failedRequests: [],
    externalHttpRequests: [],
    acceptanceLimit: report.scope.acceptanceLimit
  };
  report.rows.push(row);
  persist();
  let context = null;
  let page = null;
  try {
    context = await browser.newContext({
      viewport: { width: 1280, height: 900 },
      locale: 'zh-CN',
      deviceScaleFactor: 1,
      serviceWorkers: 'block'
    });
    page = await context.newPage();
    page.setDefaultTimeout(15000);
    page.on('pageerror', error => row.pageErrors.push(String(error.message || error)));
    page.on('requestfailed', request => row.failedRequests.push({
      url: request.url(),
      failure: request.failure()?.errorText || null
    }));
    page.on('request', request => {
      const url = request.url();
      if (/^https?:\/\//i.test(url) && !(site && url.startsWith(site.origin + '/'))) {
        row.externalHttpRequests.push(url);
      }
    });

    if (host === 'web') {
      await page.goto(site.origin + '/PhysForge/?model=' + MODEL, { waitUntil: 'domcontentloaded' });
      await page.waitForFunction(model =>
        document.querySelector('[data-testid="app-shell"]')?.dataset.modelId === model,
        MODEL, { timeout: 20000 });
      await page.getByTestId('preset-select').selectOption(PRESET);
    } else {
      await page.goto(fixture.url, { waitUntil: 'domcontentloaded' });
    }

    const id = canvasId(host);
    await page.waitForFunction(({ id, preset }) => {
      const el = document.querySelector('[data-testid="' + id + '"]');
      const f = JSON.parse(el?.dataset.b4Rendered || 'null');
      return f && f.t === 0 && f.scenario === 'incline-slide';
    }, { id, preset: PRESET }, { timeout: 20000 });
    row.location = await page.evaluate(() => ({ href: location.href, protocol: location.protocol }));

    const initial = await readFrame(page, host);
    const initialParams = {
      inclineDeg: await readParam(page, host, 'inclineDeg'),
      gravity: await readParam(page, host, 'gravity'),
      friction: await readParam(page, host, 'friction'),
      massRatio: await readParam(page, host, 'massRatio'),
      restitution: await readParam(page, host, 'restitution')
    };
    row.initial = { ...initial, params: initialParams };
    await screenshot(page, host, 'stock-t0', row);

    const group = page.locator('[data-scalar-group="incline-apparatus"]');
    const button = page.getByTestId('direct-scalar-incline-apparatus');
    await button.waitFor({ state: 'visible', timeout: 12000 });
    row.directControl = await button.evaluate(el => {
      const r = el.getBoundingClientRect();
      const canvas = document.querySelector('[data-testid="' + (location.protocol === 'file:' ? 'sf-canvas' : 'simulation-canvas') + '"]');
      const cr = canvas?.getBoundingClientRect();
      const x = r.left + r.width / 2;
      const y = r.top + r.height / 2;
      const hit = document.elementFromPoint(x, y);
      const cs = getComputedStyle(el);
      return {
        label: el.innerText.trim(),
        tag: el.tagName,
        testId: el.getAttribute('data-testid'),
        expanded: el.getAttribute('aria-expanded'),
        groupHidden: el.closest('[data-scalar-group]')?.hidden ?? null,
        rect: { x: r.x, y: r.y, width: r.width, height: r.height },
        center: { x, y },
        centerHit: {
          tag: hit?.tagName || null,
          testId: hit?.getAttribute?.('data-testid') || null,
          sameButton: hit === el
        },
        canvasRect: cr ? { x: cr.x, y: cr.y, width: cr.width, height: cr.height } : null,
        computed: { display: cs.display, visibility: cs.visibility, opacity: cs.opacity, pointerEvents: cs.pointerEvents },
        clientRects: el.getClientRects().length
      };
    });
    await screenshot(page, host, 'stock-control-visible', row);

    await installEventTrace(page, host);
    assert.equal(row.location.protocol, host === 'web' ? 'http:' : 'file:', host + ' expected host protocol');
    assert.equal(initial.frame.scenario, 'incline-slide', host + ' authentic incline stock scenario');
    assert.equal(initial.frame.t, 0, host + ' stock is genuinely at initial state');
    assert.equal(initialParams.inclineDeg, 30, host + ' authored stock incline angle');
    assert.equal(initialParams.gravity, 9.8, host + ' authored stock gravity');
    assert.equal(initialParams.friction, 0.05, host + ' authored stock friction');
    assert.equal(initialParams.massRatio, 1.5, host + ' authored stock target mass');
    assert.equal(initialParams.restitution, 0.9, host + ' authored stock restitution');
    assert.equal(row.directControl.label, '斜面参数', host + ' actual visible incline group label');
    assert.equal(row.directControl.tag, 'BUTTON', host + ' group trigger is a native button');
    assert.equal(row.directControl.testId, 'direct-scalar-incline-apparatus', host + ' actual model-local trigger');
    assert.equal(row.directControl.groupHidden, false, host + ' object-local group is painted');
    assert.ok(row.directControl.clientRects > 0 &&
      row.directControl.rect.width >= 32 && row.directControl.rect.height >= 24,
      host + ' actual object-local control has a nonzero usable visible box');
    assert.equal(row.directControl.centerHit.sameButton, true, host + ' center hit resolves to exact native trigger');
    assert.equal(row.directControl.computed.visibility, 'visible', host + ' trigger visibility');
    assert.notEqual(row.directControl.computed.display, 'none', host + ' trigger display');
    assert.equal(row.directControl.computed.pointerEvents, 'auto', host + ' trigger receives actual browser input');

    await button.click();
    await page.waitForFunction(() =>
      document.querySelector('[data-testid="direct-scalar-incline-apparatus"]')?.getAttribute('aria-expanded') === 'true',
      null, { timeout: 8000 });
    row.directControl.edits = [];
    let currentParams = { ...initialParams };
    let currentFrame = initial.frame;
    const editPlan = [
      { key: 'inclineDeg', text: '35', min: '15', max: '45', step: '5', baseline: '30', expected: 35 },
      { key: 'gravity', text: '10', min: '0', max: '15', step: '0.2', baseline: '9.8', expected: 10 },
      { key: 'friction', text: '0.1', min: '0', max: '0.6', step: '0.05', baseline: '0.05', expected: 0.1 }
    ];
    const assertions = [];
    const addAssertion = (name, condition) => {
      row.assertions = row.assertions || [];
      const result = Boolean(condition);
      row.assertions.push({ name, passed: result });
      assert.ok(result, host + ' ' + name);
    };

    for (let index = 0; index < editPlan.length; index++) {
      const edit = editPlan[index];
      if (index > 0) {
        await button.click();
        await page.waitForFunction(() =>
          document.querySelector('[data-testid="direct-scalar-incline-apparatus"]')?.getAttribute('aria-expanded') === 'true',
          null, { timeout: 8000 });
      }
      const input = group.locator('input[name="' + edit.key + '"]');
      await input.waitFor({ state: 'visible', timeout: 8000 });
      const contract = await input.evaluate(el => ({
        tag: el.tagName,
        type: el.type,
        min: el.min,
        max: el.max,
        step: el.step,
        initialValue: el.value,
        required: el.required,
        validInitial: el.validity.valid
      }));
      const item = { key: edit.key, requestedValue: edit.expected, contract };
      row.directControl.edits.push(item);
      addAssertion(edit.key + ' direct scalar is a real number input', contract.tag === 'INPUT' && contract.type === 'number');
      addAssertion(edit.key + ' source-schema minimum', contract.min === edit.min);
      addAssertion(edit.key + ' source-schema maximum', contract.max === edit.max);
      addAssertion(edit.key + ' source-schema step', contract.step === edit.step);
      addAssertion(edit.key + ' starts at expected stock or preceding edit value',
        Number(contract.initialValue) === currentParams[edit.key]);
      addAssertion(edit.key + ' initial browser validity', contract.validInitial === true);

      if (edit.key === 'inclineDeg') {
        await input.fill('17');
        item.invalidStepProbe = await input.evaluate(el => ({
          value: el.value,
          valid: el.checkValidity(),
          rangeUnderflow: el.validity.rangeUnderflow,
          rangeOverflow: el.validity.rangeOverflow,
          stepMismatch: el.validity.stepMismatch
        }));
        item.valueAfterUnsubmittedInvalidProbe = await readParam(page, host, 'inclineDeg');
        addAssertion('native browser rejects off-step 17 degree draft',
          item.invalidStepProbe.valid === false && item.invalidStepProbe.stepMismatch === true);
        addAssertion('unsubmitted invalid angle leaves actual model unchanged',
          item.valueAfterUnsubmittedInvalidProbe === 30);
      }

      await input.fill(edit.text);
      item.validEditedInput = await input.evaluate(el => ({
        value: el.value,
        valid: el.checkValidity(),
        stepMismatch: el.validity.stepMismatch,
        rangeUnderflow: el.validity.rangeUnderflow,
        rangeOverflow: el.validity.rangeOverflow
      }));
      addAssertion(edit.key + ' proposed value satisfies native input constraints',
        item.validEditedInput.value === edit.text && item.validEditedInput.valid === true &&
        item.validEditedInput.stepMismatch === false &&
        item.validEditedInput.rangeUnderflow === false &&
        item.validEditedInput.rangeOverflow === false);
      await screenshot(page, host, 'editor-' + edit.key + '-' + edit.text, row);

      const form = group.locator('form').filter({ has: input });
      await form.getByRole('button', { name: '应用', exact: true }).click();
      await page.waitForFunction(({ id, expectedAngle }) => {
        const el = document.querySelector('[data-testid="' + id + '"]');
        const f = JSON.parse(el?.dataset.b4Rendered || 'null');
        return f && f.t === 0 && f.scenario === 'incline-slide' &&
          Number.isFinite(f.sliderAngle) && Math.abs(f.sliderAngle - expectedAngle) < 1e-9;
      }, { id, expectedAngle: -35 * Math.PI / 180 }, { timeout: 15000 });

      const after = await readFrame(page, host);
      const paramsAfter = {
        inclineDeg: await readParam(page, host, 'inclineDeg'),
        gravity: await readParam(page, host, 'gravity'),
        friction: await readParam(page, host, 'friction'),
        massRatio: await readParam(page, host, 'massRatio'),
        restitution: await readParam(page, host, 'restitution')
      };
      const nextParams = { ...currentParams, [edit.key]: edit.expected };
      item.after = { frame: after.frame, rect: after.rect, cssCanvas: after.cssCanvas, backing: after.backing, params: paramsAfter };
      item.screenshot = await screenshot(page, host, 'after-' + edit.key + '-' + edit.text + '-t0', row);
      addAssertion(edit.key + ' is committed to the real inspector/model readback',
        paramsAfter[edit.key] === edit.expected);
      addAssertion(edit.key + ' commit preserves every other direct parameter',
        Object.entries(nextParams).every(([key, value]) => paramsAfter[key] === value));
      addAssertion(edit.key + ' is initial-only and preserves t=0',
        after.frame.t === 0 && after.frame.scenario === 'incline-slide');
      addAssertion(edit.key + ' no engine-unavailable terminal',
        after.frame.engineUnavailable === 0);

      const expected = expectedInitial(nextParams.inclineDeg, nextParams.gravity, nextParams.massRatio);
      addAssertion(edit.key + ' independent initial slider x geometry',
        close(after.frame.primaryX, expected.primaryX, 1e-8));
      addAssertion(edit.key + ' independent initial slider y geometry',
        close(after.frame.sliderY, expected.sliderY, 1e-8));
      addAssertion(edit.key + ' independent ramp-aligned body angle',
        close(after.frame.sliderAngle, expected.sliderAngle, 1e-9));
      addAssertion(edit.key + ' initial velocity and momentum stay zero',
        close(after.frame.primaryVx, expected.primaryVx, 1e-8) &&
        close(after.frame.sliderVy, 0, 1e-8) &&
        close(after.frame.totalMomentumX, expected.totalMomentumX, 1e-8));
      addAssertion(edit.key + ' independent gravitational potential energy',
        close(after.frame.potentialEnergy, expected.potentialEnergy, 1e-7));
      addAssertion(edit.key + ' initial kinetic energy remains zero',
        close(after.frame.kineticEnergy, expected.kineticEnergy, 1e-8));

      currentParams = nextParams;
      currentFrame = after.frame;
    }
    row.edited = { frame: currentFrame, params: currentParams };
    row.nativeEvents = await page.evaluate(() => window.__dotB4InclineScalarEvents || []);
    const events = row.nativeEvents;
    const nativeInputKeys = editPlan.map(edit => edit.key).every(key => events.some(e =>
      e.type === 'input' && e.isTrusted === true && e.name === key));
    addAssertion('all three direct fields produced trusted native input events', nativeInputKeys);
    addAssertion('actual incline trigger received trusted pointerdown and click',
      events.some(e => e.type === 'pointerdown' && e.isTrusted === true && e.testId === 'direct-scalar-incline-apparatus') &&
      events.some(e => e.type === 'click' && e.isTrusted === true && e.testId === 'direct-scalar-incline-apparatus'));
    addAssertion('actual Apply buttons received trusted native clicks',
      events.some(e => e.type === 'click' && e.isTrusted === true &&
        e.tag === 'BUTTON' && e.group === 'incline-apparatus' && e.testId === null));
    await screenshot(page, host, 'final-35deg-g10-friction0-1-t0', row);

    assert.deepEqual(row.pageErrors, [], host + ' browser page errors');
    assert.deepEqual(row.failedRequests, [], host + ' failed browser requests');
    assert.deepEqual(row.externalHttpRequests, [], host + ' no external HTTP dependency');
    row.status = 'PASS_SCOPED_OBJECT_LOCAL_ANGLE_AND_T0_PHYSICS';
  } catch (error) {
    row.status = 'HOLD';
    row.error = String(error.stack || error);
    try {
      if (page) {
        row.failureState = await readFrame(page, host);
        row.nativeEvents = await page.evaluate(() => window.__dotB4InclineScalarEvents || []);
        await screenshot(page, host, 'HOLD', row);
      }
    } catch (captureError) {
      row.captureFailure = String(captureError.stack || captureError);
    }
    process.exitCode = 1;
  } finally {
    if (context) await context.close().catch(() => {});
    persist();
  }
}

async function main() {
  report.sourceHead = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: ROOT, encoding: 'utf8' }).trim();
  for (const [file, expected] of Object.entries(EXPECTED_SOURCE_BLOBS)) {
    const actual = execFileSync('git', ['rev-parse', 'HEAD:' + file], { cwd: ROOT, encoding: 'utf8' }).trim();
    report.sourceBlobs[file] = { expectedAtR450: expected, actual, matchesR450: actual === expected };
    assert.equal(actual, expected, 'Product dependency changed from the audited R450 source: ' + file);
  }

  let site = null;
  let browser = null;
  try {
    if (HOSTS.includes('web')) {
      const dist = path.resolve(ROOT, 'apps/web/dist/index.html');
      if (!fs.existsSync(dist)) throw new Error('Prebuilt public web dist required; this audit intentionally does not build it.');
      report.webDist = { path: path.relative(ROOT, dist), bytes: fs.statSync(dist).size, sha256: hashFile(dist) };
      site = await startDistServer();
      report.webOrigin = site.origin;
    }
    browser = await launchBrowser();
    report.browserVersion = browser.version();
    persist();
    let fixture = null;
    if (HOSTS.includes('offline')) {
      fixture = await makeOfflineFixture();
      report.offlineFixture = {
        path: path.relative(ROOT, fixture.file),
        bytes: fixture.bytes,
        sha256: fixture.sha256,
        urlProtocol: 'file:'
      };
      persist();
    }
    for (const host of HOSTS) {
      await runHost(browser, site, host, host === 'offline' ? fixture : null);
    }

    if (HOSTS.length === 2) {
      const web = report.rows.find(row => row.host === 'web');
      const offline = report.rows.find(row => row.host === 'offline');
      if (web?.status === 'PASS_SCOPED_OBJECT_LOCAL_ANGLE_AND_T0_PHYSICS' &&
          offline?.status === 'PASS_SCOPED_OBJECT_LOCAL_ANGLE_AND_T0_PHYSICS') {
        report.parity = {
          inclineDeg: [web.edited.params.inclineDeg, offline.edited.params.inclineDeg],
          sliderX: [web.edited.frame.primaryX, offline.edited.frame.primaryX],
          sliderY: [web.edited.frame.sliderY, offline.edited.frame.sliderY],
          sliderAngle: [web.edited.frame.sliderAngle, offline.edited.frame.sliderAngle],
          potentialEnergy: [web.edited.frame.potentialEnergy, offline.edited.frame.potentialEnergy]
        };
        assert.ok(close(web.edited.frame.primaryX, offline.edited.frame.primaryX, 1e-8), 'Web/file initial x parity');
        assert.ok(close(web.edited.frame.sliderY, offline.edited.frame.sliderY, 1e-8), 'Web/file initial y parity');
        assert.ok(close(web.edited.frame.sliderAngle, offline.edited.frame.sliderAngle, 1e-9), 'Web/file initial angle parity');
        assert.ok(close(web.edited.frame.potentialEnergy, offline.edited.frame.potentialEnergy, 1e-7), 'Web/file initial energy parity');
      }
    }
    report.status = report.rows.length === HOSTS.length &&
      report.rows.every(row => row.status === 'PASS_SCOPED_OBJECT_LOCAL_ANGLE_AND_T0_PHYSICS')
      ? 'PASS_SCOPED_B4_INCLINE_OBJECT_LOCAL_SCALAR_ONLY'
      : 'HOLD';
  } catch (error) {
    report.status = 'HOLD';
    report.error = String(error.stack || error);
    process.exitCode = 1;
  } finally {
    if (browser) await browser.close().catch(() => {});
    if (site) await new Promise(resolve => site.server.close(resolve));
    report.finishedAt = new Date().toISOString();
    persist();
    console.log('B4 incline object-local scalar: ' + report.status + '; report: ' + path.join(OUT, 'report.json'));
  }
}
main().catch(error => {
  report.status = 'HOLD';
  report.error = String(error.stack || error);
  process.exitCode = 1;
  persist();
});