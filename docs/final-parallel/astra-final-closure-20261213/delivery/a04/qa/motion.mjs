// Sustained normal browser witness. No animation-rate, DPR, graphics, solver or time step overrides.
import fs from 'node:fs';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {startSubpathServer,basePrefix,isAllowedRequest,launchBrowser} from './server.mjs';
const {PF_UI_PRODUCT:product,PF_ART_SOURCE:build,GITHUB_SHA:runner,PF_HOST:host}=process.env;
const m=JSON.parse(fs.readFileSync('evidence/mount.json'));
assert.equal(m.product,product);assert.equal(m.source,build);assert.equal(basePrefix,m.base);
const {server,origin}=await startSubpathServer();const b=await launchBrowser();
const report={product,build,runner,host,version:b.version(),scope:'Real 2D E04 clock, not E10 nor display hardware',errors:[],external:[],trials:[]};
const save=()=>fs.writeFileSync('evidence/motion.json',JSON.stringify(report)+'\n');
const key='single-rod-battery-drive',id='em-induction-double-rod',sha=x=>createHash('sha256').update(x).digest('hex');
const ctx=await b.newContext({viewport:{width:1366,height:768},deviceScaleFactor:1,serviceWorkers:'block',locale:'zh-CN'});
try{
 const p=await ctx.newPage();p.setDefaultTimeout(12600);
 p.on('pageerror',e=>report.errors.push(e.message.slice(0,150)));
 await ctx.route('**/*',r=>{if(isAllowedRequest(r.request().url(),origin))return r.continue();report.external.push('blocked');return r.abort()});
 await p.goto(origin+basePrefix+'?model='+id+'&preset='+key);
 const root=p.getByTestId('app-shell');await root.waitFor();
 await p.waitForFunction(k=>document.querySelector('[data-testid=app-shell]')?.dataset.activePreset===k,key);
 assert.equal(await root.getAttribute('data-model-id'),id);
 assert.equal(await p.evaluate(()=>[...document.scripts].map(x=>x.src).filter(Boolean).map(u=>new URL(u).pathname).find(s=>s.includes('/assets/index-'))),m.entry);
 const cv=p.locator('canvas[data-induction-rendered]').first();await cv.waitFor();await p.evaluate(()=>document.fonts.ready);
 const play=p.getByTestId('btn-play-pause').filter({visible:true}).first();
 const reset=p.getByTestId('btn-reset').filter({visible:true}).first();
 const speed=p.locator('select[aria-label="播放倍速"]:visible').first();
 for(const factor of [1,2,2,1]){
   await reset.click();await speed.selectOption(String(factor));
   assert.equal(+(await speed.inputValue()),factor);
   await p.waitForFunction(()=>JSON.parse(document.querySelector('canvas[data-induction-rendered]').dataset.inductionRendered).t===0);
   const r={factor,entry:m.entry};report.trials.push(r);
   await play.click();assert.equal(await play.getAttribute('aria-label'),'暂停');
   r.data=await cv.evaluate(async canvas=>{
    const t0=performance.now(),rows=[];let callbacks=0,repeated=0,last=-1;const measure=()=>performance.now()-t0;
    while(measure()<7050&&callbacks<1000){
      await new Promise(ok=>requestAnimationFrame(ok));callbacks++;
      const d=JSON.parse(canvas.dataset.inductionRendered);
      if(d.t===last){repeated++;continue}
      if(d.t<last)throw Error('nonmonotone');
      rows.push([measure(),d.t,d.x1,d.v1,d.current]);last=d.t;
    }
    return {rows,callbacks,repeated,width:canvas.width,height:canvas.height,dpr:devicePixelRatio,visible:!document.hidden};
   });
   await play.click();assert.equal(await play.getAttribute('aria-label'),'运行');
   const {rows}=r.data;assert.ok(rows.length>=10&&r.data.visible&&r.data.dpr===1);
   r.error=[0,0,0];
   for(const [ms,t,x,v,I] of rows){
     const a=Math.exp(-t/4);const err=[Math.abs(x-(1+4*t-16*(1-a))),Math.abs(v-4*(1-a)),Math.abs(I-3*a)];
     err.forEach((e,i)=>{assert.ok(e<1e-8);r.error[i]=Math.max(r.error[i],e)});
   }
   const metric=v=>{assert.ok(v.length>=5);const dt=v.slice(1).map(([ms],i)=>ms-v[i][0]).sort((x,y)=>x-y);
     const wall=v.at(-1)[0]-v[0][0];return {n:v.length,wall,hz:1000*(v.length-1)/wall,speed:1000*(v.at(-1)[1]-v[0][1])/wall,p95:dt[Math.ceil(.95*dt.length)-1],max:dt.at(-1)}};
   r.entire=metric(rows);r.after1500=metric(rows.filter(([ms])=>ms>=1500));
   r.screenshot=sha(await p.screenshot({path:'evidence/end-'+report.trials.length+'.png'}));save();
   console.log(JSON.stringify([factor,r.error,r.entire,r.after1500]));
 }
 assert.deepEqual(report.errors,[]);assert.deepEqual(report.external,[]);
}finally{save();await b.close();server.close()}
