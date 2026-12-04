import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {launchBrowser,startDistServer} from './visual-audit.mjs';

const dist='apps/web/dist',out='artifacts/v4-e04-battery-wide-force',model='em-induction-double-rod';
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const source='47f7bc84ee5fa8bc3e1dd69ca8cfe7a878854977';
const walk=p=>fs.readdirSync(p,{withFileTypes:true}).sort((a,b)=>a.name<b.name?-1:a.name>b.name?1:0).flatMap(e=>{
  const f=path.join(p,e.name);
  return e.isDirectory()?walk(f):e.name==='t02-build-provenance.json'?[]:[[path.relative(dist,f),sha(fs.readFileSync(f))]];
});
fs.mkdirSync(out,{recursive:true});
const report={source,preset:'single-rod-battery-drive',scope:'Only native force-label positioning at two representative wide direct sizes; prior physics and worksheets reused.',build:null,browser:null,rows:[],photos:[],errors:[],consoleErrors:[],external:[],status:'NOT_RUN'};
let browser,server;
try{
  const build=JSON.parse(fs.readFileSync(dist+'/t02-build-provenance.json','utf8'));
  report.build=build;
  assert.equal(build.source,source);
  assert.equal(build.distSha256,sha(JSON.stringify(walk(dist))));
  assert.equal(build.indexSha256,sha(fs.readFileSync(dist+'/index.html')));
  const started=await startDistServer();server=started.server;
  browser=await launchBrowser();report.browser=browser.version();
  const page=await browser.newPage({viewport:{width:1280,height:720},deviceScaleFactor:1,locale:'zh-CN',acceptDownloads:true,serviceWorkers:'block'});
  page.setDefaultTimeout(18000);
  page.on('pageerror',e=>report.errors.push(e.message));
  page.on('console',m=>{if(m.type()==='error')report.consoleErrors.push(m.text());});
  page.on('request',r=>{if(/^https?:/.test(r.url())&&!r.url().startsWith(started.origin+'/'))report.external.push(r.url());});
  const settle=()=>page.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);});
  const canvas=page.getByTestId('simulation-canvas');
  const read=async()=>JSON.parse(await canvas.getAttribute('data-induction-rendered')||'null');
  const shot=async(name,locator=null)=>{
    const file=name+'.png',dest=path.join(out,file);
    const b=locator?await locator.screenshot({path:dest}):await page.screenshot({path:dest});
    report.photos.push({file,bytes:b.length,sha256:sha(b),source:'Actual native browser screenshot (composited). Optical geometry below is separately measured from real drawing calls.'});
    return file;
  };
  await page.addInitScript(()=>{
    const base=CanvasRenderingContext2D.prototype,native={};
    const test=ctx=>ctx.canvas?.dataset?.testid==='simulation-canvas';
    const transform=(ctx,x,y)=>{
      const m=ctx.getTransform(),r=ctx.canvas.getBoundingClientRect();
      return {x:r.left+(m.a*x+m.c*y+m.e)*r.width/ctx.canvas.width,
        y:r.top+(m.b*x+m.d*y+m.f)*r.height/ctx.canvas.height};
    };
    const tracker={canvas:null,marks:[],labels:[],path:[],serial:0};
    window.__pfBatteryPolishPaint=tracker;
    for(const name of ['fillRect','beginPath','moveTo','lineTo','stroke','fillText'])native[name]=base[name];
    base.fillRect=function(x,y,w,h){
      if(test(this)&&x===0&&y===0&&w>=this.canvas.clientWidth*.8&&h>=this.canvas.clientHeight*.8){
        tracker.canvas=this.canvas;tracker.marks=[];tracker.labels=[];tracker.path=[];tracker.serial++;
      }
      return Reflect.apply(native.fillRect,this,arguments);
    };
    base.beginPath=function(){
      if(test(this))tracker.path=[];
      return Reflect.apply(native.beginPath,this,arguments);
    };
    for(const name of ['moveTo','lineTo'])base[name]=function(x,y){
      if(test(this)&&[.46,.86].some(a=>Math.abs(this.globalAlpha-a)<.003)&&Math.abs(this.lineWidth-1.4)<.01)
        tracker.path.push({method:name,x,y});
      return Reflect.apply(native[name],this,arguments);
    };
    base.stroke=function(){
      if(test(this)&&tracker.path.length===4&&Math.abs(this.lineWidth-1.4)<.01){
        const p=tracker.path;
        if(p.map(x=>x.method).join(',')==='moveTo,lineTo,moveTo,lineTo'&&
          Math.abs(p[0].x-p[1].x+8)<.001&&Math.abs(p[0].y-p[1].y+8)<.001&&
          Math.abs(p[2].x-p[3].x-8)<.001&&Math.abs(p[2].y-p[3].y+8)<.001){
          const screen=p.map(q=>transform(this,q.x,q.y)),x=screen.map(v=>v.x),y=screen.map(v=>v.y);
          tracker.marks.push({vertices:screen,inkRect:{left:Math.min(...x)-.7,top:Math.min(...y)-.7,right:Math.max(...x)+.7,bottom:Math.max(...y)+.7},
            stroke:String(this.strokeStyle),alpha:this.globalAlpha});
        }
      }
      return Reflect.apply(native.stroke,this,arguments);
    };
    base.fillText=function(text,x,y){
      const v=String(text);
      if(test(this)&&/^(F安 =|v =|I =|B =|电源 E)/.test(v)){
        const m=this.measureText(v);
        const p=transform(this,x-m.actualBoundingBoxLeft,y-m.actualBoundingBoxAscent);
        const q=transform(this,x+m.actualBoundingBoxRight,y+m.actualBoundingBoxDescent);
        tracker.labels.push({text:v,font:this.font,align:this.textAlign,baseline:this.textBaseline,
          inkRect:{left:p.x,top:p.y,right:q.x,bottom:q.y},paint:String(this.fillStyle)});
      }
      return Reflect.apply(native.fillText,this,arguments);
    };
  });
  await page.goto(started.origin+'/PhysForge/?model='+model);
  await page.waitForFunction(()=>document.querySelector('[data-testid=app-shell]')?.dataset.modelId==='em-induction-double-rod'&&
    Boolean(document.querySelector('[data-testid=preset-select]')),undefined,{timeout:15000});
  const selector=page.getByTestId('preset-select');
  await selector.selectOption(report.preset);
  assert.equal(await selector.inputValue(),report.preset);
  await page.waitForFunction(()=>{
    const s=JSON.parse(document.querySelector('[data-testid=simulation-canvas]')?.dataset.inductionRendered||'null');
    return s?.t===0&&s?.rodMode==='single'&&s?.v1===0&&s?.current===3&&s?.magneticB===1.5;
  },undefined,{timeout:12000});
  await settle();
  const state0=await read();
  const step=page.getByTestId('btn-step'),steps=75;
  for(let i=1;i<=steps;i++){
    await step.click();
    await page.waitForFunction(t=>JSON.parse(document.querySelector('[data-testid=simulation-canvas]')?.dataset.inductionRendered||'null')?.t>=t-1e-7,i/60,{timeout:7000});
  }
  await settle();
  const fixed=await read();
  assert.ok(Math.abs(fixed.t-steps/60)<1e-7&&fixed.x1>1.6);
  assert.equal(await page.getByTestId('btn-play-pause').getAttribute('aria-label'),'运行');
  report.fixedState={actualTrustedStepClicks:steps,state:fixed};

  const submenu=page.getByTestId('tools-menu'),tools=page.getByTestId('btn-tools-menu');
  const selectTheme=async theme=>{
    if(await page.locator('html').getAttribute('data-theme')===theme)return;
    if(!await submenu.count())await tools.click();
    await submenu.waitFor({state:'visible'});
    await page.getByTestId('btn-theme').click();
    await page.waitForFunction(t=>document.documentElement.dataset.theme===t,theme,{timeout:8000});
    if(await submenu.count())await tools.click();
    await submenu.waitFor({state:'detached'});
  };
  const gap=(a,b)=>Math.max(a.left-b.right,b.left-a.right,a.top-b.bottom,b.top-a.bottom);
  for(const theme of ['chalkboard','projector']){
    await selectTheme(theme);
    for(const [width,height] of [[1280,720],[3840,2160]]){
      const mode='fullscreen';
      await page.setViewportSize({width,height});
      if(mode==='fullscreen'){
        await page.getByTestId('btn-fullscreen-speech').click();
        await page.getByTestId('btn-exit-fullscreen-speech').waitFor({state:'visible'});
      }
      await settle();
      assert.deepEqual(await read(),fixed);
      const paint=await page.evaluate(()=>{
        const t=window.__pfBatteryPolishPaint,c=document.querySelector('[data-testid=simulation-canvas]');
        const r=c.getBoundingClientRect();
        return {serial:t.serial,canvasesMatch:t.canvas===c,rect:{left:r.left,top:r.top,width:r.width,height:r.height},marks:t.marks,labels:t.labels};
      });
      const force=paint.labels.find(l=>/^F安 =/.test(l.text));
      const hits=force?paint.marks.map((m,i)=>({i,gapCssPx:gap(force.inkRect,m.inkRect)})):[];
      const intersect=hits.filter(m=>m.gapCssPx<0).map(m=>m.i);
      const row={width,height,theme,mode,paint,force,intersect,minimumMarkGapCssPx:Math.min(...hits.map(m=>m.gapCssPx)),
        state:await read(),screenshot:await shot(width+'x'+height+'-'+mode+'-'+theme)};
      report.rows.push(row);
      if(mode==='fullscreen'){
        await page.getByTestId('btn-exit-fullscreen-speech').click();
        await page.getByTestId('btn-fullscreen-speech').waitFor({state:'visible'});
      }
    }
  }
  assert.equal(report.rows.length,4);
  for(const r of report.rows){
    assert.ok(r.paint.canvasesMatch&&r.paint.serial>0&&r.force&&r.force.align==='center');
    assert.equal(r.paint.marks.length,21,'all field marks are still painted in '+r.theme+'/'+r.mode);
    assert.ok(r.paint.labels.length>=5);
    assert.ok(r.intersect.length===0&&r.minimumMarkGapCssPx>=2,'wide force ink must clear all 21 existing field marks: '+JSON.stringify({width:r.width,theme:r.theme,gap:r.minimumMarkGapCssPx,overlap:r.intersect}));
  }
  assert.equal(report.errors.length,0);assert.equal(report.consoleErrors.length,0);assert.equal(report.external.length,0);
  report.status='PASS_E04_BATTERY_WIDE_FORCE_LABEL_ONLY';
}catch(e){report.error=e.stack;throw e}
finally{
  fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(report,null,2)+'\n');
  if(browser)await browser.close();if(server)await new Promise(resolve=>server.close(resolve));
}
