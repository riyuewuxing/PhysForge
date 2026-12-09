import assert from 'node:assert/strict';import fs from 'node:fs';import {createHash} from 'node:crypto';import {pathToFileURL} from 'node:url';import {launchBrowser,startDistServer,selectPreset} from './visual-audit.mjs';
const host=process.argv[2];assert.ok(['web','offline'].includes(host));const offline=host==='offline',id=offline?'sf-canvas':'simulation-canvas',out='artifacts/normal-negative/'+process.env.PF_VERSION+'-'+host;fs.mkdirSync(out,{recursive:true});
const report={source:process.env.GITHUB_SHA,host,viewport:'1280x720',scope:'classroom equal-mass coupled oscillators: local symmetric/antisymmetric initial modes, no other model modes',images:[],rows:[],errors:[]};
const site=offline?null:await startDistServer(),browser=await launchBrowser(),ctx=await browser.newContext({viewport:{width:1440,height:900},locale:'zh-CN',offline,serviceWorkers:'block'}),p=await ctx.newPage();p.setDefaultTimeout(12000);
p.on('pageerror',e=>report.errors.push(e.message));p.on('request',r=>{if(/^https?:/.test(r.url())&&(!site||!r.url().startsWith(site.origin+'/')))report.errors.push(r.url())});
const read=()=>p.getByTestId(id).evaluate(e=>JSON.parse(e.dataset.advancedMechanicsRendered||'null'));const shot=async name=>{const b=await p.screenshot({path:out+'/'+name+'.png'});report.images.push({file:name+'.png',sha256:createHash('sha256').update(b).digest('hex')})};const near=(a,b,t,label)=>assert.ok(Number.isFinite(a)&&Number.isFinite(b)&&Math.abs(a-b)<=t,label+': '+a+' != '+b);
try{
 if(offline){const f=process.env.PF_NORMAL_FILE_HTML;assert.ok(f);const b=fs.readFileSync(f);report.html={bytes:b.length,sha256:createHash('sha256').update(b).digest('hex')};await p.goto(pathToFileURL(f).href)}
 else{await p.goto(site.origin+'/PhysForge/?model=comp-chaos-normal-coriolis');await p.waitForFunction(()=>document.querySelector('[data-testid="app-shell"]')?.dataset.modelId==='comp-chaos-normal-coriolis');await selectPreset(p,'coupled-normal-modes-beat',true)}
 await p.setViewportSize({width:1280,height:720});if(offline){const toggle=p.getByTestId('sf-toggle-parameters');if(await toggle.getAttribute('aria-expanded')==='true')await toggle.click()}else{const close=p.getByTestId('btn-close-parameter-panel');if(await close.isVisible().catch(()=>false))await close.click()}
 await p.waitForFunction(id=>{const s=JSON.parse(document.querySelector('[data-testid="'+id+'"]')?.dataset.advancedMechanicsRendered||'null');return s?.mode==='normal-modes'&&s.t===0},id);
 const before=await read();assert.equal(before.params.normalExcite,'single-beat');near(before.q.w1,5,1e-8,'w1');near(before.q.w2,Math.sqrt(45),1e-8,'w2');await shot('initial');
 const owner=p.getByTestId('direct-scalar-normal-mode-inputs'),field=p.getByTestId('direct-scalar-value-normalExcite');await owner.waitFor({state:'visible'});await owner.click();await field.waitFor({state:'visible'});report.owner=await owner.boundingBox();report.field=await field.boundingBox();await shot('editor-open');
 for(const value of ['symmetric','antisymmetric']){
  if(!await field.isVisible().catch(()=>false)){await owner.click();await field.waitFor({state:'visible'})}
  await field.scrollIntoViewIfNeeded();await field.selectOption(value);await field.locator('xpath=..').getByRole('button',{name:'应用',exact:true}).click();
  await p.waitForFunction(({id,value})=>{const s=JSON.parse(document.querySelector('[data-testid="'+id+'"]')?.dataset.advancedMechanicsRendered||'null');return s?.params?.normalExcite===value&&s.t===0},{id,value});
  const state=await read(),q=state.q;for(const k of ['x1','x2','v1','v2','w1','w2','Es','Ea','E'])assert.ok(Number.isFinite(q[k]),value+' missing '+k);
  near(q.w1,Math.sqrt(state.params.springKw/state.params.m1Kg),1e-8,'independent w1');near(q.w2,Math.sqrt((state.params.springKw+2*state.params.springKc)/state.params.m1Kg),1e-8,'independent w2');
  assert.ok(Math.abs(q.x1)>1e-8,'nonzero displacement');near(q.x2,value==='symmetric'?q.x1:-q.x1,1e-8,'initial phase relation');near(value==='symmetric'?q.Ea:q.Es,0,1e-8,'unexcited normal-mode energy');assert.ok(q.E>0,'nonzero energy');report.rows.push({value,params:state.params,q});await shot(value);
 }
 assert.deepEqual(report.errors,[]);report.status='PASS_SCOPED';
}catch(e){report.status='HOLD';report.error=String(e.stack||e);await shot('hold').catch(()=>{});process.exitCode=1}
finally{fs.writeFileSync(out+'/report.json',JSON.stringify(report,null,2));await ctx.close();await browser.close();if(site)await new Promise(r=>site.server.close(r))}
