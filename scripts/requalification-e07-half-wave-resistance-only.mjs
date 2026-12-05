import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {chromium} from 'playwright';
import {startDistServer} from './visual-audit.mjs';

const out='artifacts/e07-half-wave-only-R', dist='apps/web/dist',model='em-ac-generator-rms',preset='half-wave-rectifier-rms';
const source=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim();
fs.mkdirSync(out,{recursive:true});
const report={source,model,preset,status:'PENDING',raw:{},errors:[],external:[]};
const hash=b=>createHash('sha256').update(b).digest('hex');
const inv=d=>fs.readdirSync(d,{withFileTypes:true}).sort((a,b)=>a.name<b.name?-1:a.name>b.name?1:0).flatMap(e=>{
 const f=path.join(d,e.name);
 return e.isDirectory()?inv(f):e.name==='t02-build-provenance.json'?[]:[[path.relative(dist,f),hash(fs.readFileSync(f))]];
});
const near=(a,b,t,k)=>assert.ok(Number.isFinite(a)&&Math.abs(a-b)<=t,k+': '+a+' vs '+b);
let browser,server,p;
const state=async()=>JSON.parse(await p.getByTestId('simulation-canvas').getAttribute('data-generator-rendered'));
const settle=()=>p.evaluate(async()=>{await document.fonts.ready;for(let i=0;i<6;i++)await new Promise(requestAnimationFrame);});
const snapshot=async name=>{const file=name+'.png',b=await p.screenshot({path:path.join(out,file)});report.raw[file]={bytes:b.length,sha256:hash(b)};return file;};
try{
 const d=JSON.parse(fs.readFileSync(path.join(dist,'t02-build-provenance.json'),'utf8'));report.build=d;
 assert.deepEqual([d.source,d.harness,d.run],['f6b3ff6501e1698f9e846bb5d4835f8e253a131c','c0a5fda7555b86ab7ff0c46239afa25b152dd804','47455623019']);
 assert.equal(hash(fs.readFileSync(path.join(dist,'index.html'))),'921fd71d58927fc0127073e280e52e937a34ce6a0d800cce23ea5110afb58abe');
 assert.equal(hash(JSON.stringify(inv(dist))),'755c88e734418631fdeb2b65f362f01d0bba4582d5a0c6d35ae648c07fd48e2b');
 const boot=await startDistServer();server=boot.server;
 browser=await chromium.launch({headless:true});
 const c=await browser.newContext({viewport:{width:1280,height:720},locale:'zh-CN',deviceScaleFactor:1,serviceWorkers:'block'});
 p=await c.newPage();
 p.on('pageerror',e=>report.errors.push(e.message));p.on('request',r=>{if(/^https?:/.test(r.url())&&!r.url().startsWith(boot.origin+'/'))report.external.push(r.url());});
 const u=new URL(boot.origin+'/PhysForge/');u.searchParams.set('model',model);u.searchParams.set('preset',preset);
 await p.goto(u.href,{waitUntil:'domcontentloaded'});
 const stock=p.getByTestId('preset-select');if(await stock.inputValue()!==preset)await stock.selectOption(preset);
 await p.waitForFunction(()=>JSON.parse(document.querySelector('[data-testid=simulation-canvas]')?.dataset.generatorRendered??'null')?.waveform==='half-wave');
 const step=p.locator('[data-testid=topbar] [data-testid=btn-step]');
 for(let i=0;i<3;i++)await step.click();await settle();
 const base=await state();near(base.t,.05,1e-9,'actual pre-change R10 experiment has elapsed');assert.equal(base.loadR,10);assert.ok(base.jouleHeatJ>0);
 const panel=p.getByTestId('right-control-panel'),details=panel.locator('summary').filter({hasText:'更多参数与图层'});
 assert.equal(await details.count(),1);
 const opened=await details.evaluate(e=>e.parentElement.open);
 if(!opened)await details.click();
 await p.waitForFunction(()=>document.querySelector('[data-testid=param-slider-loadR]')?.closest('details')?.open===true);
 const dial=p.getByTestId('param-slider-loadR');assert.ok(await dial.isVisible());await dial.scrollIntoViewIfNeeded();await settle();
 const control=await dial.evaluate(el=>{
  const q=el.getBoundingClientRect(),x=q.x+q.width*(12-Number(el.min))/(Number(el.max)-Number(el.min)),y=q.y+q.height/2;
  return {before:Number(el.value),min:Number(el.min),max:Number(el.max),step:Number(el.step),opened:el.closest('details').open,
   hit:document.elementFromPoint(x,y)===el,rect:[q.x,q.y,q.width,q.height],x,y};
 });
 report.before={base,control,original:await snapshot('01-real-R10-open-advanced-slider')};
 assert.deepEqual([control.before,control.min,control.max,control.step,control.opened,control.hit],[10,2,30,2,true,true]);
 await p.evaluate(()=>{
  window.__R07=[];
  for(const type of ['pointerdown','pointerup','input','change'])document.addEventListener(type,e=>{
   if(e.target?.id==='param-loadR')window.__R07.push({type,trusted:e.isTrusted,val:e.target.value,x:e.clientX??null,y:e.clientY??null});
  },true);
 });
 await p.mouse.click(control.x,control.y);
 await settle();
 const atOnce=await state(),events=await p.evaluate(()=>window.__R07);
 report.changed={val:await dial.inputValue(),visible:(await p.getByTestId('param-value-loadR').textContent()).trim(),atOnce,events,original:await snapshot('02-real-pointer-R12-fresh-experiment')};
 assert.equal(report.changed.val,'12');assert.match(report.changed.visible,/12\.0\s*Ω/);
 assert.ok(events.some(x=>x.type==='pointerdown'&&x.trusted)&&events.some(x=>x.type==='input'&&x.trusted&&x.val==='12')&&events.some(x=>x.type==='pointerup'&&x.trusted));
 await p.waitForFunction(()=>JSON.parse(document.querySelector('[data-testid=simulation-canvas]').dataset.generatorRendered)?.loadR===12);
 const fresh=await state();near(fresh.t,0,1e-10,'actual parameter change restarts the experiment');assert.equal(fresh.jouleHeatJ,0);
 near(fresh.uRmsV,2*Math.PI,1e-10,'R leaves source/load RMS alone');near(fresh.pAvgW,Math.PI**2/3,1e-10,'mean power now 4π²/12');
 for(let i=0;i<7;i++)await step.click();await settle();
 const later=await state();near(later.t,7/60,1e-9,'actual R12 single-step phase');
 const e=4*Math.PI*Math.sin(4*Math.PI*later.t);
 near(later.sourceEmfV,e,1e-9,'signed physical e');near(later.uInstV,e,1e-9,'positive source passes to load');
 near(later.currentA,e/12,1e-9,'actual R12 load current');near(later.pInstW,e*e/12,1e-9,'actual R12 heating power');
 const labels={};
 for(const [k,v] of [['uInstV','V'],['uRmsV','V'],['currentA','A'],['pInstW','W'],['pAvgW','W']]){
  const lbl=(await p.getByTestId('generator-'+k).textContent()).trim();assert.ok(lbl.endsWith(' '+v));
  near(parseFloat(lbl.replace('−','-')),later[k],.00051,k+' native displayed number');labels[k]=lbl;
 }
 report.after={later,labels,original:await snapshot('03-actual-R12-positive-readouts')};
 assert.deepEqual(report.errors,[]);assert.deepEqual(report.external,[]);
 report.status='EXACT_REUSED_DIST_REAL_R_CONTROL_NOT_STRICT';
 await c.close();
}catch(e){report.status='RED_PRESERVE_ACTUAL';report.error=String(e.stack??e);if(p&&!p.isClosed())await snapshot('stopped-only-real-R').catch(()=>{});console.error(e);process.exitCode=1;}
finally{if(browser)await browser.close().catch(()=>{});if(server)await new Promise(r=>server.close(r));fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(report,null,2)+'\n');}
