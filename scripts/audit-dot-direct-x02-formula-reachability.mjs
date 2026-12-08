#!/usr/bin/env node
/**
 * X02-only actual nested formula/readout reachability gate, adapted from the
 * R285 W02 nested-scroll runtime protocol. It measures the real 1920×1080
 * in-app presentation, and proves the last visible KaTeX readout row can be
 * reached with an ordinary trusted wheel through its true nested scroller.
 * No product/UI code, camera/gesture path, physics solver step, parameter edit,
 * model-local direct handle, Actions or hardware test is performed here.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { launchBrowser, startDistServer } from './visual-audit.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIST = path.join(ROOT, 'apps/web/dist');
const MODEL = 'exp-electrical-error-lab';
const PRESET = 'caliper-micrometer-drill';
const viewportFlag = process.argv.find(arg=>arg.startsWith('--viewport='))?.slice(11) || '1920x1080';
const allowedViewports={'1920x1080':[1920,1080],'1024x768':[1024,768],'1280x720':[1280,720]};
if(!Object.hasOwn(allowedViewports,viewportFlag))throw new Error('Not an approved X02 presentation size: '+viewportFlag);
const [viewportWidth,viewportHeight]=allowedViewports[viewportFlag];
const VIEWPORT = { width: viewportWidth, height: viewportHeight };
const OUT = path.resolve(ROOT, 'artifacts/direct-x02-formula-reachability', ...(viewportFlag==='1920x1080'?[]:[viewportFlag]));
const SOURCE = (process.env.GITHUB_SHA || execFileSync('git', ['rev-parse', 'HEAD'], { cwd: ROOT, encoding: 'utf8' }).trim()).trim();
const PRODUCT = (process.env.PHYSFORGE_PRODUCT_SHA || SOURCE).trim();
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const report = {
  schema: 'physforge.dot-direct.x02-formula-reachability.v1',
  scope: `Single Web X02 caliper-micrometer-drill preset at ${viewportFlag} product presentation. Measure actual visible KaTeX HTML only; use trusted wheel first on outer formula panel, then hit-tested visible .katex-html inside nested dynamic readout, until the final dynamic row fits every clipping scrollport and viewport. No camera work, instrument gesture, physics step, or parameter edit.`,
  sourceCommit: SOURCE,
  productSource: PRODUCT,
  pinnedBase: 'R288 3c17688ea7352df94124a7cf118d3093d5de40b0',
  build: null,
  sourceContract: null,
  browser: null,
  stock: null,
  presentation: null,
  before: null,
  outerSetup: [],
  afterOuter: null,
  nestedHitTests: [],
  nestedWheels: [],
  afterNested: null,
  screenshots: [],
  errors: [],
  status: 'HOLD',
  completedAt: null
};
fs.mkdirSync(OUT, { recursive: true });
const by = (page, id) => page.getByTestId(id);
const fileSha = rel => {
  const bytes = fs.readFileSync(path.join(ROOT, rel));
  return { path: rel, bytes: bytes.length, sha256: sha(bytes) };
};
function verifyBuild() {
  const provPath = path.join(DIST, 't02-build-provenance.json');
  const indexPath = path.join(DIST, 'index.html');
  if (!fs.existsSync(provPath) || !fs.existsSync(indexPath))
    return { status: 'HOLD', reason: 'missing exact Web build provenance' };
  const prov = JSON.parse(fs.readFileSync(provPath, 'utf8'));
  const indexSha = sha(fs.readFileSync(indexPath));
  const walk = dir => fs.readdirSync(dir, { withFileTypes: true })
    .sort((a, b) => a.name < b.name ? -1 : a.name > b.name ? 1 : 0)
    .flatMap(entry => {
      const full = path.join(dir, entry.name), relative = path.relative(DIST, full);
      return entry.isDirectory()
        ? walk(full)
        : relative === 't02-build-provenance.json' ? [] : [[relative, sha(fs.readFileSync(full))]];
    });
  const distSha = sha(Buffer.from(JSON.stringify(walk(DIST))));
  return {
    status: prov.source === PRODUCT && prov.indexSha256 === indexSha && prov.distSha256 === distSha ? 'VERIFIED' : 'MISMATCH',
    provenance: prov, actualIndexSha256: indexSha, actualDistSha256: distSha
  };
}
function must(ok, label, details) {
  assert.ok(ok, label + (details === undefined ? '' : ': ' + JSON.stringify(details)));
}
function readoutState(d) {
  return {
    mode: d.mode,
    t: Number(d.t),
    E: d.E, r: d.r, rA: d.rA, rV: d.rV,
    emf: d.emf, half: d.half, halfSupply: d.halfSupply,
    bulbWiring: d.bulbWiring, R: d.R, bulb: d.bulb,
    instrument: d.instrument,
    N: Number(d.N), targetV: Number(d.targetV), targetM: Number(d.targetM)
  };
}
async function sync(page) {
  await page.evaluate(async () => {
    await document.fonts.ready;
    await new Promise(requestAnimationFrame);
    await new Promise(requestAnimationFrame);
  });
}
async function capture(page, label) {
  const bytes = await page.screenshot({ animations: 'disabled' });
  const file = label + '.png';
  fs.writeFileSync(path.join(OUT, file), bytes);
  const row = { file, bytes: bytes.length, sha256: sha(bytes), viewport: page.viewportSize() };
  report.screenshots.push(row);
  return row;
}
async function formulaState(page) {
  return page.evaluate(() => {
    const card = document.querySelector('[data-testid="fullscreen-formula"]');
    const values = document.querySelector('[data-testid="stage-formula-values"]');
    const canvas = document.querySelector('[data-testid="simulation-canvas"]');
    const data = JSON.parse(canvas?.dataset.electricalErrorRendered || 'null');
    const rect = element => element?.getBoundingClientRect().toJSON() ?? null;
    const metrics = element => {
      if (!element) return null;
      const r = element.getBoundingClientRect(), style = getComputedStyle(element);
      return {
        rect: r.toJSON(), overflowY: style.overflowY,
        clientTop: element.clientTop, clientHeight: element.clientHeight,
        scrollHeight: element.scrollHeight, scrollTop: element.scrollTop,
        maxScrollTop: Math.max(0, element.scrollHeight - element.clientHeight)
      };
    };
    const dynamicRows = values ? [...values.querySelectorAll('[data-readout-id].pf-katex-row')] : [];
    const rows = dynamicRows.map((row, index) => {
      const html = [...row.querySelectorAll('.katex-html')].filter(element => {
        const style = getComputedStyle(element), r = element.getBoundingClientRect();
        return style.display !== 'none' && style.visibility !== 'hidden'
          && Number(style.opacity) !== 0 && r.width > 0 && r.height > 0;
      });
      return {
        index,
        readoutId: row.getAttribute('data-readout-id'),
        visualHtml: html.map(element => {
          const r = element.getBoundingClientRect(), range = document.createRange();
          range.selectNodeContents(element);
          return {
            text: (element.innerText || element.textContent || '').trim(),
            rect: r.toJSON(),
            fragments: [...range.getClientRects()].filter(fragment => fragment.width > 0 && fragment.height > 0)
              .map(fragment => ({ left: fragment.left, top: fragment.top, right: fragment.right, bottom: fragment.bottom,
                width: fragment.width, height: fragment.height }))
          };
        }),
        hiddenMathmlCount: row.querySelectorAll('.katex-mathml').length
      };
    });
    const last = rows.filter(row => row.visualHtml.length).at(-1) || null;
    const lastElement = last ? dynamicRows[last.index] : null;
    const fragments = last?.visualHtml.flatMap(item => item.fragments) || [];
    const clips = [];
    for (let node = lastElement; node && card?.contains(node); node = node.parentElement) {
      const style = getComputedStyle(node), r = node.getBoundingClientRect();
      if (['auto', 'scroll', 'hidden', 'clip'].includes(style.overflowY)) {
        const top = r.top + node.clientTop;
        clips.push({
          testId: node.getAttribute('data-testid'),
          readoutId: node.getAttribute('data-readout-id'),
          className: String(node.className || '').slice(0, 100),
          overflowY: style.overflowY, top, bottom: top + node.clientHeight,
          scrollTop: node.scrollTop, scrollHeight: node.scrollHeight, clientHeight: node.clientHeight,
          maxScrollTop: Math.max(0, node.scrollHeight - node.clientHeight)
        });
      }
      if (node === card) break;
    }
    clips.push({ testId: '__viewport__', overflowY: 'viewport', top: 0, bottom: innerHeight });
    const fullyVisible = fragments.length > 0
      && fragments.every(fragment => clips.every(clip =>
        fragment.top >= clip.top - .5 && fragment.bottom <= clip.bottom + .5));
    const getRendered = () => data ? {
      mode: data.mode, t: Number(data.t), E: data.E, r: data.r, rA: data.rA, rV: data.rV,
      emf: data.emf, half: data.half, halfSupply: data.halfSupply,
      bulbWiring: data.bulbWiring, R: data.R, bulb: data.bulb,
      instrument: data.instrument, N: Number(data.N), targetV: Number(data.targetV), targetM: Number(data.targetM)
    } : null;
    return {
      viewport: { width: innerWidth, height: innerHeight, dpr: devicePixelRatio },
      stock: getRendered(),
      canvas: rect(canvas),
      card: metrics(card),
      nested: metrics(values),
      dynamicReadoutCount: dynamicRows.length,
      dynamicRows: rows,
      finalDynamicReadout: last ? {
        readoutId: last.readoutId,
        textFromVisibleKatexHtml: last.visualHtml.map(item => item.text).join(' '),
        visualHtml: last.visualHtml,
        hiddenMathmlExcluded: last.hiddenMathmlCount,
        fragments,
        clippingAncestors: clips.filter(clip => clip.testId !== '__viewport__'),
        fullyVisibleInsideAllClipsAndViewport: fullyVisible
      } : null,
      scrollportClips: clips
    };
  });
}
async function hitActualPoint(page, selector, forbidSelector, visibleKatexOnly) {
  return page.evaluate(({ selector, forbidSelector, visibleKatexOnly }) => {
    const target = document.querySelector(selector);
    const forbidden = forbidSelector ? document.querySelector(forbidSelector) : null;
    if (!target) return { found: false, selector };
    const rect = target.getBoundingClientRect(), candidates = [];
    if (visibleKatexOnly) {
      for (const html of target.querySelectorAll('.katex-html')) {
        const style = getComputedStyle(html), box = html.getBoundingClientRect();
        if (style.display === 'none' || style.visibility === 'hidden' || Number(style.opacity) === 0
          || box.width <= 0 || box.height <= 0) continue;
        const range = document.createRange();
        range.selectNodeContents(html);
        for (const fragment of range.getClientRects()) {
          if (fragment.width <= 0 || fragment.height <= 0) continue;
          const x = Math.round(fragment.left + fragment.width / 2), y = Math.round(fragment.top + fragment.height / 2);
          if (x < rect.left || x > rect.right || y < rect.top || y > rect.bottom
            || x < 0 || y < 0 || x >= innerWidth || y >= innerHeight) continue;
          candidates.push({ x, y, fragmentRect: { left: fragment.left, top: fragment.top, right: fragment.right, bottom: fragment.bottom } });
        }
      }
    } else {
      const xs = [.02,.04,.08,.18,.35,.5,.65,.82,.92,.96,.98];
      const ys = [.04,.12,.25,.4,.5,.6,.75,.88,.96];
      for (const fx of xs) for (const fy of ys) {
        const x = rect.left + rect.width * fx, y = rect.top + rect.height * fy;
        if (x >= 0 && y >= 0 && x < innerWidth && y < innerHeight) candidates.push({ x, y, fragmentRect: null });
      }
    }
    const attempts = [];
    for (const point of candidates) {
      const hit = document.elementFromPoint(point.x, point.y);
      const closest = hit?.closest?.(selector);
      const bannedHit = forbidden && hit?.closest?.(forbidSelector);
      const mathmlHit = hit?.closest?.('.katex-mathml');
      const visibleHtml = hit?.closest?.('.katex-html');
      const result = {
        ...point, hitTag: hit?.tagName || null, hitClass: String(hit?.className || '').slice(0, 90),
        closestTestId: closest?.getAttribute('data-testid') || null,
        insideTarget: closest === target, isDescendant: hit !== target && target.contains(hit),
        visibleKatexHtml: Boolean(visibleHtml), mathmlHit: Boolean(mathmlHit), forbiddenHit: Boolean(bannedHit),
        targetRect: rect.toJSON()
      };
      attempts.push(result);
      if (closest === target && !bannedHit && !mathmlHit
        && (!visibleKatexOnly || result.isDescendant && result.visibleKatexHtml))
        return { found: true, point: { x: point.x, y: point.y }, hit: result,
          method: visibleKatexOnly ? 'visible .katex-html text fragment + elementFromPoint' : 'measured elementFromPoint grid' };
    }
    return { found: false, selector, targetRect: rect.toJSON(), attempts };
  }, { selector, forbidSelector, visibleKatexOnly });
}
async function trustedWheel(page, point, deltaY, label) {
  await page.mouse.move(point.x, point.y);
  // Let actual pointer/raster hit routing settle before sending the scroll.
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  const before = await formulaState(page);
  await page.mouse.wheel(0, deltaY);
  await page.waitForTimeout(140);
  const after = await formulaState(page);
  const events = await page.evaluate(() => window.__x02FormulaScrollEvents || []);
  const event = events.filter(item => item.kind === 'wheel' && item.isTrusted).at(-1) || null;
  return {
    label, point, deltaY,
    before: { outer: before.card?.scrollTop, nested: before.nested?.scrollTop },
    after: { outer: after.card?.scrollTop, nested: after.nested?.scrollTop },
    event, afterState: after
  };
}
async function main() {
  for (const relative of ['apps/web/src/App.tsx','apps/web/src/components/KatexFormulaCard.tsx']) {
    const entry = fileSha(relative), source = fs.readFileSync(path.join(ROOT, relative), 'utf8');
    (report.sourceContract ??= { files: [] }).files.push(entry);
    if (relative.endsWith('App.tsx'))
      assert.ok(source.includes('data-testid="fullscreen-formula"') && source.includes('overflow-auto')
        && source.includes('max-h-[65vh]'), 'X02 formula card retains actual outer scrollport source');
    else
      assert.ok(source.includes('data-testid="stage-formula-values"') && source.includes('overflow-y-auto')
        && source.includes('katex.renderToString') && source.includes('className="pf-katex-row overflow-x-auto'),
        'Actual nested readout uses the authored vertical scrollport and KaTeX rows');
  }
  report.sourceContract.result = 'R288 product source: actual outer presentation formula card and nested live-value scrollport; visual reachability is measured from visible .katex-html and excludes hidden MathML.';
  report.build = verifyBuild();
  assert.equal(report.build.status, 'VERIFIED', 'exact Web build provenance must match product source');

  const appSource = fs.readFileSync(path.join(ROOT, 'apps/web/src/App.tsx'), 'utf8');
  assert.ok(appSource.includes('data-testid="btn-fullscreen-speech"'), 'actual in-app presentation control must exist');
  const started = await startDistServer();
  const server = started.server, origin = started.origin;
  let browser = null, context = null;
  try {
    browser = await launchBrowser();
    report.browser = browser.version();
    context = await browser.newContext({ viewport: VIEWPORT, deviceScaleFactor: 1, locale: 'zh-CN', serviceWorkers: 'block' });
    const page = await context.newPage();
    page.setDefaultTimeout(18000);
    page.on('pageerror', error => report.errors.push('pageerror: ' + error.message));
    page.on('console', message => { if (message.type() === 'error') report.errors.push('console: ' + message.text()); });
    page.on('request', request => {
      if (/^https?:\/\//.test(request.url()) && new URL(request.url()).origin !== origin)
        report.errors.push('external request: ' + request.url());
    });
    page.on('response', response => {
      if (response.status() >= 400) report.errors.push('HTTP ' + response.status() + ' ' + response.url());
    });

    await page.goto(origin + '/PhysForge/?model=' + encodeURIComponent(MODEL), { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(id => document.querySelector('[data-testid="app-shell"]')?.dataset.modelId === id, MODEL, { timeout: 20000 });
    await by(page, 'preset-select').selectOption(PRESET);
    await page.waitForFunction(() => {
      const canvas = document.querySelector('[data-testid="simulation-canvas"]');
      let data = null;
      try { data = JSON.parse(canvas?.dataset.electricalErrorRendered || 'null'); } catch {}
      return data?.mode === 'caliper-micrometer' && Number(data.t) === 0
        && Number(data.N) === 50 && Number(data.targetV) === 23.46 && Number(data.targetM) === 5.73;
    }, null, { timeout: 16000 });

    const initial = await by(page, 'simulation-canvas').evaluate(canvas => JSON.parse(canvas.dataset.electricalErrorRendered || 'null'));
    report.stock = readoutState(initial);
    must(report.stock.mode === 'caliper-micrometer' && report.stock.t === 0, 'Exact authored caliper mode starts at t=0', report.stock);
    must(report.stock.N === 50 && report.stock.targetV === 23.46 && report.stock.targetM === 5.73,
      'Exact caliper-micrometer-drill stock is preserved', report.stock);
    must(initial.instrument && Number.isFinite(Number(initial.instrument.vernierReadoutMm))
      && Number.isFinite(Number(initial.instrument.microReadoutMm))
      && Number.isFinite(Number(initial.instrument.vernierQuantErrorMm))
      && Number.isFinite(Number(initial.instrument.microQuantErrorMm)),
    'Native X02 instrument readout and quantization values are present', initial.instrument);

    await page.evaluate(() => {
      window.__x02FormulaScrollEvents = [];
      document.addEventListener('wheel', event => {
        const path = event.composedPath();
        const outer = path.find(node => node instanceof HTMLElement && node.dataset?.testid === 'fullscreen-formula');
        const nested = path.find(node => node instanceof HTMLElement && node.dataset?.testid === 'stage-formula-values');
        const html = path.find(node => node instanceof HTMLElement && node.classList?.contains('katex-html'));
        const row=event.target instanceof Element?event.target.closest('.pf-katex-row'):null;
        const painted=row?.querySelector('.katex-html');
        const box=painted?.getBoundingClientRect();
        const visualFormulaRowTarget=Boolean(row&&nested?.contains(row)&&painted&&box?.width>0&&box?.height>0
          &&getComputedStyle(painted).visibility==='visible'&&getComputedStyle(painted).display!=='none');
        window.__x02FormulaScrollEvents.push({
          kind: 'wheel', visualFormulaRowTarget, isTrusted: event.isTrusted, deltaX: event.deltaX, deltaY: event.deltaY,
          outerInPath: Boolean(outer), nestedInPath: Boolean(nested), visibleKatexHtmlInPath: Boolean(html),
          targetTag: event.target?.tagName || null,
          targetTestId: event.target instanceof HTMLElement ? event.target.dataset.testid || null : null,
          targetClass: String(event.target?.className || '').slice(0, 100),
          time: performance.now()
        });
      }, true);
      document.addEventListener('scroll', event => {
        const target = event.target;
        if (target instanceof HTMLElement && (target.dataset.testid === 'fullscreen-formula'
          || target.dataset.testid === 'stage-formula-values'))
          window.__x02FormulaScrollEvents.push({
            kind: 'scroll', isTrusted: event.isTrusted, testId: target.dataset.testid,
            scrollTop: target.scrollTop, scrollHeight: target.scrollHeight, clientHeight: target.clientHeight,
            time: performance.now()
          });
      }, true);
      document.addEventListener('click', event => {
        const button = event.target instanceof Element ? event.target.closest('button') : null;
        if (button?.dataset.testid === 'btn-fullscreen-speech')
          window.__x02FormulaScrollEvents.push({ kind: 'presentation-click', isTrusted: event.isTrusted });
      }, true);
    });

    const presentationButton = by(page, 'btn-fullscreen-speech');
    await presentationButton.waitFor({ state: 'visible' });
    await presentationButton.click();
    await page.waitForFunction(() =>
      document.querySelector('[data-testid="fullscreen-formula"]')
      && document.querySelector('[data-testid="fullscreen-title"]')
      && getComputedStyle(document.querySelector('[data-testid="topbar"]')).display === 'none',
    null, { timeout: 12000 });
    await sync(page);
    report.presentation = await page.evaluate(() => ({
      viewport: { width: innerWidth, height: innerHeight, dpr: devicePixelRatio },
      topbarVisible: getComputedStyle(document.querySelector('[data-testid="topbar"]')).display !== 'none',
      title: document.querySelector('[data-testid="fullscreen-title"]')?.textContent?.trim() || '',
      trustedClicks: (window.__x02FormulaScrollEvents || []).filter(event => event.kind === 'presentation-click' && event.isTrusted)
    }));
    must(report.presentation.viewport.width === VIEWPORT.width && report.presentation.viewport.height === VIEWPORT.height,
      'Exact selected presentation viewport', report.presentation.viewport);
    must(report.presentation.topbarVisible === false && report.presentation.trustedClicks.length > 0,
      'In-app presentation mode is entered through actual trusted control', report.presentation);

    const readoutsButton = by(page, 'btn-stage-readouts');
    await readoutsButton.waitFor({ state: 'visible' });
    if (await readoutsButton.getAttribute('aria-expanded') !== 'true') await readoutsButton.click();
    await page.waitForFunction(() => getComputedStyle(document.querySelector('[data-testid="stage-formula-values"]')).display !== 'none',
      null, { timeout: 8000 });
    const captureCamera=()=>by(page,'simulation-canvas').evaluate(c=>{const d=JSON.parse(c.dataset.electricalErrorRendered);return {caliper:d.caliperHandle,micro:d.microHandle,v:d.pxPerCaliperMm,m:d.pxPerMicroMm};});
    report.cameraBefore=await captureCamera();
    report.before = await formulaState(page);
    must(report.before.card && report.before.nested && report.before.finalDynamicReadout,
      'Actual X02 formula card, nested value scrollport, and final dynamic readout row are present', report.before);
    must(report.before.finalDynamicReadout.readoutId === 'micro-quantization',
      'Last nested dynamic row is the model-authored micrometer quantization readout', report.before.finalDynamicReadout);
    must(report.before.dynamicReadoutCount >= 4, 'All four model-authored instrument readout rows are visible in the nested area', report.before.dynamicReadoutCount);
    const expectedMicroError = Number(report.stock.instrument.microQuantErrorMm).toFixed(5);
    const beforeText = report.before.finalDynamicReadout.textFromVisibleKatexHtml.replace(/\s+/g, '');
    must(beforeText.includes(expectedMicroError),
      'Visible final KaTeX readout carries the exact rendered X02 micro-quantization value', {
        expectedMicroError, visibleText: report.before.finalDynamicReadout.textFromVisibleKatexHtml
      });
    report.screenshots.push(await capture(page, 'x02-formula-before-scroll'));

    // Establish actual horizontal-of-content setup only: wheel the outer card
    // outside the nested value scroller to its measured lower bound.
    let outerCurrent = report.before;
    for (let i = 0; i < 12 && outerCurrent.card.scrollTop < outerCurrent.card.maxScrollTop - 1; i++) {
      const point = await hitActualPoint(page, '[data-testid="fullscreen-formula"]',
        '[data-testid="stage-formula-values"]', false);
      if (!point.found) { report.outerHitFailure = point; break; }
      const action = await trustedWheel(page, point.point, 480, 'outer-setup-' + i);
      report.outerSetup.push({
        point: point.point, hit: point.hit, before: action.before, after: action.after, event: action.event
      });
      outerCurrent = action.afterState;
      if (action.after.outer === action.before.outer) break;
    }
    report.afterOuter = await formulaState(page);
    report.screenshots.push(await capture(page, 'x02-formula-outer-at-bottom'));
    must(report.afterOuter.card.scrollTop >= report.afterOuter.card.maxScrollTop - 1,
      'Outer presentation card reached its measured bottom before nested scrolling', report.afterOuter.card);
    must(report.afterOuter.nested.maxScrollTop > 1,
      'Nested dynamic X02 readout area has actual vertical overflow', report.afterOuter.nested);

    let current = report.afterOuter;
    for (let i = 0; i < 14 && current.nested.scrollTop < current.nested.maxScrollTop - 1; i++) {
      const point = await hitActualPoint(page, '[data-testid="stage-formula-values"]', null, true);
      report.nestedHitTests.push(point);
      must(point.found && point.hit.isDescendant && point.hit.visibleKatexHtml && !point.hit.mathmlHit,
        'Before every nested wheel, elementFromPoint hits actual visible .katex-html text, never MathML', point);
      const action = await trustedWheel(page, point.point, VIEWPORT.width===1280?48:420, 'nested-readout-' + i);
      must(action.event && action.event.isTrusted && action.event.nestedInPath && (action.event.visibleKatexHtmlInPath || VIEWPORT.width===1280 && action.event.visualFormulaRowTarget),
        'Native trusted wheel path enters nested values at true visual glyph or its actual painted formula row', action.event);
      report.nestedWheels.push({
        point: point.point, hit: point.hit,
        before: action.before, after: action.after, event: action.event,
        finalRowFullyVisible: action.afterState.finalDynamicReadout?.fullyVisibleInsideAllClipsAndViewport || false,
        finalRow: action.afterState.finalDynamicReadout
      });
      current = action.afterState;
      if (action.after.nested === action.before.nested) break;
    }
    report.afterNested = await formulaState(page);
    report.cameraAfter=await captureCamera();
    assert.deepEqual(report.cameraAfter,report.cameraBefore,'wheel in formula panel does not zoom the camera');
    report.screenshots.push(await capture(page, 'x02-formula-final-readout-reachable'));

    const scrollEvents = await page.evaluate(() => window.__x02FormulaScrollEvents || []);
    report.trustedNestedWheelEvents = scrollEvents.filter(event => event.kind === 'wheel' && event.isTrusted
      && event.nestedInPath && (event.visibleKatexHtmlInPath || VIEWPORT.width===1280 && event.visualFormulaRowTarget));
    report.trustedScrollEvents = scrollEvents.filter(event => event.kind === 'scroll' && event.isTrusted);
    must(report.trustedNestedWheelEvents.length > 0, 'At least one real trusted wheel event targets the nested readout content', report.trustedNestedWheelEvents);
    must(report.trustedScrollEvents.some(event => event.testId === 'stage-formula-values'),
      'Browser reports real nested-value scroll event', report.trustedScrollEvents);
    must(report.afterNested.nested.scrollTop >= report.afterNested.nested.maxScrollTop - 1,
      'Nested live-value scroller reached measured maximum', report.afterNested.nested);
    must(report.afterNested.card.scrollTop >= report.afterNested.card.maxScrollTop - 1,
      'Outer formula card remains at measured lower bound', report.afterNested.card);
    must(report.afterNested.finalDynamicReadout?.readoutId === 'micro-quantization'
      && report.afterNested.finalDynamicReadout.fullyVisibleInsideAllClipsAndViewport,
    'Final actual X02 dynamic KaTeX row fits nested, outer, and viewport clipping bounds',
    report.afterNested.finalDynamicReadout);
    must(report.afterNested.finalDynamicReadout.visualHtml.length > 0,
      'Final visual row is measured only from visible .katex-html output', report.afterNested.finalDynamicReadout);
    const finalReadoutText = report.afterNested.finalDynamicReadout.textFromVisibleKatexHtml.replace(/\s+/g, '');
    must(finalReadoutText.includes(expectedMicroError),
      'Reached final visual formula preserves actual micrometer quantization readout', {
        expectedMicroError, finalReadoutText
      });
    assert.deepEqual(report.afterNested.stock, report.stock, 'Every X02 authored physical input/readout remains unchanged at t=0');
    must(report.afterNested.stock.t === 0 && report.afterNested.stock.mode === 'caliper-micrometer',
      'No solver advancement or model-mode change during formula scrolling', report.afterNested.stock);
    must(report.errors.length === 0, 'No browser/console/external-request/HTTP errors', report.errors);
    report.status = report.before.finalDynamicReadout.fullyVisibleInsideAllClipsAndViewport
      ? 'PASS_SCOPED_X02_LAST_DYNAMIC_READOUT_ALREADY_VISIBLE'
      : 'PASS_SCOPED_TRUSTED_NESTED_WHEEL_REACHES_X02_FINAL_READOUT';
  } finally {
    if (context) await context.close().catch(() => {});
    if (browser) await browser.close().catch(() => {});
    await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
  }
}
try { await main(); }
catch (error) {
  report.status = 'HOLD';
  report.failure = String(error && error.stack || error);
}
finally {
  report.completedAt = new Date().toISOString();
  const jsonPath = path.join(OUT, 'report.json');
  fs.writeFileSync(jsonPath, JSON.stringify(report, null, 2) + '\n');
  fs.writeFileSync(path.join(OUT, 'report.sha256'), sha(fs.readFileSync(jsonPath)) + '  report.json\n');
  process.stdout.write(JSON.stringify({
    status: report.status, sourceCommit: SOURCE, productSource: PRODUCT, build: report.build,
    presentation: report.presentation, stock: report.stock,
    before: report.before && {
      finalDynamicReadout: report.before.finalDynamicReadout,
      card: report.before.card, nested: report.before.nested,
      visibleAtDefault: report.before.finalDynamicReadout?.fullyVisibleInsideAllClipsAndViewport
    },
    afterOuter: report.afterOuter && { card: report.afterOuter.card, nested: report.afterOuter.nested },
    afterNested: report.afterNested && {
      finalDynamicReadout: report.afterNested.finalDynamicReadout,
      card: report.afterNested.card, nested: report.afterNested.nested
    },
    nestedHitTests: report.nestedHitTests, nestedWheels: report.nestedWheels,
    trustedNestedWheelEvents: report.trustedNestedWheelEvents, trustedScrollEvents: report.trustedScrollEvents,
    screenshots: report.screenshots, errors: report.errors, failure: report.failure, report: jsonPath
  }, null, 2) + '\n');
}
if (report.status === 'HOLD') process.exitCode = 1;
