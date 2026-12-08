import assert from 'node:assert/strict';
import fs from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { createHash } from 'node:crypto';
import { launchBrowser,startDistServer,selectPreset } from './visual-audit.mjs';
const host=process.argv[2], file=host==='offline';
assert.ok(file||host==='web');
const model='mech-kinematics-chase',preset='both-braking-lock', source=process.env.GITHUB_SHA;
const id=file?'sf-canvas':'simulation-canvas', out='artifacts/dot-direct-m01-forces-'+host, html=process.env.PF_M01_FORCES_HTML;
const hash=b=>createHash('sha256').update(b).digest('hex');
const near=(a,b,d=1e-6)=>assert.ok(Number.isFinite(a)&&Math.abs(a-b)<=d,JSON.stringify({a,b,d}));
const report={host,source,preset,status:'HOLD',scope:'Native initial mass controls and signed inferred force, not an actual tachometer or altered trajectory',shots:[],errors:[]};
assert.match(source??'',/^[a-f0-9]{40}$/);
fs.mkdirSync(out,{recursive:true});
if(file){assert.ok(html); const b=fs.readFileSync(html);report.offlineHtml={path:html,bytes:b.length,sha256:hash(b)};}
const server=file?null:await startDistServer(),browser=await launchBrowser();
const ctx=await browser.newContext({viewport:{width:1440,height:900},locale:'zh-CN',offline:file,serviceWorkers:'block'});
const p=await ctx.newPage();p.setDefaultTimeout(12000);
p.on('pageerror',e=>report.errors.push(e.message));
p.on('request',r=>{if(/^https?:/.test(r.url())&&(!server||!r.url().startsWith(server.origin+'/')))report.errors.push(r.url());});
async function shot(tag){const f=tag+'.png', b=await p.screenshot({path:out+'/'+f});report.shots.push({file:f,sha256:hash(b),bytes:b.length});}
const read=()=>p.getByTestId(id).evaluate(c=>JSON.parse(c.dataset.chaseRendered));
async function verifyVisible(a,b){
  const root=await p.getByTestId(file?'sf-chase-readouts':'chase-readouts');
  if(!await root.isVisible().catch(()=>false)){
    if(file)await p.getByTestId('sf-toggle-parameters').click();
    else{
      const menu=p.getByTestId('tools-menu');if(!await menu.isVisible())await p.getByTestId('btn-tools-menu').click();
      await p.getByTestId('btn-tools-parameter-panel').click();
    }
  }
  const f=k=>p.getByTestId((file?'sf-chase-':'chase-')+k);
  for(const [k,n] of [['inferredForceAN',a],['inferredForceBN',b]]){
    await f(k).waitFor({state:'visible'});
    let s=await f(k).innerText();assert.match(s,/\bN\s*$/);near(Number(s.trim().split(/\s+/)[0]),n,.001);
  }
}
async function edit(which,target){
  const trigger=p.getByTestId('direct-scalar-chase-'+which.toLowerCase()+'-initial-inputs');
  const field=p.getByTestId('direct-scalar-value-mass'+which), forceId='inferredForce'+which+'N';
  await trigger.waitFor({state:'visible'});
  await trigger.click();await field.waitFor({state:'visible'});
  const schema=await field.evaluate(x=>[Number(x.min),Number(x.max),Number(x.step),Number(x.value)]);
  assert.deepEqual(schema,[500,2500,100,1000]);
  const before=await read();
  await field.fill('1250');assert.equal(await field.evaluate(x=>x.validity.stepMismatch),true);
  await field.press('Enter');assert.equal((await read())[forceId],before[forceId]);
  await field.fill(String(target));
  assert.equal(await field.evaluate(x=>x.checkValidity()),true);
  await field.locator('xpath=..').getByRole('button',{name:'应用'}).click();
  const inspected=await p.getByTestId((file?'sf-param-':'param-slider-')+'mass'+which).inputValue();
  near(Number(inspected),target,0);
  return schema;
}
try{
  await p.goto(file?pathToFileURL(resolve(html)).href:server.origin+'/PhysForge/?model='+model);
  if(!file){
    await p.waitForFunction(m=>document.querySelector('[data-testid=app-shell]')?.dataset.modelId===m,model);
    await selectPreset(p,preset,true);
  }
  await p.waitForFunction(id=>{
    const r=JSON.parse(document.querySelector('[data-testid="'+id+'"]')?.dataset.chaseRendered||'null');return r?.t===0&&r.xB===35&&r.vA===24;
  },id);
  let r=await read();near(r.inferredForceAN,0);near(r.inferredForceBN,-4000);
  await verifyVisible(0,-4000);
  await p.evaluate(()=>{window.__forceNative=[];for(const type of ['pointerdown','keydown','submit','click'])document.addEventListener(type,e=>{const z=e.target;window.__forceNative.push({type,trusted:e.isTrusted,id:z?.getAttribute?.('data-testid'),key:e.key??null});},true);});
  await shot('authored-initial-forces');
  const a=await edit('A',1200);const b=await edit('B',1500);
  r=await read();near(r.t,0,0);near(r.inferredForceAN,0);near(r.inferredForceBN,-6000);
  near(r.xA,0);near(r.xB,35);near(r.vA,24);near(r.vB,14);
  await verifyVisible(0,-6000);await shot('mass-edits-t0');
  const play=p.getByTestId(file?'sf-play-pause':'btn-play-pause').first();
  await play.click();
  try{await p.waitForFunction(id=>JSON.parse(document.querySelector('[data-testid="'+id+'"]')?.dataset.chaseRendered||'null')?.t>=.65,id);}
  finally{await play.click();}
  await p.waitForTimeout(100);r=await read();
  const t=r.t,ta=t-.5;
  assert.ok(t>=.65&&t<2);
  near(r.inferredForceAN,-7200);near(r.inferredForceBN,-6000);
  near(r.xA,24*t-3*ta*ta);near(r.vA,24-6*ta);
  near(r.xB,35+14*t-2*t*t);near(r.vB,14-4*t);
  await verifyVisible(-7200,-6000);
  for(const k of ['a','b'])await p.getByTestId('direct-scalar-chase-'+k+'-initial-inputs').waitFor({state:'hidden'});
  await shot('real-paused-force-after-reaction');
  report.native=await p.evaluate(()=>window.__forceNative||[]);
  for(const k of ['a','b'])assert.ok(report.native.some(z=>z.trusted&&z.type==='pointerdown'&&z.id==='direct-scalar-chase-'+k+'-initial-inputs'));
  report.schema={a,b};report.final={...r,independent:{forceA:1200*(-6),forceB:1500*(-4),xA:24*t-3*ta*ta,xB:35+14*t-2*t*t}};
  assert.deepEqual(report.errors,[]);report.status='PASS_SCOPED';
}catch(e){report.error=String(e.stack??e);try{await shot('hold')}catch{}process.exitCode=1;}
finally{
  fs.writeFileSync(out+'/report.json',JSON.stringify(report,null,2));
  console.log(JSON.stringify({status:report.status,host,error:report.error}));
  await ctx.close();await browser.close();if(server)await new Promise(r=>server.server.close(r));
}
