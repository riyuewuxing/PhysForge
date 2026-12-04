import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {launchBrowser,startDistServer,selectPreset} from './visual-audit.mjs';
const dist='apps/web/dist',out='artifacts/dot-m07-print-lanes';
const hash=b=>createHash('sha256').update(b).digest('hex');
const walk=d=>fs.readdirSync(d,{withFileTypes:true}).sort((a,b)=>a.name<b.name?-1:a.name>b.name?1:0).flatMap(e=>{
 const f=path.join(d,e.name);return e.isDirectory()?walk(f):[[path.relative(dist,f),hash(fs.readFileSync(f))]];
});
const report={source:execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),dist:hash(JSON.stringify(walk(dist))),cases:[],errors:[],outside:[],photos:{}};
fs.mkdirSync(out,{recursive:true});
const {server,origin}=await startDistServer();let b,c;
try {
 b=await launchBrowser();report.browser=b.version();
 for(const id of ['turntable-friction-flip','turntable-a-dominant','turntable-balanced','turntable-breakout','conical-pendulum-steady']){
  c=await b.newContext({viewport:{width:1440,height:900},deviceScaleFactor:1,locale:'zh-CN',serviceWorkers:'block',acceptDownloads:true});
  const p=await c.newPage(), t=x=>p.getByTestId(x),canvas=t('simulation-canvas');
  p.on('pageerror',e=>report.errors.push(e.message));
  p.on('request',r=>{if(/^https?:/.test(r.url())&&!r.url().startsWith(origin+'/'))report.outside.push(r.url())});
  const settle=()=>p.evaluate(async()=>{await document.fonts.ready;for(let i=0;i<3;i++)await new Promise(requestAnimationFrame);});
  const reportCase={id,checks:{},failures:[]};report.cases.push(reportCase);
  const picture=async name=>{const f=id+'-'+name+'.png';report.photos[f]=hash(await p.screenshot({path:out+'/'+f,timeout:3500}));};
  const attempt=async(name,fn)=>{try{reportCase.checks[name]=await fn();}catch(e){reportCase.failures.push({name,error:e.stack});try{await picture(name+'-hold');}catch{}}};
  const openTools=async()=>{if(!await t('tools-menu').isVisible())await t('btn-tools-menu').click();};
  const closeTools=async()=>{if(await t('tools-menu').isVisible())await t('btn-tools-menu').click();};
  const get=()=>canvas.evaluate(e=>({state:JSON.parse(e.dataset.turntableRendered),camera:JSON.parse(e.dataset.turntableViewport)}));
  await p.goto(origin+'/PhysForge/?model=mech-conical-turntable');
  await p.waitForFunction(()=>Boolean(document.querySelector('[data-testid=simulation-canvas]')?.dataset.turntableRendered));
  if(!await t('preset-select').isVisible()){await openTools();await t('btn-tools-parameter-panel').click();await closeTools();}
  await selectPreset(p,id,true);await settle();
  await attempt('export',async()=>{
   assert.equal((await get()).state.t,0);
   if(await t('btn-export-studio').isVisible())await t('btn-export-studio').click();
   else{await openTools();await t('btn-export-studio-menu').click();}
   try{
    const box=t('svg-preview-box');await box.getByRole('img').or(box.locator('svg')).first().waitFor({state:'visible'});
    const svg=box.locator('svg');
    const m=await svg.evaluate(e=>({viewBox:e.getAttribute('viewBox'),labels:[...e.querySelectorAll('text')].map(x=>{
     const b=x.getBBox();return {text:x.textContent,x:b.x,y:b.y,w:b.width,h:b.height}}),lines:e.querySelectorAll('line,path,polyline,polygon').length}));
    assert.ok(m.viewBox&&m.lines>4&&m.labels.length>=3);
    const event=p.waitForEvent('download');await t('btn-download-svg').click();const download=await event;
    const f=id+'-actual-export.svg';await download.saveAs(out+'/'+f);const raw=fs.readFileSync(out+'/'+f);
    const verify=await p.evaluate(input=>{const d=new DOMParser().parseFromString(input,'image/svg+xml');const e=d.documentElement;
      return {valid:e.localName==='svg'&&!d.querySelector('parsererror'),vb:e.getAttribute('viewBox'),labels:[...e.querySelectorAll('text')].map(x=>x.textContent),lines:e.querySelectorAll('line,path,polyline,polygon').length};},raw.toString());
    assert.equal(verify.valid,true);assert.equal(verify.vb,m.viewBox);assert.equal(verify.lines,m.lines);
    assert.deepEqual(verify.labels,m.labels.map(x=>x.text));
    await picture('vector-studio');
    const oldPath='artifacts/m07-original-export/'+f;
    if(fs.existsSync(oldPath)){
      const old=fs.readFileSync(oldPath,'utf8');
      const strip=text=>text.replace(/<text\b[^>]*>[\s\S]*?<\/text>/g,'');
      assert.equal(strip(raw.toString()),strip(old),'all non-caption SVG bytes must remain identical');
      if(id==='conical-pendulum-steady')assert.equal(raw.toString(),old,'cone negative control must be byte-identical');
    }
    const collisions=[];
    for(let i=0;i<m.labels.length;i++)for(let j=i+1;j<m.labels.length;j++){
      const a=m.labels[i],b=m.labels[j];
      if(Math.min(a.x+a.w,b.x+b.w)>Math.max(a.x,b.x)&&Math.min(a.y+a.h,b.y+b.h)>Math.max(a.y,b.y))collisions.push([a.text,b.text]);
    }
    reportCase.textCollisions=collisions;
    assert.deepEqual(collisions,[],'printed labels overlap');
    return {file:f,bytes:raw.length,sha256:hash(raw),metrics:m};
   }finally{if(await t('btn-close-export-studio').isVisible())await t('btn-close-export-studio').click();await closeTools();}
  });
  await c.close();c=null;
 }
 assert.deepEqual(report.errors,[]);assert.deepEqual(report.outside,[]);
 assert.ok(report.cases.every(r=>r.failures.length===0),'scoped proof has preserved failures');
 report.status='M07_DISK_PRINT_LANES_NATIVE_PASS_PENDING_VISUAL';
}catch(e){report.failure=e.stack;throw e;}
finally{fs.writeFileSync(out+'/report.json',JSON.stringify(report,null,2)+'\n');await c?.close();await b?.close();await new Promise(resolve=>server.close(resolve));}
