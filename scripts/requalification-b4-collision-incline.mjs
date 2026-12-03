import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { launchBrowser, startDistServer } from './visual-audit.mjs';

// B4 directed Chromium requalification. The allowlist is intentionally closed:
// equal-mass elastic collision, e=0 collision (without permanent adhesion),
// and the classroom incline-to-table impact. No preset enumeration or other
// model is performed. Rapier2D remains the actual rigid-body backend.
const BASE = '367d4f46a9911a77fac003bce16ad3ab040a41a7';
const MODEL = 'builder-mechanics-lab';
const MARKER = 'b4Rendered';
const CASES = [
  { preset: 'elastic-equal-mass', scenario: 'elastic-collision', target: 1.10, m1: 1, m2: 1, e: 1 },
  { preset: 'inelastic-collision', scenario: 'elastic-collision', target: 1.10, m1: 1, m2: 2, e: 0 },
  { preset: 'incline-slide-impact', scenario: 'incline-slide', target: 1.75, m1: 1, m2: 1.5, e: 0.9 }
];
const OUT = 'artifacts/requalification-b4-collision-incline';
const DIST = 'apps/web/dist';
const DIGEST = bytes => createHash('sha256').update(bytes).digest('hex');
const git = args => execFileSync('git', args, { encoding: 'utf8' }).trim();
const close = (actual, expected, tolerance, label) => assert.ok(
  Number.isFinite(actual) && Math.abs(actual - expected) <= tolerance,
  JSON.stringify({ label, actual, expected, tolerance })
);
const median = values => {
  assert.ok(values.length, 'median requires at least one finite sample');
  const sorted = [...values].sort((a, b) => a - b);
  const i = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[i] : (sorted[i - 1] + sorted[i]) / 2;
};
const framesIn = (frames, lo, hi) => frames.filter(f => f.state.t >= lo && f.state.t <= hi);
const medianState = (frames, key) => median(frames.map(f => f.state[key]).filter(Number.isFinite));
const medianLabel = (frames, key) => median(frames.map(f => f.labels?.[key]?.vx).filter(Number.isFinite));
const slope = (frames, key, lo, hi) => {
  const points = framesIn(frames, lo, hi)
    .map(f => ({ t: f.state.t, x: f.state[key] }))
    .filter(p => Number.isFinite(p.x));
  assert.ok(points.length >= 5, JSON.stringify({ key, lo, hi, samples: points.length }));
  const mt = points.reduce((a, p) => a + p.t, 0) / points.length;
  const mx = points.reduce((a, p) => a + p.x, 0) / points.length;
  const den = points.reduce((a, p) => a + (p.t - mt) ** 2, 0);
  assert.ok(den > 0);
  return points.reduce((a, p) => a + (p.t - mt) * (p.x - mx), 0) / den;
};
const expectedVelocities = (m1, m2, e, v1, v2) => ({
  v1: ((m1 - e * m2) * v1 + (1 + e) * m2 * v2) / (m1 + m2),
  v2: ((1 + e) * m1 * v1 + (m2 - e * m1) * v2) / (m1 + m2)
});
const verifyProductScope = product => {
  assert.match(product, /^[a-f0-9]{40}$/, 'Set PHYSFORGE_PRODUCT_SHA to the exact archived production build SHA');
  const build = JSON.parse(fs.readFileSync(path.join(DIST, 't02-build-provenance.json'), 'utf8'));
  const walk = dir => fs.readdirSync(dir, { withFileTypes: true })
    .sort((a, b) => a.name < b.name ? -1 : a.name > b.name ? 1 : 0)
    .flatMap(entry => {
      const file = path.join(dir, entry.name);
      return entry.isDirectory()
        ? walk(file)
        : entry.name === 't02-build-provenance.json'
          ? []
          : [[path.relative(DIST, file), DIGEST(fs.readFileSync(file))]];
    });
  assert.equal(build.source, product, 'dist provenance must match the exact archived product SHA');
  assert.equal(build.distSha256, DIGEST(JSON.stringify(walk(DIST))));
  assert.equal(build.indexSha256, DIGEST(fs.readFileSync(path.join(DIST, 'index.html'))));
  assert.equal(git(['merge-base', BASE, product]), BASE, 'product must descend from the authorized exact source base');
  assert.equal(git(['merge-base', product, git(['rev-parse','HEAD'])]), product, 'archived build must be a source ancestor');
  assert.equal(git(['merge-base', BASE, git(['rev-parse', 'HEAD'])]), BASE, 'test branch must descend from the authorized exact base');
  const changed = git(['diff', '--name-only', BASE, git(['rev-parse', 'HEAD'])]).split('\n').filter(Boolean);
  assert.ok(changed.includes('scripts/requalification-b4-collision-incline.mjs'));
  assert.ok(git(['diff','--name-only',product,git(['rev-parse','HEAD'])]).split('\n').filter(Boolean).every(p=>/^(scripts\/|docs\/|\.github\/workflows\/)/.test(p)), 'No product source may differ from completed build');

  // The archived browser product can predate unrelated E04 production edits.
  // Pin all B4 physics/parameter files and the actual B4 render-observation
  // block so that this test never silently applies to changed B4 behavior.
  const b4Files = [
    'simulations/mech-free-sandbox/engine.ts',
    'simulations/mech-free-sandbox/plugin.ts',
    'simulations/mech-free-sandbox/rapierLoader.ts',
    'simulations/mech-free-sandbox/cradleLabelLayout.ts'
  ];
  for (const file of b4Files) {
    assert.equal(git(['rev-parse', product + ':' + file]), git(['rev-parse', BASE + ':' + file]),
      'B4 product source differs from exact test base: ' + file);
  }
  const stageFile = 'apps/web/src/components/SimulationStage.tsx';
  const b4RenderBlock = rev => {
    const source = git(['show', rev + ':' + stageFile]);
    const begin = "if(p.meta.id==='builder-mechanics-lab'&&frame&&drawState!==null){";
    const at = source.indexOf(begin);
    assert.ok(at >= 0, 'B4 rendered-data hook missing at ' + rev);
    const end = source.indexOf('\n    if(', at);
    assert.ok(end > at);
    return source.slice(at, end);
  };
  assert.equal(b4RenderBlock(product), b4RenderBlock(BASE),
    'B4 rendered-data hook must be byte-identical between product and exact base');
  return { build, product, source: git(['rev-parse', 'HEAD']), changed };
};

fs.mkdirSync(OUT, { recursive: true });
const product = process.env.PHYSFORGE_PRODUCT_SHA ?? '';
const provenance = verifyProductScope(product);
const { server, origin } = await startDistServer();
const report = {
  source: provenance.source,
  product,
  build: provenance.build,
  browser: null,
  scope: 'three safe B4 classroom presets only; rendered B4 telemetry, visible velocity-label agreement, analytic event/trajectory oracles, pause and viewport/fullscreen continuity; not strict model signoff',
  allowedPresets: CASES.map(c => c.preset),
  rows: [],
  errors: [],
  external: []
};
let browser;

try {
  browser = await launchBrowser();
  report.browser = browser.version();
  const page = await browser.newPage({
    viewport: { width: 1280, height: 720 },
    locale: 'zh-CN',
    serviceWorkers: 'block'
  });
  page.setDefaultTimeout(16000);
  page.on('pageerror', error => report.errors.push(error.message));
  page.on('request', request => {
    if (/^https?:/.test(request.url()) && !request.url().startsWith(origin + '/')) {
      report.external.push(request.url());
    }
  });

  // The wrapper is read-only: it forwards every 2D-canvas call unchanged and
  // captures only B4 velocity strings. Numeric trajectories come from the
  // application's dataset.b4Rendered rendered-state hook.
  await page.addInitScript(() => {
    const proto = window.CanvasRenderingContext2D && window.CanvasRenderingContext2D.prototype;
    if (!proto) return;
    const original = proto.fillText;
    window.__pfB4LastLabels = {};
    window.__pfB4EngineStatus = '';
    proto.fillText = function (text, x, y, ...rest) {
      try {
        const canvas = this.canvas;
        if (canvas?.dataset?.testid === 'simulation-canvas' && typeof text === 'string') {
          if (text.startsWith('引擎状态：')) window.__pfB4EngineStatus = text;
          const match = text.match(/^(球1|球2|滑块 1|滑块 2).*?vₓ=(-?\d+(?:\.\d+)?)\s*m\/s/);
          if (match) {
            const id = match[1] === '球1' || match[1] === '滑块 1' ? 'b1' : 'b2';
            window.__pfB4LastLabels[id] = { vx: Number(match[2]), text, at: performance.now() };
          }
        }
      } catch (_) { /* observation must never change or interrupt drawing */ }
      return original.call(this, text, x, y, ...rest);
    };
  });

  await page.goto(origin + '/PhysForge/?model=' + MODEL, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(model =>
    document.querySelector('[data-testid=app-shell]')?.dataset.modelId === model &&
    document.querySelector('[data-testid=preset-select]') &&
    document.querySelector('[data-testid=simulation-canvas]'), MODEL, { timeout: 18000 });

  const canvas = page.getByTestId('simulation-canvas');
  const top = page.getByTestId('topbar');
  const select = page.getByTestId('preset-select');
  const play = top.getByTestId('btn-play-pause');
  const settle = () => page.evaluate(async () => {
    await document.fonts.ready;
    await new Promise(requestAnimationFrame);
    await new Promise(requestAnimationFrame);
  });
  const read = () => canvas.evaluate((element, key) => JSON.parse(element.dataset[key] || 'null'), MARKER);
  const visibleClock = () => page.evaluate(() => {
    const text = document.querySelector('[data-testid=topbar]')?.textContent || '';
    const match = text.match(/(?:t\*?\s*=|演示时间)\s*([\d.]+)/);
    return match ? Number(match[1]) : null;
  });
  const waitRendered = (spec, atZero = false) => page.waitForFunction(({ marker, preset, scenario, atZero }) => {
    const state = JSON.parse(document.querySelector('[data-testid=simulation-canvas]')?.dataset[marker] || 'null');
    return document.querySelector('[data-testid=app-shell]')?.dataset.modelId === 'builder-mechanics-lab' &&
      document.querySelector('[data-testid=preset-select]')?.value === preset &&
      state?.scenario === scenario && Number.isFinite(state.t) && (!atZero || state.t === 0);
  }, { marker: MARKER, preset: spec.preset, scenario: spec.scenario, atZero }, { timeout: 12000 });
  const screenshot = async (row, name, phase) => {
    await settle();
    const bytes = await page.screenshot({ path: path.join(OUT, name) });
    row.images.push({
      file: name,
      sha256: DIGEST(bytes),
      phase,
      viewport: await page.evaluate(() => [innerWidth, innerHeight])
    });
  };
  const attachTrace = async () => page.evaluate(marker => {
    const element = document.querySelector('[data-testid=simulation-canvas]');
    const trace = { frames: [], error: null, observer: null };
    const save = () => {
      try {
        const state = JSON.parse(element.dataset[marker] || 'null');
        if (!state) return;
        const clockText = document.querySelector('[data-testid=topbar]')?.textContent || '';
        const match = clockText.match(/(?:t\*?\s*=|演示时间)\s*([\d.]+)/);
        const labels = JSON.parse(JSON.stringify(window.__pfB4LastLabels || {}));
        const prior = trace.frames.at(-1);
        if (!prior || state.t !== prior.state.t) {
          trace.frames.push({
            state,
            labels,
            clockS: match ? Number(match[1]) : null,
            at: performance.now(),
            engineStatus: window.__pfB4EngineStatus || ''
          });
          if (trace.frames.length > 3000) trace.frames.shift();
        }
      } catch (error) {
        trace.error = String(error);
      }
    };
    save();
    trace.observer = new MutationObserver(save);
    trace.observer.observe(element, { attributes: true, attributeFilter: ['data-b4-rendered'] });
    window.__pfB4Trace = trace;
  }, MARKER);
  const detachTrace = async () => page.evaluate(() => {
    const trace = window.__pfB4Trace;
    trace?.observer?.disconnect();
    if (trace) trace.observer = null;
    delete window.__pfB4Trace;
    return trace || null;
  });
  const ensureLayout = async (row, width, height) => {
    await page.setViewportSize({ width, height });
    await settle();
    await waitRendered(row);
    const state = await read();
    assert.deepEqual(state, row.pausedState, 'viewport change must not alter the physical state');
    const layout = await page.evaluate(() => {
      const canvas = document.querySelector('[data-testid=simulation-canvas]');
      const rect = canvas.getBoundingClientRect();
      const title = document.querySelector('[data-testid=fullscreen-title]')?.firstElementChild;
      const formula = document.querySelector('[data-testid=fullscreen-formula]');
      return {
        viewport: [innerWidth, innerHeight],
        canvas: { x: rect.x, y: rect.y, width: rect.width, height: rect.height },
        titleFits: !title || title.scrollWidth <= title.clientWidth + 2,
        formulaVisible: !formula || !!formula.querySelector('.katex-html'),
        titleFormulaClear: !title || !formula ||
          title.getBoundingClientRect().bottom <= formula.getBoundingClientRect().top + 1 ||
          formula.getBoundingClientRect().bottom <= title.getBoundingClientRect().top + 1 ||
          title.getBoundingClientRect().right <= formula.getBoundingClientRect().left ||
          formula.getBoundingClientRect().right <= title.getBoundingClientRect().left,
        documentFits: document.documentElement.scrollWidth <= innerWidth + 1 &&
          document.documentElement.scrollHeight <= innerHeight + 1
      };
    });
    assert.ok(layout.canvas.width > 220 && layout.canvas.height > 160, JSON.stringify(layout));
    assert.ok(layout.titleFits && layout.formulaVisible && layout.titleFormulaClear && layout.documentFits,
      JSON.stringify(layout));
    row.layouts.push(layout);
    return layout;
  };

  for (const spec of CASES.filter(item => process.env.PHYSFORGE_B4_REMAINING_PAIR !== '1' || item.preset !== 'elastic-equal-mass')) {
    await page.setViewportSize({width:1280,height:720});
    await settle();
    const row = {
      model: MODEL,
      preset: spec.preset,
      scenario: spec.scenario,
      images: [],
      layouts: [],
      trace: [],
      checks: [],
      status: 'RUNNING'
    };
    report.rows.push(row);

    // Freeze the selected preset at its declared t=0 state before sampling.
    if (await play.getAttribute('aria-label') === '暂停') await play.click();
    await select.selectOption(spec.preset);
    assert.equal(await select.inputValue(), spec.preset);
    if (await play.getAttribute('aria-label') === '暂停') await play.click();
    assert.equal(await play.getAttribute('aria-label'), '运行', 'preset must be paused before sampling');
    await waitRendered(spec, true);
    const initial = await read();
    close(initial.t, 0, 1e-12, 'preset starts at t=0');
    assert.equal(initial.scenario, spec.scenario);
    assert.equal(initial.engineUnavailable, 0);
    row.initial = initial;
    await screenshot(row, spec.preset + '-initial-1280x720.png', 'initial');

    const initialLabels = await page.evaluate(() => window.__pfB4LastLabels || {});
    if (spec.scenario === 'elastic-collision') {
      close(initial.primaryX, -1.8, 1e-9, 'incoming ball initial x');
      close(initial.primaryVx, 2.6, 1e-9, 'incoming ball initial vx');
      close(initial.secondaryVx, 0, 1e-9, 'target initial vx');
      close(initial.totalMomentumX, 2.6, 1e-9, 'initial horizontal momentum');
      close(initial.kineticEnergy, 3.38, 1e-8, 'initial translational kinetic energy');
      assert.ok(initialLabels.b1?.text.startsWith('球1 (1.0kg)'), 'visible incoming ball identity');
      assert.ok(initialLabels.b2?.text.startsWith('球2 (' + spec.m2.toFixed(1) + 'kg)'), 'visible target mass matches selected preset');
      close(initialLabels.b1?.vx, 2.6, 0.011, 'visible incoming velocity label');
      close(initialLabels.b2?.vx, 0, 0.011, 'visible target velocity label');
      const expected = expectedVelocities(spec.m1, spec.m2, spec.e, 2.6, 0);
      row.independentOracle = {
        massesKg: [spec.m1, spec.m2],
        incomingVelocitiesMps: [2.6, 0],
        restitution: spec.e,
        contactTimeS: (2.4 - 0.25 - 0.25) / 2.6,
        formula: 'v1=((m1-e*m2)v1+(1+e)m2*v2)/(m1+m2); v2=((1+e)m1*v1+(m2-e*m1)v2)/(m1+m2)',
        expectedPostVelocitiesMps: expected,
        expectedInitialEnergyJ: 3.38,
        expectedPostEnergyJ: 0.5 * spec.m1 * expected.v1 ** 2 + 0.5 * spec.m2 * expected.v2 ** 2,
        collisionSemantics: spec.e === 0
          ? 'perfectly inelastic instantaneous normal-velocity equality; no permanent sticking constraint is asserted'
          : 'equal-mass elastic head-on exchange'
      };
    } else {
      const theta = Math.PI / 6;
      const gravity = 9.8;
      const friction = 0.05;
      const rampY = -1.2 + 1.8 * Math.sin(theta) - 0.1 * Math.cos(theta);
      const x0 = -1.6 - 1.15 * Math.cos(theta) + 0.28 * Math.sin(theta);
      const y0 = rampY + 1.15 * Math.sin(theta) + 0.28 * Math.cos(theta);
      close(initial.primaryX, x0, 1e-8, 'incline slider initial x');
      close(initial.sliderY, y0, 1e-8, 'incline slider initial y');
      close(initial.primaryVx, 0, 1e-12, 'incline slider initial vx');
      close(initial.sliderVy, 0, 1e-12, 'incline slider initial vy');
      close(initial.sliderAngle, -theta, 1e-12, 'incline slider initial orientation');
      assert.ok(initialLabels.b1?.text.startsWith('滑块 1'), 'visible incline slider identity');
      assert.ok(initialLabels.b2?.text.startsWith('滑块 2'), 'visible target identity');
      close(initialLabels.b1?.vx, 0, 0.011, 'visible incline slider initial vx');
      close(initialLabels.b2?.vx, 0, 0.011, 'visible target initial vx');

      const acceleration = gravity * (Math.sin(theta) - friction * Math.cos(theta));
      const alongRamp = 1.8 - 0.22 - (-1.15);
      const rampTime = Math.sqrt(2 * alongRamp / acceleration);
      const speedAtRampEnd = acceleration * rampTime;
      const sliderXAtRampEnd = -1.6 + (1.8 - 0.22) * Math.cos(theta) + 0.28 * Math.sin(theta);
      const horizontalGap = 1 - 0.22 - 0.22 - sliderXAtRampEnd;
      const roughImpactTime = rampTime + horizontalGap / (speedAtRampEnd * Math.cos(theta));
      row.independentOracle = {
        massesKg: [1, 1.5],
        gMps2: gravity,
        inclineDeg: 30,
        kineticFriction: friction,
        slopeAccelerationMps2: acceleration,
        expectedRampExitCenterDistanceM: alongRamp,
        roughImpactTimeS: roughImpactTime,
        roughEstimateCaveat: 'finite-box ramp-to-table contact, rotation and Rapier contact resolution make this an event window, not an exact point-particle impact time',
        slopeFormula: 'a=g(sin(theta)-mu*cos(theta)); q=0.5*a*t^2; v_along=a*t',
        restitutionLaw: spec.e
      };
    }

    await attachTrace();
    await page.getByLabel('播放倍速', { exact: true }).selectOption('1');
    assert.equal(await play.getAttribute('aria-label'), '运行');
    await play.click();
    await page.waitForFunction(({ marker, scenario, target }) => {
      const canvas = document.querySelector('[data-testid=simulation-canvas]');
      const state = JSON.parse(canvas?.dataset[marker] || 'null');
      const button = document.querySelector('[data-testid=topbar] [data-testid=btn-play-pause]');
      if (state?.scenario === scenario && state.t >= target &&
          state.rapierActive === 1 && state.engineUnavailable === 0 &&
          button?.getAttribute('aria-label') === '暂停') {
        button.click();
        return true;
      }
      return false;
    }, { marker: MARKER, scenario: spec.scenario, target: spec.target }, { timeout: 25000 });
    await page.waitForFunction(() =>
      document.querySelector('[data-testid=topbar] [data-testid=btn-play-pause]')?.getAttribute('aria-label') === '运行',
      undefined, { timeout: 5000 });
    await settle();

    const trace = await detachTrace();
    assert.equal(trace.error, null);
    assert.ok(trace.frames.length >= 18, 'expected continuous rendered B4 state samples');
    row.runningTraceReadback = trace.frames;
    row.runningClockMaximumLagS = 0;
    for (let i = 1; i < trace.frames.length; i++) {
      assert.ok(trace.frames[i].state.t > trace.frames[i - 1].state.t, 'rendered physics clock must be strictly increasing');
      assert.ok(trace.frames[i].clockS !== null, 'visible classroom clock must accompany rendered samples');
      // The painted canvas and React header have independent clocks during a live frame.
      // Measure transient lag, but require exact rounding alignment after explicit pause below.
      const f = trace.frames[i], previous = trace.frames[i - 1];
      if (previous.clockS !== null) assert.ok(f.clockS >= previous.clockS, 'visible clock must not run backward');
      row.runningClockMaximumLagS = Math.max(row.runningClockMaximumLagS, Math.abs(f.clockS - f.state.t));
      assert.equal(trace.frames[i].engineStatus.includes('Rapier2D WASM 刚体内核运行中'), true,
        'collision and incline runs must identify the actual Rapier2D backend');
      assert.equal(trace.frames[i].state.rapierActive, 1);
      assert.equal(trace.frames[i].state.engineUnavailable, 0);
    }
    row.trace = trace.frames.map(frame => ({
      t: frame.state.t,
      clockS: frame.clockS,
      at: frame.at,
      state: frame.state,
      labels: frame.labels,
      engineStatus: frame.engineStatus
    }));
    row.pausedState = await read();
    assert.ok(row.pausedState.t >= spec.target);
    await page.waitForTimeout(180);
    assert.deepEqual(await read(), row.pausedState, 'physics state must freeze after pause');
    const frozenClock = await visibleClock();
    close(frozenClock, row.pausedState.t, 0.011, 'settled visible paused clock describes the paused physics');
    await page.waitForTimeout(120);
    assert.equal(await visibleClock(), frozenClock, 'visible time label must freeze after pause');
    await screenshot(row, spec.preset + '-paused-1280x720.png', 'paused');

    const velocityLabelRows = row.trace.filter(frame =>
      frame.t > 0 && frame.labels.b1 && Number.isFinite(frame.labels.b1.vx) &&
      Math.abs(frame.at - frame.labels.b1.at) < 120);
    assert.ok(velocityLabelRows.length >= 10, 'expected the actual canvas to render continuous velocity labels');
    for (const frame of velocityLabelRows) {
      close(frame.labels.b1.vx, frame.state.primaryVx, 0.011, 'canvas primary vx label matches b4Rendered');
      if (spec.scenario === 'elastic-collision') {
        assert.ok(frame.labels.b2 && Number.isFinite(frame.labels.b2.vx));
        close(frame.labels.b2.vx, frame.state.secondaryVx, 0.011, 'canvas target vx label matches b4Rendered');
      }
    }

    if (spec.scenario === 'elastic-collision') {
      const hitTime = row.independentOracle.contactTimeS;
      const traceRows = trace.frames;
      const eventIndex = traceRows.findIndex(frame =>
        frame.state.t >= hitTime - 0.02 &&
        frame.state.primaryVx < 2.0 &&
        frame.state.secondaryVx > 0.10);
      assert.ok(eventIndex >= 0, 'rendered states must contain the predicted collision event');
      const event = traceRows[eventIndex].state;
      close(event.t, hitTime, 0.055, 'first rendered collision time matches geometric contact');
      const preRows = framesIn(traceRows, hitTime - 0.20, hitTime - 0.045);
      const postRows = framesIn(traceRows, hitTime + 0.11, hitTime + 0.25);
      const expected = expectedVelocities(spec.m1, spec.m2, spec.e, 2.6, 0);
      const preV1 = medianState(preRows, 'primaryVx');
      const preV2 = medianState(preRows, 'secondaryVx');
      const postV1 = medianState(postRows, 'primaryVx');
      const postV2 = medianState(postRows, 'secondaryVx');
      close(slope(traceRows, 'primaryX', hitTime - 0.20, hitTime - 0.045), 2.6, 0.10,
        'preimpact rendered position slope');
      close(preV1, 2.6, 0.10, 'preimpact incoming velocity');
      close(preV2, 0, 0.025, 'preimpact target velocity');
      close(postV1, expected.v1, 0.15, 'postimpact incoming-body velocity vs analytic oracle');
      close(postV2, expected.v2, 0.15, 'postimpact target velocity vs analytic oracle');
      const pPost = spec.m1 * postV1 + spec.m2 * postV2;
      close(pPost, 2.6, 0.04, 'horizontal momentum conservation before any wall contact');
      const postEnergy = median(framesIn(traceRows, hitTime + 0.11, hitTime + 0.25)
        .map(frame => frame.state.kineticEnergy).filter(Number.isFinite));
      const expectedEnergy = row.independentOracle.expectedPostEnergyJ;
      close(postEnergy, expectedEnergy, Math.max(0.12, expectedEnergy * 0.06),
        'postimpact kinetic energy vs analytic restitution result');
      row.checks.push({
        eventTimeS: event.t,
        preVelocityMps: [preV1, preV2],
        postVelocityMps: [postV1, postV2],
        postMomentumKgMps: pPost,
        postKineticEnergyJ: postEnergy,
        analyticPostKineticEnergyJ: expectedEnergy,
        result: 'DIRECTED_RAPIER_COLLISION_ORACLE_PASS_NOT_STRICT_SIGNOFF'
      });
    } else {
      const theta = Math.PI / 6;
      const acceleration = row.independentOracle.slopeAccelerationMps2;
      const initialX = initial.primaryX;
      const initialY = initial.sliderY;
      const slopeChecks = [];
      for (const targetTime of [0.20, 0.35, 0.45]) {
        const frame = trace.frames.reduce((best, candidate) =>
          Math.abs(candidate.state.t - targetTime) < Math.abs(best.state.t - targetTime) ? candidate : best);
        assert.ok(Math.abs(frame.state.t - targetTime) < 0.035);
        const elapsed = frame.state.t;
        const q = Math.cos(theta) * (frame.state.primaryX - initialX) -
          Math.sin(theta) * (frame.state.sliderY - initialY);
        const qExpected = 0.5 * acceleration * elapsed ** 2;
        close(q, qExpected, 0.035, 'early rendered incline displacement along slope');
        const vAlong = Math.cos(theta) * frame.state.primaryVx -
          Math.sin(theta) * frame.state.sliderVy;
        close(vAlong, acceleration * elapsed, 0.16, 'early rendered incline velocity along slope');
        close(frame.state.sliderAngle, -theta, 0.11, 'slider remains aligned with the incline during early slide');
        slopeChecks.push({ t: elapsed, qM: q, qExpectedM: qExpected, vAlongMps: vAlong });
      }

      const traceRows = trace.frames;
      const impactIndex = traceRows.findIndex(frame =>
        frame.state.t > 0.75 && frame.labels.b2 && frame.labels.b2.vx > 0.15);
      assert.ok(impactIndex > 3, 'the incline slider must transfer measurable horizontal velocity to the target');
      const impact = traceRows[impactIndex];
      const rough = row.independentOracle.roughImpactTimeS;
      close(impact.state.t, rough, 0.45, 'ramp/contact geometry gives a broad impact-time check');
      const pre = traceRows.slice(Math.max(0, impactIndex - 8), impactIndex - 2);
      const post = traceRows.slice(impactIndex + 2, impactIndex + 9);
      const v1Before = medianLabel(pre, 'b1');
      const v2Before = medianLabel(pre, 'b2');
      const v1After = medianLabel(post, 'b1');
      const v2After = medianLabel(post, 'b2');
      assert.ok(v1Before > 1.0 && v2Before < 0.10,
        JSON.stringify({ v1Before, v2Before, impactTime: impact.state.t }));
      assert.ok(v2After > 1.0, JSON.stringify({ v1After, v2After }));
      const angleBefore = median(pre.map(frame => frame.state.sliderAngle).filter(Number.isFinite));
      let normalRestitution = 'NOT_APPLICABLE_FOR_ROTATED_OR_CORNER_CONTACT';
      if (Math.abs(angleBefore) < 0.08) {
        const relativeBefore = v1Before - v2Before;
        const relativeAfter = v2After - v1After;
        assert.ok(relativeBefore > 0);
        close(relativeAfter / relativeBefore, spec.e, 0.18,
          'horizontal 1D restitution only when the rendered slider is level at contact');
        const momentumBefore = spec.m1 * v1Before + spec.m2 * v2Before;
        const momentumAfter = spec.m1 * v1After + spec.m2 * v2After;
        close(momentumAfter, momentumBefore, 0.30,
          'short-window horizontal momentum across the impact (small floor-friction impulse allowed)');
        normalRestitution = 'HORIZONTAL_CONTACT_ORACLE_PASS';
      }
      row.checks.push({
        earlySlopeSamples: slopeChecks,
        impactTimeS: impact.state.t,
        roughImpactTimeS: rough,
        preimpactDisplayedVelocitiesMps: [v1Before, v2Before],
        postimpactDisplayedVelocitiesMps: [v1After, v2After],
        preimpactSliderAngleRad: angleBefore,
        restitutionCheck: normalRestitution,
        result: 'DIRECTED_INCLINE_RAPIER_TRANSFER_PASS_NOT_STRICT_SIGNOFF'
      });
    }

    row.status = 'DIRECTED_B4_PHYSICS_AND_RENDERED_LABELS_PASS_NOT_STRICT_SIGNOFF';
    for (const [width, height] of [[1920, 1080], [3840, 2160]]) {
      const layout = await ensureLayout(row, width, height);
      await screenshot(row, spec.preset + '-studio-' + width + 'x' + height + '.png', 'studio');
      await page.getByTestId('btn-fullscreen-speech').click();
      await page.getByTestId('btn-exit-fullscreen-speech').waitFor({ state: 'visible' });
      await settle();
      const fullscreenState = await read();
      assert.deepEqual(fullscreenState, row.pausedState, 'fullscreen entry must not advance or mutate physics');
      const fullLayout = await page.evaluate(() => {
        const canvas = document.querySelector('[data-testid=simulation-canvas]');
        const rect = canvas.getBoundingClientRect();
        return {
          viewport: [innerWidth, innerHeight],
          canvas: { x: rect.x, y: rect.y, width: rect.width, height: rect.height },
          documentFits: document.documentElement.scrollWidth <= innerWidth + 1 &&
            document.documentElement.scrollHeight <= innerHeight + 1
        };
      });
      assert.ok(fullLayout.canvas.width > 220 && fullLayout.canvas.height > 160, JSON.stringify(fullLayout));
      assert.ok(fullLayout.documentFits, JSON.stringify(fullLayout));
      row.layouts.push({ ...fullLayout, mode: 'fullscreen' });
      await screenshot(row, spec.preset + '-fullscreen-' + width + 'x' + height + '.png', 'fullscreen');
      await page.getByTestId('btn-exit-fullscreen-speech').click();
      await settle();
      assert.deepEqual(await read(), row.pausedState, 'fullscreen exit must preserve rendered physics state');
      assert.ok(layout.titleFits && layout.formulaVisible && layout.titleFormulaClear);
    }
  }

  assert.deepEqual(report.errors, []);
  assert.deepEqual(report.external, []);
  report.status = 'PASS_THREE_ALLOWLISTED_B4_PRESETS_ONLY_NOT_STRICT_MODEL_SIGNOFF';
} catch (error) {
  report.status = 'FAIL';
  report.errors.push(String(error?.stack ?? error));
  throw error;
} finally {
  fs.mkdirSync(OUT, { recursive: true });
  fs.writeFileSync(path.join(OUT, 'report.json'), JSON.stringify(report, null, 2) + '\n');
  try {
    await browser?.close();
  } finally {
    await new Promise(resolve => server.close(resolve));
  }
}
