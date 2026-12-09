import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {launchBrowser,startDistServer,selectPreset} from './visual-audit.mjs';
const source=process.env.GITHUB_SHA, model='mech-spring-separation', preset='spring-initial-release';
const fixture='artifacts/direct-offline-html/spring-initial.html',out='artifacts/dot-spring-compact-cancel';
const digest=b=>createHash('sha256').update(b).digest('hex');
assert.match(source??'',/^[a-f0-9]{40}$/);fs.mkdirSync(out,{recursive:true});
const bytes=fs.readFileSync(fixture), report={source,baseline:'7c15d83a0d898798d590fa0aa914c2d84d22672d',scope:'Static initial non-contact classroom spring and stiffness draft Escape, 390x640, no play or physical parameter commit',fixture:{bytes:bytes.length,sha256:digest(bytes)},rows:[]};
const browser=await launchBrowser(),site=await startDistServer();
for(const offline of [false,true]){
 const host=offline?'file':'web',id=offline?'sf-canvas':'simulation-canvas',row={host,status:'HOLD',images:[],errors:[]};report.rows.push(row);
 const ctx=await browser.newContext({viewport:{width:1440,height:900},deviceScaleFactor:1,locale:'zh-CN',offline,serviceWorkers:'block'});
 const p=await ctx.newPage();p.setDefaultTimeout(10000);
 p.on('pageerror',e=>row.errors.push(e.message));p.on('request',r=>{if(/^https?:/.test(r.url())&&(offline||!r.url().startsWith(site.origin+'/')))row.errors.push('network '+r.url());});
 const shot=async tag=>{const file=host+'-'+tag+'.png',b=await p.screenshot({path:path.join(out,file)});row.images.push({file,sha256:digest(b)});};
 try{
  await p.goto(offline?pathToFileURL(path.resolve(fixture)).href:site.origin+'/PhysForge/?model='+model);
  if(!offline){await p.waitForFunction(m=>document.querySelector('[data-testid=app-shell]')?.dataset.modelId===m,model);await selectPreset(p,preset,true);}
  await p.setViewportSize({width:390,height:640});
  await p.waitForFunction(id=>{const c=document.querySelector('[data-testid="'+id+'"]');const s=JSON.parse(c?.dataset.springRendered||'null');return s?.t===0&&Math.abs(s.initialComp-.4)<1e-9&&!!c.dataset.springViewport;},id);
  if(offline){
   const toggle=p.getByTestId('sf-toggle-parameters'); if(await p.getByTestId('sf-layer-spring').isVisible().catch(()=>false)) await toggle.click();
  }else{
   const panel=p.getByTestId('right-control-panel'); if(await panel.isVisible().catch(()=>false)) await p.getByTestId('rail-btn-parameters').click();
  }
  const read=()=>p.getByTestId(id).evaluate(c=>({s:JSON.parse(c.dataset.springRendered),v:JSON.parse(c.dataset.springViewport)}));
  const before=await read();
  const near=(a,b,label)=>assert.ok(Number.isFinite(a)&&Math.abs(a-b)<1e-7,label+': '+a+' expected '+b);
  near(before.s.s1,-.4,'compression');near(before.s.v1,0,'initial velocity1');near(before.s.v2,0,'initial velocity2');
  near(before.s.normalForceN,0,'unilateral force max(0, (2*30*.4-30)/3)');near(before.s.springEnergy,2.4,'elastic potential 0.5*30*.4²');near(before.s.separated,1,'initially no-contact');
  const owner=p.getByTestId('direct-scalar-m09-spring-stiffness');await owner.waitFor({state:'visible'});
  const ownerBox=await owner.boundingBox();row.ownerBox=ownerBox;
  const center={x:ownerBox.x+ownerBox.width/2,y:ownerBox.y+ownerBox.height/2};
  row.hit=await p.evaluate(({x,y})=>{const e=document.elementFromPoint(x,y);return {id:e?.closest('[data-testid]')?.getAttribute('data-testid'),html:e?.outerHTML.slice(0,350)};},center);
  await shot('before');assert.equal(row.hit.id,'direct-scalar-m09-spring-stiffness','owner unobscured');
  await owner.click();const field=p.getByTestId('direct-scalar-value-springK');await field.waitFor({state:'visible'});
  const old=await field.inputValue();assert.ok(Math.abs(Number(old)-30)<1e-6,'native authored stiffness');
  const fb=await field.boundingBox();row.fieldBox=fb;assert.ok(fb&&fb.x>=0&&fb.y>=0&&fb.x+fb.width<=390&&fb.y+fb.height<=640,'whole keyboard field visible');
  await field.focus();await field.fill('35');await shot('draft');await field.press('Escape');await field.waitFor({state:'hidden'});
  const after=await read(), keys=['t','initialComp','externalForce','s1','s2','v1','v2','normalForceN','springEnergy','energy','separated'];
  for(const k of keys)assert.ok(Number.isFinite(before.s[k])&&Number.isFinite(after.s[k]),'actual variable must exist and be finite '+k);
  const pick=s=>Object.fromEntries(keys.map(k=>[k,s[k]]));
  assert.deepEqual(pick(after.s),pick(before.s),'Escape cancels draft without changing rendered physics');assert.deepEqual(after.v,before.v,'camera unchanged');
  await owner.click();assert.equal(await field.inputValue(),old,'actual reopened stiffness remains 30');await field.press('Escape');
  await shot('cancelled');row.before=pick(before.s);row.after=pick(after.s);row.status='PASS_SCOPED';assert.deepEqual(row.errors,[]);
 }catch(e){row.error=String(e.stack??e);try{await shot('HOLD')}catch{}}
 finally{await ctx.close();}
}
report.status=report.rows.every(r=>r.status==='PASS_SCOPED')?'PASS_SCOPED':'HOLD';
const b=Buffer.from(JSON.stringify(report,null,2)+'\n');fs.writeFileSync(path.join(out,'report.json'),b);console.log('SPRING_REPORT_SHA256 '+digest(b));console.log('SPRING_REPORT_JSON '+b);
await browser.close();await new Promise(r=>site.server.close(r));if(report.status==='HOLD')process.exitCode=1;
