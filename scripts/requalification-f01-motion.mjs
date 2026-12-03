import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {launchBrowser,selectPreset,startDistServer} from './visual-audit.mjs';

const model='thermo-piston-gas-laws',out='artifacts/requalification-f01-motion',dist='apps/web/dist';
const digest=b=>createHash('sha256').update(b).digest('hex');
const git=args=>execFileSync('git',args,{encoding:'utf8'}).trim();
const source=git(['rev-parse','HEAD']),build=JSON.parse(fs.readFileSync(dist+'/t02-build-provenance.json','utf8'));
const walk=p=>fs.readdirSync(p,{withFileTypes:true}).sort((a,b)=>a.name<b.name?-1:a.name>b.name?1:0).flatMap(e=>{
  const f=path.join(p,e.name);return e.isDirectory()?walk(f):e.name==='t02-build-provenance.json'?[]:[[path.relative(dist,f),digest(fs.readFileSync(f))]];
});
assert.equal(build.distSha256,digest(JSON.stringify(walk(dist))));
assert.equal(build.indexSha256,digest(fs.readFileSync(dist+'/index.html')));
assert.equal(git(['merge-base',build.source,source]),build.source);
assert.ok(git(['diff','--name-only',build.source,source]).split('\n').filter(Boolean).every(s=>/^(scripts\/|docs\/|\.github\/workflows\/)/.test(s)));
if(process.env.PHYSFORGE_PRODUCT_SHA)assert.equal(build.source,process.env.PHYSFORGE_PRODUCT_SHA);
fs.mkdirSync(out,{recursive:true});
const {server,origin}=await startDistServer();
const rows={},photos={},external=[],pageErrors=[];
let browser;
try{
 browser=await launchBrowser();
 const page=await browser.newPage({viewport:{width:1920,height:1080},locale:'zh-CN',serviceWorkers:'block'});
 page.on('pageerror',e=>pageErrors.push(e.message));
 page.on('request',r=>{if(/^https?:/.test(r.url())&&!r.url().startsWith(origin+'/'))external.push(r.url());});
 await page.goto(origin+'/PhysForge/?model='+model);
 await page.waitForFunction(()=>document.querySelector('[data-testid=app-shell]')?.dataset.modelId==='thermo-piston-gas-laws'&&document.querySelector('[data-testid=preset-select] option[value=cylinder-cooling-hit-pin]'));
 const settle=()=>page.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);});
 for(const preset of ['cylinder-pin-detach','cylinder-cooling-hit-pin'])for(const full of [false,true]){
  await selectPreset(page,preset,true);await settle();
  if(full){await page.getByTestId('btn-fullscreen-speech').click();await settle();}
  const record=await page.evaluate(async()=>{
   const c=document.querySelector('[data-testid=simulation-canvas]');
   const get=()=>JSON.parse(c.dataset.thermoRendered);
   const visible=()=>[...document.querySelectorAll('[data-testid=btn-play-pause]')].find(x=>x.getBoundingClientRect().width>0);
   const initial=get(),delta=.10,frames=[];
   if(initial.t!==0||visible().getAttribute('aria-label')!=='运行')throw Error('expected an untouched initial state');
   const start=performance.now();
   function copy(s){
    // Encode the already painted source canvas, not a reconstructed diagram.
    const bytes=c.toDataURL('image/jpeg',.88);
    frames.push({data:bytes.slice(bytes.indexOf(',')+1),t:s.t,wallMs:performance.now()-start,T:s.temperatureK,phase:s.floating,
     event:s.events.at(-1)?.time??null,pressure:s.pressureKPa,volume:s.volumeL});
   }
   copy(initial);visible().click();
   const critical=Math.abs(initial.criticalTempK-initial.initialTempK)/initial.heatingRateKPerS;
   const end=Math.abs(initial.targetTempK-initial.initialTempK)/initial.heatingRateKPerS;
   while(true){
    await new Promise(requestAnimationFrame);
    const s=get(),p=frames.at(-1);
    if(s.t>p.t&&(s.t>=end||s.floating!==p.phase||s.t>=p.t+delta)) copy(s);
    if(s.t>=end){const b=visible();if(b?.getAttribute('aria-label')==='暂停')b.click();break;}
    if(performance.now()-start>20000)throw Error('real motion acquisition timed out');
   }
   return {frames,critical,end,target:initial.targetTempK,size:[c.width,c.height]};
  });
  const id=preset+'-'+(full?'full':'bench'),C=record.critical;
  const sequence=record.frames.map(({data,...x},i)=>{
   const bytes=Buffer.from(data,'base64'),f=id+'-'+String(i).padStart(2,'0')+'.jpg';
   assert.ok(bytes[0]===255&&bytes[1]===216&&bytes.length>10000);
   fs.writeFileSync(out+'/'+f,bytes);photos[f]=digest(bytes);return {f,...x};
  });
  const pre=sequence.filter(x=>x.t<C).at(-1),post=sequence.find(x=>x.t>C);
  assert.ok(sequence.length>=19&&pre&&post&&post.t-pre.t<=.22,JSON.stringify({id,pre,post,count:sequence.length}));
  assert.ok(sequence[0].t===0&&sequence.at(-1).T===record.target&&post.event!==null);
  assert.ok(sequence.every((x,i)=>i===0||(x.t>sequence[i-1].t&&x.t-sequence[i-1].t<=.30)));
  rows[id]={critical:C,end:record.end,actualEvent:post.event,size:record.size,sequence};
  if(full){await page.getByTestId('btn-exit-fullscreen-speech').click();await settle();}
 }
 assert.deepEqual(external,[]);assert.deepEqual(pageErrors,[]);
}finally{
 fs.writeFileSync(out+'/report.json',JSON.stringify({source,build,browser:browser?.version(),rows,photos,external,pageErrors},null,2));
 await browser?.close();await new Promise(resolve=>server.close(resolve));
}
