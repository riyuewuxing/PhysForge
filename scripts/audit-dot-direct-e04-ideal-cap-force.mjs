#!/usr/bin/env node
/**
 * E04: one missing safe classroom stock, one actual object-local input.
 * Tests the authored zero-resistance single-rod/capacitor/constant-force lesson only.
 * It changes mass1 through the painted rod's native scalar group, then makes six real
 * single-step clicks. It does not re-run the long R108 energy-closure suite.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { launchBrowser, startDistServer } from './visual-audit.mjs';

const MODEL = 'em-induction-double-rod';
const PRESET = 'single-rod-ideal-cap-constant-force';
const VIEWPORT = { width: 1440, height: 900 };
const mode = process.argv[2] || 'both';
if (!['web','offline','both'].includes(mode)) throw new Error('Usage: node scripts/audit-dot-direct-e04-ideal-cap-force.mjs [web|offline|both]');
const baseOut = path.resolve(process.env.PF_E04_NATIVE_AUDIT_OUT || 'artifacts/dot-direct-e04-ideal-cap-force');
const html = path.resolve(process.env.PF_E04_NATIVE_OFFLINE_HTML || 'artifacts/direct-offline-html/e04-ideal-cap-force.html');
const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');
const sourceSha = () => {
  for (const value of [process.env.GITHUB_SHA, process.env.PHYSFORGE_AUDIT_SOURCE_SHA]) {
    if (value && /^[0-9a-f]{40}$/i.test(value.trim())) return value.trim();
  }
  try { return execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(); }
  catch { return 'UNKNOWN'; }
};
const near = (label, actual, expected, tol = 1e-8) => {
  assert.ok(Number.isFinite(actual), label + ' not finite: ' + actual);
  assert.ok(Math.abs(actual - expected) <= tol * Math.max(1,Math.abs(expected)),
    label + ': expected ' + expected + ' ± relative ' + tol + ', got ' + actual);
};
const canvasId = offline => offline ? 'sf-canvas' : 'simulation-canvas';
const paramId = (offline,key) => (offline ? 'sf-param-' : 'param-slider-') + key;
const readParam = async (page,offline,key) => {
  const input=!offline&&(key==='rodMode'||key==='circuitLoad')
    ?page.locator('select#param-'+key):page.getByTestId(paramId(offline,key));
  await input.waitFor({state:'attached'});
  const value=await input.inputValue();
  if(key==='rodMode'||key==='circuitLoad') return value;
  const n=Number(value);
  assert.ok(Number.isFinite(n),key+' must be a finite native parameter');
  return n;
};
const readState = async (page,offline) => page.getByTestId(canvasId(offline))
  .evaluate(el => JSON.parse(el.dataset.inductionRendered || 'null'));
const readCapEnergy = async page => {
  const field=page.getByTestId('e04-energy-capacitorEnergy');
  if(await field.count()===0) return null;
  const text=(await field.innerText()).trim();
  const match=text.match(/^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?/i);
  return match ? Number(match[0]) : null;
};
const addScreenshot = async (page,out,row,tag) => {
  const file=path.join(out,'e04-'+tag+'.png');
  const bytes=await page.screenshot({path:file,fullPage:true});
  row.screenshots.push({path:file,sha256:sha256(bytes),bytes:bytes.length});
};
async function runHost(browser,site,offline) {
  const host=offline?'file':'web';
  const out=path.join(baseOut,host);
  await fs.promises.mkdir(out,{recursive:true});
  const row={
    host, model:MODEL, preset:PRESET, status:'RUNNING', viewport:VIEWPORT,
    source:sourceSha(), offlineFixture:offline?{path:html,sha256:null}:null,
    screenshots:[], errors:{page:[],console:[],externalRequests:[]},
    limitations:['One stock, one viewport, one native scalar and a short deterministic interval only; not E04/model/A–G signoff.',
      'Ideal low-voltage classroom simulation only; no real electrical apparatus or hardware.',
      'The previously accepted long single-rod capacitor energy proof is reused and not replayed.']
  };
  if(offline) {
    assert.ok(fs.existsSync(html),'missing exact standalone E04 fixture: '+html);
    row.offlineFixture.sha256=sha256(fs.readFileSync(html));
  }
  const context=await browser.newContext({viewport:VIEWPORT,locale:'zh-CN',offline,serviceWorkers:'block'});
  const page=await context.newPage();
  page.setDefaultTimeout(12000);
  page.on('pageerror',e=>row.errors.page.push(e.message));
  page.on('console',m=>{if(m.type()==='error')row.errors.console.push(m.text());});
  page.on('request',req=>{
    const url=req.url();
    if(/^https?:/i.test(url)&&(offline||!url.startsWith(site.origin+'/')))row.errors.externalRequests.push(url);
  });
  await context.route('**/*',route=>{
    const url=new URL(route.request().url());
    if(/^https?:$/.test(url.protocol)&&(offline||!url.href.startsWith(site.origin+'/')))return route.abort();
    return route.continue();
  });
  try {
    const url=offline?pathToFileURL(html).href:site.origin+'/PhysForge/?model='+encodeURIComponent(MODEL);
    await page.goto(url,{waitUntil:'domcontentloaded'});
    if(offline) await page.locator('[data-preset-id="'+PRESET+'"]').click();
    else {
      await page.waitForFunction(id=>document.querySelector('[data-testid="app-shell"]')?.dataset.modelId===id,MODEL);
      await page.getByTestId('preset-select').selectOption(PRESET);
    }
    await page.waitForFunction(id=>{
      const c=document.querySelector('[data-testid="'+id+'"]');
      const d=JSON.parse(c?.dataset.inductionRendered||'null');
      return d&&d.t===0&&d.rodMode==='single'&&Number.isFinite(d.current)&&Number.isFinite(d.v1);
    },canvasId(offline));
    const authored={
      rodMode:await readParam(page,offline,'rodMode'),
      circuitLoad:await readParam(page,offline,'circuitLoad'),
      magneticB:await readParam(page,offline,'magneticB'),
      railWidth:await readParam(page,offline,'railWidth'),
      mass1:await readParam(page,offline,'mass1'),
      resistorR:await readParam(page,offline,'resistorR'),
      rodResistance1:await readParam(page,offline,'rodResistance1'),
      capacitance:await readParam(page,offline,'capacitance'),
      externalForce:await readParam(page,offline,'externalForce'),
      frictionMu:await readParam(page,offline,'frictionMu'),
      inclineDeg:await readParam(page,offline,'inclineDeg'),
      v1Initial:await readParam(page,offline,'v1Initial')
    };
    assert.deepEqual(authored,{
      rodMode:'single',circuitLoad:'capacitor',magneticB:2,railWidth:1,mass1:1,
      resistorR:0,rodResistance1:0,capacitance:0.25,externalForce:4,
      frictionMu:0,inclineDeg:0,v1Initial:0
    },'fixture must match the exact authored safe ideal-capacitor constant-force stock');
    const initial=await readState(page,offline);
    near(host+' authored t',initial.t,0);
    near(host+' authored x1',initial.x1,1);
    near(host+' authored v1',initial.v1,0);
    const authoredMeff=authored.mass1+authored.capacitance*authored.magneticB**2*authored.railWidth**2;
    near(host+' authored acceleration current',initial.current,
      authored.capacitance*authored.magneticB*authored.railWidth*authored.externalForce/authoredMeff);
    row.authored={params:authored,rendered:initial};
    await addScreenshot(page,out,row,'authored-t0');

    const group=page.getByTestId('direct-scalar-rod1-inputs');
    await group.waitFor({state:'visible'});
    const box=await group.boundingBox();
    assert.ok(box&&box.width>=24&&box.height>=28,'rod-local input group must be visible and reachable');
    await group.click();
    const editor=page.getByTestId('direct-scalar-value-mass1');
    await editor.waitFor({state:'visible'});
    const schema=await editor.evaluate(el=>({
      type:el.type,min:Number(el.min),max:Number(el.max),step:Number(el.step),
      required:el.required,validBefore:el.checkValidity()
    }));
    assert.deepEqual(schema,{type:'number',min:0.5,max:5,step:0.5,required:true,validBefore:true});
    await editor.fill('5.5');
    const invalid=await editor.evaluate(el=>({
      valid:el.checkValidity(),overflow:el.validity.rangeOverflow,
      stepMismatch:el.validity.stepMismatch,
      applyDisabled:el.parentElement?.querySelector('button')?.disabled??false
    }));
    assert.equal(invalid.valid,false,'out-of-range mass must be rejected by the actual native field');
    assert.equal(invalid.overflow,true,'5.5 kg must exceed the existing 5 kg model limit');
    near(host+' invalid edit must not mutate actual stock mass',await readParam(page,offline,'mass1'),1);
    await editor.fill('1.5');
    assert.equal(await editor.evaluate(el=>el.checkValidity()),true,'1.5 kg must be valid on the existing .5 kg lattice');
    await editor.locator('xpath=..').getByRole('button',{name:'应用'}).click();
    await page.waitForFunction(id=>Number(document.querySelector('[data-testid="'+id+'"]')?.value)===1.5,paramId(offline,'mass1'));
    const active={
      ...authored,
      mass1:await readParam(page,offline,'mass1')
    };
    for(const key of ['rodMode','circuitLoad','magneticB','railWidth','resistorR','rodResistance1',
      'capacitance','externalForce','frictionMu','inclineDeg','v1Initial']) {
      assert.equal(await readParam(page,offline,key),authored[key],'native edit must not change unrelated '+key);
    }
    const editedT0=await readState(page,offline);
    const a=active.externalForce/(active.mass1+active.capacitance*active.magneticB**2*active.railWidth**2);
    const i0=active.capacitance*active.magneticB*active.railWidth*a;
    near(host+' edit stays at initial time',editedT0.t,0);
    near(host+' changed initial acceleration-current',editedT0.current,i0);
    near(host+' current after mass edit',editedT0.current,0.8);
    near(host+' edited t0 velocity',editedT0.v1,0);
    row.nativeInput={
      group:'rod1-inputs',key:'mass1',from:1,to:1.5,schema,
      invalidRejected:{value:5.5,...invalid},
      initialAccelerationMPerS2:a,currentAtT0A:editedT0.current
    };
    row.afterEditT0=editedT0;
    await addScreenshot(page,out,row,'mass-1_5-t0');

    const steps=[];
    let previous=editedT0;
    const stepButton=offline?page.getByRole('button',{name:'单步'}):page.getByTestId('btn-step');
    for(let n=1;n<=6;n++){
      await stepButton.click();
      await page.waitForFunction(({id,previousT})=>{
        const d=JSON.parse(document.querySelector('[data-testid="'+id+'"]')?.dataset.inductionRendered||'null');
        return d&&d.t>previousT+1e-12;
      },{id:canvasId(offline),previousT:previous.t});
      const current=await readState(page,offline);
      assert.ok(current.t>previous.t,'each step must produce a distinct actual rendered state');
      steps.push(current);
      previous=current;
    }
    const final=steps.at(-1);
    const dt=1/60;
    const expectedT=6*dt;
    near(host+' exact native single-step time',final.t,expectedT,1e-8);
    const vExpected=a*final.t;
    const xExpected=editedT0.x1+0.5*a*final.t**2;
    const qIntegral=steps.reduce((sum,s,index)=>{
      const before=index===0?editedT0:steps[index-1];
      return sum+0.5*(before.current+s.current)*(s.t-before.t);
    },0);
    const qFromMotion=active.capacitance*active.magneticB*active.railWidth*final.v1;
    const motionalEmf=active.magneticB*active.railWidth*final.v1;
    const capacitorVoltageFromIntegratedCurrent=qIntegral/active.capacitance;
    near(host+' independent constant acceleration v',final.v1,vExpected);
    near(host+' independent position integral x',final.x1,xExpected);
    near(host+' persistent ideal-capacitor current',final.current,i0);
    near(host+' charge integrated from actual current samples',qIntegral,qFromMotion,1e-7);
    near(host+' induced emf BLv and capacitor voltage from measured I integral',
      capacitorVoltageFromIntegratedCurrent,motionalEmf,1e-7);
    const actualCapEnergy=await readCapEnergy(page);
    if(actualCapEnergy!==null){
      const expectedEnergy=0.5*active.capacitance*motionalEmf**2;
      assert.ok(Math.abs(actualCapEnergy-expectedEnergy)<=0.0011,
        'visible capacitor energy should match the voltage recovered from actual induced charge: '+JSON.stringify({actualCapEnergy,expectedEnergy}));
      row.visibleCapacitorEnergyJ={actual:actualCapEnergy,expected:expectedEnergy,roundingToleranceJ:0.0011};
    }
    row.shortDynamics={
      nativeStepCount:steps.length,renderedTimes:steps.map(s=>s.t),final,
      independent:{
        formula:'m_eff=m+C(BL)^2; a=F/m_eff; q=∫I dt=CBLv; ε=BLv=q/C',
        effectiveMassKg:active.mass1+active.capacitance*active.magneticB**2*active.railWidth**2,
        accelerationMPerS2:a,velocityMPerS:vExpected,positionM:xExpected,
        integratedChargeC:qIntegral,chargeFromMotionC:qFromMotion,
        motionalEmfV:motionalEmf,capacitorVoltageFromActualChargeV:capacitorVoltageFromIntegratedCurrent
      }
    };
    await addScreenshot(page,out,row,'six-native-steps-t0_1s');
    assert.deepEqual(row.errors,{page:[],console:[],externalRequests:[]},
      'page/console/network errors must not be suppressed');

    row.status='PASS_SCOPED';
  } catch(error){
    row.status='HOLD';
    row.failure={name:error?.name||'Error',message:String(error?.message||error),stack:String(error?.stack||'').split('\n').slice(0,6)};
    try{await addScreenshot(page,out,row,'HOLD');}catch{}
  } finally {
    await context.close();
  }
  await fs.promises.writeFile(path.join(out,'report.json'),JSON.stringify(row,null,2)+'\n');
  return row;
}
async function main(){
  const offline=mode!=='web';
  if(offline)assert.ok(fs.existsSync(html),'offline fixture missing; refusing to infer file behavior from web');
  const site=mode!=='offline'?await startDistServer():null;
  const browser=await launchBrowser();
  const runs=[];
  try{
    if(mode==='web'||mode==='both')runs.push(await runHost(browser,site,false));
    if(mode==='offline'||mode==='both')runs.push(await runHost(browser,site,true));
  }finally{
    await browser.close();
    if(site)await new Promise(resolve=>site.server.close(resolve));
  }
  const report={source:sourceSha(),mode,model:MODEL,preset:PRESET,status:runs.every(r=>r.status==='PASS_SCOPED')?'PASS_SCOPED':'HOLD',runs,
    reusedEvidence:[
      {run:48041780796,scope:'R108 accepted single-rod capacitor Web/file transient and full energy-closure proof; reused, not repeated'},
      {run:48041942384,scope:'R109 accepted standalone file native painted rod L1 handle, layer gate, positive-time lock and reset; reused, not repeated'}
    ],
    notRun:['full E04 preset family/A–G acceptance','long transient/energy closure beyond this short 0.1 s physical spot check','camera/fullscreen/4K/touch/hardware']
  };
  await fs.promises.mkdir(baseOut,{recursive:true});
  await fs.promises.writeFile(path.join(baseOut,'summary.json'),JSON.stringify(report,null,2)+'\n');
  process.stdout.write(JSON.stringify(report,null,2)+'\n');
  if(report.status!=='PASS_SCOPED')process.exitCode=1;
}
await main();
