
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {launchBrowser,startDistServer,selectPreset} from './visual-audit.mjs';

const model='mech-projectile-coupling',preset='flat-throw-onto-37deg',source=process.env.GITHUB_SHA;
assert.match(source??'',/^[a-f0-9]{40}$/);
const out=path.resolve('artifacts/dot-direct-m04-classroom-mass');
fs.mkdirSync(out,{recursive:true});
const h=b=>createHash('sha256').update(b).digest('hex');
const report={source,model,preset,scope:'Benign horizontal classroom model before motion. Native mass edit and energy readbacks only; no launch setting, aiming, trajectory advancement, terminal event, hardware, or mixed/oblique cases.',rows:[],status:'HOLD'};
const near=(x,y,k)=>assert.ok(Number.isFinite(x)&&Math.abs(x-y)<1e-8,k+': '+x+' vs '+y);
const html=path.join(out,preset+'.html');
let site,browser;
try{
 const e=spawnSync(process.execPath,['apps/singlefile-exporter/export.mjs','--model',model,'--preset',preset,'--out',html],{encoding:'utf8',timeout:180000,maxBuffer:8*1024*1024});
 assert.ok(!e.error&&e.status===0,String(e.error||e.stderr).slice(-1000));
 const buf=fs.readFileSync(html);assert.ok(buf.length<=2500000);report.html={file:path.basename(html),bytes:buf.length,sha256:h(buf)};
 site=await startDistServer();browser=await launchBrowser();
 for(const offline of [false,true]){
  const host=offline?'file':'web',id=offline?'sf-canvas':'simulation-canvas';
  const ctx=await browser.newContext({viewport:{width:1440,height:900},locale:'zh-CN',deviceScaleFactor:1,offline,serviceWorkers:'block'});
  const p=await ctx.newPage();p.setDefaultTimeout(10000);
  const row={host,status:'HOLD',images:[],errors:[]};report.rows.push(row);
  p.on('pageerror',e=>row.errors.push(e.message));p.on('request',r=>{if(/^https?:/.test(r.url())&&(offline||!r.url().startsWith(site.origin+'/')))row.errors.push(r.url())});
  const canvas=p.getByTestId(id),read=()=>canvas.evaluate(c=>JSON.parse(c.dataset.projectileRendered||'null'));
  async function snap(tag){const file=host+'-'+tag+'.png';const buf=await p.screenshot({path:path.join(out,file)});row.images.push({file,bytes:buf.length,sha256:h(buf)});}
  try{
   await p.goto(offline?pathToFileURL(html).href:site.origin+'/PhysForge/?model='+model);
   if(!offline){
    await p.waitForFunction(m=>document.querySelector('[data-testid=app-shell]')?.dataset.modelId===m,model);
    await selectPreset(p,preset,true);
   }
   await p.waitForFunction(id=>{const s=JSON.parse(document.querySelector('[data-testid="'+id+'"]')?.dataset.projectileRendered||'null');return s?.mode==='incline-flat'&&s.t===0;},id);
   if(offline){
    const t=p.getByTestId('sf-toggle-parameters');
    if(await t.count()&&await t.getAttribute('aria-expanded')==='false')await t.click();
   }
   const side=(offline?'sf-param-':'param-slider-'),m=p.getByTestId(side+'mass'),theta=p.getByTestId(side+'inclineDeg');
   near(Number(await theta.inputValue()),37,'authored classroom incline angle');
   near(Number(await m.inputValue()),1,'authored actual mass parameter');
   const s=await read();row.before=s;
   assert.equal(s.landed,0);assert.equal(s.terminal,0);
   for(const k of ['x','y','vy'])near(s[k],0,'at authored initial state '+k);
   near(s.kineticEnergy,.5*(s.vx**2+s.vy**2),'independent initial kinetic energy');
   near(s.totalMechanicalEnergy,s.kineticEnergy,'initial physical height uses actual zero reference');
   await snap('authored-inclined-plane');
   const f='direct-scalar-value-mass';
   await p.evaluate(()=>{window.__m04MassNative=[];for(const type of ['input','keydown'])document.addEventListener(type,e=>window.__m04MassNative.push({type,trusted:e.isTrusted,key:e.key??null,id:e.target?.getAttribute?.('data-testid')}),true)});
   const group=p.getByTestId('direct-scalar-m04-incline-particle-inputs');await group.waitFor({state:'visible'});
   const b=await group.boundingBox(),target=await p.evaluate(({x,y})=>document.elementFromPoint(x,y)?.closest('[data-testid]')?.getAttribute('data-testid'),{x:b.x+b.width/2,y:b.y+b.height/2});
   assert.equal(target,'direct-scalar-m04-incline-particle-inputs','real visual model owner');
   await group.click();const field=p.getByTestId(f);
   near(Number(await field.inputValue()),1,'native actual input value');
   await field.fill('1.5');assert.ok(await field.evaluate(e=>e.type==='number'&&e.checkValidity()));
   await field.press('Enter');await field.waitFor({state:'hidden'});
   await p.waitForFunction(id=>Number(document.querySelector('[data-testid="'+id+'"]')?.value)===1.5,side+'mass');
   const a=await read();row.after=a;row.events=await p.evaluate(()=>window.__m04MassNative);
   assert.ok(row.events.some(e=>e.type==='input'&&e.trusted&&e.id===f)&&row.events.some(e=>e.type==='keydown'&&e.trusted&&e.key==='Enter'&&e.id===f));
   for(const k of ['x','y','vx','vy','t','terminal','landed'])near(a[k],s[k],'mass must not change initial state geometry/coordinate/clock '+k);
   near(Number(await theta.inputValue()),37,'same actual authored incline after local mass edit');
   near(a.kineticEnergy,.5*1.5*(a.vx**2+a.vy**2),'independent edited energy');
   near(a.kineticEnergy/s.kineticEnergy,1.5,'true energy changes with mass only');
   near(a.totalMechanicalEnergy,a.kineticEnergy,'unchanged initial height reference');assert.deepEqual(row.errors,[]);
   await snap('native-mass-energy');row.status='PASS_SCOPED';
  }catch(e){row.error=String(e.stack??e);try{await snap('hold')}catch{}}
  finally{await ctx.close();}
 }
 if(report.rows.length===2&&report.rows.every(r=>r.status==='PASS_SCOPED')){
  assert.deepEqual(report.rows[0].before,report.rows[1].before);
  assert.deepEqual(report.rows[0].after,report.rows[1].after);
  report.status='PASS_SCOPED';
 }
}catch(e){report.error=String(e.stack??e)}
finally{
 fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(report,null,2)+'\n');
 if(browser)await browser.close();if(site)await new Promise(r=>site.server.close(r));
}
console.log(JSON.stringify({status:report.status,result:report.rows.map(x=>[x.host,x.status,x.error]),error:report.error}));
if(report.status!=='PASS_SCOPED')process.exitCode=1;
