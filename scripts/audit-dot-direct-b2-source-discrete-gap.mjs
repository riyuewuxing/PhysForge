#!/usr/bin/env node
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { launchBrowser, startDistServer } from './visual-audit.mjs';

const MODEL = 'builder-circuit-mna';
const SERIES_PRESET = 'series-parallel-branches';
const RC_PRESET = 'rc-charging-curve';
const VIEWPORT = { width: 1440, height: 900 };
const OUT = path.resolve(process.env.PF_B2_SOURCE_SWITCH_OUT || 'artifacts/dot-direct-b2-source-discrete-gap');
const SERIES_FILE = path.join(OUT, 'singlefile', 'b2-series-parallel.html');
const RC_FILE = path.join(OUT, 'singlefile', 'b2-rc-charging.html');
const DIST = path.resolve('apps/web/dist');
const arg = process.argv[2] || 'both';
const SWITCH_ONLY = arg.startsWith('rc-');
const mode = SWITCH_ONLY ? arg.slice(3) : arg;
if (!['both', 'web', 'offline'].includes(mode)) {
  throw new Error('usage: node scripts/audit-dot-direct-b2-source-discrete-gap.mjs [web|offline|both|rc-both|rc-web|rc-offline]');
}
const HOSTS = mode === 'both' ? ['web', 'offline'] : [mode];
const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');
const close = (actual, expected, label, tol = 2e-6) => {
  assert.ok(Number.isFinite(actual) && Number.isFinite(expected) &&
    Math.abs(actual - expected) <= tol * Math.max(1, Math.abs(expected)),
  label + ': expected ' + expected + ', observed ' + actual);
};
const ids = file => ({
  canvas: file ? 'sf-canvas' : 'simulation-canvas',
  panel: file ? 'sf-parameter-panel' : 'right-control-panel',
  params: key => (file ? 'sf-param-' : 'param-slider-') + key,
  directGroup: group => 'direct-scalar-' + group,
  directValue: key => 'direct-scalar-value-' + key
});
const report = {
  task: SWITCH_ONLY ? 'B2 actual RC charge→discharge native switch only; source E/r and playback guard deliberately NOT_RUN in this continuation.' : 'B2 source E/r object-local control and genuine RC charge→discharge discrete-switch transition; scoped only.',
  model: MODEL,
  viewport: { ...VIEWPORT, dpr: 1, hasTouch: true, isMobile: false },
  sourceRevision: process.env.GITHUB_SHA || 'UNKNOWN',
  scope: {
    webAndDisconnectedFile: HOSTS,
    sourceRole: SWITCH_ONLY ? 'NOT_RUN; source E/r readbacks, physics oracle, and playback guard were explicitly excluded from this switch-only continuation.' : { preset: SERIES_PRESET, group: 'circuit-source', keys: ['emf', 'internalR'], anchorWorld: { x: -1.70, y: 0 },
      edits: { emf: { from: 12, to: 14, min: 0, max: 24, step: 1 }, internalR: { from: 2, to: 3, min: 0, max: 5, step: 0.1 } } },
    sourceOracle: SWITCH_ONLY ? 'NOT_RUN' : 'series-parallel-dynamic with fixed R1=4Ω, R2=6Ω, Rp=3Ω; independently recompute total/branch currents, source-terminal voltage, source power balance at t=0',
    rcSwitch: { fromPreset: RC_PRESET, input: 'actual native inspector switchClosed checkbox with host-specific exact visible caption and trusted touch', caption: { web: '充电初态（取消为放电；重置时间）', offline: '充电初态 / 二极管（取消：放电初态 / 灯泡）' }, to: 'open-source RC discharge', expectedAtReset: 'Vc=E; Ic=-E/R1; sourceCurrent=0; source terminal=0; source E/r omitted; only R1/C local group remains' },
    guard: SWITCH_ONLY ? 'NOT_RUN in this switch-only continuation; see prior source-role receipt.' : 'source scalar group editable only at the true paused reset epoch; verify group absent during playback and hidden after pause at t>0',
    hardware: 'NOT_RUN; Chromium Playwright trusted touch only',
    strictFullModelAcceptance: 'NOT_RUN'
  },
  fixtures: {},
  rows: [],
  pageErrors: [],
  consoleErrors: [],
  externalRequests: [],
  failedRequests: [],
  failedResponses: [],
  images: [],
  status: 'HOLD'
};
fs.mkdirSync(path.dirname(SERIES_FILE), { recursive: true });
fs.mkdirSync(path.dirname(RC_FILE), { recursive: true });

async function installTrace(page) {
  await page.evaluate(() => {
    window.__pfB2SourceSwitchTrace = [];
    const types = ['pointerdown','pointerup','pointercancel','gotpointercapture','lostpointercapture',
      'touchstart','touchend','touchcancel','click','focusin','input','change'];
    for (const type of types) document.addEventListener(type, event => {
      const target = event.target;
      const control = target?.closest?.('button,input,select,[role="button"]') || target;
      window.__pfB2SourceSwitchTrace.push({
        type, trusted: Boolean(event.isTrusted), pointerType: event.pointerType || null,
        pointerId: Number.isFinite(event.pointerId) ? event.pointerId : null,
        targetTestId: target?.closest?.('[data-testid]')?.getAttribute('data-testid') || target?.getAttribute?.('data-testid') || null,
        controlTestId: control?.getAttribute?.('data-testid') || null,
        controlTag: control?.tagName || null,
        controlText: String(control?.innerText || control?.value || '').trim(),
        time: Number(event.timeStamp)
      });
    }, true);
  });
}
async function traceSince(page, start) {
  return page.evaluate(index => window.__pfB2SourceSwitchTrace.slice(index), start);
}
async function tap(page, locator, expected, row, phase) {
  const box = await locator.boundingBox();
  assert.ok(box && box.width > 0 && box.height > 0, phase + ' target has a measured visible box');
  const point = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  assert.ok(point.x >= 0 && point.y >= 0 && point.x < VIEWPORT.width && point.y < VIEWPORT.height,
    phase + ' target center is in the viewport');
  const hit = await page.evaluate(({ x, y }) => {
    const node = document.elementFromPoint(x, y);
    const control = node?.closest?.('button,input,select,[role="button"]') || node;
    return { nodeTestId: node?.closest?.('[data-testid]')?.getAttribute('data-testid') || node?.getAttribute?.('data-testid') || null,
      controlTestId: control?.getAttribute?.('data-testid') || null, controlTag: control?.tagName || null };
  }, point);
  if (expected.testId) assert.ok(hit.nodeTestId === expected.testId || hit.controlTestId === expected.testId,
    phase + ' elementFromPoint hits the exact native control: ' + JSON.stringify(hit));
  if (expected.tag) assert.equal(hit.controlTag, expected.tag,
    phase + ' elementFromPoint reaches the intended native type: ' + JSON.stringify(hit));
  const start = await page.evaluate(() => window.__pfB2SourceSwitchTrace.length);
  await page.touchscreen.tap(point.x, point.y);
  const events = await traceSince(page, start);
  const matches = event => expected.testId
    ? event.targetTestId === expected.testId || event.controlTestId === expected.testId
    : event.controlTag === expected.tag;
  const down = events.find(event => event.type === 'pointerdown' && event.trusted && event.pointerType === 'touch' && matches(event));
  const up = events.find(event => event.type === 'pointerup' && event.trusted && event.pointerType === 'touch' && matches(event));
  const click = events.find(event => event.type === 'click' && event.trusted && matches(event));
  assert.ok(down && up && down.pointerId === up.pointerId && click,
    phase + ' creates trusted native pointerdown/up/click on the intended control: ' + JSON.stringify(events));
  const touchStart = events.find(event => event.type === 'touchstart' && event.trusted && matches(event));
  const touchEnd = events.find(event => event.type === 'touchend' && event.trusted && matches(event));
  assert.ok(touchStart && touchEnd, phase + ' creates trusted TouchEvent start/end');
  row.actions.push({ phase, box, point, hit, expected, down, up, click, touchStart, touchEnd });
  return { box, point, hit, events };
}
async function stateOf(page, file) {
  const canvas = page.getByTestId(ids(file).canvas);
  return canvas.evaluate(el => ({
    state: JSON.parse(el.dataset.b2Rendered || 'null'),
    view: JSON.parse(el.dataset.b2View || 'null'),
    rect: el.getBoundingClientRect().toJSON()
  }));
}
async function takeShot(page, host, name, row) {
  const file = path.join(OUT, host + '-' + name + '.png');
  const bytes = await page.screenshot({ path: file, animations: 'disabled' });
  const item = { name: path.basename(file), bytes: bytes.length, sha256: sha256(bytes),
    width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20) };
  assert.equal(item.width, VIEWPORT.width, 'screenshot actual width');
  assert.equal(item.height, VIEWPORT.height, 'screenshot actual height');
  report.images.push(item);
  row.images.push(item);
}
async function visibleTarget(locator, label) {
  await locator.waitFor({ state: 'visible' });
  assert.equal(await locator.isVisible(), true, label + ' is visible');
  return locator;
}
async function openPanel(page, file, row) {
  const panel = page.getByTestId(ids(file).panel);
  if (await panel.isVisible().catch(() => false)) return { visible: true, path: 'already open' };
  if (file) {
    const toggle = await visibleTarget(page.getByTestId('sf-toggle-parameters'), 'actual standalone parameter toggle');
    await tap(page, toggle, { testId: 'sf-toggle-parameters', tag: 'BUTTON' }, row, 'open standalone inspector');
    await panel.waitFor({ state: 'visible' });
    return { visible: true, path: 'sf-toggle-parameters' };
  }
  const menuToggle = await visibleTarget(page.getByTestId('btn-tools-menu'), 'actual Web tools menu');
  await tap(page, menuToggle, { testId: 'btn-tools-menu', tag: 'BUTTON' }, row, 'open Web tools menu');
  const menu = page.getByTestId('tools-menu');
  await menu.waitFor({ state: 'visible' });
  const open = await visibleTarget(menu.getByTestId('btn-tools-parameter-panel'), 'actual Web parameter-panel command');
  await tap(page, open, { testId: 'btn-tools-parameter-panel', tag: 'BUTTON' }, row, 'open Web inspector');
  await panel.waitFor({ state: 'visible' });
  return { visible: true, path: 'btn-tools-menu → btn-tools-parameter-panel' };
}
async function closePanel(page, file, row) {
  const panel = page.getByTestId(ids(file).panel);
  if (!await panel.isVisible().catch(() => false)) return;
  const control = file
    ? page.getByTestId('sf-toggle-parameters')
    : page.getByTestId('btn-close-parameter-panel');
  await visibleTarget(control, file ? 'standalone close/toggle' : 'Web close inspector');
  await tap(page, control, { testId: file ? 'sf-toggle-parameters' : 'btn-close-parameter-panel', tag: 'BUTTON' },
    row, file ? 'close standalone inspector' : 'close Web inspector');
  if (file) await panel.waitFor({ state: 'hidden' });
  else await panel.waitFor({ state: 'detached' });
}
async function choosePreset(page, preset, row) {
  const selector = await visibleTarget(page.getByTestId('preset-select'), 'actual visible Web preset selector');
  await selector.selectOption(preset);
  assert.equal(await selector.inputValue(), preset, 'actual preset selector now names ' + preset);
  row.presetSelections.push({ preset, control: 'visible native preset-select' });
}
async function readParam(page, file, key) {
  const input = await visibleTarget(page.getByTestId(ids(file).params(key)), 'actual inspector input ' + key);
  return Number(await input.inputValue());
}
async function readFrame(page, file, row, phase) {
  const frame = await stateOf(page, file);
  assert.ok(frame.state && frame.view && frame.rect.width > 0, phase + ' actual B2 rendered frame/camera exists');
  return frame;
}
function seriesOracle(E, r, R1, R2, Rp) {
  const parallel = R2 * Rp / (R2 + Rp);
  const current = E / (r + R1 + parallel);
  const terminal = E - r * current;
  const parallelVoltage = current * parallel;
  const branch1 = parallelVoltage / R2;
  const branch2 = parallelVoltage / Rp;
  const loss = r * current ** 2 + R1 * current ** 2 + R2 * branch1 ** 2 + Rp * branch2 ** 2;
  return { parallel, current, terminal, parallelVoltage, branch1, branch2,
    outputPower: terminal * current, sourcePower: E * current, resistorLoss: loss };
}
async function checkSeriesOracle(page, file, row, label, E = 14, r = 3) {
  const frame = await readFrame(page, file, row, label);
  const s = frame.state, e = seriesOracle(E, r, 4, 6, 3);
  assert.equal(s.topology, 'series-parallel-dynamic', label + ' selected series-parallel mode');
  close(s.t, 0, label + ' source scalar edits remain reset-only');
  assert.equal(s.solutionDefined, 1, label + ' finite classroom solution');
  close(s.totalCurrent, e.current, label + ' independent series/parallel total current');
  close(s.terminalVoltage, e.terminal, label + ' independent source terminal voltage');
  close(s.branchCurrent1, e.branch1, label + ' independent R2 branch current');
  close(s.branchCurrent2, e.branch2, label + ' independent Rp branch current');
  close(s.branchCurrent1 + s.branchCurrent2, s.totalCurrent, label + ' independent node KCL');
  close(s.outputPower, e.outputPower, label + ' independent source terminal output');
  close(e.sourcePower, e.resistorLoss, label + ' independent source-to-resistor power balance');
  return { actual: { topology:s.topology,t:s.t,totalCurrent:s.totalCurrent,terminalVoltage:s.terminalVoltage,
    branchCurrent1:s.branchCurrent1,branchCurrent2:s.branchCurrent2,outputPower:s.outputPower },
    expected:e, params:{emf:14,internalR:3,r1:4,r2:6,sliderR:3} };
}
async function editSourceScalar(page, file, row, key, from, value, schema) {
  const groupId = 'circuit-source';
  const chip = await visibleTarget(page.getByTestId(ids(file).directGroup(groupId)), 'object-local source E/r chip');
  assert.match((await chip.innerText()).trim(), /电源/, 'visible group is semantically named for the circuit source');
  const rect = await chip.boundingBox();
  const opened = await tap(page, chip, { testId: ids(file).directGroup(groupId), tag:'BUTTON' }, row, 'open source group before ' + key);
  const input = await visibleTarget(page.getByTestId(ids(file).directValue(key)), 'native source field ' + key);
  const attrs = await input.evaluate(el => ({tag:el.tagName,type:el.type,min:el.min,max:el.max,step:el.step,value:el.value}));
  assert.equal(attrs.tag, 'INPUT', key + ' direct editor uses real input');
  assert.equal(attrs.type, 'number', key + ' direct editor is native numeric input');
  close(Number(attrs.min), schema.min, key + ' native schema min', 1e-9);
  close(Number(attrs.max), schema.max, key + ' native schema max', 1e-9);
  close(Number(attrs.step), schema.step, key + ' native schema step', 1e-9);
  close(Number(attrs.value), from, key + ' opens with exact stock parameter');
  const editorBox = await input.boundingBox();
  await tap(page, input, {testId:ids(file).directValue(key),tag:'INPUT'}, row, 'focus source numeric input ' + key);
  await page.keyboard.press('Control+A');
  await page.keyboard.type(String(value));
  assert.equal(await input.evaluate(el => el.checkValidity()), true, key + ' typed value satisfies native schema validity');
  close(Number(await input.inputValue()), value, key + ' keyboard entry exact');
  const form = input.locator('xpath=..');
  const apply = await visibleTarget(form.getByRole('button',{name:'应用',exact:true}), key + ' actual apply control');
  await tap(page, apply, {tag:'BUTTON'}, row, 'apply source ' + key);
  const frame = await readFrame(page, file, row, 'after ' + key);
  close(frame.state.t, 0, key + ' remains at true initial epoch after edit');
  row.sourceEdits.push({key,from,value,schema,chipRect:rect,editorRect:editorBox,attrs,open:opened});
}
async function checkPlaybackGuards(page, file, row) {
  const runLocator = page.getByRole('button',{name:'运行',exact:true});
  const visibleRun = await firstVisible(runLocator);
  await tap(page,visibleRun,{tag:'BUTTON'},row,'start B2 source-mode playback');
  await page.waitForFunction(({canvasId})=>{
    const el=document.querySelector('[data-testid="'+canvasId+'"]');
    const state=JSON.parse(el?.dataset.b2Rendered||'null');
    return state&&Number(state.t)>0;
  },{canvasId:ids(file).canvas},{timeout:10000});
  const playFrame=await stateOf(page,file);
  assert.ok(playFrame.state.t>0,'playback genuinely advanced beyond reset epoch');
  const sourceDuringPlay=page.getByTestId(ids(file).directGroup('circuit-source'));
  const visibleWhilePlaying=await sourceDuringPlay.isVisible().catch(()=>false);
  assert.equal(visibleWhilePlaying,false,'initial-only source scalar group is unavailable while playing');
  row.playGuard={duringPlay:{t:playFrame.state.t,chipCount:await sourceDuringPlay.count(),chipVisible:visibleWhilePlaying}};
  const pauseLocator=page.getByRole('button',{name:'暂停',exact:true});
  const visiblePause=await firstVisible(pauseLocator);
  await tap(page,visiblePause,{tag:'BUTTON'},row,'pause B2 source-mode playback');
  await page.waitForTimeout(180);
  const paused=await stateOf(page,file);
  assert.ok(paused.state.t>0,'pause remains at the advanced nonzero epoch rather than silently resetting');
  const sourceAfterPause=page.getByTestId(ids(file).directGroup('circuit-source'));
  const pausedVisible=await sourceAfterPause.isVisible().catch(()=>false);
  assert.equal(pausedVisible,false,'initial-only source scalar group stays unavailable after pause at t>0');
  row.playGuard.afterPause={t:paused.state.t,chipCount:await sourceAfterPause.count(),chipVisible:pausedVisible};
  return paused.state.t;
}
async function ensureSwitchDetails(page,file,row) {
  const panel = page.getByTestId(ids(file).panel);
  await panel.waitFor({state:'visible'});
  const disclosures = panel.locator('details').filter({hasText:'更多参数与图层'});
  if(file){
    assert.equal(await disclosures.count(),0,'standalone inspector uses separate native checkbox rows and has no 更多参数与图层 disclosure');
    if(row)row.parameterDisclosure={host:'offline',status:'NOT_APPLICABLE; standalone inspector has separate native checkbox rows'};
    return null;
  }
  assert.equal(await disclosures.count(),1,'one authored Web 更多参数与图层 details disclosure');
  const disclosure = disclosures.first();
  const summary = disclosure.locator('summary').first();
  const summaryText = (await summary.innerText()).trim();
  assert.ok(summaryText.includes('更多参数与图层'),'use the actual authored disclosure summary');
  const wasOpen = await disclosure.evaluate(el=>el.open);
  if(row && !row.parameterDisclosure) row.parameterDisclosure = {
    host:row.host,summary:summaryText,originallyOpen:wasOpen,openedByAudit:!wasOpen,
    openAfter:wasOpen,openCount:0
  };
  if(!wasOpen){
    await tap(page,summary,{tag:'SUMMARY'},row,'open actual 更多参数与图层 disclosure');
    assert.equal(await disclosure.evaluate(el=>el.open),true,'native authored disclosure is open');
    if(row?.parameterDisclosure){row.parameterDisclosure.openAfter=true;row.parameterDisclosure.openCount++;}
  }
  return disclosure;
}
async function switchCaptionAssociation(page,file) {
  const panelId = ids(file).panel;
  const caption = file ? '充电初态 / 二极管（取消：放电初态 / 灯泡）' : '充电初态（取消为放电；重置时间）';
  return page.evaluate(({panelId,caption})=>{
    const normalize=value=>String(value||'').replace(/\s+/g,' ').trim();
    const visible=el=>{
      if(!el)return false;
      const r=el.getBoundingClientRect(),s=getComputedStyle(el);
      return s.display!=='none'&&s.visibility!=='hidden'&&r.width>0&&r.height>0;
    };
    const panel=document.querySelector('[data-testid="'+panelId+'"]');
    if(!panel)return {panelMissing:true,caption,details:null,allCaptionCount:0,visibleCaptionCount:0,allInputCount:0,candidates:[]};
    const disclosure=Array.from(panel.querySelectorAll('details')).find(el=>
      normalize(el.querySelector('summary')?.innerText).includes('更多参数与图层'));
    const allCaptionNodes=Array.from(panel.querySelectorAll('*')).filter(el=>normalize(el.textContent)===caption);
    const captionNodes=allCaptionNodes.filter(el=>normalize(el.innerText)===caption&&visible(el));
    const allInputs=Array.from(panel.querySelectorAll('input[type="checkbox"]'));
    const candidates=[];
    for(const captionNode of captionNodes){
      let scope=captionNode;
      while(scope&&scope!==panel){
        const inputs=Array.from(scope.querySelectorAll('input[type="checkbox"]'));
        if(inputs.length>1)break;
        if(inputs.length===1){
          const input=inputs[0],cr=captionNode.getBoundingClientRect(),ir=input.getBoundingClientRect(),fr=scope.getBoundingClientRect();
          candidates.push({index:allInputs.indexOf(input),type:input.type,checked:input.checked,
            caption,captionTag:captionNode.tagName,
            captionRect:{x:cr.x,y:cr.y,width:cr.width,height:cr.height},
            inputRect:{x:ir.x,y:ir.y,width:ir.width,height:ir.height},
            fieldRect:{x:fr.x,y:fr.y,width:fr.width,height:fr.height},
            fieldTag:scope.tagName,fieldClass:String(scope.className||'').slice(0,160),
            fieldText:normalize(scope.innerText).slice(0,240),
            fieldCheckboxCount:inputs.length,captionVisible:visible(captionNode),inputVisible:visible(input)});
          break;
        }
        scope=scope.parentElement;
      }
    }
    const unique=new Map();
    for(const candidate of candidates)if(candidate.index>=0&&!unique.has(candidate.index))unique.set(candidate.index,candidate);
    return {panelMissing:false,caption,
      details:disclosure?{open:disclosure.open,summary:normalize(disclosure.querySelector('summary')?.innerText)}:null,
      allCaptionCount:allCaptionNodes.length,visibleCaptionCount:captionNodes.length,
      allInputCount:allInputs.length,candidates:Array.from(unique.values())};
  },{panelId,caption});
}
async function scrollEvidence(locator) {
  return locator.evaluate(el=>{
    const scrollables=[];
    for(let node=el;node&&node.nodeType===1;node=node.parentElement){
      const style=getComputedStyle(node);
      const max=node.scrollHeight-node.clientHeight;
      if(max>1&&/(auto|scroll|overlay)/.test(style.overflowY)){
        scrollables.push({tag:node.tagName,id:node.id||null,testId:node.getAttribute('data-testid'),
          className:String(node.className||'').slice(0,140),scrollTop:node.scrollTop,maxScrollTop:max,
          clientHeight:node.clientHeight,scrollHeight:node.scrollHeight,overflowY:style.overflowY});
      }
    }
    return {windowScrollY:window.scrollY,scrollables};
  });
}
async function discoverChargeSwitch(page,file,row) {
  const caption=file?'充电初态 / 二极管（取消：放电初态 / 灯泡）':'充电初态（取消为放电；重置时间）';
  const disclosure=await ensureSwitchDetails(page,file,row);
  let association=await switchCaptionAssociation(page,file);
  assert.equal(association.panelMissing,false,'actual host parameter pane is present');
  if(file)assert.equal(association.details,null,'standalone inspector is not gated on a Web-only details disclosure');
  else assert.equal(association.details?.open,true,'actual Web 更多参数与图层 details is open');
  assert.equal(association.candidates.length,1,
    'exact visible charge caption maps through its smallest one-checkbox row to one native checkbox: '+JSON.stringify(association));
  let match=association.candidates[0];
  assert.equal(match.type,'checkbox','charge/discharge switch is an actual native checkbox');
  assert.ok(match.inputVisible&&match.captionVisible,'actual charge caption and associated switch are rendered');
  const inputs=page.getByTestId(ids(file).panel).locator('input[type="checkbox"]');
  const locator=inputs.nth(match.index);
  const boundsBefore=await locator.boundingBox();
  const scrollBefore=await scrollEvidence(locator);
  await locator.scrollIntoViewIfNeeded();
  const bounds=await locator.boundingBox();
  const viewport=await page.evaluate(()=>({width:innerWidth,height:innerHeight,scrollY:scrollY}));
  assert.ok(await locator.isVisible()&&bounds&&bounds.width>0&&bounds.height>0&&
    bounds.x>=-1&&bounds.y>=-1&&bounds.x+bounds.width<=viewport.width+1&&bounds.y+bounds.height<=viewport.height+1,
  'actual native charge switch is scrolled into viewport: '+JSON.stringify({boundsBefore,bounds,viewport,scrollBefore}));
  const scrollAfter=await scrollEvidence(locator);
  if(boundsBefore&&(boundsBefore.x < -1 || boundsBefore.y < -1 || boundsBefore.x+boundsBefore.width>viewport.width+1 ||
      boundsBefore.y+boundsBefore.height>viewport.height+1)){
    const moved=scrollBefore.windowScrollY!==scrollAfter.windowScrollY||
      scrollBefore.scrollables.some((item,index)=>item.scrollTop!==scrollAfter.scrollables[index]?.scrollTop);
    assert.ok(moved,'out-of-viewport switch required a real containing scroll operation: '+
      JSON.stringify({scrollBefore,scrollAfter,boundsBefore,bounds}));
  }
  association=await switchCaptionAssociation(page,file);
  assert.equal(association.candidates.length,1,'same exact caption remains uniquely associated after scroll');
  match=association.candidates[0];
  assert.equal(match.index,Number(await locator.evaluate((el,panelId)=>
    Array.from(document.querySelectorAll('[data-testid="'+panelId+'"] input[type="checkbox"]')).indexOf(el),ids(file).panel)),
  'associated visible checkbox remains the same native input');
  assert.ok(Math.abs((match.captionRect.y+match.captionRect.height/2)-
    (match.inputRect.y+match.inputRect.height/2))<=48,'caption and checkbox remain on the same visible control row');
  const point={x:bounds.x+bounds.width/2,y:bounds.y+bounds.height/2};
  const hit=await page.evaluate(({x,y})=>{
    const node=document.elementFromPoint(x,y);
    return {tag:node?.tagName||null,type:node?.type||null,checked:node?.checked??null,
      testId:node?.getAttribute?.('data-testid')||null,
      panelTestId:node?.closest?.('[data-testid]')?.getAttribute?.('data-testid')||null};
  },point);
  assert.equal(hit.tag,'INPUT','elementFromPoint at actual switch center reaches native input: '+JSON.stringify({point,hit,bounds}));
  assert.equal(hit.type,'checkbox','native input hit-test is checkbox: '+JSON.stringify(hit));
  if(row){
    row.switchAssociations??=[];
    row.switchAssociations.push({caption,...match,viewport,disclosureOpened:file?'NOT_APPLICABLE':await disclosure.evaluate(el=>el.open),
      boundsBefore,scrollBefore,bounds,scrollAfter,hit,point,
      associatedBy:'exact rendered caption + smallest parameter-pane descendant containing exactly one native checkbox'});
  }
  return {locator,description:caption,nativeType:match.type,current:Boolean(match.checked),bounds,hit,point,association:match};
}
async function inspectParameterReachability(page,file,key) {
  const locator=page.getByTestId(ids(file).params(key));
  const domCount=await locator.count();
  const instances=[];
  for(let index=0;index<domCount;index++){
    const item=locator.nth(index);
    const visibleBefore=await item.isVisible().catch(()=>false);
    const boundsBefore=await item.boundingBox().catch(()=>null);
    const scrollBefore=visibleBefore?await scrollEvidence(item):null;
    if(visibleBefore)await item.scrollIntoViewIfNeeded();
    const bounds=await item.boundingBox().catch(()=>null);
    const visible=await item.isVisible().catch(()=>false);
    const enabled=await item.isEnabled().catch(()=>false);
    const style=await item.evaluate(el=>{
      const r=el.getBoundingClientRect(),s=getComputedStyle(el);
      const id=el.id;
      const label=id?Array.from(document.querySelectorAll('label[for]')).find(node=>node.htmlFor===id):null;
      const panel=el.closest('[data-testid="right-control-panel"],[data-testid="sf-parameter-panel"]');
      const inert=Boolean(el.closest('[inert]'));
      return {tag:el.tagName,type:el.type||null,id:id||null,testId:el.getAttribute('data-testid'),
        min:el.min??null,max:el.max??null,step:el.step??null,value:el.value??null,
        disabled:Boolean(el.disabled),readOnly:Boolean(el.readOnly),tabIndex:el.tabIndex,
        ariaDisabled:el.getAttribute('aria-disabled'),inert,
        display:s.display,visibility:s.visibility,opacity:s.opacity,pointerEvents:s.pointerEvents,
        rect:{x:r.x,y:r.y,width:r.width,height:r.height},
        label:label?String(label.innerText||'').replace(/\s+/g,' ').trim():null,
        panel:panel?{testId:panel.getAttribute('data-testid'),hidden:panel.hidden,
          ariaHidden:panel.getAttribute('aria-hidden')}:null};
    });
    const viewport=await page.evaluate(()=>({width:innerWidth,height:innerHeight,scrollX,scrollY}));
    const inViewport=Boolean(bounds&&bounds.x>=-1&&bounds.y>=-1&&
      bounds.x+bounds.width<=viewport.width+1&&bounds.y+bounds.height<=viewport.height+1);
    const hit=bounds?await item.evaluate((el,rect)=>{
      const x=rect.x+rect.width/2,y=rect.y+rect.height/2,node=document.elementFromPoint(x,y);
      return {point:{x,y},tag:node?.tagName||null,type:node?.type||null,
        testId:node?.getAttribute?.('data-testid')||null,
        hitIsTarget:node===el,hitInsideTarget:Boolean(node&&el.contains(node)),
        hitPanel:node?.closest?.('[data-testid]')?.getAttribute?.('data-testid')||null};
    },bounds):null;
    const opacity=Number(style.opacity);
    const computedVisible=visible&&style.display!=='none'&&style.visibility!=='hidden'&&opacity>0.02&&style.rect.width>0&&style.rect.height>0;
    const userFacing=computedVisible&&inViewport;
    const pointerReachable=userFacing&&enabled&&!style.disabled&&!style.readOnly&&!style.inert&&
      style.pointerEvents!=='none'&&Boolean(hit?.hitIsTarget||hit?.hitInsideTarget);
    const scrollAfter=visible?await scrollEvidence(item):null;
    instances.push({index,visibleBefore,boundsBefore,scrollBefore,visible,enabled,readOnly:style.readOnly,
      computedVisible,userFacing,pointerReachable,bounds,viewport,inViewport,hit,style,scrollAfter});
  }
  return {key,selector:ids(file).params(key),domCount,visibleInstanceCount:instances.filter(item=>item.computedVisible).length,
    userFacingCount:instances.filter(item=>item.userFacing).length,
    pointerReachableCount:instances.filter(item=>item.pointerReachable).length,instances};
}
async function checkSwitch(page,file,row) {
  const toggle=await discoverChargeSwitch(page,file,row);
  assert.equal(await toggle.locator.isChecked(),true,'actual RC charge stock begins with closed/source-connected switch');
  row.rcChargeBefore=await readFrame(page,file,row,'RC charge before switch');
  assert.equal(row.rcChargeBefore.state.topology,'rc-transient','actual selected RC transient topology');
  close(row.rcChargeBefore.state.t,0,'charge switch starts at reset epoch');
  close(row.rcChargeBefore.state.capVoltage,0,'charge mode starts with uncharged capacitor');
  const tapResult=await tap(page,toggle.locator,{tag:'INPUT'},row,'toggle actual RC charge/discharge switchClosed');
  assert.equal(await toggle.locator.isChecked(),false,'actual native checkbox now means source-disconnected RC discharge');
  await page.waitForFunction(({canvasId})=>{
    const el=document.querySelector('[data-testid="'+canvasId+'"]');
    const state=JSON.parse(el?.dataset.b2Rendered||'null');
    return state&&state.topology==='rc-transient'&&Math.abs(state.capVoltage-10)<1e-7&&Math.abs(state.t)<1e-9;
  },{canvasId:ids(file).canvas},{timeout:10000});
  const discharge=await readFrame(page,file,row,'RC discharge after actual switch');
  const s=discharge.state;
  assert.equal(s.topology,'rc-transient','switch retains RC topology');
  close(s.t,0,'switch event creates the explicitly reset discharge initial state');
  assert.equal(s.solutionDefined,1,'disconnected-source discharge has finite physical solution');
  close(s.capVoltage,10,'precharged capacitor initial voltage');
  close(s.capCurrent,-10/9,'initial discharge current -E/R1');
  close(s.totalCurrent,-10/9,'initial discharge loop current');
  close(s.branchCurrent1,-10/9,'initial discharge R1 branch current');
  close(s.branchCurrent2,0,'no other discharge branch');
  close(s.capCharge,0.5,'Q=CV at initial discharge state');
  close(s.capacitorEnergy,2.5,'actual rendered capacitorEnergy equals U=1/2 CV² at initial discharge state');
  close(s.timeConstant,0.45,'actual rendered timeConstant = R1 C; disconnected source internal resistance is excluded');
  close(s.sourceTerminalVoltage,0,'disconnected source terminal has no drive');
  close(s.sourceCurrent,0,'source is absent from the discharge loop');
  const sourceChip=page.getByTestId(ids(file).directGroup('circuit-source'));
  const sourceChipCount=await sourceChip.count();
  const sourceChipVisible=sourceChipCount?await sourceChip.first().isVisible().catch(()=>false):false;
  const emfExposure=await inspectParameterReachability(page,file,'emf');
  const internalRExposure=await inspectParameterReachability(page,file,'internalR');
  const disconnectedSourceAudit={
    host:row.host,sourceChip:{domCount:sourceChipCount,visible:sourceChipVisible},
    renderedPhysics:{topology:s.topology,t:s.t,solutionDefined:s.solutionDefined,
      capVoltage:s.capVoltage,capCurrent:s.capCurrent,capCharge:s.capCharge,
      capacitorEnergy:s.capacitorEnergy,timeConstant:s.timeConstant,
      sourceTerminalVoltage:s.sourceTerminalVoltage,sourceCurrent:s.sourceCurrent},
    sourceInputs:{emf:emfExposure,internalR:internalRExposure}
  };
  row.disconnectedSourceAudit=disconnectedSourceAudit;
  assert.equal(sourceChipCount,0,'disconnected source has no model-local source chip: '+JSON.stringify(disconnectedSourceAudit.sourceChip));
  assert.equal(emfExposure.userFacingCount,0,'disconnected-source E slider is not user-facing after actual switch: '+JSON.stringify(emfExposure));
  assert.equal(internalRExposure.userFacingCount,0,'disconnected-source internal-r slider is not user-facing after actual switch: '+JSON.stringify(internalRExposure));
  row.rcSwitch={input:'native inspector checkbox, exact caption association, trusted touch',
    box:toggle.bounds,tap:tapResult,hit:toggle.hit,point:toggle.point,
    chargeState:row.rcChargeBefore.state,dischargeState:s,disconnectedSourceAudit,
    independent:{initialVoltage:10,current:-10/9,charge:0.5,energy:2.5,timeConstant:0.45}};
  await takeShot(page,row.host,'rc-discharge-switch-closed-inspector',row);
  await closePanel(page,file,row);
  const group=page.getByTestId(ids(file).directGroup('capacitor'));
  assert.equal(await group.count(),1,'RC discharge exposes its model-local capacitor/R1 group');
  await group.waitFor({state:'visible'});
  assert.match(await group.innerText(),/放电回路参数|R₁|电容/,'visible local group has discharge R1/C meaning');
  assert.equal(await page.getByTestId(ids(file).directGroup('circuit-source')).count(),0,
    'no local source handle remains on the physically disconnected source');
  const capTap=await tap(page,group,{testId:ids(file).directGroup('capacitor'),tag:'BUTTON'},row,
    'inspect RC discharge local group classification');
  const r1=page.getByTestId(ids(file).directValue('r1'));
  const capacitance=page.getByTestId(ids(file).directValue('capacitance'));
  await r1.waitFor({state:'visible'});
  await capacitance.waitFor({state:'visible'});
  const disallowedE=page.getByTestId(ids(file).directValue('emf'));
  const disallowedR=page.getByTestId(ids(file).directValue('internalR'));
  assert.equal(await disallowedE.count(),0,'discharge local group offers no disconnected source E editor');
  assert.equal(await disallowedR.count(),0,'discharge local group offers no disconnected internal-r editor');
  row.rcSwitch.group={label:(await group.innerText()).trim(),tap:capTap,
    visibleEditors:{r1:await r1.isVisible(),capacitance:await capacitance.isVisible()},
    absentEditors:{emf:await disallowedE.count(),internalR:await disallowedR.count()}};
}
async function firstVisible(locator) {
  const count=await locator.count();
  for(let i=0;i<count;i++) if(await locator.nth(i).isVisible().catch(()=>false)) return locator.nth(i);
  throw new Error('No visible exact toolbar control matched the requested accessible name');
}
async function auditSourceRole(page,file,row) {
  row.actions=[];row.images=[];row.sourceEdits=[];row.presetSelections=[];
  const inspector=await openPanel(page,file,row);
  row.initialInspector=inspector;
  if(!file) await choosePreset(page,SERIES_PRESET,row);
  const frame0=await readFrame(page,file,row,'series-parallel stock');
  assert.equal(frame0.state.topology,'series-parallel-dynamic','exact E/r source-role topology');
  close(frame0.state.t,0,'stock source edit begins at reset epoch');
  const e0=await readParam(page,file,'emf'),r0=await readParam(page,file,'internalR');
  close(e0,12,row.host+' stock E');close(r0,2,row.host+' stock internal r');
  await closePanel(page,file,row);
  row.sourceAnchor={id:'circuit-source',world:{x:-1.70,y:0},layer:'schematic'};
  await editSourceScalar(page,file,row,'emf',12,14,{min:0,max:24,step:1});
  await checkSeriesOracle(page,file,row,'after E=14 V',14,2);
  await editSourceScalar(page,file,row,'internalR',2,3,{min:0,max:5,step:0.1});
  row.seriesPhysics=await checkSeriesOracle(page,file,row,'after r=3 Ω');
  await takeShot(page,row.host,'series-source-edited-t0',row);
  await openPanel(page,file,row);
  close(await readParam(page,file,'emf'),14,row.host+' actual inspector E readback');
  close(await readParam(page,file,'internalR'),3,row.host+' actual inspector internal-r readback');
  row.sourceReadback={emf:14,internalR:3,via:'actual host inspector'};
  await checkPlaybackGuards(page,file,row);
}
async function runSwitchWeb(page,file,row) {
  await openPanel(page,file,row);
  if(!file) await choosePreset(page,RC_PRESET,row);
  assert.equal((await readFrame(page,file,row,'RC charge stock')).state.topology,'rc-transient',
    'actual charge preset loaded through the host input path');
  row.presetSelections.push({preset:RC_PRESET,control:file?'public exporter --preset':'visible preset-select'});
  await checkSwitch(page,file,row);
}
async function newPage(browser,file,site,fixture,host,row) {
  const context=await browser.newContext({viewport:VIEWPORT,deviceScaleFactor:1,hasTouch:true,isMobile:false,
    locale:'zh-CN',offline:file,serviceWorkers:'block'});
  const page=await context.newPage();page.setDefaultTimeout(12000);
  page.on('pageerror',e=>report.pageErrors.push({host,error:e.message}));
  page.on('console',m=>{if(m.type()==='error')report.consoleErrors.push({host,error:m.text()});});
  page.on('request',req=>{if(/^https?:/.test(req.url())&&(!site||!req.url().startsWith(site.origin+'/')))report.externalRequests.push({host,url:req.url()});});
  page.on('requestfailed',req=>report.failedRequests.push({host,url:req.url(),error:req.failure()?.errorText||'unknown'}));
  page.on('response',res=>{if(res.status()>=400)report.failedResponses.push({host,status:res.status(),url:res.url()});});
  if(file) await page.goto(pathToFileURL(fixture).href,{waitUntil:'domcontentloaded'});
  else await page.goto(site.origin+'/PhysForge/?model='+encodeURIComponent(MODEL),{waitUntil:'domcontentloaded'});
  await installTrace(page);
  return {context,page};
}
async function runHost(browser,site,file) {
  const host=file?'offline':'web';
  const row={host,preset:SWITCH_ONLY?RC_PRESET:SERIES_PRESET,status:'HOLD',mode:SWITCH_ONLY?'RC_SWITCH_ONLY':'SOURCE_AND_RC_SWITCH',
    actions:[],images:[],sourceEdits:[],presetSelections:[],switchAssociations:[]};
  let context=null,page=null,rcContext=null,rcPage=null;
  try {
    if(SWITCH_ONLY){
      const fixture=file?RC_FILE:SERIES_FILE;
      const created=await newPage(browser,file,site,fixture,host,row);
      context=created.context;page=created.page;
      row.rcFixture=file?report.fixtures.offline.rcCharging:report.fixtures.web.rcCharging;
      await runSwitchWeb(page,file,row);
      row.status='PASS_SCOPED_B2_RC_SWITCH_ONLY';
      row.statusExplanation='Only the actual RC charging→discharging inspector switch was exercised; source-role E/r and its playback guard were not rerun.';
    }else{
      const created=await newPage(browser,file,site,SERIES_FILE,host,row);
      context=created.context;page=created.page;
      row.seriesFixture=report.fixtures[host].seriesParallel;
      await auditSourceRole(page,file,row);
      if(file){
        const rcCreated=await newPage(browser,true,null,RC_FILE,host,row);
        rcContext=rcCreated.context;rcPage=rcCreated.page;
        row.rcFixture=report.fixtures.offline.rcCharging;
        await runSwitchWeb(rcPage,true,row);
      }else await runSwitchWeb(page,false,row);
      row.status='PASS_SCOPED_B2_SOURCE_AND_RC_DISCRETE';
      row.statusExplanation='Only source E/r and the actual RC switch transition were tested; no full-model claim.';
    }
  }catch(error){
    row.status='HOLD';row.error=String(error?.stack||error);
    const target=rcPage||page;
    if(target)try{await takeShot(target,host,'HOLD-partial',row);}catch{}
  }finally{
    if(rcContext)await rcContext.close().catch(()=>{});
    if(context)await context.close().catch(()=>{});
  }
  report.rows.push(row);
}
async function exportFile(preset,destination) {
  const result=spawnSync(process.execPath,['apps/singlefile-exporter/export.mjs','--model',MODEL,'--preset',preset,'--out',destination],
    {encoding:'utf8',timeout:240000,maxBuffer:8*1024*1024});
  if(result.error||result.status!==0)throw new Error('public standalone export failed for '+preset+': '+String(result.stderr||result.stdout||result.error||'unknown').slice(-2500));
  const bytes=fs.readFileSync(destination);
  return {path:path.relative(process.cwd(),destination),bytes:bytes.length,sha256:sha256(bytes),preset,model:MODEL,
    exportArgs:['--model',MODEL,'--preset',preset,'--out',path.relative(process.cwd(),destination)]};
}
async function main(){
  let site=null,browser=null;
  try{
    if(HOSTS.includes('web')){
      const built=path.join(DIST,'index.html');assert.ok(fs.existsSync(built),'use existing public Web dist; this audit never builds');
      const bytes=fs.readFileSync(built);report.webDist={path:path.relative(process.cwd(),built),bytes:bytes.length,sha256:sha256(bytes)};
      report.fixtures.web={};
      if(!SWITCH_ONLY)report.fixtures.web.seriesParallel={model:MODEL,preset:SERIES_PRESET,source:'actual visible Web preset selector'};
      report.fixtures.web.rcCharging={model:MODEL,preset:RC_PRESET,source:'actual visible Web preset selector'};
      site=await startDistServer();report.webOrigin=site.origin;
    }
    if(HOSTS.includes('offline')){
      report.fixtures.offline={};
      if(!SWITCH_ONLY)report.fixtures.offline.seriesParallel=await exportFile(SERIES_PRESET,SERIES_FILE);
      report.fixtures.offline.rcCharging=await exportFile(RC_PRESET,RC_FILE);
    }
    browser=await launchBrowser();
    for(const host of HOSTS)await runHost(browser,site,host==='offline');
    const globalFailures=[];
    for(const key of ['pageErrors','consoleErrors','externalRequests','failedRequests','failedResponses'])if(report[key].length)globalFailures.push({key,values:report[key]});
    report.globalFailures=globalFailures;
    const expectedStatus=SWITCH_ONLY?'PASS_SCOPED_B2_RC_SWITCH_ONLY':'PASS_SCOPED_B2_SOURCE_AND_RC_DISCRETE';
    report.status=report.rows.length===HOSTS.length&&report.rows.every(row=>row.status===expectedStatus)&&globalFailures.length===0
      ? expectedStatus:'HOLD';
    if(report.status!=='PASS_SCOPED_B2_SOURCE_AND_RC_DISCRETE')process.exitCode=1;
  }catch(error){
    report.status='HOLD';report.error=String(error?.stack||error);process.exitCode=1;
    for(const host of HOSTS)if(!report.rows.some(row=>row.host===host))report.rows.push({host,status:'HOLD',error:'shared setup failed: '+String(error?.message||error)});
  }finally{
    if(browser)await browser.close().catch(()=>{});
    if(site)await new Promise(resolve=>site.server.close(resolve));
    report.finishedAt=new Date().toISOString();
    fs.mkdirSync(OUT,{recursive:true});
    fs.writeFileSync(path.join(OUT,'report.json'),JSON.stringify(report,null,2));
    process.stdout.write(JSON.stringify({status:report.status,hosts:HOSTS,rows:report.rows.map(row=>({host:row.host,status:row.status,error:row.error})),
      screenshots:report.images.length,webDist:report.webDist,fixtures:report.fixtures,report:path.relative(process.cwd(),path.join(OUT,'report.json'))},null,2)+'\n');
  }
}
await main();
