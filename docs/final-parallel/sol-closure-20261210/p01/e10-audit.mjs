import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {chromium} from 'playwright';

const [root,trial,out]=['artifacts/old-dist','apps/web/dist','artifacts/p01-e10'];
const model='em-3d-magnetic-fields';
const views=[
  ['helmholtz-uniform-core-3d','helmholtz-coil',1.5,2,1.2,.7],
  ['single-loop-biot-savart','single-loop',1.2,2.5,1,.8],
  ['finite-solenoid-3d','finite-solenoid',1.5,2,.8,.9],
  ['uniform-3d-helical-pitch','uniform-helix',1,2,1.5,1],
  ['uniform-negative-charge','uniform-helix',-4,2,2.4,-.7],
  ['uniform-negative-field','uniform-helix',4,2,2.4,-.7],
  ['uniform-zero-field','uniform-helix',1,2,1.5,1],
  ['uniform-parallel-only','uniform-helix',1,2,0,1],
  ['finite-wire-reverse','straight-wire',1.2,-2.5,1,.5],
];
const hash=x=>createHash('sha256').update(x).digest('hex');
const report={schema:1,baseline:process.env.P01_BASE,product:process.env.P01_PRODUCT,probe:process.env.GITHUB_SHA,run:process.env.GITHUB_RUN_ID,scope:'Stock educational E10 only. Combined source stock audit; no physical hardware, final L3 or formal admission.',rows:[],performance:[],red:[]};
const save=()=>fs.writeFileSync(path.join(out,'browser.json'),JSON.stringify(report,null,2)+'\n');
const profiles={'html':'text/html','.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.webmanifest':'application/manifest+json','.svg':'image/svg+xml','.png':'image/png','.woff2':'font/woff2'};
function host(dist){
  const src=path.resolve(dist);
  return new Promise((resolve,reject)=>{
    const server=http.createServer((req,res)=>{
      const u=new URL(req.url,'http://127.0.0.1');const p=path.resolve(src,'.'+decodeURIComponent(u.pathname==='/'?'/index.html':u.pathname));
      if(!p.startsWith(src+path.sep)||!fs.existsSync(p)||!fs.statSync(p).isFile()){res.statusCode=404;res.end();return;}
      res.setHeader('Content-Type',profiles[path.extname(p)]??'application/octet-stream');fs.createReadStream(p).pipe(res);
    });
    server.on('error',reject);server.listen(0,'127.0.0.1',()=>resolve({server,url:'http://127.0.0.1:'+server.address().port}));
  });
}
const servers=await Promise.all([host(root),host(trial)]);
let browser;
try{browser=await chromium.launch({channel:'chrome',headless:true});}catch{browser=await chromium.launch({headless:true});}
report.browser=browser.version();
const start=async(ver,off,viewport)=>{
  const ctx=await browser.newContext({viewport,deviceScaleFactor:1,locale:'zh-CN',offline:off,serviceWorkers:'block'});
  const errors=[],external=[];const origin=servers[ver===0?0:1].url;
  const page=await ctx.newPage();
  page.on('pageerror',e=>errors.push(e.message));
  page.on('request',r=>{const u=r.url();if(/^https?:/.test(u)&&(off||new URL(u).origin!==origin))external.push(u);});
  await ctx.route('**/*',r=>{const u=r.request().url();return /^https?:/.test(u)&&(off||new URL(u).origin!==origin)?r.abort():r.continue();});
  await page.addInitScript(()=>{
    const e=[];window.P01Controls=e;
    for(const type of ['input','change'])addEventListener(type,x=>{
      const id=x.target?.getAttribute?.('data-testid');
      if(/qOverM$/.test(id??''))e.push({type,value:Number(x.target.value),trusted:x.isTrusted});
    },true);
  });
  const id=off?'sf-canvas':'three-stage-container';
  await page.goto(off?pathToFileURL(path.resolve(out,(ver===0?'old':'new')+'.html')).href:origin+'/?model='+model,{waitUntil:'load'});
  await page.getByTestId(id).waitFor({state:'visible',timeout:25000});
  await page.waitForFunction(id=>!!document.querySelector('[data-testid="'+id+'"]')?.dataset.magneticRendered,id,{timeout:25000});
  return {page,ctx,errors,external,id,off};
};
const render=async s=>JSON.parse(await s.page.getByTestId(s.id).getAttribute('data-magnetic-rendered'));
const waitState=(s,target)=>s.page.waitForFunction(({id,target})=>{const d=document.querySelector('[data-testid="'+id+'"]')?.dataset.magneticRendered;if(!d)return false;const x=JSON.parse(d);return Object.entries(target).every(([k,v])=>typeof v==='number'?Math.abs(x[k]-v)<1e-8:x[k]===v);},{id:s.id,target},{timeout:13000});
async function pick(s,id) {
  if(s.off){
    const chooser=s.page.locator('button[data-preset-id="'+id+'"]');
    if(!(await chooser.isVisible())){const toggle=s.page.getByTestId('sf-toggle-parameters');if((await toggle.getAttribute('aria-expanded'))==='false')await toggle.click();}
    await chooser.click();
  }else await s.page.getByTestId('preset-select').selectOption(id);
}
function state(raw) {return raw.position?raw:{...raw,position:{x:raw.x,y:raw.y,z:raw.z},velocity:{x:raw.vx,y:raw.vy,z:raw.vz},B:{x:raw.bxT,y:raw.byT,z:raw.bzT},a:{x:raw.ax,y:raw.ay,z:raw.az}};}
const close=(v,e,tol=1e-8)=>{assert.ok(Number.isFinite(v)&&Math.abs(v-e)<=tol*Math.max(1,Math.abs(e)),JSON.stringify({value:v,expected:e,tol}));};
function oracle(raw) {
  const s=state(raw);const t=s.t,p=s.position,v=s.velocity,B=s.B,a=s.a,uniform=s.geometryType==='uniform-helix',qm=s.qOverM*(uniform?1:1e6);
  assert.ok(a&&B&&s.fieldDefined&&!s.domainHalted);
  close(Math.hypot(v.x,v.y,v.z),Math.hypot(s.vPerp,s.vParallel));close(a.x,qm*(v.y*B.z-v.z*B.y),1e-9);close(a.y,qm*(v.z*B.x-v.x*B.z),1e-9);close(a.z,qm*(v.x*B.y-v.y*B.x),1e-9);close(v.x*a.x+v.y*a.y+v.z*a.z,0);
  if(uniform){
    const w=qm*s.uniformBz,c=Math.cos(w*t),sn=Math.sin(w*t);
    close(B.x,0);close(B.y,0);close(B.z,s.uniformBz);
    close(v.x,s.vPerp*c,3e-5);close(v.y,-s.vPerp*sn,3e-5);close(v.z,s.vParallel);
    close(p.x,.4+(w===0?s.vPerp*t:s.vPerp/w*sn),3e-5);
    close(p.y,w===0?0:s.vPerp/w*(c-1),3e-5);close(p.z,-1.2+s.vParallel*t);
  }
  return {specificK:.5*(v.x*v.x+v.y*v.y+v.z*v.z),dotWork:v.x*a.x+v.y*a.y+v.z*a.z,v,a,B};
}
const stateCheck=(geo,q,I,vPerp,vParallel)=>({t:0,geometryType:geo,qOverM:q,currentI:I,vPerp,vParallel});
const savePhoto=async(s,name)=>{const p=path.join(out,name+'.png');const b=await s.page.screenshot({path:p});return {name:path.basename(p),sha256:hash(b),bytes:b.length};};
const qInput=s=>s.page.getByTestId(s.off?'sf-param-qOverM':'param-slider-qOverM');
const play=s=>s.off?s.page.getByTestId('sf-play-pause'):s.page.getByTestId('topbar').getByTestId('btn-play-pause');
const reset=s=>s.off?s.page.getByRole('button',{name:'复位',exact:true}):s.page.getByTestId('topbar').getByTestId('btn-reset');

try{
  for(const off of [false,true]){
    const s=await start(0,off,{width:1280,height:800});
    try{
      await pick(s,'finite-solenoid-3d');
      const q=qInput(s);await q.waitFor({state:'visible',timeout:10000});
      const old={host:off?'file':'web',shown:Number(await q.inputValue()),declaredStep:await q.getAttribute('step'),painted:(await render(s)).qOverM};
      await q.press('ArrowLeft');await q.press('ArrowRight');
      old.afterRoundTrip=Number(await q.inputValue());old.edited=(await render(s)).qOverM;old.original=await savePhoto(s,'old-step-'+old.host);
      report.red.push(old);
      assert.equal(Number(old.declaredStep),.2);
      assert.notEqual(old.afterRoundTrip,1.5,'legacy grid unexpectedly allowed authored value');
    }catch(e){report.red.push({host:off?'file':'web',error:String(e)});process.exitCode=1;}
    finally{await s.ctx.close();save();}
  }
  for(const off of [false,true]){
    const s=await start(1,off,{width:1280,height:800});
    try{
      for(const [preset,geo,q,I,vt,vz] of views){
        const row={preset,host:off?'file':'web',status:'PENDING'};report.rows.push(row);
        try{
          const before=stateCheck(geo,q,I,vt,vz);
          await pick(s,preset);await waitState(s,before);
          const input=qInput(s);assert.equal(Number(await input.getAttribute('step')),.1);
          close(Number(await input.inputValue()),q);
          const from=(await s.page.evaluate(()=>window.P01Controls.length));
          const lower=q>=4;
          await input.press(lower?'ArrowLeft':'ArrowRight');
          await waitState(s,{...before,qOverM:q+(lower?-.1:.1)});
          await input.press(lower?'ArrowRight':'ArrowLeft');
          await waitState(s,before);
          row.native=(await s.page.evaluate(n=>window.P01Controls.slice(n),from));
          assert.ok(row.native.filter(x=>x.type==='input'&&x.trusted).length>=2);
          row.initial=oracle(await render(s));row.start=await savePhoto(s,row.host+'-'+preset+'-paused');
          await play(s).click();
          await s.page.waitForFunction(id=>{const d=document.querySelector('[data-testid="'+id+'"]')?.dataset.magneticRendered;return d&&JSON.parse(d).t>=.22},s.id,{timeout:25000});
          await play(s).click();
          await s.page.waitForFunction(({id,off})=>{
            const sample=JSON.parse(document.querySelector('[data-testid="'+id+'"]')?.dataset.magneticRendered??'{}');
            const readout=document.querySelector('[data-testid="'+(off?'sf-magnetic-readouts':'magnetic-readouts')+'"]');
            return Number.isFinite(sample.t)&&sample.t>=.22&&readout&&Math.abs(Number(readout.dataset.sampleTime)-sample.t)<1e-9;
          },{id:s.id,off},{timeout:5500});
          row.painted=await render(s);row.final=oracle(row.painted);
          close(row.final.specificK,row.initial.specificK,1e-8);
          row.moving=await savePhoto(s,row.host+'-'+preset+'-evolved');
          assert.notEqual(row.moving.sha256,row.start.sha256);
          await reset(s).click();await waitState(s,before);
          row.status='PASS';
        }catch(e){row.status='FAIL';row.error=String(e);row.red=await savePhoto(s,row.host+'-'+preset+'-FAIL').catch(()=>null);process.exitCode=1;}
        save();
      }
      assert.equal(s.external.length,0,JSON.stringify(s.external));
      assert.equal(s.errors.length,0,JSON.stringify(s.errors));
    }finally{await s.ctx.close();}
  }
  // Consecutive, non-sampling same-run ABBA. Each interval is a freshly
  // painted state transition, not a repeated RAF callback or simulated time.
  for(const [width,height] of [[1280,720],[1920,1080]]){
    for(const v of [0,1,1,0]){
      const s=await start(v,false,{width,height});
      try{
        await pick(s,'finite-solenoid-3d');await waitState(s,{geometryType:'finite-solenoid',t:0});
        await s.page.evaluate(id=>{
          const n=document.querySelector('[data-testid="'+id+'"]');
          const d={ticks:[],last:0};
          window.P01Cadence=d;
          const monitor=new MutationObserver(()=>{
            const raw=n.dataset.magneticRendered;if(!raw)return;
            const t=JSON.parse(raw).t;
            if(t>d.last){d.last=t;d.ticks.push({ms:performance.now(),t});}
          });
          monitor.observe(n,{attributes:true,attributeFilter:['data-magnetic-rendered']});
        },s.id);
        await play(s).click();
        await s.page.waitForFunction(()=>window.P01Cadence.ticks.length>=128,null,{timeout:90000,polling:250});
        await play(s).click();
        const ticks=(await s.page.evaluate(()=>window.P01Cadence.ticks)).slice(8,128);
        const dt=ticks.slice(1).map((x,i)=>x.ms-ticks[i].ms).sort((a,b)=>a-b);
        const dpr=await s.page.evaluate(()=>devicePixelRatio);
        const row={width,height,dpr,arm:v===0?'baseline':'candidate',browser:report.browser,frames:ticks.length,result:{fps:1000*(ticks.length-1)/(ticks.at(-1).ms-ticks[0].ms),p95ms:dt[Math.floor(.95*(dt.length-1))]},ticks,painted:await render(s)};
        report.performance.push(row);save();
      }catch(e){report.performance.push({width,height,arm:v===0?'baseline':'candidate',error:String(e)});save();process.exitCode=1;}
      finally{await s.ctx.close();}
    }
  }
}catch(e){report.failure=String(e);process.exitCode=1;}
finally{save();await browser.close();for(const {server} of servers)await new Promise(r=>server.close(r));}
console.log('P01_E10_OUTCOME '+JSON.stringify({baseline:report.red,pass:report.rows.filter(x=>x.status==='PASS').length,count:report.rows.length,performance:report.performance.map(({ticks,painted,...x})=>x),failure:report.failure}));
