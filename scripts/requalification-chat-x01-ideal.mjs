import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {pathToFileURL} from 'node:url';
import {launchBrowser,selectPreset,startDistServer} from './visual-audit.mjs';

const out=path.resolve('artifacts/chat-x01-ideal'),model='exp-mechanics-error-lab',preset='af-ideal-compensated-origin';
const source=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim();
const hash=b=>createHash('sha256').update(b).digest('hex');
const report={source,status:'NOT_SIGNED',phases:[],holds:[]};
fs.mkdirSync(out,{recursive:true});
const near=(a,b,tol=1e-9)=>assert.ok(Number.isFinite(a)&&Math.abs(a-b)<=tol,JSON.stringify({a,b,tol}));
const settle=p=>p.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);});
function physics(q){
  assert.equal(q.scenario,'ideal-compensated');near(q.M,.4);near(q.theta,0);near(q.f,0);near(q.noise,0);
  near(q.analyticA,0);near(q.analyticF,0);
  near(q.aTrue,q.m*9.8/(q.M+q.m));near(q.aDiff,q.aTrue);
  assert.equal(q.curve.length,6);assert.equal(q.rawDots.length,7);
  for(const [i,z] of q.curve.entries()){
    const m=(i+1)/100;near(z.fAppN,9.8*m);
    assert.ok(z.fAppN>0);near(z.aAnalytic,9.8*m/(q.M+m));near(z.aMeasured,z.aAnalytic);
  }
  near(q.fitA,.0475747503560765);near(q.fitF,-.022445743906753586);near(q.rSquared,.9988707603208132);
  near(.01*(q.rawDots[6].posCm-2*q.rawDots[3].posCm+q.rawDots[0].posCm)/.09,q.aDiff);
}
async function read(p,id='simulation-canvas'){
  const loc=p.getByTestId(id);
  await p.waitForFunction(id=>{
    const q=JSON.parse(document.querySelector('[data-testid="'+id+'"]')?.dataset.mechanicsErrorRendered||'null');
    return q?.scenario==='ideal-compensated';
  },id);
  await settle(p);const q=await loc.evaluate(e=>JSON.parse(e.dataset.mechanicsErrorRendered));physics(q);return q;
}
async function snap(p,r,name,id='simulation-canvas'){
  const loc=p.getByTestId(id),q=await read(p,id);
  const ink=await loc.evaluate(e=>{
    const r=e.getBoundingClientRect(),entries=window.__x01Ink?.get(e)||[];
    return {cssWidth:r.width,cssHeight:r.height,bitmapWidth:e.width,bitmapHeight:e.height,
      summary:entries.filter(z=>z.text.includes('理论过原点')).slice(-3),
      tapeLabels:entries.filter(z=>/^x[0-6]=/.test(z.text)).slice(-7)};
  });
  const file=name+'.png',bytes=await p.screenshot({path:path.join(out,file)});
  r.photos.push({file,sha256:hash(bytes),ink,state:q});
  assert.ok(ink.summary.some(z=>z.text.includes('OLS 外推 a₀=0.0476 m/s²')),'actual compensated-origin text missing from Canvas');
}
let browser,server,origin;
async function phase(name,options,task){
  const r={name,status:'HOLD',photos:[],pageErrors:[],external:[]};report.phases.push(r);
  const ctx=await browser.newContext({locale:'zh-CN',deviceScaleFactor:1,serviceWorkers:'block',...options});
  await ctx.addInitScript(()=>{
    const data=new WeakMap();window.__x01Ink=data;
    const fill=CanvasRenderingContext2D.prototype.fillText,clear=CanvasRenderingContext2D.prototype.clearRect;
    CanvasRenderingContext2D.prototype.clearRect=function(...a){
      if(this.canvas&&a[2]>0&&a[3]>0)data.set(this.canvas,[]);
      return clear.apply(this,a);
    };
    CanvasRenderingContext2D.prototype.fillText=function(text,x,y,...rest){
      if(this.canvas){
        const list=data.get(this.canvas)||[],m=this.measureText(String(text)),t=this.getTransform();
        list.push({text:String(text),x,y,font:this.font,align:this.textAlign,
          ink:[m.actualBoundingBoxLeft,m.actualBoundingBoxRight,m.actualBoundingBoxAscent,m.actualBoundingBoxDescent],
          transform:[t.a,t.b,t.c,t.d,t.e,t.f]});
        if(list.length>1500)list.splice(0,list.length-1500);data.set(this.canvas,list);
      }
      return fill.call(this,text,x,y,...rest);
    };
  });
  const p=await ctx.newPage();p.setDefaultTimeout(12000);
  p.on('pageerror',e=>r.pageErrors.push(e.message));
  p.on('request',req=>{const u=req.url();if(/^https?:/.test(u)&&(!origin||options.offline||!u.startsWith(origin+'/')))r.external.push(u);});
  try{await task(p,r);assert.deepEqual(r.pageErrors,[]);assert.deepEqual(r.external,[]);r.status='NATIVE_SCOPED_PASS';}
  catch(e){r.error=String(e.stack||e);report.holds.push(name);try{await p.screenshot({path:path.join(out,name+'-hold.png')});}catch{}}
  finally{await ctx.close();}
}
try{
  browser=await launchBrowser();report.browser=browser.version();
  const site=await startDistServer();server=site.server;origin=site.origin;
  report.distIndexSha256=hash(fs.readFileSync('apps/web/dist/index.html'));
  for(const [width,height] of [[1024,576],[1280,720],[1920,1080],[3840,2160]]){
    await phase('web-'+width,{viewport:{width,height}},async(p,r)=>{
      await p.goto(origin+'/PhysForge/?model='+model,{waitUntil:'domcontentloaded'});
      await p.waitForFunction(id=>document.querySelector('[data-testid=app-shell]')?.dataset.modelId===id,model);
      await p.getByTestId('preset-select').waitFor();await selectPreset(p,preset,true);
      const initial=await read(p);near(initial.t,0);near(initial.m,.04);
      await snap(p,r,'workbench-'+width);
      if(width===1280){
        const input=p.locator('#param-hangerMassKg');
        if(!await input.isVisible()){
          const d=p.locator('details').filter({has:input});if(await d.count()===1&&!await d.evaluate(e=>e.open))await d.locator('summary').click();
        }
        await input.fill('0');await p.waitForFunction(()=>JSON.parse(document.querySelector('[data-testid=simulation-canvas]').dataset.mechanicsErrorRendered).m===0);
        const unloaded=await read(p);near(unloaded.aTrue,0);assert.deepEqual(unloaded.curve,initial.curve);
        await input.fill('.04');await p.waitForFunction(()=>JSON.parse(document.querySelector('[data-testid=simulation-canvas]').dataset.mechanicsErrorRendered).m===.04);
        assert.deepEqual((await read(p)).rawDots,initial.rawDots);
        r.hangerZeroAndRestore=true;
        const ruler=p.locator('#param-rulerOffsetCm');
        if(!await ruler.isVisible()){const d=p.locator('details').filter({has:ruler});if(await d.count()===1&&!await d.evaluate(e=>e.open))await d.locator('summary').click();}
        await ruler.fill('5');await p.waitForFunction(()=>JSON.parse(document.querySelector('[data-testid=simulation-canvas]').dataset.mechanicsErrorRendered).offset===5);
        const shifted=await read(p);assert.deepEqual(shifted.rawDots,initial.rawDots);assert.deepEqual(shifted.curve,initial.curve);
        for(let i=0;i<7;i++)near(shifted.dots[i].reading-initial.dots[i].reading,-5);
        await ruler.fill('0');await p.waitForFunction(()=>JSON.parse(document.querySelector('[data-testid=simulation-canvas]').dataset.mechanicsErrorRendered).offset===0);
        assert.deepEqual((await read(p)).dots,initial.dots);r.ruler=true;
        const play=p.locator('[data-testid="topbar"] [data-testid="btn-play-pause"]');
        await play.click();await p.waitForFunction(()=>JSON.parse(document.querySelector('[data-testid=simulation-canvas]').dataset.mechanicsErrorRendered).t>.08);
        await play.click();const paused=await read(p);assert.deepEqual(paused.rawDots,initial.rawDots);assert.deepEqual(paused.curve,initial.curve);
        await settle(p);near((await read(p)).t,paused.t);await p.getByTestId('btn-step').click();
        const stepped=await read(p);assert.ok(stepped.t>paused.t);assert.deepEqual(stepped.curve,initial.curve);
        await p.getByRole('button',{name:'重置',exact:true}).click();await p.waitForFunction(()=>JSON.parse(document.querySelector('[data-testid=simulation-canvas]').dataset.mechanicsErrorRendered).t===0);
        assert.deepEqual((await read(p)).rawDots,initial.rawDots);r.clock=true;
        const detail=p.locator('[data-testid=right-control-panel] details').filter({hasText:'图层'});
        for(const label of ['50Hz 打点纸带缩放刻度','a-F 拟合曲线与 CSV 实验叠加']){
          const box=p.getByRole('checkbox',{name:label,exact:true});
          if(!await box.isVisible()&&await detail.count()===1)await detail.locator('summary').click();
          await box.uncheck();await settle(p);const off=await read(p);
          assert.equal(off.layers.length,initial.layers.length-1);near(off.t,initial.t);
          await box.check();await settle(p);assert.deepEqual((await read(p)).layers.sort(),initial.layers.slice().sort());
        }
        r.layers=true;
        await p.getByTestId('btn-export-studio').click();
        const preview=p.getByTestId('svg-preview-box');await preview.waitFor({state:'visible'});
        const dl=p.waitForEvent('download');await p.getByTestId('btn-download-svg').click();
        const file=path.join(out,'x01-ideal.svg');await (await dl).saveAs(file);
        const svg=fs.readFileSync(file,'utf8');assert.ok(svg.includes('理论过原点')&&svg.includes('0.0476')&&svg.includes('圆点为模拟逐差'));assert.ok(!/NaN|Infinity/.test(svg));
        const png=await preview.screenshot({path:path.join(out,'x01-ideal-preview.png')});
        r.svg={sha256:hash(svg),previewSha256:hash(png),bytes:Buffer.byteLength(svg)};
        await p.getByTestId('btn-close-export-studio').click();
      }
      await p.getByTestId('btn-fullscreen-speech').click();await snap(p,r,'direct-'+width);
      const toggle=p.getByTestId('btn-toggle-story');await toggle.click();
      const hud=p.getByTestId('story-hud');await hud.waitFor({state:'visible'});
      const beat=hud.getByRole('button',{name:/恰当平衡阻力|平衡.*原点|正确平衡/});
      // HUD shell can appear before the asynchronous deck is mounted.
      await hud.getByTestId('story-progress').waitFor({state:'visible'});
      await beat.waitFor({state:'visible'});
      r.storyButtons=await hud.getByRole('button').evaluateAll(bs=>bs.map(b=>b.getAttribute('aria-label')||b.textContent));
      assert.equal(await beat.count(),1,'identify exact compensated-origin story beat');
      await beat.click();assert.equal(await beat.getAttribute('aria-current'),'step');
      await snap(p,r,'story-'+width);
    });
  }
  for(const [width,height] of [[1024,800],[1280,800]]){
    await phase('offline-'+width,{viewport:{width,height},offline:true},async(p,r)=>{
      const file=path.join(out,'x01-ideal.html');
      r.fileSha256=hash(fs.readFileSync(file));
      await p.goto(pathToFileURL(file).href,{waitUntil:'domcontentloaded'});
      assert.equal(new URL(p.url()).protocol,'file:');
      const initial=await read(p,'sf-canvas');near(initial.t,0);
      await snap(p,r,'offline-'+width,'sf-canvas');
      const step=p.getByRole('button',{name:'单步',exact:true});await step.click();
      await p.waitForFunction(()=>Math.abs(JSON.parse(document.querySelector('[data-testid=sf-canvas]').dataset.mechanicsErrorRendered).t-1/60)<1e-8);
      const stepped=await read(p,'sf-canvas');near(stepped.t,1/60);assert.deepEqual(stepped.rawDots,initial.rawDots);assert.deepEqual(stepped.curve,initial.curve);
      r.discreteStep=true;
    });
  }
  report.status=report.holds.length?'NATIVE_HOLDS_RETAINED':'NATIVE_SCOPED_PASS_NOT_STRICT';
}finally{
  fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(report,null,2));
  console.log(JSON.stringify({source,status:report.status,phases:report.phases.map(p=>({name:p.name,status:p.status,error:p.error,photos:p.photos.map(x=>({file:x.file,sha256:x.sha256,ink:x.ink})),storyButtons:p.storyButtons,svg:p.svg,hangerZeroAndRestore:p.hangerZeroAndRestore,layers:p.layers,ruler:p.ruler,clock:p.clock,discreteStep:p.discreteStep})),holds:report.holds}));
  await browser?.close();if(server)await new Promise(resolve=>server.close(resolve));
}
if(report.holds.length)process.exitCode=1;
