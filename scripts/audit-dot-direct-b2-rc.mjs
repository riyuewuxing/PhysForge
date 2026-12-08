import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { launchBrowser,startDistServer } from './visual-audit.mjs';

const offline=process.argv[2]==='offline',host=offline?'file':'web';
const out='artifacts/dot-direct-b2-rc-'+host,model='builder-circuit-mna';
const presets=['rc-charging-curve','rc-discharging-curve'];
const report={source:process.env.GITHUB_SHA,model,host,status:'HOLD',images:[],rows:[],errors:[]};
const sha=b=>createHash('sha256').update(b).digest('hex');
fs.mkdirSync(out,{recursive:true});
const server=offline?null:await startDistServer(),browser=await launchBrowser();
const close=(got,want,name)=>assert.ok(Number.isFinite(got)&&Math.abs(got-want)<2e-7,name+': '+got+' != '+want);
async function run(preset,charging) {
  const context=await browser.newContext({offline,hasTouch:true,locale:'zh-CN',viewport:{width:1440,height:900},serviceWorkers:'block'});
  const page=await context.newPage();page.setDefaultTimeout(12000);
  page.on('pageerror',e=>report.errors.push(e.message));
  page.on('console',e=>{if(e.type()==='error')report.errors.push(e.text());});
  page.on('request',r=>{if(/^https?:/.test(r.url())&&(!server||!r.url().startsWith(server.origin+'/')))report.errors.push('unexpected network for '+host);});
  const canvasId=offline?'sf-canvas':'simulation-canvas';
  const frame=()=>page.getByTestId(canvasId).evaluate(e=>JSON.parse(e.dataset.b2Rendered||'null'));
  const read=key=>page.getByTestId((offline?'sf-param-':'param-slider-')+key).inputValue().then(Number);
  const press=async x=>offline?x.tap():x.click();
  const shot=async name=>{const file=preset+'-'+name+'.png';const b=await page.screenshot({path:out+'/'+file});report.images.push({file,sha256:sha(b),bytes:b.length});};
  async function edit(key,value){
    const anchor=page.getByTestId('direct-scalar-'+(charging?'circuit-source':'capacitor'));
    const input=page.getByTestId('direct-scalar-value-'+key);
    if(!await input.isVisible())await press(anchor);
    await input.fill(String(value));
    await press(input.locator('xpath=..').getByRole('button',{name:'应用'}));
    await page.waitForFunction(({id,value})=>Number(document.querySelector('[data-testid="'+id+'"]')?.value)===value,{id:(offline?'sf-param-':'param-slider-')+key,value});
  }
  async function assertState(initialU,source,R,C,label){
    const actual=await frame(),t=actual?.t;
    assert.ok(Number.isFinite(t)&&t>=0,label+' actual frame time');
    assert.equal(actual.topology,'rc-transient');
    const tau=R*C,U=source+(initialU-source)*Math.exp(-t/tau),I=(source-U)/R;
    close(actual.timeConstant,tau,label+' τ');
    close(actual.capVoltage,U,label+' Uc');
    close(actual.capCurrent,I,label+' Ic (signed into capacitor)');
    close(actual.capCharge,C*U,label+' Q');
    close(actual.capacitorEnergy,.5*C*U*U,label+' energy');
    if(!charging)close(actual.sourceCurrent,0,label+' isolated source contributes zero');
    return {t,tau,U,I,actual};
  }
  try {
    let html;
    if(offline){
      const file=path.resolve('artifacts/direct-offline-html/'+preset+'.html'),bytes=fs.readFileSync(file);
      html={sha256:sha(bytes),bytes:bytes.length};
      await page.goto(pathToFileURL(file).href);
      assert.equal(await page.locator('[data-preset-id="'+preset+'"]').getAttribute('aria-pressed'),'true');
    }else{
      await page.goto(server.origin+'/PhysForge/?model='+model);
      await page.getByTestId('preset-select').selectOption(preset);
    }
    await page.waitForFunction(id=>JSON.parse(document.querySelector('[data-testid="'+id+'"]')?.dataset.b2Rendered||'null')?.topology==='rc-transient',canvasId);
    const stock=await assertState(charging?0:10,charging?10:0,charging?10:9,.05,'stock '+preset);
    close(stock.t,0,'selected stock exact t=0');
    if(charging){await edit('emf',12);await edit('internalR',2);}
    else {await edit('r1',12);await edit('capacitance',.08);}
    const E=charging?12:0,R=charging?11:12,C=charging?.05:.08,initialU=charging?0:10;
    close(await read(charging?'internalR':'r1'),charging?2:12,'live inspector resistance readback');
    const initial=await assertState(initialU,E,R,C,'after direct edit');
    close(initial.t,0,'direct parameter edits stay at initial state');
    await shot('direct-initial');
    const play=page.getByTestId(offline?'sf-play-pause':'btn-play-pause');
    await press(play);
    await page.waitForFunction(id=>(JSON.parse(document.querySelector('[data-testid="'+id+'"]')?.dataset.b2Rendered||'null')?.t||0)>.28,canvasId);
    assert.equal(await page.getByTestId('direct-scalar-'+(charging?'circuit-source':'capacitor')).isVisible(),false,'local initial parameter editor is not operable during real running state');
    await press(play);
    const played=await assertState(initialU,E,R,C,'after paused dynamic trajectory');
    assert.ok(played.t>.28);
    assert.ok(charging?played.U>0&&played.I>0:played.U<10&&played.I<0,'charging/discharging follow opposite signed trajectories');
    await shot('paused-trajectory');
    await press(offline?page.getByRole('button',{name:'复位',exact:true}):page.getByTestId('btn-reset'));
    await page.waitForFunction(id=>JSON.parse(document.querySelector('[data-testid="'+id+'"]')?.dataset.b2Rendered||'null')?.t===0,canvasId);
    const reset=await assertState(initialU,E,R,C,'actual physics reset preserves edited controls');
    return {preset,status:'PASS_SCOPED',stock,initial,played,reset,html};
  }catch(e){await shot('HOLD').catch(()=>{});return {preset,status:'HOLD',error:String(e.stack||e)};}
  finally {await context.close();}
}
try{
  for(const [index,preset] of presets.entries())report.rows.push(await run(preset,index===0));
  if(report.rows.every(r=>r.status==='PASS_SCOPED')&&report.errors.length===0)report.status='PASS_SCOPED';
  else process.exitCode=1;
}finally{
  fs.writeFileSync(out+'/report.json',JSON.stringify(report,null,2));
  await browser.close();
  if(server)await new Promise(resolve=>server.server.close(resolve));
}
