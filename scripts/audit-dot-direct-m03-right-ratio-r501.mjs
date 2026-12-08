import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {launchBrowser,startDistServer,selectPreset} from './visual-audit.mjs';

const source=process.env.GITHUB_SHA,model='mech-constrained-velocity',preset='dual-rope-asymmetric',html=process.env.PF_M03_DUAL_HTML;
assert.match(source??'',/^[a-f0-9]{40}$/);assert.ok(html);
const out=path.resolve('artifacts/dot-direct-m03-right-ratio'),sha=b=>createHash('sha256').update(b).digest('hex');
fs.mkdirSync(out,{recursive:true});
const bytes=fs.readFileSync(html),report={source,model,preset,scope:'Only local right/left reeling-speed ratio for the ordinary authored classroom ropes. This is prescribed kinematics, not force or real load-bearing guidance.',status:'HOLD',rows:[],html:{bytes:bytes.length,sha256:sha(bytes)}};
const near=(a,b,k,e=1e-7)=>assert.ok(Number.isFinite(a)&&Math.abs(a-b)<=e,k+' '+a+' expected '+b);
const site=await startDistServer(),browser=await launchBrowser();
try {
 for(const offline of [false,true]){
  const id=offline?'sf-canvas':'simulation-canvas',host=offline?'file':'web',row={host,status:'HOLD',images:[],errors:[]};report.rows.push(row);
  const ctx=await browser.newContext({viewport:{width:1440,height:900},deviceScaleFactor:1,locale:'zh-CN',offline,serviceWorkers:'block'}),p=await ctx.newPage();
  p.setDefaultTimeout(11000);p.on('pageerror',e=>row.errors.push(e.message));
  p.on('request',r=>{if(/^https?:/.test(r.url())&&(offline||!r.url().startsWith(site.origin+'/')))row.errors.push(r.url());});
  const read=()=>p.getByTestId(id).evaluate(c=>JSON.parse(c.dataset.constrainedRendered||'null')), group=p.getByTestId('direct-scalar-m03-right-rope'),field=p.getByTestId('direct-scalar-value-secondarySpeedRatio');
  async function pic(tag){const file=host+'-'+tag+'.png',b=await p.screenshot({path:path.join(out,file)});row.images.push({file,bytes:b.length,sha256:sha(b)});}
  try {
   await p.goto(offline?pathToFileURL(html).href:site.origin+'/PhysForge/?model='+model);
   if(!offline){await p.waitForFunction(m=>document.querySelector('[data-testid=app-shell]')?.dataset.modelId===m,model);await selectPreset(p,preset,true);}
   await p.waitForFunction(id=>{const d=JSON.parse(document.querySelector('[data-testid="'+id+'"]')?.dataset.constrainedRendered||'null');return d?.mode==='dual-rope-pull'&&d.t===0;},id);
   const before=await read();near(before.projection1,1.5,'left before');near(before.projection2,.9,'right before');
   await p.evaluate(()=>{window.__m03Ratio=[];for(const type of ['click','keydown','input','submit'])document.addEventListener(type,e=>window.__m03Ratio.push({type,trusted:e.isTrusted,id:e.target?.getAttribute?.('data-testid'),key:e.key}),true);});
   await group.click();await field.waitFor({state:'visible'});near(Number(await field.inputValue()),.6,'true local ratio');
   await field.fill('0.8');await field.press('Enter');await field.waitFor({state:'hidden'});
   await p.waitForFunction(id=>{const x=JSON.parse(document.querySelector('[data-testid="'+id+'"]')?.dataset.constrainedRendered||'null');return Math.abs(x?.projection2-1.2)<1e-7;},id);
   const actual=await read();assert.equal(actual.t,0);
   for(const k of ['xA','yA','xB','yB'])near(actual[k],before[k],'fixed starting geometry '+k);
   near(actual.projection1,1.5,'left constraint retained');near(actual.projection2,1.2,'actual right constraint changes');
   const c=Math.SQRT1_2;
   near(actual.vAx,(1.2-1.5)/(2*c),'signed independent horizontal velocity');near(actual.vAy,(1.2+1.5)/(2*c),'independent vertical velocity');
   row.native=await p.evaluate(()=>window.__m03Ratio);assert.ok(row.native.some(e=>e.type==='input'&&e.trusted&&e.id==='direct-scalar-value-secondarySpeedRatio'));assert.ok(row.native.some(e=>e.type==='keydown'&&e.trusted&&e.key==='Enter'));
   row.before=before;row.actual=actual;await pic('native-right-ratio-readback');assert.deepEqual(row.errors,[]);row.status='PASS_SCOPED';
  }catch(e){row.error=String(e.stack??e);try{await pic('hold')}catch{}}
  finally{await ctx.close();}
 }
 if(report.rows.length===2&&report.rows.every(r=>r.status==='PASS_SCOPED'))report.status='PASS_SCOPED';
}finally{
 fs.writeFileSync(out+'/report.json',JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify(report.rows.map(r=>[r.host,r.status,r.error])));
 await browser.close();await new Promise(r=>site.server.close(r));if(report.status==='HOLD')process.exitCode=1;
}
