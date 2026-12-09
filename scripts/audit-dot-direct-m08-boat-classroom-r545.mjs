
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {launchBrowser,startDistServer,selectPreset} from './visual-audit.mjs';

const model='mech-collision-recoil',source=process.env.GITHUB_SHA;
const cases=[{preset:'boat-person-recoil',peak:2},{preset:'boat-zero-speed',peak:0}];
assert.match(source??'',/^[a-f0-9]{40}$/);
const out=path.resolve('artifacts/dot-direct-m08-boat-classroom');
fs.mkdirSync(out,{recursive:true});
const h=b=>createHash('sha256').update(b).digest('hex');
const report={source,model,scope:'Only two human/boat classroom point bodies. Native local mass edit, true browser early relative walking/barycentre and a zero-speed negative control. No collisions, hardware or unrelated simulation modes.',exports:[],rows:[],status:'HOLD'};
const near=(x,y,k)=>assert.ok(Number.isFinite(x)&&Math.abs(x-y)<1e-8,k+': '+x+' vs '+y);
let site,browser;
try{
 site=await startDistServer();browser=await launchBrowser();
 for(const {preset,peak} of cases){
 const html=path.join(out,preset+'.html');
 const e=spawnSync(process.execPath,['apps/singlefile-exporter/export.mjs','--model',model,'--preset',preset,'--out',html],{encoding:'utf8',timeout:180000,maxBuffer:8*1024*1024});
 assert.ok(!e.error&&e.status===0,String(e.error||e.stderr).slice(-1000));
 const buf=fs.readFileSync(html);assert.ok(buf.length<=2500000);report.exports.push({file:path.basename(html),bytes:buf.length,sha256:h(buf)});
 for(const offline of [false,true]){
  const host=offline?'file':'web',id=offline?'sf-canvas':'simulation-canvas';
  const ctx=await browser.newContext({viewport:{width:1440,height:900},locale:'zh-CN',deviceScaleFactor:1,offline,serviceWorkers:'block'});
  const p=await ctx.newPage();p.setDefaultTimeout(10000);
  const row={host,preset,status:'HOLD',images:[],errors:[]};report.rows.push(row);
  p.on('pageerror',e=>row.errors.push(e.message));p.on('request',r=>{if(/^https?:/.test(r.url())&&(offline||!r.url().startsWith(site.origin+'/')))row.errors.push(r.url())});
  const canvas=p.getByTestId(id),read=()=>canvas.evaluate(c=>JSON.parse(c.dataset.collisionRendered||'null'));
  async function snap(tag){const file=preset+'-'+host+'-'+tag+'.png';const buf=await p.screenshot({path:path.join(out,file)});row.images.push({file,bytes:buf.length,sha256:h(buf)});}
  try{
   await p.goto(offline?pathToFileURL(html).href:site.origin+'/PhysForge/?model='+model);
   if(!offline){
    await p.waitForFunction(m=>document.querySelector('[data-testid=app-shell]')?.dataset.modelId===m,model);
    await selectPreset(p,preset,true);
   }
   await p.waitForFunction(id=>{const s=JSON.parse(document.querySelector('[data-testid="'+id+'"]')?.dataset.collisionRendered||'null');return s?.mode==='boat-recoil'&&s.t===0;},id);
   if(offline){
    const t=p.getByTestId('sf-toggle-parameters');
    if(await t.count()&&await t.getAttribute('aria-expanded')==='false')await t.click();
   }
   const side=(offline?'sf-param-':'param-slider-');
   const expectedParams={mass1:1,mass2:3,blockLength:3,v10:peak};
   for(const [k,v] of Object.entries(expectedParams))near(Number(await p.getByTestId(side+k).inputValue()),v,'actual authored boat '+k);
   const s=await read();row.before=s;
   for(const k of ['px','vx1','vx2','relativeSpeed','ek'])near(s[k],0,'true both at rest initially '+k);
   near(s.relativePosition,-1.35,'step begins at left marked deck position');
   if(peak===0)assert.equal(s.walkDuration,undefined,'no fictitious duration at zero peak');
   else near(s.walkDuration,2.7,'independent exact authored walking duration');
   await snap('authored-boat');
   const f='direct-scalar-value-mass1';
   await p.evaluate(()=>{window.__m08BoatNative=[];for(const type of ['input','keydown'])document.addEventListener(type,e=>window.__m08BoatNative.push({type,trusted:e.isTrusted,key:e.key??null,id:e.target?.getAttribute?.('data-testid')}),true)});
   const group=p.getByTestId('direct-scalar-m08-boat-initial');await group.waitFor({state:'visible'});
   const b=await group.boundingBox(),target=await p.evaluate(({x,y})=>document.elementFromPoint(x,y)?.closest('[data-testid]')?.getAttribute('data-testid'),{x:b.x+b.width/2,y:b.y+b.height/2});
   assert.equal(target,'direct-scalar-m08-boat-initial','real visual model owner');
   await group.click();const field=p.getByTestId(f);
   near(Number(await field.inputValue()),1,'native actual input value');
   await field.fill('1.4');assert.ok(await field.evaluate(e=>e.type==='number'&&e.checkValidity()));
   await field.press('Enter');await field.waitFor({state:'hidden'});
   await p.waitForFunction(id=>Number(document.querySelector('[data-testid="'+id+'"]')?.value)===1.4,side+'mass1');
   const a=await read();row.after=a;row.events=await p.evaluate(()=>window.__m08BoatNative);
   assert.ok(row.events.some(e=>e.type==='input'&&e.trusted&&e.id===f)&&row.events.some(e=>e.type==='keydown'&&e.trusted&&e.key==='Enter'&&e.id===f));
   const mass=1.4,boat=3,M=mass+boat,L=3,S=.9*L;
   for(const k of ['vx1','vx2','t','px','ek'])near(a[k],s[k],'true both at rest after local edit '+k);
   near(a.x1,s.x1,'person and boat stay in the same arranged initial locations through mass edit');
   near(a.x2,s.x2,'boat initial hull location preserved through mass edit');
   near(a.xCm,(mass*s.x1+boat*s.x2)/M,'initial centre of mass must recompute after actual mass change');
   near(a.relativePosition,-S/2,'same marked initial deck position');
   near((mass*a.x1+boat*a.x2)/M,a.xCm,'weighted x of actual displayed bodies');
   await snap('native-person-mass');
   const step=offline?p.getByRole('button',{name:'单步',exact:true}):p.getByTestId('btn-step');
   row.actualSteps=[];let prev=a;
   for(let j=0;j<4;j++){
    await step.click();
    await p.waitForFunction(({id,t})=>JSON.parse(document.querySelector('[data-testid="'+id+'"]')?.dataset.collisionRendered||'null')?.t>t,{id,t:prev.t});
    const v=await read();assert.ok(v.t<=.08,'bounded actual early browser frames');
    const T=peak===0?null:2*S/peak,u=T?v.t/T:0,relative=-S/2+S*(u-Math.sin(2*Math.PI*u)/(2*Math.PI));
    const relSpeed=peak*Math.sin(Math.PI*u)**2;
    near(v.relativePosition,relative,'independent integrated relative deck position');
    near(v.relativeSpeed,relSpeed,'independent given smooth relative walk');
    near(v.vx1,boat/M*relSpeed,'actual person speed contribution');
    near(v.vx2,-mass/M*relSpeed,'actual boat recoil contribution');
    near(v.px,0,'system horizontally force-free');
    near(v.xCm,a.xCm,'new physical centre of mass remains constant during internal walk');
    if(peak===0){assert.equal(v.walkDuration,undefined,'stationary zero case no fictitious period');near(v.ek,0,'zero-speed actual kinetic energy');}
    else{near(v.walkDuration,T,'visible actual finite duration');near(v.ek,.5*mass*boat/M*relSpeed**2,'actual internal-work kinetic energy, not claimed conserved');}
    row.actualSteps.push(v);prev=v;
   }
   await group.waitFor({state:'hidden'});
   assert.deepEqual(row.errors,[]);await snap('true-bounded-walk-frames');row.status='PASS_SCOPED';
  }catch(e){row.error=String(e.stack??e);try{await snap('hold')}catch{}}
  finally{await ctx.close();}
 }
 const [web,file]=report.rows.slice(-2);
 if(web.status==='PASS_SCOPED'&&file.status==='PASS_SCOPED')assert.deepEqual(web.actualSteps,file.actualSteps,'exact classroom body-state parity');
 }
 if(report.rows.length===4&&report.rows.every(r=>r.status==='PASS_SCOPED'))report.status='PASS_SCOPED';
}catch(e){report.error=String(e.stack??e)}
finally{
 fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(report,null,2)+'\n');
 if(browser)await browser.close();if(site)await new Promise(r=>site.server.close(r));
}
console.log(JSON.stringify({status:report.status,result:report.rows.map(x=>[x.host,x.status,x.error]),error:report.error}));
if(report.status!=='PASS_SCOPED')process.exitCode=1;
