import assert from 'node:assert/strict';
import fs from 'node:fs';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {createHash} from 'node:crypto';
import {launchBrowser,startDistServer,selectPreset} from './visual-audit.mjs';

const source=process.env.GITHUB_SHA;
assert.match(source??'',/^[a-f0-9]{40}$/);
const model='em-ac-generator-rms',preset='duty-square-wave-rms';
const html=process.env.PF_E07_DUTY_HTML;
assert.ok(html&&fs.existsSync(html),'pass exact, independently exported authored synthetic square-wave classroom fixture');
const out='artifacts/dot-direct-e07-duty-native-cancel';
const digest=b=>createHash('sha256').update(b).digest('hex');
const exportBytes=fs.readFileSync(html),report={source,preset,scope:'Synthetic classroom duty rail only: actual owning power layer with active native touch cancellation and no change to the initial waveform or load state.',rows:[],html:{bytes:exportBytes.length,sha256:digest(exportBytes)}};
fs.mkdirSync(out,{recursive:true});
const browser=await launchBrowser(),site=await startDistServer();
try {
 for(const offline of [false,true]){
  const id=offline?'sf-canvas':'simulation-canvas', host=offline?'file':'web';
  const row={host,status:'HOLD',images:[],errors:[]};report.rows.push(row);
  const ctx=await browser.newContext({viewport:{width:1440,height:900},deviceScaleFactor:1,hasTouch:true,locale:'zh-CN',offline,serviceWorkers:'block'});
  const p=await ctx.newPage();p.setDefaultTimeout(10000);
  p.on('pageerror',e=>row.errors.push(e.message));
  p.on('request',r=>{if(/^https?:/.test(r.url())&&(offline||!r.url().startsWith(site.origin+'/')))row.errors.push(r.url());});
  const canvas=p.getByTestId(id);
  const read=()=>canvas.evaluate(c=>({s:JSON.parse(c.dataset.generatorRendered),v:JSON.parse(c.dataset.generatorView),r:c.getBoundingClientRect().toJSON()}));
  const physical=x=>Object.fromEntries(['t','waveform','dutyCycleD','sourceEmfV','uInstV','uRmsV','pAvgW','jouleHeatJ'].map(k=>[k,x.s[k]]));
  const point=({s,v,r})=>{
   const ppm=Math.min(v.width,v.height)*.24*v.scale,displayX=-2.25+4.5*s.dutyCycleD,displayY=-1.12;
   return {x:r.left+(.45*v.width+v.offsetX+displayX*ppm)*r.width/v.width,
           y:r.top+(.50*v.height+v.offsetY-displayY*ppm)*r.height/v.height};
  };
  const screenshot=async tag=>{const file=host+'-'+tag+'.png',bytes=await p.screenshot({path:out+'/'+file});row.images.push({file,bytes:bytes.length,sha256:digest(bytes)});};
  const hover=async (pt,wanted)=>{
   const hit=await p.evaluate(({x,y})=>document.elementFromPoint(x,y)?.getAttribute('data-testid'),pt);
   assert.equal(hit,id,'actual wedge geometry point is not obscured');
   await p.mouse.move(pt.x,pt.y);
   await p.waitForFunction(({id,wanted})=>(getComputedStyle(document.querySelector('[data-testid="'+id+'"]')).cursor==='pointer')===wanted,{id,wanted},{timeout:3500});
  };
  try {
   await p.goto(offline?pathToFileURL(resolve(html)).href:site.origin+'/PhysForge/?model='+model);
   if(!offline){
    await p.waitForFunction(m=>document.querySelector('[data-testid=app-shell]')?.dataset.modelId===m,model);
    await selectPreset(p,preset,true);
    if(!await p.getByTestId('right-control-panel').isVisible().catch(()=>false)){
     await p.getByTestId('btn-tools-menu').click();
     await p.getByTestId('btn-tools-parameter-panel').click();
    }
   }
   const toggle=offline?p.getByTestId('sf-layer-powerFill'):p.getByRole('checkbox',{name:'实际电压/功率与等面积平均功率',exact:true});
   if(!await toggle.isVisible().catch(()=>false)){
    if(offline)await p.getByTestId('sf-toggle-parameters').click();
    else await p.getByText('更多参数与图层',{exact:false}).first().click();
   }
   await toggle.waitFor({state:'visible'});
   await p.waitForFunction(id=>{const c=document.querySelector('[data-testid="'+id+'"]');const s=JSON.parse(c?.dataset.generatorRendered||'null');return s?.waveform==='duty-square'&&s?.t===0&&s?.dutyCycleD===.25&&!!c.dataset.generatorView;},id);
   const base=await read();assert.equal(await toggle.isChecked(),true);
   await p.evaluate(()=>{
    window.__e07DutyEvents=[];
    for(const type of ['pointerdown','gotpointercapture','pointercancel','lostpointercapture','click'])document.addEventListener(type,e=>{
     window.__e07DutyEvents.push({type,pointerId:e.pointerId,pointerType:e.pointerType,trusted:e.isTrusted,id:e.target?.getAttribute?.('data-testid')});
    },true);
   });
   await hover(point(base),true);
   await toggle.uncheck();
   const masked=await read();
   assert.deepEqual(physical(masked),physical(base));
   await hover(point(masked),false);
   await screenshot('actual-owner-layer-hidden');
   await toggle.check();
   const restored=await read(),at=point(restored);
   await hover(at,true);
   const dev=await ctx.newCDPSession(p);
   await dev.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{...at,id:1}]});
   await dev.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:at.x+.5,y:at.y+.5,id:1}]});
   await dev.send('Input.dispatchTouchEvent',{type:'touchCancel',touchPoints:[]});
   const trace=await p.evaluate(()=>window.__e07DutyEvents||[]);row.trace=trace;
   const begun=trace.find(e=>e.type==='pointerdown'&&e.trusted&&e.pointerType==='touch'&&e.id===id);assert.ok(begun,'capture starts on actual native duty rail');
   for(const type of ['gotpointercapture','pointercancel','lostpointercapture'])assert.ok(trace.some(e=>e.type===type&&e.trusted&&e.pointerId===begun.pointerId),type+' for the active rail pointer');
   const after=await read();assert.deepEqual(physical(after),physical(base),'horizontal check motion and cancellation preserve waveform and time');await hover(point(after),true);
   row.disabledEndpoint=point(masked);row.restoredEndpoint=point(after);row.physical=physical(after);
   await screenshot('active-cancel-releases-and-restores-duty');
   assert.deepEqual(row.errors,[]);row.status='PASS_SCOPED';
  }catch(e){row.error=String(e.stack??e);try{await screenshot('hold')}catch{}}
  finally{await ctx.close();}
 }
}finally{
 report.status=report.rows.length===2&&report.rows.every(r=>r.status==='PASS_SCOPED')?'PASS_SCOPED':'HOLD';
 fs.writeFileSync(out+'/report.json',JSON.stringify(report,null,2)+'\n');
 console.log(JSON.stringify(report.rows.map(({host,status,error})=>({host,status,error}))));
 await browser.close();await new Promise(r=>site.server.close(r));
 if(report.status==='HOLD')process.exitCode=1;
}
