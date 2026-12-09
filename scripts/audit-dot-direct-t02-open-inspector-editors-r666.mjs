import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { isDeepStrictEqual } from 'node:util';
import { launchBrowser, startDistServer, selectPreset } from './visual-audit.mjs';

const SOURCE = process.env.GITHUB_SHA;
assert.match(SOURCE ?? '', /^[a-f0-9]{40}$/, 'exact checkout SHA required');
const MODEL = 'thermo-cycles-kinetic-md';
const WIDTH = 1024, HEIGHT = 768, DPR = 2;
const OUT = path.resolve('artifacts/dot-direct-t02-open-inspector-editors-r666');
const PINS = {
  'simulations/thermo-cycles-kinetic-md/plugin.ts': '5764fe664dabf104a7e9e2d504113b683d4699ca',
  'simulations/thermo-cycles-kinetic-md/presets.ts': '26f5992a91e2abe583b332399dad478ff8905d57',
  'apps/web/src/App.tsx': '474fb402dd40d8d87cb23c1f59dbfb0173e62480',
  'apps/web/src/store/useClassroomStore.ts': '4fd6cc3af64a23ca680c89a3ae60fd7134877d4b',
  'apps/web/src/components/SimulationStage.tsx': '93f8643189ac67289b023a465b6768d25eb6dd9b',
  'apps/web/src/components/DirectScalarControls.tsx': 'd945bda06657007561fe8df7c890d5403dbf86a3',
  'apps/web/src/components/RightControlPanel.tsx': 'c5e93d85ab46b2ac8a8898e209e775639122d23e',
  'apps/web/src/index.css': 'a50d601152c5f906aef2a2725f907eb4f9eb9ac1',
  'scripts/visual-audit.mjs': 'd16be8bfe52288d66dd30804c570b8ebee7d2c45',
  'scripts/audit-dot-direct-t02-views.mjs': '7831585c22adadf36cbbde4c201d499e22066f0f'
};
const CASES = [
  {
    preset: 'kinetic-md-300-maxwell',
    mode: 'kinetic-md-box',
    params: { mode:'kinetic-md-box', particleCountN:300, brownianPollen:true, seed:20261122, mdSpeedScale:1 },
    owner: 'md-ensemble-inputs',
    fields: ['particleCountN','brownianPollen']
  },
  {
    preset: 'carnot-ideal-cycle',
    mode: 'cycle-carnot',
    params: { mode:'cycle-carnot', molesN:1, tHotK:600, tColdK:300, compressionRatioV2OverV1:2.5 },
    owner: 'carnot-cycle-scalars',
    fields: ['compressionRatioV2OverV1','molesN']
  },
  {
    preset: 'rect-pv-thermo-cycle',
    mode: 'cycle-rect-pv',
    params: { mode:'cycle-rect-pv', molesN:1, tColdK:300, compressionRatioV2OverV1:2.2, rectPressureRatio:2 },
    owner: 'rect-cycle-scalars',
    fields: ['tColdK','compressionRatioV2OverV1','rectPressureRatio','molesN']
  }
];
const R639 = {
  source: 'f5a4f561f6ba8fcc4b4ca1fdea3531de07db7903',
  run: 48214490425,
  artifact: 16241239049,
  artifactZipSha256: '8dcebc5ba70c3d862fa40ba63ce6e52a1476fc4d3aa337bfedcb637cb4c948ea',
  reportSha256: 'a9f1245e3ea13aaeaa2e972aead8f8cc5e817f9f70de142d015394c3049dbb2e'
};
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const stableJson = value => Array.isArray(value) ? '[' + value.map(stableJson).join(',') + ']'
  : value && typeof value === 'object' ? '{' + Object.keys(value).sort().map(k => JSON.stringify(k) + ':' + stableJson(value[k])).join(',') + '}'
  : JSON.stringify(value);
const fingerprint = value => sha(Buffer.from(stableJson(value)));
const report = {
  schema: 'physforge.dot-direct.t02.open-inspector-local-editors-r666.v1',
  status: 'RUNNING',
  source: SOURCE,
  scope: 'Web-only native local editor reachability/readability while the actual right inspector remains open, 1024x768 CSS/DPR2. Three already-paired stocks only: one MD, one Carnot, one rectangular PV. No field edits/answer-setting, submit/Apply, drag, physics, play, step, or time advancement.',
  baseline: R639,
  viewport: { width: WIDTH, height: HEIGHT, deviceScaleFactor: DPR },
  sourcePins: {},
  cases: [],
  errors: [],
  externalRequests: []
};

function pinSources() {
  for (const [file, expected] of Object.entries(PINS)) {
    const actual = execFileSync('git', ['rev-parse', 'HEAD:' + file], { encoding:'utf8' }).trim();
    assert.equal(actual, expected, 'unreviewed pinned source: ' + file + ': ' + actual);
    report.sourcePins[file] = actual;
  }
}
function within(box) {
  return Boolean(box && box.x >= 0 && box.y >= 0 && box.width > 0 && box.height > 0 &&
    box.x + box.width <= WIDTH + 1 && box.y + box.height <= HEIGHT + 1);
}
async function thermalState(canvas) {
  const raw = await canvas.getAttribute('data-thermal-rendered');
  assert.ok(raw, 'model-owned T02 rendered state missing');
  return JSON.parse(raw);
}
async function ensureInspectorOpen(page) {
  const panel = page.getByTestId('right-control-panel');
  if (!(await panel.isVisible().catch(() => false))) {
    const toggle = page.getByTestId('rail-btn-parameters');
    assert.equal(await toggle.count(), 1, 'Web parameter rail button missing');
    assert.ok(await toggle.isVisible(), 'Web parameter rail button not visible');
    if (await toggle.getAttribute('aria-expanded') !== 'true') await toggle.click();
  }
  await panel.waitFor({ state:'visible' });
  const readouts = page.getByTestId('f02-readouts');
  await readouts.waitFor({ state:'visible' });
  return { panel, readouts };
}
async function readField(page, key, stateValue) {
  const input = page.getByTestId('direct-scalar-value-' + key);
  const count = await input.count();
  const visible = count === 1 && await input.isVisible();
  if (!visible) return { key, count, visible, status:'HOLD' };
  await input.scrollIntoViewIfNeeded();
  const box = await input.boundingBox();
  const info = await input.evaluate(el => {
    const label = el.labels?.[0] ?? null;
    const rect = node => {
      const r = node?.getBoundingClientRect();
      return r ? { x:r.x, y:r.y, width:r.width, height:r.height } : null;
    };
    const hit = (x,y) => {
      const node = document.elementFromPoint(x,y);
      return { tag:node?.tagName ?? null, testId:node?.getAttribute('data-testid') ?? null,
        text:(node?.textContent ?? '').trim().slice(0,120) };
    };
    let textRects=[];
    if (label) {
      const range=document.createRange();
      range.selectNodeContents(label);
      textRects=[...range.getClientRects()].map(r=>({x:r.x,y:r.y,width:r.width,height:r.height}));
    }
    const inputRect=el.getBoundingClientRect();
    const labelRect=rect(label);
    const inputCenter={x:inputRect.x+inputRect.width/2,y:inputRect.y+inputRect.height/2};
    const inputHit=hit(inputCenter.x,inputCenter.y);
    const labelTextHits=textRects.map(r=>hit(r.x+r.width/2,r.y+r.height/2));
    const labelCentersTopmost=textRects.length>0&&labelTextHits.length===textRects.length&&labelTextHits.every((h,i)=>{
      const r=textRects[i], node=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);
      return Boolean(label&&node&&(node===label||label.contains(node)));
    });
    return {
      type:el.type,
      value:el.type==='checkbox'?el.checked:el.value,
      labelText:label?.innerText?.trim() ?? null,
      inputRect:rect(el),
      labelRect,
      labelTextRects:textRects,
      inputHit,
      inputHitIsExact:inputHit.testId===el.getAttribute('data-testid'),
      labelTextHits,
      labelTextCentersTopmost:labelCentersTopmost
    };
  });
  const valueMatchesStock = info.type==='checkbox'
    ? info.value===stateValue
    : Number(info.value)===Number(stateValue);
  const inBounds = within(box) && within(info.labelRect);
  const status = visible && inBounds && valueMatchesStock && info.inputHitIsExact &&
    info.labelTextCentersTopmost ? 'PASS' : 'HOLD';
  return { key, count, visible, bounds:box, inBounds, stateValue, valueMatchesStock, ...info, status };
}

async function runCase(browser, origin, row) {
  const result = { preset:row.preset, mode:row.mode, owner:row.owner, fields:[], status:'HOLD', errors:[] };
  report.cases.push(result);
  const context = await browser.newContext({
    viewport:{width:WIDTH,height:HEIGHT}, deviceScaleFactor:DPR,
    locale:'zh-CN', serviceWorkers:'block'
  });
  const page = await context.newPage();
  page.setDefaultTimeout(12000);
  page.on('pageerror', error=>result.errors.push(error.message));
  page.on('request', request=>{
    if (/^https?:/.test(request.url())&&!request.url().startsWith(origin+'/')) {
      const url=request.url(); result.errors.push('external '+url); report.externalRequests.push(url);
    }
  });
  try {
    await page.goto(origin+'/PhysForge/?model='+MODEL+'&preset='+row.preset,{waitUntil:'domcontentloaded'});
    const option=page.locator('[data-testid="preset-select"] option[value="'+row.preset+'"]');
    await option.waitFor({state:'attached'});
    await selectPreset(page,row.preset,true);
    const canvas=page.getByTestId('simulation-canvas');
    await page.waitForFunction(({id,params})=>{
      const element=document.querySelector('[data-testid="'+id+'"]');
      const raw=element?.getAttribute('data-thermal-rendered');
      if(!raw)return false;
      const s=JSON.parse(raw);
      return s.outerTime===0&&Object.entries(params).every(([k,v])=>s[k]===v);
    },{id:'simulation-canvas',params:row.params});
    const before=await thermalState(canvas);
    assert.equal(before.mode,row.mode,'exact allowed stock mode mismatch');
    assert.equal(before.outerTime,0,'audit starts at stock initial state');
    result.initialStateSha256=fingerprint(before);
    const {panel,readouts}=await ensureInspectorOpen(page);
    result.inspectorOpenBefore=await panel.isVisible();
    result.readoutsVisibleBefore=await readouts.isVisible();
    result.viewport=await page.evaluate(()=>({width:innerWidth,height:innerHeight,dpr:devicePixelRatio}));
    assert.deepEqual(result.viewport,{width:WIDTH,height:HEIGHT,dpr:DPR});

    const ownerId='direct-scalar-'+row.owner;
    const owner=page.getByTestId(ownerId);
    await owner.waitFor({state:'visible'});
    assert.equal(await owner.getAttribute('aria-expanded'),'false','local owner must start closed');
    const ownerBox=await owner.boundingBox();
    result.owner={label:(await owner.innerText()).trim(),bounds:ownerBox,centerHit:null};
    assert.ok(within(ownerBox),'native local owner outside current viewport');
    const ownerCenter={x:ownerBox.x+ownerBox.width/2,y:ownerBox.y+ownerBox.height/2};
    result.owner.centerHit=await page.evaluate(({x,y})=>{
      const e=document.elementFromPoint(x,y);
      return {tag:e?.tagName??null,testId:e?.closest('[data-testid]')?.getAttribute('data-testid')??null};
    },ownerCenter);
    assert.equal(result.owner.centerHit.testId,ownerId,'actual owner center is not topmost with inspector open');

    await owner.click();
    await page.waitForFunction(id=>document.querySelector('[data-testid="'+id+'"]')?.getAttribute('aria-expanded')==='true',ownerId);
    result.editorOpened=true;
    assert.ok(await panel.isVisible(),'inspector closed while local editor opened');
    const values=Object.fromEntries(row.fields.map(key=>[key,before[key]]));
    for(const key of row.fields) result.fields.push(await readField(page,key,values[key]));
    const allFieldsPass=result.fields.length===row.fields.length&&result.fields.every(x=>x.status==='PASS');
    result.editorScreenshot=await (async()=>{
      const file=row.preset+'-inspector-open-local-editor.png';
      const bytes=await page.screenshot({path:path.resolve(OUT,file),animations:'disabled'});
      return {file,bytes:bytes.length,sha256:sha(bytes)};
    })();

    // One real Tab reaches the first field; Escape is sent from inside the editor.
    // No text/value is typed and the Apply/submit button is never activated.
    const editorFor=await owner.getAttribute('aria-controls');
    const popup=page.locator('[id='+JSON.stringify(editorFor)+']');
    const firstId=await popup.locator('input,select').first().getAttribute('data-testid');
    assert.ok(row.fields.some(f=>'direct-scalar-value-'+f===firstId),'the first actual native field belongs to this mode-specific owner');
    result.firstDOMField=firstId;
    await page.keyboard.press('Tab');
    result.keyboardFocus=await page.evaluate(()=>({
      tag:document.activeElement?.tagName??null,
      testId:document.activeElement?.getAttribute('data-testid')??null
    }));
    const firstFieldFocused=result.keyboardFocus.testId===firstId;
    await page.keyboard.press('Escape');
    await page.waitForFunction(id=>document.querySelector('[data-testid="'+id+'"]')?.getAttribute('aria-expanded')==='false',ownerId);
    result.editorClosedByEscape=true;
    result.focusReturnedToOwner=await page.evaluate(id=>document.activeElement?.getAttribute('data-testid')===id,ownerId);
    result.inspectorOpenAfter=await panel.isVisible();
    const after=await thermalState(canvas);
    result.finalStateSha256=fingerprint(after);
    result.stockStateUnchanged=isDeepStrictEqual(before,after);
    assert.ok(result.stockStateUnchanged,'editor open/Escape changed the exact static model/readout state');
    assert.ok(result.inspectorOpenAfter,'inspector did not remain open');
    assert.ok(result.focusReturnedToOwner,'Escape did not return focus to the closed object-local owner');
    result.status=allFieldsPass&&firstFieldFocused?'PASS_SCOPED_WEB_OPEN_INSPECTOR_FIELDS_REACHABLE':'HOLD';
    result.limits='No field edit, answer-setting, Apply, drag, play, step or time advance was performed.';
  } catch(error) {
    result.status='HOLD';
    result.error=String(error.stack||error);
    report.errors.push(row.preset+': '+(error?.message||String(error)));
  } finally {
    await context.close();
  }
}

async function main() {
  fs.mkdirSync(OUT,{recursive:true});
  pinSources();
  const {server,origin}=await startDistServer();
  const browser=await launchBrowser();
  try {
    const residual=CASES.filter(row=>row.preset!=='carnot-ideal-cycle');
    report.reusedCarnot='R667 already passed actual open-inspector Carnot; not replayed';
    for(const row of residual) await runCase(browser,origin,row);
    report.status=report.cases.length===residual.length&&report.cases.every(x=>x.status==='PASS_SCOPED_WEB_OPEN_INSPECTOR_FIELDS_REACHABLE')
      ? 'PASS_SCOPED_WEB_OPEN_INSPECTOR_FIELDS_REACHABLE' : 'HOLD';
  } finally {
    await browser.close();
    await new Promise(resolve=>server.close(resolve));
  }
}
main().catch(error=>{
  report.status='HOLD';
  report.error=String(error.stack||error);
  process.exitCode=1;
}).finally(()=>{
  fs.mkdirSync(OUT,{recursive:true});
  fs.writeFileSync(path.join(OUT,'report.json'),JSON.stringify(report,null,2));
  if(report.status==='HOLD') process.exitCode=1;
});
