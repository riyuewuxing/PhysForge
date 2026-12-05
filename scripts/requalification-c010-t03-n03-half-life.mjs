// Single-preset F05 browser requalification. No generic sweep or source mutation.
// With a full checkout, Node 22, Chromium, deps and the runner CJK font, extract
// requalification-t02-dist from run 47177199542 into apps/web/dist and execute:
//   node scripts/requalification-c010-t03-n03-half-life.mjs
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { launchBrowser, startDistServer } from './visual-audit.mjs';

const BASE = '7022f7e19be205fd9193fa3a7184f7edd869f39d';
const PRODUCT = Object.freeze({
  source: '7022f7e19be205fd9193fa3a7184f7edd869f39d',
  run: '47527830113',
  indexSha256: 'b1e60e7034f95aaeb61f3082231ff85470164f6a6c014ddbc7891cc6a940edac',
  distSha256: '5112d015b15be51a0f46188a72d5d309871fe24ef074be5d8cf2311646b7eeed',
  entryGzipBytes: 332390
});
const INPUT_ARCHIVE = Object.freeze({
  artifactId: 15936206560,
  name: 'c010-t02-s02-story-fit-dist',
  publishedZipSha256: '01bdffa3685d3f066923a6281d3cac3b8e7b2ac0532549f55822a68585b7ebc7'
});
const FILE = 'scripts/requalification-c010-t03-n03-half-life.mjs';
const ROOT = fileURLToPath(new URL('../', import.meta.url));
const DIST = path.join(ROOT, 'apps/web/dist');
const OUT = path.join(ROOT, 'artifacts/c010-t03-n03-half-life');
const CASE = Object.freeze({
  model: 'modern-nuclear-recoil-decay',
  preset: 'half-life-mc-ensemble',
  mode: 'half-life-mc',
  marker: 'data-nuclear-rendered',
  n0: 1600,
  halfLifeS: 2,
  seed: 20261122
});
const UI_STEP_S = 4 / 240; // The archived browser's real 前移 control takes four solver ticks.
const TOL = Object.freeze({ timeS: 1e-9, expectationCounts: 1e-8, fraction: 1e-12, sigma: 4 });
const STEPS_PER_HALF_LIFE = CASE.halfLifeS / UI_STEP_S;
const VIEW = { width: 1440, height: 900 };

// Reference counts are computed independently of the simulator's sampled lifetimes:
// for the declared seed, count the 1600 Mulberry32 uniforms satisfying U > 1 - 2^-k.
// None equals any of these five thresholds. A sample can equal its mean by chance.
const EXPECTED_SEEDED_COUNTS = Object.freeze([1600, 786, 408, 204, 100]);
// Independent survival-threshold reference: no simulator module import.
function uniforms(seed,n){
 let z=seed>>>0;return Array.from({length:n},()=>{z=(z+0x6d2b79f5)>>>0;let a=Math.imul(z^(z>>>15),z|1);a^=a+Math.imul(a^(a>>>7),a|61);return ((a^(a>>>14))>>>0)/4294967296;});
}
const uniform=uniforms(CASE.seed,CASE.n0);
function independentCount(s){
 const p=2**(-s.t/s.halfLifeS);
 const u=s.seed===CASE.seed&&s.nucleiCountN0===CASE.n0?uniform:uniforms(s.seed,s.nucleiCountN0);
 return u.filter(x=>Math.min(1-Number.EPSILON,Math.max(Number.EPSILON,x))>1-p).length;
}
assert.deepEqual([0,1,2,3,4].map(k=>independentCount({...CASE,nucleiCountN0:CASE.n0,t:k*CASE.halfLifeS})),EXPECTED_SEEDED_COUNTS);
const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');
const gitBytes = args => execFileSync('git', ['-C', ROOT, ...args], { maxBuffer: 4 * 1024 * 1024 });
const git = args => gitBytes(args).toString('utf8').trim();

function close(actual, expected, tolerance, label) {
  assert.ok(Number.isFinite(actual) && Math.abs(actual - expected) <= tolerance,
    JSON.stringify({ label, actual, expected, tolerance }));
}

function verifyProduct() {
  const source = git(['rev-parse', 'HEAD']);
  const harnessSha256 = sha256(fs.readFileSync(path.join(ROOT, FILE)));
  assert.equal(harnessSha256, sha256(gitBytes(['show', source + ':' + FILE])),
    'Run the committed harness without local modifications.');
  assert.equal(git(['merge-base', BASE, source]), BASE, 'Harness must descend from the authorized base.');
  assert.equal(git(['merge-base', PRODUCT.source, source]), PRODUCT.source, 'Build must be a source ancestor.');
  const changes = git(['diff', '--name-only', PRODUCT.source, source]).split('\n').filter(Boolean);
  assert.ok(changes.every(file => [FILE,'.github/workflows/v4-c010-t03-n03-half-life.yml'].includes(file)),
    'Runtime paths changed after the archived build; do not reuse it for this source.');

  const manifest = JSON.parse(fs.readFileSync(path.join(DIST, 't02-build-provenance.json'), 'utf8'));
  assert.deepEqual(manifest, PRODUCT, 'Unexpected build manifest: use the exact pinned archive.');
  const expectedOverride = process.env.PHYSFORGE_PRODUCT_SHA;
  if (expectedOverride !== undefined) assert.equal(expectedOverride, PRODUCT.source);
  const walk = dir => fs.readdirSync(dir, { withFileTypes: true })
    .sort((a, b) => a.name < b.name ? -1 : a.name > b.name ? 1 : 0)
    .flatMap(entry => {
      const file = path.join(dir, entry.name);
      if (file === path.join(DIST, 't02-build-provenance.json')) return [];
      if (entry.isDirectory()) return walk(file);
      assert.ok(entry.isFile(), 'Unexpected non-file in archived dist: ' + file);
      return [[path.relative(DIST, file), sha256(fs.readFileSync(file))]];
    });
  const distFiles = walk(DIST);
  assert.equal(sha256(JSON.stringify(distFiles)), PRODUCT.distSha256, 'Dist byte tree does not match the build log.');
  assert.equal(sha256(fs.readFileSync(path.join(DIST, 'index.html'))), PRODUCT.indexSha256);
  return { source, harnessSha256, verifiedExtractedDistFiles: distFiles.length, pathsSinceBuild: changes,
    checks: ['exact build manifest', 'complete extracted dist tree SHA-256', 'index SHA-256', 'source ancestry/no runtime changes'] };
}

function assertCountState(state, previous) {
  assert.ok(state, 'The real canvas has not emitted a state.');
  assert.deepEqual([state.mode, state.nucleiCountN0, state.halfLifeS, state.seed],
    [CASE.mode, CASE.n0, CASE.halfLifeS, CASE.seed], 'Unexpected mode or parameters: only the named preset is allowed.');
  assert.ok(Number.isFinite(state.t) && state.t >= 0, 'Elapsed simulation time must be finite and in seconds.');
  close(state.outerTime, state.t, TOL.timeS, 'Canvas frame and simulation time agree (s)');
  const count = state.remainingCount;
  assert.equal(count,independentCount(state),'Actual painted count disagrees with independent survival threshold');
  assert.ok(Number.isInteger(count) && count >= 0 && count <= CASE.n0, 'Remaining sample is a bounded integer count.');
  assert.ok(state.remainingFraction >= 0 && state.remainingFraction <= 1, 'Remaining fraction is dimensionless and bounded.');
  close(state.remainingFraction, count / CASE.n0, TOL.fraction, 'Dimensionless remaining fraction');
  const survival = Math.exp(-Math.LN2 * state.t / CASE.halfLifeS);
  close(state.expectedRemainingCount, CASE.n0 * survival, TOL.expectationCounts, 'Independent mean in counts at the actual painted time');
  if (previous) {
    assert.ok(state.t > previous.t, 'Distinct observed time samples must advance.');
    assert.ok(count <= previous.remainingCount, 'An observed sample cannot resurrect.');
    assert.ok(state.expectedRemainingCount <= previous.expectedRemainingCount, 'The theoretical count cannot increase.');
  }
}

function anchorOracle(k, state) {
  assertCountState(state);
  close(state.t, k * CASE.halfLifeS, TOL.timeS, 'Actual half-life checkpoint time in seconds');
  const p = 2 ** -k;
  const mean = CASE.n0 * p;
  const sigma = Math.sqrt(CASE.n0 * p * (1 - p));
  const observed = state.remainingCount;
  // A broad descriptive binomial sanity band, not a distribution test of correlated frames.
  const bandCounts = Math.ceil(TOL.sigma * sigma);
  assert.ok(Math.abs(observed - mean) <= bandCounts, 'Sample outside the predeclared four-sigma count sanity band.');
  assert.equal(observed, EXPECTED_SEEDED_COUNTS[k], 'Does not match the independent fixed-seed reference.');
  return { k, seconds: k * CASE.halfLifeS, survivalProbability: p, meanCounts: mean,
    binomialSigmaCounts: sigma, sanityBandCounts: bandCounts, referenceSeededCount: EXPECTED_SEEDED_COUNTS[k] };
}

assert.equal(STEPS_PER_HALF_LIFE, 120);
fs.mkdirSync(OUT, { recursive: true });
assert.deepEqual(fs.readdirSync(OUT), [], 'Use a fresh evidence directory; existing evidence is not overwritten.');

const report = {
  status: 'FAIL_NO_SIGNOFF',
  scope: { ...CASE, claim: 'One software-browser educational count preset, directed evidence only; not strict visual/model/release acceptance.' },
  product: PRODUCT,
  inputArchive: INPUT_ARCHIVE,
  provenance: null,
  runningGitHubJob: process.env.GITHUB_RUN_ID || null,
  browser: null,
  transport: { uiStepS: UI_STEP_S, speed: 1, exactAnchorPath: 'real 前移 control from t=0, 120 clicks per half-life',
    livePath: 'real 1× fullscreen play and pause after the fourth checkpoint; never a mocked browser clock' },
  tolerances: { ...TOL, statistics: 'ceil(4×binomial sigma) count sanity band, not simultaneous inference; exact seeded counts tested independently' },
  checkpoints: [],
  trace: { step: [], live: [], resetReplay: [] },
  continuity: {},
  images: [],
  errors: [],
  externalRequestsBlocked: []
};
let browser, server;

try {
  report.provenance = verifyProduct();
  const served = await startDistServer();
  server = served.server;
  const { origin } = served;
  browser = await launchBrowser();
  report.browser = browser.version();
  const ctx = await browser.newContext({ viewport: VIEW, deviceScaleFactor: 1, locale: 'zh-CN', serviceWorkers: 'block' });
  const page = await ctx.newPage();
  page.setDefaultTimeout(12000);
  page.on('pageerror', e => report.errors.push(e.message));
  await ctx.route('**/*', route => {
    const url = new URL(route.request().url());
    if (!/^https?:$/.test(url.protocol) || url.origin === origin) return route.continue();
    report.externalRequestsBlocked.push(url.origin + url.pathname);
    return route.abort();
  });

  // Use the allowlisted preset deep link, never browse or enumerate other presets.
  const target = new URL('/PhysForge/', origin);
  target.searchParams.set('model', CASE.model);
  target.searchParams.set('preset', CASE.preset);
  await page.goto(target.href, { waitUntil: 'domcontentloaded' });
  const test = id => page.getByTestId(id);
  const top = test('topbar');
  const studioPlay = top.getByTestId('btn-play-pause');
  const fullscreenPlay = test('fullscreen-controls').getByTestId('btn-play-pause');
  const canvas = test('simulation-canvas');
  const settle = () => page.evaluate(async () => {
    await document.fonts.ready;
    await new Promise(requestAnimationFrame);
    await new Promise(requestAnimationFrame);
  });

  // Read only the allowlisted count fields from the real post-paint canvas marker.
  // This is read-only and intentionally does not touch the store or the engine.
  await page.evaluate(scope => {
    window.__pfHalfLifeRead = function () {
      if (document.querySelector('[data-testid=app-shell]')?.dataset.modelId !== scope.model) return null;
      const raw = document.querySelector('[data-testid=simulation-canvas]')?.getAttribute(scope.marker);
      const r = raw && JSON.parse(raw);
      if (!r || r.mode !== scope.mode) return null;
      const { mode, t, outerTime, nucleiCountN0, halfLifeS, seed,
        remainingCount, remainingFraction, expectedRemainingCount } = r;
      return { mode, t, outerTime, nucleiCountN0, halfLifeS, seed, remainingCount, remainingFraction, expectedRemainingCount };
    };
  }, CASE);
  const read = () => page.evaluate(() => window.__pfHalfLifeRead());
  const waitZero = () => page.waitForFunction(scope => {
    const s = window.__pfHalfLifeRead();
    return document.querySelector('[data-testid=preset-select]')?.value === scope.preset &&
      s?.nucleiCountN0 === scope.n0 && s?.halfLifeS === scope.halfLifeS && s?.seed === scope.seed && s?.t === 0;
  }, CASE);
  const waitPaused = async button => {
    await button.waitFor({ state: 'visible' });
    await page.waitForFunction(
      selector => document.querySelector(selector)?.getAttribute('aria-label') === '运行',
      (button === fullscreenPlay ? '[data-testid=fullscreen-controls]' : '[data-testid=topbar]') + ' [data-testid=btn-play-pause]'
    );
    await settle();
  };
  await waitZero();
  await waitPaused(studioPlay);
  assert.equal(await test('preset-select').inputValue(), CASE.preset);
  assert.ok(await studioPlay.isEnabled(), 'Count evolution must expose a real enabled play control.');
  const speed = top.getByLabel('播放倍速', { exact: true });
  await speed.selectOption('1');
  assert.equal(await speed.inputValue(), '1');
  assert.ok(await top.getByTestId('btn-step').isEnabled());
  const halfLifeValue = (await test('param-value-halfLifeS').innerText()).trim();
  assert.match(halfLifeValue, /^2(?:\.0+)?\s+s$/u, 'Parameter readout must have seconds units.');
  assert.equal(Number(await test('param-slider-seed').inputValue()), CASE.seed);
  report.visibleHalfLifeParameter = halfLifeValue;

  async function studioReadouts(state) {
    await page.waitForFunction(({ t, tolerance }) => {
      const v = document.querySelector('[data-testid=f05-readouts]')?.getAttribute('data-sample-time');
      return v != null && Math.abs(Number(v) - t) <= tolerance;
    }, { t: state.t, tolerance: TOL.timeS });
    const inspector = test('f05-readouts');
    assert.ok(await inspector.isVisible(), 'Count readouts must be visible.');
    const sample = (await inspector.getByTestId('f05-remainingCount').innerText()).trim();
    const expected = (await inspector.getByTestId('f05-expectedRemainingCount').innerText()).trim();
    const displayed = /^(\d+(?:\.\d+)?)\s+个$/u;
    const sampleMatch = displayed.exec(sample), expectedMatch = displayed.exec(expected);
    assert.ok(sampleMatch && expectedMatch, 'Sample and mean must both be counts in 个.');
    assert.equal(Number(sampleMatch[1]), state.remainingCount);
    close(Number(expectedMatch[1]), state.expectedRemainingCount, 0.0005 + 1e-9, 'Mean displayed to three decimals');
    const panelText = await inspector.innerText();
    assert.match(panelText, /样本未衰变核数/u);
    assert.match(panelText, /理论期望核数/u);
    const clock = /t\s*=\s*(\d+(?:\.\d+)?)\s+s/u.exec(await top.innerText());
    assert.ok(clock, 'Workbench clock must report elapsed seconds.');
    close(Number(clock[1]), state.t, 0.005 + 1e-9, 'Workbench clock rounded to 0.01 s');
    return { sample, expected, sampleTimeS: Number(await inspector.getAttribute('data-sample-time')), displayedClockS: Number(clock[1]) };
  }

  async function capture(name, state, view) {
    await settle();
    assert.deepEqual(await read(), state, 'A named screenshot must correspond to its measured canvas state.');
    assert.ok(await canvas.isVisible(), 'The original screenshot must contain the simulation canvas.');
    const file = name + '.png';
    const bytes = await page.screenshot({ path: path.join(OUT, file), type: 'png' });
    assert.deepEqual(await read(), state, 'The simulation changed during a paused screenshot.');
    report.images.push({ file, bytes: bytes.length, sha256: sha256(bytes), view, viewport: VIEW, state });
  }

  async function takeSteps(steps, variantHalfLife = null) {
    // Await each canvas paint from a real enabled 前移 button click. A fixed
    // simulated time is asserted outside this context, never assigned here.
    return page.evaluate(async ({ steps, preset, marker, variantHalfLife }) => {
      const element = document.querySelector('[data-testid=simulation-canvas]');
      const advance = document.querySelector('[data-testid=topbar] [data-testid=btn-step]');
      const playback = document.querySelector('[data-testid=topbar] [data-testid=btn-play-pause]');
      const selector = document.querySelector('[data-testid=preset-select]');
      const start=window.__pfHalfLifeRead();
      const validPreset=variantHalfLife===null?selector?.value===preset:start?.halfLifeS===variantHalfLife&&start?.seed===20261122&&start?.nucleiCountN0===1600;
      if (!element || !advance || advance.disabled || !validPreset ||
          playback?.getAttribute('aria-label') !== '运行') throw Error('The approved paused preset/step control is not available.');
      const frames = [];
      for (let i = 0; i < steps; i++) {
        const before = window.__pfHalfLifeRead();
        if (!before) throw Error('Allowed painted state missing before UI step.');
        const after = await new Promise((resolve, reject) => {
          let timeout;
          const finish = (error, result) => {
            clearTimeout(timeout);
            observer.disconnect();
            if (error) reject(error);
            else resolve(result);
          };
          const observer = new MutationObserver(() => {
            try {
              const next = window.__pfHalfLifeRead();
              if (!next) return finish(Error('Allowed painted state disappeared during UI step.'));
              if (next.t !== before.t) finish(null, next);
            } catch (error) { finish(error); }
          });
          observer.observe(element, { attributes: true, attributeFilter: [marker] });
          timeout = setTimeout(() => finish(Error('No painted time advancement after step ' + (i + 1))), 5000);
          advance.click();
        });
        frames.push(after);
      }
      return frames;
    }, { steps, preset: CASE.preset, marker: CASE.marker, variantHalfLife });
  }

  async function recordSteps(trace, steps) {
    for (const state of await takeSteps(steps)) {
      const previous = trace.at(-1);
      assertCountState(state, previous);
      close(state.t - previous.t, UI_STEP_S, TOL.timeS, 'Each real forward click advances exactly four solver ticks');
      trace.push(state);
    }
    assert.deepEqual(await read(), trace.at(-1), 'No untracked physical step is permitted.');
    return trace.at(-1);
  }

  const initial = await read();
  const initialOracle = anchorOracle(0, initial);
  report.trace.step.push(initial);
  report.checkpoints.push({ ...initialOracle, state: initial, readouts: await studioReadouts(initial) });
  for (let k = 1; k <= 4; k++) {
    const state = await recordSteps(report.trace.step, STEPS_PER_HALF_LIFE);
    const oracle = anchorOracle(k, state);
    report.checkpoints.push({ ...oracle, state, readouts: await studioReadouts(state) });
    await capture('half-life-'+k+'-studio', state, 'studio');
  }
  assert.ok(report.checkpoints.some(entry => entry.state.remainingCount !== entry.meanCounts),
    'A sampled staircase must not be substituted with the theoretical mean.');
  const four = report.trace.step.at(-1);
  await page.waitForTimeout(200);
  assert.deepEqual(await read(), four, 'Workbench is paused at the fourth checkpoint.');

  // The native fullscreen control must not advance, resample or reset the paused ensemble.
  await top.getByTestId('btn-fullscreen-speech').click();
  await waitPaused(fullscreenPlay);
  await test('fullscreen-title').waitFor({ state: 'visible' });
  await test('fullscreen-formula').waitFor({ state: 'visible' });
  assert.deepEqual(await read(), four, 'Entering fullscreen changed the paused count state.');
  report.continuity.enteredFullscreen = await read();
  await capture('four-half-lives-fullscreen', four, 'fullscreen');

  // Trace genuine continuous animation in the LIVE application after the exact
  // checkpoints. This is a second transport path, not fabricated samples or a clock stub.
  await page.evaluate(({ marker }) => {
    const el = document.querySelector('[data-testid=simulation-canvas]');
    const trace = { states: [], error: null };
    const save = () => {
      try {
        const s = window.__pfHalfLifeRead();
        if (!s) throw Error('The allowed canvas state disappeared during live playback.');
        const prev = trace.states.at(-1);
        if (prev && prev.t === s.t) return;
        if (trace.states.length >= 2000) throw Error('Live trace unexpectedly exceeded its cap.');
        trace.states.push(s);
      } catch (error) { trace.error ??= String(error); }
    };
    save();
    trace.observer = new MutationObserver(save);
    trace.observer.observe(el, { attributes: true, attributeFilter: [marker] });
    window.__pfHalfLifeTrace = trace;
  }, CASE);
  await fullscreenPlay.click();
  const liveTargetS = 4 * CASE.halfLifeS + 0.50;
  await page.waitForFunction(goal => {
    const state = window.__pfHalfLifeRead();
    const button = document.querySelector('[data-testid=fullscreen-controls] [data-testid=btn-play-pause]');
    if (state?.t < goal || !state || button?.getAttribute('aria-label') !== '暂停') return false;
    button.click();
    return true;
  }, liveTargetS, { timeout: 14000 });
  await waitPaused(fullscreenPlay);
  const live = await page.evaluate(() => {
    const { states, error, observer } = window.__pfHalfLifeTrace;
    observer.disconnect();
    delete window.__pfHalfLifeTrace;
    return { states, error };
  });
  report.trace.live = live.states;
  assert.equal(live.error, null);
  assert.ok(live.states.length >= 6, 'Continuous play must provide distinct actual painted states.');
  assert.deepEqual(live.states[0], four);
  live.states.forEach((s, i) => assertCountState(s, live.states[i - 1]));
  const stopped = await read();
  assert.deepEqual(live.states.at(-1), stopped);
  assert.ok(stopped.t >= liveTargetS && stopped.remainingCount < four.remainingCount, 'The actual resumed ensemble must evolve.');
  await page.waitForTimeout(220);
  assert.deepEqual(await read(), stopped, 'Fullscreen pause did not hold simulation time and both count channels.');
  report.continuity.pausedInFullscreen = stopped;
  await capture('fullscreen-after-real-play-and-pause', stopped, 'fullscreen');

  await test('btn-exit-fullscreen-speech').click();
  await waitPaused(studioPlay);
  assert.equal(await test('preset-select').inputValue(), CASE.preset);
  assert.deepEqual(await read(), stopped, 'Returning from fullscreen changed paused physics.');
  report.continuity.exitedFullscreen = { state: stopped, readouts: await studioReadouts(stopped) };

  // Use the real reset action, keep the original preset/seed and replay one half-life
  // as a regression for unintended re-sampling. Numeric evidence only.
  await top.getByTestId('btn-reset').click();
  await waitZero();
  await waitPaused(studioPlay);
  const reset = await read();
  assert.deepEqual(reset, initial);
  report.trace.resetReplay.push(reset);
  const replay = await recordSteps(report.trace.resetReplay, STEPS_PER_HALF_LIFE);
  const replayOracle = anchorOracle(1, replay);
  assert.deepEqual(report.trace.resetReplay, report.trace.step.slice(0, STEPS_PER_HALF_LIFE + 1),
    'Same-seed reset must reproduce the entire first half-life from the same elapsed steps.');
  report.continuity.sameSeedReplay = { ...replayOracle, state: replay, readouts: await studioReadouts(replay) };

  // Actual user keyboard input changes the lifetime scale. Keep the seed and
  // initial count, verify the new ensemble rather than comparing to old time.
  await top.getByTestId('btn-reset').click();await waitZero();
  const half=test('param-slider-halfLifeS');await half.focus();await half.press('ArrowRight');
  await page.waitForFunction(()=>window.__pfHalfLifeRead()?.halfLifeS===2.5&&window.__pfHalfLifeRead()?.t===0);
  const changed=await read();assert.equal(changed.remainingCount,1600);
  assert.equal(changed.seed,CASE.seed);
  const changedFrames=await takeSteps(150,2.5);
  for(const state of changedFrames){
    assert.equal(state.halfLifeS,2.5);assert.equal(state.remainingCount,independentCount(state));
    close(state.expectedRemainingCount,state.nucleiCountN0*2**(-state.t/state.halfLifeS),TOL.expectationCounts,'changed lifetime independent mean');
    close(state.t,state.outerTime,TOL.timeS,'changed lifetime clock');
  }
  const changedEnd=await read();close(changedEnd.t,2.5,TOL.timeS,'changed lifetime checkpoint');
  assert.equal(changedEnd.remainingCount,786);
  report.changedHalfLife={initial:changed,frames:changedFrames,end:changedEnd,readouts:await studioReadouts(changedEnd)};
  await capture('changed-half-life-studio',changedEnd,'studio');
  await test('preset-select').selectOption(CASE.preset);await waitZero();
  assert.deepEqual(await read(),initial);
  // Continuous playback from reset; read all distinct painted frames, and
  // check both count channels against the independent threshold at every frame.
  await page.evaluate(()=>{
    const canvas=document.querySelector('[data-testid=simulation-canvas]');
    const trace={states:[window.__pfHalfLifeRead()],observer:null};
    trace.observer=new MutationObserver(()=>{const state=window.__pfHalfLifeRead();if(state&&state.t!==trace.states.at(-1).t)trace.states.push(state)});
    trace.observer.observe(canvas,{attributes:true,attributeFilter:['data-nuclear-rendered']});window.__pfCountLive=trace;
  });
  await studioPlay.click();await page.waitForFunction(()=>window.__pfHalfLifeRead()?.t>=4,null,{timeout:30000});await studioPlay.click();
  await waitPaused(studioPlay);
  const continuous=await page.evaluate(()=>{const trace=window.__pfCountLive;trace.observer.disconnect();delete window.__pfCountLive;return trace.states;});
  assert.ok(continuous.length>=30);continuous.forEach((state,i)=>assertCountState(state,continuous[i-1]));
  const end=await read();assert.deepEqual(end,continuous.at(-1));assert.ok(end.t>=4);
  report.trace.continuousFromReset=continuous;report.continuity.continuousReadouts=await studioReadouts(end);
  await capture('continuous-two-half-lives',end,'studio');
  assert.deepEqual(report.errors, [], 'Uncaught application errors.');
  assert.deepEqual(report.externalRequestsBlocked, [], 'Unplanned external requests; evidence must use the pinned offline dist.');
  report.status = 'DIRECTED_HALF_LIFE_COUNTS_PASS';
} catch (error) {
  report.errors.push(String(error?.stack ?? error));
  console.error(error);
  process.exitCode = 1;
} finally {
  try {
    if (browser) await browser.close();
    if (server) await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
  } catch (error) {
    report.errors.push(String(error?.stack ?? error));
    report.status = 'FAIL_NO_SIGNOFF';
    process.exitCode = 1;
  }
  const json = JSON.stringify(report, null, 2) + '\n';
  fs.writeFileSync(path.join(OUT, 'report.json'), json);
  const sums = [[sha256(json), 'report.json'], ...report.images.map(i => [i.sha256, i.file])];
  fs.writeFileSync(path.join(OUT, 'SHA256SUMS'), sums.map(([hash, file]) => hash + '  ' + file).join('\n') + '\n');
  console.log(JSON.stringify({ status: report.status, checkpoints: report.checkpoints.length,
    seededStepSamples: report.trace.step.length, liveSamples: report.trace.live.length,
    replaySamples: report.trace.resetReplay.length, originalPngs: report.images.length, evidence: path.relative(ROOT, OUT) }));
}
