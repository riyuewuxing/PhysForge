import assert from 'node:assert/strict';
import fs from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { createHash } from 'node:crypto';
import { launchBrowser,startDistServer,selectPreset } from './visual-audit.mjs';
const host=process.argv[2], offline=host==='offline';assert.ok(host==='web'||offline);
const model='mech-kinematics-chase',preset='both-braking-lock', id=offline?'sf-canvas':'simulation-canvas';
const source=process.env.GITHUB_SHA, out='artifacts/dot-direct-m01-motion-'+host, html=process.env.PF_M01_MOTION_HTML;
assert.match(source??'',/^[a-f0-9]{40}$/);
const hash=b=>createHash('sha256').update(b).digest('hex');
const near=(a,b,d=1e-7)=>assert.ok(Number.isFinite(a)&&Math.abs(a-b)<=d,JSON.stringify({a,b,d}));
const report={source,host,preset,status:'HOLD',scope:'Only the four uncovered local scalar roles, aA/reaction/vB0/aB; no geometry/mass/full-trajectory replay.',errors:[],images:[],edits:[]};
fs.mkdirSync(out,{recursive:true});
if(offline){assert.ok(html);const b=fs.readFileSync(html);report.file={path:html,bytes:b.length,sha256:hash(b)};}
const server=offline?null:await startDistServer(),browser=await launchBrowser();
const ctx=await browser.newContext({viewport:{width:1440,height:900},offline,serviceWorkers:'block',locale:'zh-CN'});
const p=await ctx.newPage();p.setDefaultTimeout(12000);
p.on('pageerror',e=>report.errors.push(e.message));
p.on('request',r=>{if(/^https?:/.test(r.url())&&(!server||!r.url().startsWith(server.origin+'/')))report.errors.push(r.url());});
const state=()=>p.getByTestId(id).evaluate(c=>JSON.parse(c.dataset.chaseRendered));
const nativeKey=k=>(offline?'sf-param-':'param-slider-')+k;
async function snap(name){const file=name+'.png',bytes=await p.screenshot({path:out+'/'+file});report.images.push({file,bytes:bytes.length,sha256:hash(bytes)});}
async function edit(group,key,original,value){
  const trigger=p.getByTestId('direct-scalar-chase-'+group+'-initial-inputs');
  const field=p.getByTestId('direct-scalar-value-'+key);
  if(!await field.isVisible())await trigger.click();
  await field.waitFor({state:'visible'});
  near(Number(await field.inputValue()),original);
  const schema=await field.evaluate(e=>[Number(e.min),Number(e.max),Number(e.step)]);
  assert.ok(schema.every(Number.isFinite));
  // pressSequentially produces real key input for all four values.
  await field.press('Control+A');await field.pressSequentially(String(value));
  assert.equal(await field.evaluate(e=>e.checkValidity()),true);
  await field.locator('xpath=..').getByRole('button',{name:'应用'}).click();
  const witness=await p.getByTestId(nativeKey(key)).inputValue();
  near(Number(witness),value);
  near((await state()).t,0,0);
  report.edits.push({group,key,original,value,schema,nativeInspector:Number(witness)});
}
try{
 await p.goto(offline?pathToFileURL(resolve(html)).href:server.origin+'/PhysForge/?model='+model);
 if(!offline){
   await p.waitForFunction(m=>document.querySelector('[data-testid=app-shell]')?.dataset.modelId===m,model);
   await selectPreset(p,preset,true);
 }
 await p.waitForFunction(id=>{const r=JSON.parse(document.querySelector('[data-testid="'+id+'"]')?.dataset.chaseRendered||'null');return r?.t===0&&r.vA===24&&r.vB===14&&r.xB===35;},id);
 await p.evaluate(()=>{window.__chaseMotionEvents=[];for(const type of ['pointerdown','keydown','submit','click'])document.addEventListener(type,e=>window.__chaseMotionEvents.push({type,trusted:e.isTrusted,key:e.key??null,id:e.target?.getAttribute?.('data-testid')??null}),true);});
 await edit('a','aA',-6,-5.5);
 await edit('a','reactionTime',.5,.7);
 await edit('b','vB0',14,15);
 await edit('b','aB',-4,-3.5);
 const initial=await state();near(initial.vA,24);near(initial.vB,15);near(initial.aA,0);near(initial.aB,-3.5);near(initial.xB,35);
 await snap('actual-four-edits-t0');
 const play=p.getByTestId(offline?'sf-play-pause':'btn-play-pause').first();
 async function until(t){
   await play.click();
   try{await p.waitForFunction(({id,t})=>JSON.parse(document.querySelector('[data-testid="'+id+'"]')?.dataset.chaseRendered||'null')?.t>=t,{id,t});}
   finally{await play.click();}
   await p.waitForTimeout(100);
   return state();
 }
 const early=await until(.30);assert.ok(early.t<.7);near(early.vA,24);near(early.xA,24*early.t);
 near(early.vB,15-3.5*early.t);near(early.xB,35+15*early.t-1.75*early.t**2);
 const later=await until(.98),dt=later.t-.7;
 assert.ok(dt>0&&later.t<2);near(later.aA,-5.5);near(later.vA,24-5.5*dt);near(later.xA,24*later.t-2.75*dt**2);
 near(later.vB,15-3.5*later.t);near(later.xB,35+15*later.t-1.75*later.t**2);
 near(later.inferredForceAN,-5500);near(later.inferredForceBN,-3500);
 const captures=await p.evaluate(()=>window.__chaseMotionEvents||[]);
 for(const {key} of report.edits)assert.ok(captures.some(z=>z.type==='keydown'&&z.trusted&&z.id==='direct-scalar-value-'+key));
 report.nativeEvents=captures;report.measured={initial,early,later};await snap('actual-after-reaction');
 assert.deepEqual(report.errors,[]);report.status='PASS_SCOPED';
}catch(e){report.error=String(e.stack??e);try{await snap('hold');}catch{}process.exitCode=1;}
finally{
 fs.writeFileSync(out+'/report.json',JSON.stringify(report,null,2));console.log(JSON.stringify({host,status:report.status,error:report.error}));
 await ctx.close();await browser.close();if(server)await new Promise(r=>server.server.close(r));
}
