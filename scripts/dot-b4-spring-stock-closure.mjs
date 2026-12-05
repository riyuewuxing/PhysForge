import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {pathToFileURL} from 'node:url';
import {launchBrowser,startDistServer} from './visual-audit.mjs';
const out='artifacts/v4-b4-spring-closure',model='builder-mechanics-lab',preset='ideal-spring-oscillator';
const root=path.resolve(out),file=path.join(root,'ideal-spring-oscillator.html');
const hash=b=>createHash('sha256').update(b).digest('hex');
const proof={source:execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),status:'INCOMPLETE',phases:[],holds:[],
  retained:{visual:47414704936,fullPeriod:47200938010}};
fs.mkdirSync(root,{recursive:true});
const b4=(p,key='simulation-canvas')=>p.getByTestId(key).evaluate(e=>JSON.parse(e.dataset.b4Rendered||'null'));
const bitmap=(p,key='simulation-canvas')=>p.getByTestId(key).evaluate(e=>e.toDataURL());
const settle=p=>p.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);});
const near=(a,b,e,kind)=>assert.ok(Number.isFinite(a)&&Math.abs(a-b)<=e,kind+' '+a+' != '+b);
async function snap(p,name){
 const file=name+'.png',b=await p.screenshot({type:'png'});
 fs.writeFileSync(path.join(root,file),b);
 return {file,sha256:hash(b)};
}
async function check(p,t,key='simulation-canvas'){
  await p.waitForFunction(({t,key})=>{const s=JSON.parse(document.querySelector('[data-testid="'+key+'"]')?.dataset.b4Rendered||'null');
    return s?.scenario==='spring-oscillator'&&Math.abs(s.t-t)<1e-6;},{t,key});
  await settle(p);const s=await b4(p,key);assert.equal(s.rapierActive,0);return s;
}
function analytic(initial,s){
  const k=20,m=1,w=Math.sqrt(k/m),displacement=Math.sqrt(2*initial.springPotentialEnergy/k),x0=initial.primaryX-displacement;
  near(s.primaryX,x0+displacement*Math.cos(w*s.t),2e-8,'rendered x');
  near(s.primaryVx,-displacement*w*Math.sin(w*s.t),2e-8,'rendered vx');
  near(s.kineticEnergy+s.springPotentialEnergy,initial.springPotentialEnergy,2e-8,'same-system energy');
}
let browser,server;
async function run(name,ctx,task){
  const r={name,errors:[],http:[]};proof.phases.push(r);const p=await ctx.newPage();p.setDefaultTimeout(10000);
  p.on('pageerror',e=>r.errors.push(e.message));
  p.on('request',x=>{const u=x.url();if(/^https?:/.test(u)&&!u.startsWith(origin+'/'))r.http.push(u);});
  try{await task(r,p);assert.deepEqual(r.errors,[]);assert.deepEqual(r.http,[]);r.status='PASS_SCOPED';}
  catch(e){r.error=String(e.stack??e);proof.holds.push(name);r.status='HOLD';try{r.stopped=await snap(p,name+'-stopped');}catch{}}
  finally{await ctx.close();}
}
let origin;
try{
 browser=await launchBrowser();proof.browser=browser.version();
 const site=await startDistServer();origin=site.origin;server=site.server;
 const context={viewport:{width:1280,height:720},locale:'zh-CN',deviceScaleFactor:1,serviceWorkers:'block'};
 await run('webGeneratedStoryAndLayers',await browser.newContext(context),async(r,p)=>{
  await p.goto(origin+'/PhysForge/?model='+model,{waitUntil:'domcontentloaded'});
  await p.waitForFunction(m=>document.querySelector('[data-testid="app-shell"]')?.dataset.modelId===m,model);
  const sel=p.getByTestId('preset-select');await sel.selectOption(preset);const stock=await check(p,0);
  await p.getByTestId('btn-fullscreen-speech').click();const toggle=p.getByTestId('btn-toggle-story');await toggle.click();
  const hud=p.getByTestId('story-hud'),beat=hud.getByRole('button',{name:/理想气垫导轨弹簧振子/});
  await beat.click();assert.equal(await beat.getAttribute('aria-current'),'step');
  const held=await check(p,0);assert.deepEqual(stock,held);
  r.story={progress:await p.getByTestId('story-progress').innerText(),actual:await snap(p,'01-generated-spring-stock-story')};
  await toggle.click();await hud.waitFor({state:'detached'});await p.getByTestId('btn-exit-fullscreen-speech').click();await sel.waitFor();
  assert.deepEqual(await check(p,0),stock);
  const detail=p.locator('[data-testid=right-control-panel] details').filter({hasText:'图层'});
  const bodies=p.getByRole('checkbox',{name:'刚体与约束边界',exact:true});
  if(!await bodies.isVisible()&&await detail.count()===1)await detail.locator('summary').click();
  let control=[];
  for(const label of ['瞬时速度读数标签','刚体与约束边界']){
   const field=p.getByRole('checkbox',{name:label,exact:true});assert.ok(await field.isChecked());await p.mouse.move(3,6);await settle(p);
   const before=await bitmap(p);await field.uncheck();await p.mouse.move(3,6);await settle(p);const off=await bitmap(p);
   await field.check();await p.mouse.move(3,6);await settle(p);const back=await bitmap(p);
   assert.notEqual(off,before,label);assert.equal(back,before,label);assert.deepEqual(await b4(p),stock);
   control.push({label,offDifferent:true,restored:true});
  }
  r.layers=control;
  for(let i=0;i<8;i++){await p.getByTestId('topbar').getByTestId('btn-step').click();await check(p,(i+1)/60);}
  const sample=await b4(p);analytic(stock,sample);
  const a=p.getByTestId('scope-channel-a'),b=p.getByTestId('scope-channel-b');
  const before=await b.getAttribute('data-channel-key'),aBefore=await a.getAttribute('data-channel-key');
  await a.click();await settle(p);
  const aNext=await a.getAttribute('data-channel-key');assert.notEqual(aNext,aBefore);assert.equal(await b.getAttribute('data-channel-key'),before);
  assert.deepEqual(await b4(p),sample);
  r.channel={A:[aBefore,aNext],B:before,t:sample.t,state:sample,shaft:await snap(p,'02-spring-scope-real-samples')};
  const pixels=await p.locator('[data-testid=uplot-container] canvas').evaluate(c=>{
   const q=c.getContext('2d').getImageData(0,0,c.width,c.height).data;let n=0;for(let i=3;i<q.length;i+=4)if(q[i])n++;return n;});
  assert.ok(pixels>100);
 });
 await run('standaloneAnalyticEnergy',await browser.newContext({...context,viewport:{width:1280,height:800},offline:true}),async(r,p)=>{
  const bytes=fs.readFileSync(file);r.file={sha256:hash(bytes),bytes:bytes.length};assert.ok(bytes.length<3*1024*1024);
  await p.goto(pathToFileURL(file).href,{waitUntil:'domcontentloaded'});
  assert.equal(new URL(p.url()).protocol,'file:');
  const stock=await check(p,0,'sf-canvas');const step=p.getByRole('button',{name:'单步',exact:true});
  assert.equal(await step.isEnabled(),true);
  for(let i=0;i<8;i++){await step.click();await check(p,(i+1)/60,'sf-canvas');}
  const s=await b4(p,'sf-canvas');analytic(stock,s);
  const f=p.locator('[data-formula-id="spring-energy"]');await f.scrollIntoViewIfNeeded();
  const tex=await f.locator('annotation').allTextContents();
  assert.ok(tex.some(t=>t.includes('E='+stock.springPotentialEnergy.toFixed(3))));
  r.actual={state:s,formula:tex,original:await snap(p,'03-stock-origin-spring-energy')};
  await p.getByRole('button',{name:'复位',exact:true}).click();assert.deepEqual(await check(p,0,'sf-canvas'),stock);
  await p.reload({waitUntil:'domcontentloaded'});assert.deepEqual(await check(p,0,'sf-canvas'),stock);r.resetAndReload=true;
 });
 proof.status=proof.holds.length?'HOLD_RETAINED':'PASS_SCOPED_CURRENT_SPRING_STORY_LAYERS_SCOPE_FILE';
 if(proof.holds.length)process.exitCode=1;
}catch(e){proof.error=String(e.stack??e);process.exitCode=1;}
finally{
 await browser?.close();await new Promise(r=>server?.close(r)??r());
 fs.writeFileSync(path.join(root,'report.json'),JSON.stringify(proof,null,2)+'\n');
 console.log(JSON.stringify({status:proof.status,holds:proof.holds,error:proof.error}));
}
