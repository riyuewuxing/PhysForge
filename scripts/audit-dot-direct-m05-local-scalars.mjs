import assert from 'node:assert/strict';
import fs from 'node:fs';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {createHash} from 'node:crypto';
import {launchBrowser,startDistServer,selectPreset} from './visual-audit.mjs';
const host=process.argv[2],offline=host==='offline';assert.ok(offline||host==='web');
const source=process.env.GITHUB_SHA,id=offline?'sf-canvas':'simulation-canvas',out='artifacts/dot-direct-m05-local-scalars-'+host;
const model='mech-block-conveyor', hash=b=>createHash('sha256').update(b).digest('hex');
const report={source,host,status:'HOLD',rows:[],scope:'Actual model-local scalar role assignment for belt and plank, and independent immediate force response. No old velocity-drag or endpoint replay.'};
assert.match(source??'',/^[a-f0-9]{40}$/);fs.mkdirSync(out,{recursive:true});
const site=offline?null:await startDistServer(),browser=await launchBrowser();
const cases=[{mode:'conveyor',preset:'conveyor-horizontal-startup',file:process.env.PF_M05_SCALAR_BELT},{mode:'plank',preset:'plank-smooth-ground-momentum',file:process.env.PF_M05_SCALAR_PLANK}];
for(const scope of cases){
 let ctx,p;const row={...scope,status:'HOLD',images:[],errors:[],edits:[]};report.rows.push(row);
 const near=(a,b,d=1e-7)=>assert.ok(Number.isFinite(a)&&Math.abs(a-b)<=d,JSON.stringify({a,b,d,mode:scope.mode}));
 async function snap(name){const file=scope.mode+'-'+name+'.png',b=await p.screenshot({path:out+'/'+file});row.images.push({file,sha256:hash(b),bytes:b.length});}
 try{
  if(offline){assert.ok(scope.file);const b=fs.readFileSync(scope.file);row.artifact={file:scope.file,sha256:hash(b),bytes:b.length};}
  ctx=await browser.newContext({viewport:{width:1440,height:900},offline,serviceWorkers:'block',locale:'zh-CN'});
  p=await ctx.newPage();p.setDefaultTimeout(12000);
  p.on('pageerror',e=>row.errors.push(e.message));p.on('request',r=>{if(/^https?:/.test(r.url())&&(!site||!r.url().startsWith(site.origin+'/')))row.errors.push(r.url());});
  await p.goto(offline?pathToFileURL(resolve(scope.file)).href:site.origin+'/PhysForge/?model='+model);
  if(!offline){
    await p.waitForFunction(m=>document.querySelector('[data-testid=app-shell]')?.dataset.modelId===m,model);
    await selectPreset(p,scope.preset,true);
  }
  await p.waitForFunction(({id,mode})=>JSON.parse(document.querySelector('[data-testid="'+id+'"]')?.dataset.contactRendered||'null')?.mode===mode,{id,mode:scope.mode});
  const read=()=>p.getByTestId(id).evaluate(c=>JSON.parse(c.dataset.contactRendered));
  const initial=await read();near(initial.t,0);
  const groupId=key=>'direct-scalar-'+key;
  const block=p.getByTestId(groupId('contact-block-properties'));
  const carrier=p.getByTestId(groupId(scope.mode==='conveyor'?'contact-conveyor-properties':'contact-plank-properties'));
  await block.waitFor({state:'visible'});await carrier.waitFor({state:'visible'});
  assert.equal(await p.getByTestId(groupId(scope.mode==='conveyor'?'contact-plank-properties':'contact-conveyor-properties')).count(),0);
  const overlap=await Promise.all([block.boundingBox(),carrier.boundingBox()]);
  assert.ok(overlap.every(v=>v&&v.width>=24&&v.height>=20));
  assert.ok(overlap[0].x+overlap[0].width<=overlap[1].x||overlap[1].x+overlap[1].width<=overlap[0].x||overlap[0].y+overlap[0].height<=overlap[1].y||overlap[1].y+overlap[1].height<=overlap[0].y,'scalars do not occlude each other');
  await p.evaluate(()=>{window.__contactLocal=[];for(const type of ['click','pointerdown','keydown','submit'])document.addEventListener(type,e=>window.__contactLocal.push({type,trust:e.isTrusted,id:e.target?.getAttribute?.('data-testid'),key:e.key??null}),true);});
  await snap('native-local-groups');
  async function edit(group,key,start,end){
    let input=p.getByTestId('direct-scalar-value-'+key);
    if(!await input.isVisible())await group.click();
    await input.waitFor({state:'visible'});near(Number(await input.inputValue()),start);
    await input.fill(String(end));assert.equal(await input.evaluate(x=>x.validity.valid),true);
    await input.press('Enter');
    row.edits.push({key,start,end});
  }
  if(scope.mode==='conveyor'){
    near(initial.frictionOnBlockN,4.9);
    await edit(block,'massBlock',2,3);
    await edit(block,'muBlockCarrier',.25,.30);
    await p.waitForFunction(id=>Math.abs(JSON.parse(document.querySelector('[data-testid="'+id+'"]').dataset.contactRendered).frictionOnBlockN-8.82)<1e-6,id);
    const edited=await read();near(edited.t,0);near(edited.vCarrier,4);near(edited.vBlock,0);near(edited.accelerationBlock,2.94);near(edited.frictionOnBlockN,8.82);row.edited=edited;
  }else{
    near(initial.frictionOnBlockN,-3.92);
    await edit(carrier,'massPlank',4,5);
    await edit(carrier,'externalForcePlank',0,2);
    await p.waitForFunction(id=>Math.abs(JSON.parse(document.querySelector('[data-testid="'+id+'"]').dataset.contactRendered).accelerationCarrier-1.184)<1e-6,id);
    const edited=await read();near(edited.t,0);near(edited.vBlock,6);near(edited.vCarrier,0);near(edited.accelerationBlock,-1.96);near(edited.accelerationCarrier,(3.92+2)/5);near(edited.groundFrictionN,0);row.edited=edited;
  }
  await snap('edited-independent-response');
  row.native=await p.evaluate(()=>window.__contactLocal);
  for(const {key} of row.edits)assert.ok(row.native.some(v=>v.trust&&v.type==='keydown'&&v.id==='direct-scalar-value-'+key));
  assert.deepEqual(row.errors,[]);row.status='PASS_SCOPED';
 }catch(e){row.error=String(e.stack??e);if(p)try{await snap('hold')}catch{}}
 finally{if(ctx)await ctx.close();}
}
report.status=report.rows.length===2&&report.rows.every(r=>r.status==='PASS_SCOPED')?'PASS_SCOPED':'HOLD';
fs.writeFileSync(out+'/report.json',JSON.stringify(report,null,2));console.log(JSON.stringify(report.rows.map(r=>[r.mode,r.status,r.error])));
await browser.close();if(site)await new Promise(r=>site.server.close(r));if(report.status==='HOLD')process.exitCode=1;
