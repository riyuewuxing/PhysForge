#!/usr/bin/env node
/**
 * One-case-only T01 retry for mercury-tube-inverted-spill, Web + standalone
 * file://. R183 already proved the other three stock rows on both hosts; this
 * script deliberately reuses and does not replay them.
 *
 * Checks only actual mercury-mode inputs, the derived spill state/diagram,
 * independent hydrostatic, Pl=P0*l0, closed-gas and ideal-gas relations,
 * object-local fields, a real tube-axis pointer drag, current readouts, and
 * hash-indexed screenshots/fixture identity. Timeout reports include exact
 * selector value, active parameter differences and captured rendered state.
 *
 * Educational idealized equations only; no real-material or apparatus
 * instructions. It runs no Actions/build and performs no external networking.
 *
 * After an approved public build and same-build SingleFile export:
 *   node scripts/audit-dot-direct-t01-stock-gap-inverted-retry.mjs --offline-html=/abs/path/T01.html
 *   [--web-origin=http://127.0.0.1:4173] [--out=artifacts/direct-t01-inverted-retry]
 */
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { chromium } from 'playwright';

const MODEL = 'thermo-piston-gas-laws';
const SOURCE_BASE = '565ee02d801a75d956eb8e8a361400d12331f943';
const R = 8.31446261815324;
const P0 = 101325;
const DEFAULT_PORT = 4173;
const PRESETS = {
  mercuryNearOverflow: {
    id: 'mercury-tube-inverted-spill',
    // The full authored preset contains legacy/inactive keys too. They are
    // recorded here, but only getParamFields for mercury mode are expected in
    // the active state/UI; `molesN` is derived from the horizontal reference.
    params: { mode:'mercury-tube-tilt', molesN:.25, targetTempK:300, heatingRateKPerS:40,
      pistonAreaCm2:20, pistonMassKg:5, pinVolumeL:5, tubeTiltDeg:-60, mercuryCm:22, tubeLengthCm:62,
      tankVolumeL:10, pumpDeltaVL:2, pumpStrokesK:3, pumpDirection:'extract' },
    scalarEdit: { key:'targetTempK', value:320 },
    angleTargetDeg: -55
  }
};

const mime = {
  '.css': 'text/css; charset=utf-8', '.html': 'text/html; charset=utf-8', '.ico': 'image/x-icon',
  '.js': 'application/javascript; charset=utf-8', '.json': 'application/json; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8', '.png': 'image/png', '.svg': 'image/svg+xml',
  '.ttf': 'font/ttf', '.wasm': 'application/wasm', '.webmanifest': 'application/manifest+json',
  '.woff': 'font/woff', '.woff2': 'font/woff2'
};
const args = Object.fromEntries(process.argv.slice(2).filter(x => x.startsWith('--')).map(x => {
  const key = x.slice(2).split('=', 1)[0];
  return [key, x.includes('=') ? x.slice(x.indexOf('=') + 1) : 'true'];
}));
if (args.help === 'true') {
  console.log('Required: --offline-html=/path/to/thermo-piston-gas-laws.html. Optional: --web-origin=http://127.0.0.1:4173 --out=artifacts/direct-t01-inverted-retry');
  process.exit(0);
}
if (!args['offline-html']) throw new Error('Required --offline-html is missing; standalone file-origin behavior cannot be inferred.');
const offlineHtml = path.resolve(args['offline-html']);
if (!fs.existsSync(offlineHtml) || !fs.statSync(offlineHtml).isFile()) throw new Error('Offline HTML not found: ' + offlineHtml);
const OUT_DIR = path.resolve(args.out ?? 'artifacts/direct-t01-inverted-retry');
fs.mkdirSync(OUT_DIR, { recursive: true });
const report = {
  mission: 'T01 isolated one-case retry: mercury-tube-inverted-spill only',
  sourceBase: SOURCE_BASE,
  sourceBlobs: {
    'simulations/thermo-piston-gas-laws/plugin.ts':'cc32b81c767f690d2a953ab7113ce724f2932707',
    'simulations/thermo-piston-gas-laws/engine.ts':'d58f6c4fa4d2bad579d7a0ceec5f25a1b0ed6a2d',
    'simulations/thermo-piston-gas-laws/presets.ts':'5ddd84c456f80da4a90e70c70d600f4d4a813756',
    'simulations/thermo-piston-gas-laws/sceneGeometry.ts':'69946eaea3413192550f77d7e55a1d47db477173'
  },
  model: MODEL,
  scriptVersion: 3,
  selectedUnverifiedPresets: Object.values(PRESETS).map(p => p.id),
  reusedPriorRun: {
    runId:48066058924, artifactId:16170860404,
    artifactZipSha256:'90b6f5162b82a603e9ac9dd2ec14e4ecc8c1bc8f919acdb50d111714f9dce1cf',
    passedRowsNotReplayed:['mercury-spill-conserved:web','mercury-spill-conserved:file',
      'mercury-horizontal-reference:web','mercury-horizontal-reference:file',
      'pump-zero-stroke:web','pump-zero-stroke:file'],
    note:'R183 PASS rows reused as-is; this retry executes only mercury-tube-inverted-spill on each host.'
  },
  selectionContract: {
    activeMercuryFields:['mode','tubeTiltDeg','mercuryCm','tubeLengthCm','pistonAreaCm2','targetTempK'],
    ignoredLegacyPresetKeys:['molesN','heatingRateKPerS','pistonMassKg','pinVolumeL','tankVolumeL','pumpDeltaVL','pumpStrokesK','pumpDirection'],
    reason:'Active keys follow thermoPistonGasLawsPlugin.getParamFields for mercury-tube-tilt. molesN is a derived reference-state result, not the preset input.'
  },
  parameterRoles: {
    mercury: {directScalars:['mercuryCm: horizontal-reference column height','tubeLengthCm: finite tube boundary','pistonAreaCm2: cross-section for gas volume and conserved amount','targetTempK: static isothermal reference temperature'],
      geometricInput:'tube-tilt rotates the actual drawn tube axis; air/mercury interface and spill amount remain derived observations, never direct handles'},
    visualPhysics:'positive spill is a derived output. The ideal-gas pV=nRT equation and hydrostatic P/P0=1+h sin(theta)/76 are checked independently; the separate horizontal-reference p*l=P0*l0 conservation is checked independently.'
  },
  scopeNote: 'Conceptual, idealized classroom simulation only. No real mercury or apparatus is handled or advised.',
  input: {
    offlineHtml: { path: offlineHtml, sha256: hashFile(offlineHtml), bytes: fs.statSync(offlineHtml).size },
    webOrigin: args['web-origin'] ?? 'local apps/web/dist server',
    expectedBuildSha: process.env.PHYSFORGE_BUILD_SHA ?? null,
    sourceHead: gitHead()
  },
  environments: {},
  crossHostNumericalParity: null,
  completedAt: null
};
let server = null, browser = null, runError = null;

function gitHead() {
  try { return execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim(); }
  catch { return null; }
}
function hashFile(file) {
  return createHash('sha256').update(fs.readFileSync(file)).digest('hex');
}
function near(a, b, tol = 3e-8) {
  return Number.isFinite(a) && Number.isFinite(b) && Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));
}
function must(ok, label, actual) {
  if (!ok) throw new Error(label + (actual === undefined ? '' : ': ' + JSON.stringify(actual)));
}
function canvas(page, offline) {
  return page.locator(offline ? '[data-testid="sf-canvas"]' : '[data-testid="simulation-canvas"]');
}
async function state(page, offline) {
  const raw = await canvas(page, offline).getAttribute('data-thermo-rendered');
  must(Boolean(raw), 'T01 model-owned thermoRendered state missing');
  return JSON.parse(raw);
}
function checkPvnrt(s) {
  const measured = (s.pressureKPa * 1000) * (s.volumeL / 1000);
  const expected = s.molesN * R * s.temperatureK;
  must(Number.isFinite(measured) && near(measured, expected, 2e-9), 'independent ideal-gas pV=nRT oracle failed', { measured, expected, ratio: measured / expected });
  must(near(s.pvOverNrt, 1, 2e-9), 'model-reported PV/nRT diagnostic disagrees');
}
function solveMercuryOracle(p) {
  const L = p.tubeLengthCm, h0 = p.mercuryCm;
  must(Number.isFinite(L) && L > 0 && Number.isFinite(h0) && h0 > 0 && h0 < 76,
    'invalid classroom mercury-column reference inputs', { L, h0 });
  const l0 = Math.min(30, L - h0 - 2);
  must(Number.isFinite(l0) && l0 > 0, 'horizontal reference air column is not positive', { L, h0, l0 });
  const sin = Math.sin(p.tubeTiltDeg * Math.PI / 180);
  const pressureRatio = h => 1 + h * sin / 76;
  const fullRatio = pressureRatio(h0);
  must(Number.isFinite(fullRatio) && fullRatio > 0, 'hydrostatic pressure ratio is non-positive', { theta: p.tubeTiltDeg, h0, fullRatio });
  const fullAir = l0 / fullRatio;
  if (fullAir + h0 <= L + 1e-12) return { referenceAirCm:l0, airColumnCm:fullAir,
    mercuryColumnCm:h0, spilledMercuryCm:0, overflowed:false, pressurePa:P0 * fullRatio };
  // Independently solve the constrained post-spill equilibrium Pl=P0*l0
  // with P/P0=1+h sin(theta)/76; do not call the production solver.
  const f = h => (L - h) * pressureRatio(h) - l0;
  let lo = 0, hi = h0;
  must(f(lo) > 0 && f(hi) < 0, 'overfill branch lacks an independent root bracket', { f0:f(lo), fh0:f(hi) });
  for (let i=0;i<90;i++) {
    const mid=(lo+hi)/2;
    if (f(mid)>0) lo=mid; else hi=mid;
  }
  const h=(lo+hi)/2, air=L-h, spill=h0-h;
  return { referenceAirCm:l0, airColumnCm:air, mercuryColumnCm:h, spilledMercuryCm:spill,
    overflowed:true, pressurePa:P0 * pressureRatio(h) };
}
function activePresetInputs(preset){
  const keys=preset.params.mode==='mercury-tube-tilt'
    ?['mode','tubeTiltDeg','mercuryCm','tubeLengthCm','pistonAreaCm2','targetTempK']
    :['mode','pumpDirection','pumpStrokesK','tankVolumeL','pumpDeltaVL','targetTempK'];
  return Object.fromEntries(keys.filter(key=>Object.hasOwn(preset.params,key)).map(key=>[key,preset.params[key]]));
}
function activeParameters(s, mode) {
  const keys = mode === 'mercury-tube-tilt'
    ? ['mode','tubeTiltDeg','mercuryCm','tubeLengthCm','pistonAreaCm2','targetTempK']
    : ['mode','pumpDirection','pumpStrokesK','tankVolumeL','pumpDeltaVL','targetTempK'];
  return Object.fromEntries(keys.map(k => [k, s[k]]));
}
function assertOnlyAuthoredParameterChanged(before,after,changedKey,expectedValue,authored,label){
  const activeKeys=Object.keys(activeParameters(before,authored.mode));
  must(activeKeys.includes(changedKey),label+' target is not an active model input',{changedKey,activeKeys});
  for(const key of activeKeys){
    if(key===changedKey)must(after[key]===expectedValue,label+' requested active parameter was not applied',{key,expected:expectedValue,actual:after[key]});
    else must(after[key]===before[key],label+' altered another active model input',{key,before:before[key],after:after[key]});
  }
  // Inactive authored values are not selection requirements. If the host
  // keeps one in state, ensure a local edit does not mutate it; if filtered
  // from state, do not invent a requirement for it.
  for(const key of Object.keys(authored)){
    if(activeKeys.includes(key)||key==='molesN')continue;
    const was=Object.hasOwn(before,key),now=Object.hasOwn(after,key);
    if(was!==now)must(false,label+' changed inactive-key presence',{key,was,now});
    if(was)must(after[key]===before[key],label+' altered an inactive authored key',{key,before:before[key],after:after[key]});
  }
}
function checkMercury(s, p) {
  checkPvnrt(s);
  const oracle=solveMercuryOracle(p), A=p.pistonAreaCm2*1e-4, T=p.targetTempK;
  const expectedVolumeM3=oracle.airColumnCm*.01*A;
  const expectedMoles=P0*oracle.referenceAirCm*.01*A/(R*T);
  must(s.mode==='mercury-tube-tilt' && s.t===0 && s.outerTime===0,
    'mercury equilibrium must remain a static reset-time state', { mode:s.mode, t:s.t, outerTime:s.outerTime });
  must(near(s.pressureKPa*1000,oracle.pressurePa,2e-9) &&
    near(s.volumeL/1000,expectedVolumeM3,2e-9) && near(s.molesN,expectedMoles,2e-9),
    'independent p·l reference conservation / ideal-gas equilibrium mismatch', {
      expected:{ pressurePa:oracle.pressurePa,volumeM3:expectedVolumeM3,molesN:expectedMoles },
      actual:{ pressurePa:s.pressureKPa*1000,volumeM3:s.volumeL/1000,molesN:s.molesN }
    });
  must(near(s.referenceAirCm,oracle.referenceAirCm,2e-10) &&
    near(s.airColumnCm,oracle.airColumnCm,2e-9) &&
    near(s.mercuryColumnCm,oracle.mercuryColumnCm,2e-9) &&
    near(s.spilledMercuryCm,oracle.spilledMercuryCm,2e-9) &&
    s.overflowed===Number(oracle.overflowed),
    'model mercury geometry/overflow output disagrees with independent equilibrium', { oracle,
      actual:{ referenceAirCm:s.referenceAirCm,airColumnCm:s.airColumnCm,mercuryColumnCm:s.mercuryColumnCm,
        spilledMercuryCm:s.spilledMercuryCm,overflowed:s.overflowed } });
  const pLratio=(s.pressureKPa*1000)*s.airColumnCm/(P0*oracle.referenceAirCm);
  must(near(pLratio,1,2e-9), 'independent p·l = p₀·l₀ gas-column conservation failed', {pLratio});
  must(near(s.initialMolesN,expectedMoles,2e-9) && near(s.referenceMassRelativeError,0,2e-10),
    'closed gas amount was not conserved from horizontal reference', { expectedMoles,initialMolesN:s.initialMolesN,relativeError:s.referenceMassRelativeError });
  const lengthError=Math.max(0,s.airColumnCm+s.mercuryColumnCm-p.tubeLengthCm);
  must(lengthError<=2e-8 && (!oracle.overflowed || near(s.airColumnCm+s.mercuryColumnCm,p.tubeLengthCm,2e-8)),
    'tube length / post-spill geometric constraint violated', { air:s.airColumnCm, mercury:s.mercuryColumnCm, L:p.tubeLengthCm, lengthError, overflowed:oracle.overflowed });
  must(Array.isArray(s.pvHistory) && s.pvHistory.length===1 &&
    near(s.pvHistory[0].vL,s.volumeL,2e-9) && near(s.pvHistory[0].pKPa,s.pressureKPa,2e-9),
    'static equilibrium chart does not match its current state', s.pvHistory);
  must(Array.isArray(s.events) && s.events.length===0, 'independent equilibrium fabricated time events', s.events);
  return { mode:s.mode,t:s.t,outerTime:s.outerTime,thetaDeg:p.tubeTiltDeg,tubeLengthCm:p.tubeLengthCm,
    referenceMercuryCm:p.mercuryCm,pistonAreaCm2:p.pistonAreaCm2,targetTempK:p.targetTempK,
    pressureKPa:s.pressureKPa,volumeL:s.volumeL,molesN:s.molesN,referenceAirCm:s.referenceAirCm,
    airColumnCm:s.airColumnCm,mercuryColumnCm:s.mercuryColumnCm,spilledMercuryCm:s.spilledMercuryCm,
    overflowed:Boolean(s.overflowed),referenceMassRelativeError:s.referenceMassRelativeError,
    idealGasRatio:(s.pressureKPa*1000)*(s.volumeL/1000)/(s.molesN*R*T),
    pLReferenceRatio:(s.pressureKPa*1000)*s.airColumnCm/(P0*s.referenceAirCm),
    lengthCm:s.airColumnCm+s.mercuryColumnCm,eventCount:s.events.length };
}
function checkPump(s) {
  checkPvnrt(s);
  must(s.mode === 'multi-stroke-pump' && s.t === 0 && s.outerTime === 0, 'pump is a static idealized operation sequence, not a time animation', { mode: s.mode, t: s.t, outerTime: s.outerTime });
  const k = Math.round(s.pumpStrokesK), V = s.tankVolumeL * 1e-3, dV = s.pumpDeltaVL * 1e-3, T = s.targetTempK;
  must(Array.isArray(s.pumpStages) && s.pumpStages.length === k + 1 && s.completedStrokes === k, 'discrete pump stage count mismatch', { k, count: s.pumpStages?.length, completed: s.completedStrokes });
  must(Array.isArray(s.pvHistory) && s.pvHistory.length === k + 1, 'static stage chart/P-V history did not preserve each discrete operation', { k, pv: s.pvHistory?.length });
  let previousN = P0 * V / (R * T);
  for (let j = 0; j <= k; j++) {
    const row = s.pumpStages[j], ratio = V / (V + dV);
    const expectedP = s.pumpDirection === 'extract' ? P0 * ratio ** j : P0 * (1 + j * dV / V);
    const expectedN = expectedP * V / (R * T);
    must(row.k === j && near(row.pressurePa, expectedP) && near(row.volumeM3, V) &&
      near(row.molesN, expectedN) && near(row.deltaMolesN, expectedN - previousN),
      'pump stage violates independent textbook recurrence', { j, row, expected: { pressurePa: expectedP, volumeM3: V, molesN: expectedN, deltaMolesN: expectedN - previousN } });
    const pv = s.pvHistory[j];
    must(near(pv.vL, s.tankVolumeL) && near(pv.pKPa * 1000, expectedP), 'stage chart differs from physical sequence', { j, pv, expectedP });
    previousN = expectedN;
  }
  const last = s.pumpStages.at(-1);
  must(near(s.pressureKPa * 1000, last.pressurePa) && near(s.volumeL, s.tankVolumeL) &&
    near(s.molesN, last.molesN) && !Object.hasOwn(s, 'workByGasJ') && !Object.hasOwn(s, 'criticalTempK'),
    'pump final state fabricated cylinder-only quantities', { pressureKPa: s.pressureKPa, volumeL: s.volumeL, molesN: s.molesN, last });
  must(Array.isArray(s.events) && s.events.length === 0, 'static operation sequence fabricated physical-time events', s.events);
  if (k === 0) must(near(last.pressurePa, P0) && near(last.deltaMolesN, 0) && near(s.transferredMolesN, 0), 'zero strokes produced false transfer', { last, transferredMolesN: s.transferredMolesN });
  return { mode: s.mode, direction: s.pumpDirection, k, tankVolumeL: s.tankVolumeL, deltaVL: s.pumpDeltaVL,
    targetTempK: T, pressureKPa: s.pressureKPa, molesN: s.molesN, stages: s.pumpStages.length,
    transferredMolesN: s.transferredMolesN, staticTime: s.t, recurrence: s.pumpDirection === 'extract' ? 'Pj=P0(V/(V+ΔV))^j' : 'Pj=P0(1+jΔV/V)' };
}
async function readout(page, offline, key, expected) {
  const locator = page.getByTestId((offline ? 'sf-f01-' : 'f01-') + key);
  await locator.waitFor({ state: 'visible', timeout: 8000 });
  await page.waitForFunction(({ id, expected }) => {
    const value = parseFloat(document.querySelector('[data-testid="' + id + '"]')?.textContent || 'NaN');
    return Number.isFinite(value) && Math.abs(value - expected) < 0.000012;
  }, { id: (offline ? 'sf-f01-' : 'f01-') + key, expected }, { timeout: 8000 });
}
async function selectPreset(page,offline,preset){
  const canvasId=offline?'sf-canvas':'simulation-canvas';
  const selectedInputs=activePresetInputs(preset);
  const readSelectorValue=async()=>{
    const selector=page.locator(offline?'[data-testid="sf-f01-presets"]':'[data-testid="preset-select"]');
    return await selector.count()?await selector.inputValue().catch(()=>null):null;
  };
  const before=await state(page,offline);
  const beforeMatches=Object.entries(selectedInputs).every(([key,value])=>before[key]===value);
  const selectorBefore=await readSelectorValue();
  let action='already-loaded-active-preset';
  if(!beforeMatches){
    if(offline){
      const toggle=page.getByTestId('sf-toggle-parameters');
      if(await toggle.count()&&await toggle.getAttribute('aria-expanded')!=='true')await toggle.click();
      const button=page.locator('[data-testid="sf-preset-list"] [data-preset-id="'+preset.id+'"]');
      const select=page.locator('[data-testid="sf-f01-presets"]');
      if(await button.count()&&await button.isVisible()){await button.click();action='native-standalone-preset-button';}
      else if(await select.count()){await select.selectOption(preset.id);action='standalone-preset-select';}
      else throw new Error('Standalone preset selector is missing for '+preset.id);
    }else{
      const select=page.getByTestId('preset-select');
      must(await select.count()===1,'web preset selector missing');
      await select.selectOption(preset.id,{force:true});action='native-web-preset-select';
    }
  }
  const selection={presetId:preset.id,action,selectorBefore,activeExpected:selectedInputs,
    beforeActive:activeParameters(before,preset.params.mode),beforeMatches};
  try{
    await page.waitForFunction(({canvasId,params})=>{
      const s=JSON.parse(document.querySelector('[data-testid="'+canvasId+'"]')?.getAttribute('data-thermo-rendered')||'null');
      return s&&Object.entries(params).every(([key,value])=>s[key]===value);
    },{canvasId,params:selectedInputs},{timeout:15000});
  }catch(error){
    const raw=await canvas(page,offline).getAttribute('data-thermo-rendered');
    const actual=raw?JSON.parse(raw):null,selectorAfter=await readSelectorValue();
    const mismatches=actual?Object.fromEntries(Object.entries(selectedInputs).filter(([key,value])=>actual[key]!==value)
      .map(([key,value])=>[key,{expected:value,actual:actual[key]}])):{stateMissing:true};
    const diagnostic={...selection,selectorAfter,actualActive:actual?activeParameters(actual,preset.params.mode):null,
      mismatches,renderedState:actual};
    const e=new Error('Preset did not resolve to the expected active mercury inputs: '+JSON.stringify({preset:preset.id,selectorBefore,selectorAfter,mismatches,actualActive:diagnostic.actualActive}));
    Object.defineProperty(e,'selectionDiagnostic',{value:diagnostic,configurable:true});
    throw e;
  }
  const s=await state(page,offline);
  for(const [key,value] of Object.entries(selectedInputs))must(s[key]===value,'selected active model parameter mismatch '+preset.id+'/'+key,{got:s[key],expected:value});
  selection.selectorAfter=await readSelectorValue();
  selection.afterActive=activeParameters(s,preset.params.mode);
  return {state:s,selection};
}
async function screenshot(page, label, record) {
  const file = path.join(OUT_DIR, label + '.png');
  await page.screenshot({ path: file, fullPage: true });
  record.screenshot = { path: file, sha256: hashFile(file), bytes: fs.statSync(file).size };
}
const EXPECTED_FIELD_SCHEMA = {
  mercuryCm:{min:'10',max:'30',step:'2'},
  tubeLengthCm:{min:'45',max:'90',step:'5'},
  pistonAreaCm2:{min:'20',max:'100',step:'10'},
  targetTempK:{min:'200',max:'600',step:'10'},
  tankVolumeL:{min:'2',max:'20',step:'1'},
  pumpDeltaVL:{min:'0.5',max:'5',step:'0.5'},
  pumpStrokesK:{min:'0',max:'10',step:'1'}
};
async function visibleScalarFields(page, groupId, expectedKeys) {
  const button=page.getByTestId('direct-scalar-'+groupId);
  await button.waitFor({state:'visible',timeout:8000});
  const visibleIds=async()=>page.locator('[data-testid^="direct-scalar-value-"]').evaluateAll(els=>els
    .filter(el=>el.getClientRects().length>0&&!el.disabled)
    .map(el=>el.getAttribute('data-testid').replace('direct-scalar-value-','')).sort());
  const want=[...expectedKeys].sort();
  let ids=await visibleIds();
  if(JSON.stringify(ids)!==JSON.stringify(want)){
    await button.click();
    await page.waitForFunction(expected=>JSON.stringify([...document.querySelectorAll('[data-testid^="direct-scalar-value-"]')]
      .filter(el=>el.getClientRects().length>0&&!el.disabled)
      .map(el=>el.getAttribute('data-testid').replace('direct-scalar-value-','')).sort())===JSON.stringify(expected),
      want,{timeout:5000});
    ids=await visibleIds();
  }
  must(JSON.stringify(ids)===JSON.stringify(want),'visible object-local field keys differ from mode contract',{groupId,expected:want,actual:ids});
  const fields=[];
  for(const key of want){
    const input=page.getByTestId('direct-scalar-value-'+key);
    await input.waitFor({state:'visible',timeout:5000});
    const field=await input.evaluate(el=>({key:el.getAttribute('data-testid').replace('direct-scalar-value-',''),
      tag:el.tagName.toLowerCase(),type:el.type??null,value:el.value??null,min:el.getAttribute('min'),
      max:el.getAttribute('max'),step:el.getAttribute('step'),disabled:Boolean(el.disabled),
      label:el.getAttribute('aria-label')??el.closest('label')?.innerText?.trim()??''}));
    const schema=EXPECTED_FIELD_SCHEMA[key];
    if(schema)must(field.type==='number'&&field.min===schema.min&&field.max===schema.max&&field.step===schema.step,
      'object-local scalar range/step differs from the public model parameter schema',{field,expected:schema});
    fields.push(field);
  }
  return {buttonLabel:(await button.innerText()).trim(),visibleKeys:ids,fields};
}
async function editLocalScalar(page, offline, groupId, key, value, expectedKeys) {
  const group=await visibleScalarFields(page,groupId,expectedKeys);
  const input=page.getByTestId('direct-scalar-value-'+key);
  await input.fill(String(value));
  const form=input.locator('xpath=ancestor::form');
  await form.getByRole('button',{name:'应用'}).click();
  const canvasId=offline?'sf-canvas':'simulation-canvas';
  await page.waitForFunction(({canvasId,key,value})=>JSON.parse(document.querySelector('[data-testid="'+canvasId+'"]')?.getAttribute('data-thermo-rendered')||'null')?.[key]===value,
    {canvasId,key,value},{timeout:10000});
  return {state:await state(page,offline),group};
}
async function closeScalarGroup(page,groupId,keys){
  const inputs=keys.map(key=>page.getByTestId('direct-scalar-value-'+key));
  let visible=false;for(const input of inputs)if(await input.count()&&await input.isVisible())visible=true;
  if(!visible)return;
  await page.getByTestId('direct-scalar-'+groupId).click();
  await page.waitForFunction(keys=>keys.every(key=>{
    const el=document.querySelector('[data-testid="direct-scalar-value-'+key+'"]');
    return !el||el.getClientRects().length===0;
  }),keys,{timeout:3000});
}
function screenPoint(box,vp,world){
  const ppm=Math.min(vp.width,vp.height)*.24*vp.scale;
  const sx=box.width/vp.width,sy=box.height/vp.height;
  return {x:box.x+(vp.width*.45+vp.offsetX+world.x*ppm)*sx,
    y:box.y+(vp.height*.5+vp.offsetY-world.y*ppm)*sy};
}
async function dragTubeTilt(page,offline,desiredDeg){
  const canvasEl=canvas(page,offline),box=await canvasEl.boundingBox();
  must(box,'thermo canvas bounding box missing for native angle operation');
  const before=await state(page,offline);
  must(before.mode==='mercury-tube-tilt'&&before.t===0&&before.outerTime===0,'tube-angle geometry must start at a static equilibrium');
  const targetRaw=await canvasEl.getAttribute('data-thermo-direct-targets');
  const vpRaw=await canvasEl.getAttribute('data-thermo-direct-viewport');
  must(targetRaw&&vpRaw,'native tube-angle hit mapping/viewport contract missing');
  const d=JSON.parse(targetRaw),vp=JSON.parse(vpRaw),h=d.handles?.find(q=>q.id==='tube-tilt');
  must(h&&d.time===0&&!d.playing&&d.scrub===null&&!d.masked&&d.layers?.includes('apparatus'),
    'tube-angle input not active in visible apparatus at reset time',d);
  must(Number.isFinite(h.world?.x)&&Number.isFinite(h.world?.y)&&Number.isFinite(h.screen?.x)&&Number.isFinite(h.screen?.y)&&
    [vp.width,vp.height,vp.scale,vp.offsetX,vp.offsetY].every(Number.isFinite)&&vp.width>0&&vp.height>0&&vp.scale>0,
    'native angle pointer or viewport contains non-finite values',{h,vp});
  const center={x:-1.15,y:.01},radius=.9,current=before.tubeTiltDeg*Math.PI/180;
  const expectedStart={x:center.x+radius*Math.cos(current),y:center.y+radius*Math.sin(current)};
  must(Math.hypot(h.world.x-expectedStart.x,h.world.y-expectedStart.y)<1e-8,
    'measured native handle is not at the drawn tube opening', {actual:h.world,expected:expectedStart});
  const desired=desiredDeg*Math.PI/180,endWorld={x:center.x+radius*Math.cos(desired),y:center.y+radius*Math.sin(desired)};
  const css={x:box.width/vp.width,y:box.height/vp.height};
  const start={x:box.x+h.screen.x*css.x,y:box.y+h.screen.y*css.y},end=screenPoint(box,vp,endWorld);
  await page.mouse.move(start.x,start.y);await page.waitForTimeout(25);
  must(await canvasEl.evaluate(el=>el.style.cursor)==='pointer','actual pointer missed tube-angle handle',{start,offline,d});
  await page.mouse.down();await page.mouse.move(end.x,end.y,{steps:1});await page.mouse.up();
  const canvasId=offline?'sf-canvas':'simulation-canvas';
  await page.waitForFunction(({canvasId,desiredDeg})=>JSON.parse(document.querySelector('[data-testid="'+canvasId+'"]')?.getAttribute('data-thermo-rendered')||'null')?.tubeTiltDeg===desiredDeg,
    {canvasId,desiredDeg},{timeout:10000});
  const after=await state(page,offline);
  return {state:after,pointer:{start,end,worldStart:h.world,worldEnd:endWorld,viewport:vp,
    canvasCssRect:{x:box.x,y:box.y,width:box.width,height:box.height},cssRatio:css,
    mapping:'measured thermoDirectTargets + thermoDirectViewport, using the actual drawn center/open-end radius'}};
}
async function runMercuryScenario(page,offline,preset,out){
  let selected;try{selected=await selectPreset(page,offline,preset);}catch(error){
    out.presetSelectionFailure=error?.selectionDiagnostic??null;
    await screenshot(page,(offline?'file':'web')+'-'+preset.id+'-preset-selection-failure',out.presetSelectionFailure??out);
    throw error;
  }
  let s=selected.state,physical=checkMercury(s,s);out.presetSelection=selected.selection;
  must(physical.overflowed&&physical.spilledMercuryCm>0,'authored inverted-spill row must render a positive derived liquid spill',{overflowed:physical.overflowed,spilledMercuryCm:physical.spilledMercuryCm});
  out.baselinePhysical=physical;
  for(const key of ['pressureKPa','volumeL','temperatureK','molesN'])await readout(page,offline,key,s[key]);
  await screenshot(page,(offline?'file':'web')+'-'+preset.id+'-baseline',out);
  const stableKeys=Object.keys(activeParameters(s,s.mode));
  const snapshot=Object.fromEntries(stableKeys.map(k=>[k,s[k]]));
  const edited=await editLocalScalar(page,offline,'mercury-tube-inputs',preset.scalarEdit.key,preset.scalarEdit.value,
    ['mercuryCm','tubeLengthCm','pistonAreaCm2','targetTempK']);
  assertOnlyAuthoredParameterChanged(s,edited.state,preset.scalarEdit.key,preset.scalarEdit.value,preset.params,'mercury object-local scalar');
  physical=checkMercury(edited.state,edited.state);
  out.scalarEdit={changedKey:preset.scalarEdit.key,requested:preset.scalarEdit.value,
    protectedInputs:Object.fromEntries(stableKeys.filter(k=>k!==preset.scalarEdit.key).map(k=>[k,{before:snapshot[k],after:edited.state[k],unchanged:snapshot[k]===edited.state[k]}])),
    group:edited.group,physical};
  for(const key of ['pressureKPa','volumeL','temperatureK','molesN'])await readout(page,offline,key,edited.state[key]);
  await screenshot(page,(offline?'file':'web')+'-'+preset.id+'-scalar',out.scalarEdit);
  await closeScalarGroup(page,'mercury-tube-inputs',['mercuryCm','tubeLengthCm','pistonAreaCm2','targetTempK']);
  const angle=await dragTubeTilt(page,offline,preset.angleTargetDeg);
  assertOnlyAuthoredParameterChanged(edited.state,angle.state,'tubeTiltDeg',preset.angleTargetDeg,preset.params,'native tube-angle geometry');
  physical=checkMercury(angle.state,angle.state);
  out.nativeAngle={requestedDeg:preset.angleTargetDeg,actualDeg:angle.state.tubeTiltDeg,
    protectedInputs:Object.fromEntries(stableKeys.filter(k=>k!=='tubeTiltDeg').map(k=>[k,{before:edited.state[k],after:angle.state[k],unchanged:edited.state[k]===angle.state[k]}])),
    pointer:angle.pointer,physical};
  for(const key of ['pressureKPa','volumeL','temperatureK','molesN'])await readout(page,offline,key,angle.state[key]);
  await screenshot(page,(offline?'file':'web')+'-'+preset.id+'-native-angle',out.nativeAngle);
}
async function runEnvironment(browser, kind, url, allowedOrigin) {
  const offline = kind === 'offline';
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1, serviceWorkers: 'block' });
  const page = await ctx.newPage();
  const errors = { console: [], page: [], failedResponses: [], blockedExternalRequests: [] };
  page.on('console', m => { if (m.type() === 'error') errors.console.push(m.text()); });
  page.on('pageerror', e => errors.page.push(e.message));
  page.on('response', r => { if (r.status() >= 400) errors.failedResponses.push(r.status() + ' ' + r.url()); });
  await ctx.route('**/*', route => {
    const u = new URL(route.request().url());
    if (/^https?:$/.test(u.protocol) && (!allowedOrigin || u.origin !== allowedOrigin)) {
      errors.blockedExternalRequests.push(u.href);
      return route.abort();
    }
    return route.continue();
  });
  if (offline) await ctx.setOffline(true);
  const result = { mode: kind, url, status: 'RUNNING', errors, scenarios: {} };
  try {
    await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 30000 });
    const canvasId = offline ? 'sf-canvas' : 'simulation-canvas';
    await page.waitForFunction(id => Boolean(document.querySelector('[data-testid="' + id + '"]')?.getAttribute('data-thermo-rendered')),
      canvasId, { timeout: 30000 });
    if (!offline) await page.waitForFunction(modelId => document.querySelector('[data-testid="app-shell"]')?.getAttribute('data-model-id') === modelId, MODEL, { timeout: 30000 });
    result.identity = {
      modelId: offline ? MODEL : await page.getByTestId('app-shell').getAttribute('data-model-id'),
      canvas: await canvas(page, offline).evaluate(el => ({ width: el.clientWidth, height: el.clientHeight, backingWidth: el.width, backingHeight: el.height })),
      offlineDirectViewport: offline ? await canvas(page, true).getAttribute('data-thermo-direct-viewport') : null,
      webDirectViewport: !offline ? await canvas(page, false).getAttribute('data-thermo-direct-viewport') : null,
      pointerContract: 'data-thermo-direct-targets {time,playing,scrub,masked,layers,handles:[{id,world,screen}]} + data-thermo-direct-viewport {width,height,scale,offsetX,offsetY}',
      directTargetsAvailable: Boolean(await canvas(page, offline).getAttribute('data-thermo-direct-targets'))
    };
    const failures = [];
    const runCase = async (name, fn) => {
      const partial = {};
      try {
        await fn(partial);
        result.scenarios[name] = { status: 'PASS', ...partial };
      } catch (error) {
        const failure = error instanceof Error ? error.stack ?? error.message : String(error);
        result.scenarios[name] = { status: 'FAIL', partial, failure };
        failures.push({ case: name, failure });
      }
    };
    for(const preset of Object.values(PRESETS)){
      await runCase(preset.id,async out=>{
        must(preset.id==='mercury-tube-inverted-spill'&&preset.params.mode==='mercury-tube-tilt',
          'one-case retry may execute only mercury-tube-inverted-spill',{id:preset.id,mode:preset.params.mode});
        await runMercuryScenario(page,offline,preset,out);
      });
    }
    const browserDiagnosticsOk = errors.console.length === 0 && errors.page.length === 0 &&
      errors.failedResponses.length === 0 && errors.blockedExternalRequests.length === 0;
    result.scenarios.browserDiagnostics = {
      status: browserDiagnosticsOk ? 'PASS' : 'FAIL',
      consoleErrors: errors.console.length,
      pageErrors: errors.page.length,
      failedResponses: errors.failedResponses.length,
      blockedExternalRequests: errors.blockedExternalRequests.length
    };
    if (!browserDiagnosticsOk) failures.push({ case: 'browserDiagnostics', failure: errors });
    if (failures.length) {
      result.status = 'FAIL';
      result.failure = 'One or more isolated audit cases failed; later cases were still attempted. ' + JSON.stringify(failures);
      const error = new Error(result.failure);
      Object.defineProperty(error, 'auditResult', { value: result, configurable: true });
      throw error;
    }
    result.status = 'PASS';
    return result;
  } catch (error) {
    result.status = 'FAIL';
    result.failure = error instanceof Error ? error.stack ?? error.message : String(error);
    if (error instanceof Error) Object.defineProperty(error, 'auditResult', { value: result, configurable: true });
    throw error;
  } finally {
    await ctx.close();
  }
}

function startDistServer() {
  const dist = path.resolve('apps/web/dist');
  if (!fs.existsSync(path.join(dist, 'index.html'))) throw new Error('apps/web/dist/index.html missing. Build the approved public branch or pass --web-origin.');
  return new Promise((resolve, reject) => {
    const server = http.createServer((req, res) => {
      let pathname;
      try { pathname = decodeURIComponent(new URL(req.url ?? '/', 'http://127.0.0.1').pathname); }
      catch { res.writeHead(400).end('bad path'); return; }
      if (pathname === '/favicon.ico') { res.writeHead(204).end(); return; }
      const normalized = pathname.startsWith('/PhysForge/') ? pathname.slice('/PhysForge/'.length) : pathname;
      let rel = normalized.replace(/^\/+/, '');
      if (!rel || rel.endsWith('/')) rel += 'index.html';
      let file = path.resolve(dist, rel);
      const relative = path.relative(dist, file);
      if (relative.startsWith('..') || path.isAbsolute(relative)) { res.writeHead(403).end('outside dist'); return; }
      if (!fs.existsSync(file) || fs.statSync(file).isDirectory()) file = path.join(dist, 'index.html');
      res.writeHead(200, { 'Content-Type': mime[path.extname(file).toLowerCase()] ?? 'application/octet-stream', 'X-Content-Type-Options': 'nosniff' });
      fs.createReadStream(file).pipe(res);
    });
    server.once('error', reject);
    server.listen(DEFAULT_PORT, '127.0.0.1', () => resolve({ server, origin: 'http://127.0.0.1:' + DEFAULT_PORT }));
  });
}
try {
  if (!args['web-origin']) {
    server = await startDistServer();
    args['web-origin'] = server.origin;
  }
  const webOrigin = new URL(args['web-origin']);
  if (!/^https?:$/.test(webOrigin.protocol)) throw new Error('--web-origin must be http(s).');
  const executable = process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH?.trim();
  const launch = [executable ? { executablePath: executable } : null, { channel: 'chrome' }, { channel: 'msedge' }, {}].filter(Boolean);
  let lastError;
  for (const options of launch) {
    try { browser = await chromium.launch({ ...options, headless: true }); break; }
    catch (e) { lastError = e; }
  }
  if (!browser) throw new Error('Could not launch Chromium/Chrome/Edge: ' + String(lastError));
  const webUrl = new URL(args['web-origin']);
  webUrl.searchParams.set('model', MODEL);
  webUrl.searchParams.set('audit', 'direct-t01-stock-gap-inverted-retry');
  const hosts = [
    ['web', webUrl.href, webOrigin.origin],
    ['offline', pathToFileURL(offlineHtml).href, null]
  ];
  const failures = [];
  for (const [kind, target, origin] of hosts) {
    try { report.environments[kind] = await runEnvironment(browser, kind, target, origin); }
    catch (error) {
      const failure = error instanceof Error ? error.stack ?? error.message : String(error);
      report.environments[kind] = error instanceof Error && error.auditResult
        ? error.auditResult : { mode:kind,url:target,status:'FAIL',failure,scenarios:{} };
      failures.push({ mode:kind,failure });
    }
  }
  const web=report.environments.web?.scenarios??{},file=report.environments.offline?.scenarios??{};
  const parityRows=[];
  for(const preset of Object.values(PRESETS)){
    const w=web[preset.id],f=file[preset.id];
    const project=row=>row?.status==='PASS'?(preset.params.mode==='mercury-tube-tilt'
      ?{baseline:row.baselinePhysical,scalar:row.scalarEdit?.physical,angle:row.nativeAngle?.physical}
      :{baseline:row.baselinePhysical,oneStroke:row.oneStrokeEdit?.physical}):null;
    const wp=project(w),fp=project(f),same=Boolean(wp&&fp&&JSON.stringify(wp)===JSON.stringify(fp));
    parityRows.push({preset:preset.id,web:Boolean(w),offline:Boolean(f),numericsIdentical:same,
      webPhysical:wp,offlinePhysical:fp});
    if(!same)failures.push({mode:'cross-host',case:preset.id,failure:'web and standalone physical output series did not match exactly'});
  }
  report.crossHostNumericalParity={status:parityRows.every(x=>x.numericsIdentical)?'PASS':'FAIL',rows:parityRows};
  if (failures.length) {
    report.status = 'FAIL';
    report.failure = 'Per-host/cross-host result capture complete; one or more scoped audits failed. ' + JSON.stringify(failures);
    runError = new Error(report.failure);
  } else report.status = 'PASS';
} catch (error) {
  runError = error;
  report.status = 'FAIL';
  report.failure = error instanceof Error ? error.stack ?? error.message : String(error);
} finally {
  report.completedAt = new Date().toISOString();
  const file = path.join(OUT_DIR, 't01-inverted-retry-audit.json');
  fs.writeFileSync(file, JSON.stringify(report, null, 2));
  report.receipt = { path: file, sha256: hashFile(file), bytes: fs.statSync(file).size };
  console.log(JSON.stringify(report, null, 2));
  if (browser) await browser.close();
  if (server?.server) await new Promise(resolve => server.server.close(resolve));
}
if (runError) process.exitCode = 1;
