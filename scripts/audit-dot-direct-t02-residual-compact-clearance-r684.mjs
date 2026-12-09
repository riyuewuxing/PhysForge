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
const OUT = path.resolve('artifacts/dot-direct-t02-residual-compact-clearance-r684');
const PINS = {
  'simulations/thermo-cycles-kinetic-md/plugin.ts': '45b7e7f18fde4bdc03a0ad2ee06eaa6369791d4f',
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
    preset: 'md-400-pollen',
    mode: 'kinetic-md-box',
    params: { mode:'kinetic-md-box', particleCountN:400, brownianPollen:true, seed:20261122, mdSpeedScale:1 },
    owner: 'md-ensemble-inputs',
    fields: ['particleCountN','brownianPollen'],
    lane: {left:22,top:458,right:202,bottom:547,editorWidth:168}
  },
  {
    preset: 'md-fast-sample',
    mode: 'kinetic-md-box',
    params: { mode:'kinetic-md-box', particleCountN:200, brownianPollen:false, seed:20261122, mdSpeedScale:2 },
    owner: 'md-ensemble-inputs',
    fields: ['particleCountN','brownianPollen'],
    lane: {left:22,top:458,right:202,bottom:547,editorWidth:168}
  },
  {
    preset: 'rect-pv-wide',
    mode: 'cycle-rect-pv',
    params: { mode:'cycle-rect-pv', molesN:1, tColdK:300, compressionRatioV2OverV1:4, rectPressureRatio:3 },
    owner: 'rect-cycle-scalars',
    fields: ['tColdK','compressionRatioV2OverV1','rectPressureRatio','molesN'],
    lane: {left:62,top:19,right:297,bottom:115,editorWidth:218}
  },
  {
    preset: 'carnot-crossed-reservoirs',
    mode: 'cycle-carnot',
    params: { mode:'cycle-carnot', molesN:1, tHotK:400, tColdK:450, compressionRatioV2OverV1:2.5 },
    owner: 'carnot-cycle-scalars',
    fields: [],
    closedOnly: true,
    status: 'invalid-cycle'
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
  schema: 'physforge.dot-direct.t02.residual-compact-clearance-r684.v1',
  status: 'RUNNING',
  source: SOURCE,
  scope: 'Web-only residual T02 compact-clearance check at 1024x768 CSS/DPR2. It does not repeat the three R681 rows. It checks the remaining paired MD400, MD-fast-sample, and wide rectangular-PV native editors while the inspector remains open; the crossed-reservoir Carnot row stays closed and checks only invalid-state honesty. No answer/value edits, Apply, drag, physics, play, step, or time advancement.',
  baseline: { r639:R639, r667:{source:'dac1e6f08cad0717afba965a3de9b918f1aa41ac',run:48218147768,artifact:16242909371,artifactZipSha256:'3daf34b5d0117f3a19029bb9cae411561afeba6381a80eed1665deb537afce97'}, r681:{source:'8e2b90acfc5efd451791791c940f65b0d2c76647',run:48220186948,artifact:16245745013,artifactZipSha256:'0cef1d2c9cd2b779ebf47cc116352db9fb516cf0bd995235045320600ebc2d82',reportSha256:'0ae182a928cc90289ec5380d074e458769d70acdd853df764403758c4b706ff9'}, r684:'b32da55dd3aacc3e2dd36660a75db8f6ec1dd8ce', reusedPriorCases:['kinetic-md-300-maxwell','carnot-ideal-cycle','rect-pv-thermo-cycle'] },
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

async function rawCanvasInkUnderEditor(canvas, editorBox) {
  return canvas.evaluate((node, box) => {
    const c=node,ctx=c.getContext('2d',{willReadFrequently:true});
    if(!ctx)return {status:'HOLD',reason:'2D canvas pixel readback unavailable'};
    const r=c.getBoundingClientRect(),sx=c.width/r.width,sy=c.height/r.height;
    const l=Math.max(0,Math.floor((box.x-r.left)*sx));
    const t=Math.max(0,Math.floor((box.y-r.top)*sy));
    const rr=Math.min(c.width,Math.ceil((box.x+box.width-r.left)*sx));
    const bb=Math.min(c.height,Math.ceil((box.y+box.height-r.top)*sy));
    if(!(rr>l&&bb>t))return {status:'HOLD',reason:'editor does not intersect the canvas'};
    const corners=[[4,4],[c.width-5,4],[4,c.height-5],[c.width-5,c.height-5]].map(([x,y])=>{
      const p=ctx.getImageData(Math.max(0,x),Math.max(0,y),1,1).data;return [p[0],p[1],p[2],p[3]];
    });
    const light=corners.every(p=>Math.min(p[0],p[1],p[2])>220);
    const dark=corners.every(p=>Math.max(p[0],p[1],p[2])<80);
    if(!light&&!dark)return {status:'HOLD',reason:'unclassified canvas background; fail closed',corners};
    const image=ctx.getImageData(l,t,rr-l,bb-t);let count=0,minX=rr-l,minY=bb-t,maxX=-1,maxY=-1;
    for(let y=0;y<bb-t;y++)for(let x=0;x<rr-l;x++){
      const i=(y*(rr-l)+x)*4,red=image.data[i],green=image.data[i+1],blue=image.data[i+2],alpha=image.data[i+3];
      const painted=alpha>0&&(light?Math.max(255-red,255-green,255-blue)>55:Math.max(red,green,blue)>55);
      if(painted){count++;minX=Math.min(minX,x);minY=Math.min(minY,y);maxX=Math.max(maxX,x);maxY=Math.max(maxY,y);}
    }
    return {status:count===0?'PASS_RAW_CANVAS_CLEAR':'HOLD_RAW_CANVAS_INK_UNDER_EDITOR',
      backgroundMode:light?'light':'dark',cssBounds:{x:box.x-r.left,y:box.y-r.top,width:box.width,height:box.height},
      canvasBacking:{width:c.width,height:c.height,scaleX:sx,scaleY:sy},corners,meaningfulPaintedPixels:count,
      inkBoundsPixels:count?{left:minX,top:minY,right:maxX,bottom:maxY}:null,
      rule:light?'distance from white >55':'RGB max >55; approved dark-background/dot texture remains below threshold'};
  },editorBox);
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
    const canvasBox=await canvas.boundingBox();
    assert.ok(canvasBox,'T02 canvas box missing');
    result.canvasBox=canvasBox;
    const canvasMatchesMeasured=within(canvasBox)&&Math.abs(canvasBox.x-53)<=1&&Math.abs(canvasBox.y-63)<=1&&
      Math.abs(canvasBox.width-971)<=1&&Math.abs(canvasBox.height-705)<=1;
    assert.ok(canvasMatchesMeasured,'only the measured 971x705 canvas at page offset 53,63 is covered by this candidate');
    const ownerBox=await owner.boundingBox();
    result.expectedLane=row.lane;
    result.owner={label:(await owner.innerText()).trim(),bounds:ownerBox,centerHit:null};
    assert.ok(within(ownerBox),'native local owner outside current viewport');
    const ownerCenter={x:ownerBox.x+ownerBox.width/2,y:ownerBox.y+ownerBox.height/2};
    result.owner.centerHit=await page.evaluate(({x,y})=>{
      const e=document.elementFromPoint(x,y);
      return {tag:e?.tagName??null,testId:e?.closest('[data-testid]')?.getAttribute('data-testid')??null};
    },ownerCenter);
    assert.equal(result.owner.centerHit.testId,ownerId,'actual owner center is not topmost with inspector open');

    if(row.closedOnly) {
      assert.equal(await owner.getAttribute('aria-expanded'),'false','crossed-reservoir owner must remain closed');
      const statusNode=page.getByTestId('f02-status');
      await statusNode.waitFor({state:'visible'});
      result.invalidStatusText=(await statusNode.innerText()).trim();
      assert.ok(result.invalidStatusText.includes('无有效热机循环')&&result.invalidStatusText.includes('保留输入'),
        'crossed-reservoir stock must visibly remain invalid and preserve authored inputs');
      const eta=page.getByTestId('f02-efficiencyPct');
      result.efficiencyReadoutCount=await eta.count();
      result.efficiencyVisible=result.efficiencyReadoutCount===1&&await eta.isVisible();
      assert.ok(!result.efficiencyVisible,'invalid cycle must not expose a fabricated efficiency value');
      const closedState=await thermalState(canvas);
      result.closedOwnerStateSha256=fingerprint(closedState);
      assert.ok(isDeepStrictEqual(before,closedState),'closed owner/status observation changed physical state');
      result.closedOnly=true;
      result.editorOpened=false;
      result.invalidOwnerScreenshot=await (async()=>{
        const file=row.preset+'-closed-owner-invalid-status.png';
        const bytes=await page.screenshot({path:path.resolve(OUT,file),animations:'disabled'});
        return {file,bytes:bytes.length,sha256:sha(bytes)};
      })();
      result.status='PASS_SCOPED_T02_CROSSED_CARNOT_CLOSED_HONEST';
      result.limits='Owner was not opened; no valid geometry was forced; no edit/apply/drag/play/step/time advance.';
      return;
    }

    await owner.click();
    await page.waitForFunction(id=>document.querySelector('[data-testid="'+id+'"]')?.getAttribute('aria-expanded')==='true',ownerId);
    result.editorOpened=true;
    assert.ok(await panel.isVisible(),'inspector closed while local editor opened');
    const controlId=await owner.getAttribute('aria-controls');
    const editor=page.locator('[id="'+controlId+'"]');
    await editor.waitFor({state:'visible'});
    const editorBox=await editor.boundingBox();
    assert.ok(editorBox,'expanded object-local editor has no box');
    const localEditor={x:editorBox.x-canvasBox.x,y:editorBox.y-canvasBox.y,width:editorBox.width,height:editorBox.height};
    result.editor={bounds:editorBox,localBounds:localEditor,scrollHeight:await editor.evaluate(el=>el.scrollHeight),
      clientHeight:await editor.evaluate(el=>el.clientHeight),scrollTop:await editor.evaluate(el=>el.scrollTop)};
    const laneFit=localEditor.x>=row.lane.left-1&&localEditor.y>=row.lane.top-1&&
      localEditor.x+localEditor.width<=row.lane.right+1&&localEditor.y+localEditor.height<=row.lane.bottom+1&&
      localEditor.width>=row.lane.editorWidth-2;
    result.editorWithinMeasuredBlankLane=laneFit;
    assert.ok(laneFit,'expanded editor exceeds its model-specific blank lane');
    result.rawCanvasUnderEditor=await rawCanvasInkUnderEditor(canvas,editorBox);
    assert.equal(result.rawCanvasUnderEditor.status,'PASS_RAW_CANVAS_CLEAR','physical drawing/axis pixels remain underneath the expanded native editor');
    const values=Object.fromEntries(row.fields.map(key=>[key,before[key]]));
    for(const key of row.fields) {
      const input=page.getByTestId('direct-scalar-value-'+key);
      await input.scrollIntoViewIfNeeded();
      result.fields.push(await readField(page,key,values[key]));
    }
    result.everyFieldWasVisited=result.fields.length===row.fields.length&&result.fields.every(x=>x.status==='PASS');
    await editor.evaluate(el=>{el.scrollTop=0;});
    const allFieldsPass=result.fields.length===row.fields.length&&result.fields.every(x=>x.status==='PASS');
    result.editorScreenshot=await (async()=>{
      const file=row.preset+'-inspector-open-local-editor.png';
      const bytes=await page.screenshot({path:path.resolve(OUT,file),animations:'disabled'});
      return {file,bytes:bytes.length,sha256:sha(bytes)};
    })();

    // Scroll only the native editor to expose fields; Tab focuses the first field, then Escape closes.
    // No text/value is typed and the Apply/submit button is never activated.
    const editorFor=await owner.getAttribute('aria-controls');
    const firstControl=page.locator('[id='+JSON.stringify(editorFor)+']').locator('input,select').first();
    const firstId=await firstControl.getAttribute('data-testid');
    assert.ok(row.fields.some(f=>'direct-scalar-value-'+f===firstId),'first actual native field belongs to this owner');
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
    result.status=allFieldsPass&&firstFieldFocused&&result.editorWithinMeasuredBlankLane&&result.rawCanvasUnderEditor?.status==='PASS_RAW_CANVAS_CLEAR'?'PASS_SCOPED_T02_COMPACT_EDITOR_CLEARANCE':'HOLD';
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
    for(const row of CASES) await runCase(browser,origin,row);
    const allowed=new Set(['PASS_SCOPED_T02_COMPACT_EDITOR_CLEARANCE','PASS_SCOPED_T02_CROSSED_CARNOT_CLOSED_HONEST']);
    report.status=report.cases.length===CASES.length&&report.cases.every(x=>allowed.has(x.status))
      ? 'PASS_SCOPED_T02_RESIDUAL_COMPACT_CLEARANCE' : 'HOLD';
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
