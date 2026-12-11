
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {launchBrowser,startDistServer,selectPreset} from '../../../../scripts/visual-audit.mjs';

const model='modern-photoelectric-compton', source=process.env.GITHUB_SHA,
 allStock=[
   {id:'photoelectric-sodium-violet',lambda:405,metal:'Na',initial:1.4,edit:2,work:2.36},
   {id:'photoelectric-red-below-cutoff',lambda:650,metal:'Zn',initial:2,edit:2.5,work:4.31},
   {id:'photoelectric-shutter-closed',lambda:405,metal:'Na',initial:0,edit:1,work:2.36},
   {id:'photoelectric-same-frequency-bright',lambda:405,metal:'Na',initial:3,edit:2.5,work:2.36}
 ];
const stock=process.env.PF_N01_VIOLET_ONLY==='1'?allStock.filter(c=>c.lambda===405):allStock;
const out=path.resolve('evidence/visible-light-physics');const manifest=JSON.parse(fs.readFileSync('offline/visible_four_manifest.json'));assert.equal(manifest.product,process.env.PF_PRODUCT);assert.deepEqual(new Set(manifest.rows.map(q=>q.key)),new Set(allStock.map(q=>q.id)));
fs.mkdirSync(out,{recursive:true});assert.match(source??'',/^[a-f0-9]{40}$/);
const h=b=>createHash('sha256').update(b).digest('hex');
const report={source,product:process.env.PF_PRODUCT,scope:'Static visible-light 405/650nm classroom photoelectric intensity only; no X-ray, isotope, high-energy/glass hardware or source engineering.',rows:[],exports:[],status:'HOLD'};
const near=(x,y,label,t=1e-8)=>assert.ok(Number.isFinite(x)&&Math.abs(x-y)<=t,label+': '+x+' versus '+y);
function inspect(s,c,intensity){
 assert.equal(s.mode,'photoelectric');assert.equal(s.wavelengthNm,c.lambda);assert.equal(s.cathodeMetal,c.metal);assert.equal(s.outerTime,0);
 near(s.intensityRel,intensity,'authored/edited intensity');
 const eph=(6.62607015e-34*299792458/1.602176634e-19)*1e9/c.lambda;
 near(s.photonEnergyEv,eph,'independent exact SI hc/lambda',2e-6);near(s.workFunctionEv,c.work,'actual work function');
 const threshold=eph>c.work, light=intensity>0&&threshold;
 assert.equal(s.thresholdPassed,Number(threshold));assert.equal(s.emissionActive,Number(light));assert.equal(s.stoppingDefined,Number(light));
 if(!light){near(s.currentMa,0,'no measured photoelectric current');assert.equal(s.stoppingVoltageV,undefined,'no stopping measurement with dark shutter or sub-threshold frequency');}
 if(!threshold)assert.equal(s.maxKineticEv,undefined,'no maximum kinetic energy displayed for nonemitted electrons');
 else near(s.maxKineticEv,eph-c.work,'independent above-threshold kinetic energy scale',2e-6);
 if(light){assert.ok(s.currentMa>0);near(s.stoppingVoltageV,eph-c.work,'positive retarding magnitude independent of light intensity',2e-6);}
 return {eph,threshold,light};
}
let browser,site;
try{
 site=await startDistServer();browser=await launchBrowser();
 for(const c of stock){
  const stockFile=manifest.rows.find(q=>q.key===c.id&&q.model===model);assert.ok(stockFile);const file=stockFile.file,html=path.resolve('offline',file);
  const raw=fs.readFileSync(html);assert.equal(h(raw),stockFile.sha256);assert.equal(raw.length,stockFile.bytes);assert.ok(raw.length<=2500000,'exact native HTML cap');report.exports.push({file,bytes:raw.length,sha256:h(raw)});
  for(const offline of [false,true]){
   const host=offline?'file':'web',cid=offline?'sf-canvas':'simulation-canvas';
   const row={host,preset:c.id,images:[],errors:[],status:'HOLD'};report.rows.push(row);
   const ctx=await browser.newContext({viewport:{width:1440,height:900},locale:'zh-CN',deviceScaleFactor:1,offline,serviceWorkers:'block'});
   const p=await ctx.newPage();p.setDefaultTimeout(12000);
   p.on('pageerror',e=>row.errors.push(e.message));p.on('request',r=>{if(/^https?:/.test(r.url())&&(offline||!r.url().startsWith(site.origin+'/')))row.errors.push(r.url())});
   const cv=p.getByTestId(cid),read=()=>cv.evaluate(e=>JSON.parse(e.dataset.quantumRendered||'null'));
   async function snap(tag){const file=c.id+'-'+host+'-'+tag+'.png';const bytes=await p.screenshot({path:path.join(out,file)});row.images.push({file,bytes:bytes.length,sha256:h(bytes)});}
   try{
    await p.goto(offline?pathToFileURL(html).href:site.origin+'/PhysForge/?model='+model+'&preset='+c.id);
    if(!offline){
     await p.waitForFunction(m=>document.querySelector('[data-testid=app-shell]')?.dataset.modelId===m,model);
     await selectPreset(p,c.id,true);
    }
    await p.waitForFunction(({id,lambda})=>JSON.parse(document.querySelector('[data-testid="'+id+'"]')?.dataset.quantumRendered||'null')?.wavelengthNm===lambda,{id:cid,lambda:c.lambda});
    row.before=await read();row.beforeOracle=inspect(row.before,c,c.initial);await snap('authored');
    assert.ok(c.lambda>=380&&c.lambda<=780);
    const group=p.getByTestId('direct-scalar-n01-photo-source');await group.waitFor({state:'visible'});
    const b=await group.boundingBox(),tested=await p.evaluate(({x,y})=>document.elementFromPoint(x,y)?.closest('[data-testid]')?.getAttribute('data-testid'),{x:b.x+b.width/2,y:b.y+b.height/2});
    assert.equal(tested,'direct-scalar-n01-photo-source','actual optical source control is unobscured');
    await p.evaluate(()=>{window.__photoIntensityEvents=[];for(const type of ['input','keydown'])document.addEventListener(type,e=>window.__photoIntensityEvents.push({type,trusted:e.isTrusted,key:e.key??null,id:e.target?.getAttribute?.('data-testid')}),true)});
    await group.click();const fid='direct-scalar-value-intensityRel';const fld=p.getByTestId(fid);await fld.waitFor({state:'visible'});
    near(Number(await fld.inputValue()),c.initial,'native source value');
    await fld.fill(String(c.edit));assert.ok(await fld.evaluate(e=>e.type==='number'&&e.checkValidity()));
    await fld.press('Enter');await fld.waitFor({state:'hidden'});
    await p.waitForFunction(({id,intensity})=>Math.abs(JSON.parse(document.querySelector('[data-testid="'+id+'"]')?.dataset.quantumRendered||'null')?.intensityRel-intensity)<1e-8,{id:cid,intensity:c.edit});
    row.events=await p.evaluate(()=>window.__photoIntensityEvents);
    assert.ok(row.events.some(e=>e.type==='input'&&e.trusted&&e.id===fid)&&row.events.some(e=>e.type==='keydown'&&e.trusted&&e.key==='Enter'&&e.id===fid));
    row.after=await read();row.afterOracle=inspect(row.after,c,c.edit);
    if(c.id==='photoelectric-same-frequency-bright'){
     near(row.after.currentMa/row.before.currentMa,c.edit/c.initial,'actual same-frequency relative current proportionality');
     near(row.after.stoppingVoltageV,row.before.stoppingVoltageV,'intensity cannot move stopping point');
    }
    if(c.id==='photoelectric-shutter-closed'){
     assert.equal(row.before.emissionActive,0);assert.equal(row.after.emissionActive,1);assert.ok(row.after.currentMa>0);
    }
    assert.deepEqual(row.errors,[]);await snap('native-source-edit');row.status='PASS_SCOPED';
   }catch(e){row.error=String(e.stack??e);try{await snap('hold')}catch{}}
   finally{await ctx.close()}
  }
  const [a,b]=report.rows.slice(-2);
  if(a.status===b.status&&a.status==='PASS_SCOPED'){
   for(const k of ['thresholdPassed','emissionActive','stoppingDefined','currentMa','maxKineticEv','stoppingVoltageV','photonEnergyEv','wavelengthNm','intensityRel']){
    assert.equal(a.before[k],b.before[k],k+' actual native origin stock parity');
    assert.equal(a.after[k],b.after[k],k+' actual native origin edited parity');
   }
  }
 }
 if(report.rows.length===stock.length*2&&report.rows.every(r=>r.status==='PASS_SCOPED'))report.status='PASS_SCOPED';
}catch(e){report.error=String(e.stack??e)}
finally{
 fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(report,null,2)+'\n');
 if(browser)await browser.close();if(site)await new Promise(r=>site.server.close(r));
}
console.log(JSON.stringify({status:report.status,rows:report.rows.map(r=>[r.preset,r.host,r.status,r.error]),error:report.error}));
if(report.status!=='PASS_SCOPED')process.exitCode=1;
