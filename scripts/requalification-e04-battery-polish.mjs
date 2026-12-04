import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {launchBrowser,startDistServer} from './visual-audit.mjs';

const role=process.argv[2];
assert.ok(role==='before'||role==='after');
const dist='apps/web/dist',root='artifacts/e04-battery-polish',out=path.join(root,role),model='em-induction-double-rod';
const productBefore='2e12d32c43afb3966e96e6c4307c3b8a67ad0c40';
const beforeDist='8aae035198d09b0d69e3ff2d69506328db2e5bb49ef431448fa98e869a4625eb';
const beforeIndex='4d0cd280f870135415b84003dde9375b6f7c798ca3c0710eb826dfbafaba13dd';
const beforeWorksheet='8cc884d268044f65bd109a83df16787a0edaed9156f7c8d959b9bc1f9642b12c';
const git=args=>execFileSync('git',args,{encoding:'utf8'}).trim();
const sha=b=>createHash('sha256').update(b).digest('hex');
const source=git(['rev-parse','HEAD']);
const pathDiff=git(['diff','--name-only',productBefore,source]).split('\n').filter(Boolean);
const productionChanges=pathDiff.filter(p=>!/^(scripts\/|docs\/|\.github\/workflows\/)/.test(p)).sort();
const allowed=[
  'simulations/em-induction-double-rod/batteryWorksheet.test.ts',
  'simulations/em-induction-double-rod/labelLayout.test.ts',
  'simulations/em-induction-double-rod/labelLayout.ts',
  'simulations/em-induction-double-rod/plugin.ts'
];
const walk=p=>fs.readdirSync(p,{withFileTypes:true}).sort((a,b)=>a.name<b.name?-1:a.name>b.name?1:0).flatMap(e=>{
  const f=path.join(p,e.name);
  return e.isDirectory()?walk(f):e.name==='t02-build-provenance.json'?[]:[[path.relative(dist,f),sha(fs.readFileSync(f))]];
});
fs.mkdirSync(out,{recursive:true});
const report={source,role,preset:'single-rod-battery-drive',scope:'One native compact negative/positive check of force label versus still-painted field marks, and actual worksheet SVG orientation. No playback/movie, no former matrix, no unrelated control retry.',
  build:null,browser:null,unchangedProduction:[],worksheet:null,rows:[],photos:[],errors:[],consoleErrors:[],external:[],status:'NOT_RUN'};
let browser,server;
try{
  assert.deepEqual(productionChanges,allowed);
  assert.equal(git(['merge-base',productBefore,source]),productBefore);
  const build=JSON.parse(fs.readFileSync(dist+'/t02-build-provenance.json','utf8'));
  report.build=build;
  assert.equal(build.source,role==='before'?productBefore:source);
  assert.equal(build.distSha256,sha(JSON.stringify(walk(dist))));
  assert.equal(build.indexSha256,sha(fs.readFileSync(dist+'/index.html')));
  if(role==='before'){
    assert.equal(build.distSha256,beforeDist);assert.equal(build.indexSha256,beforeIndex);
  }
  for(const p of ['simulations/em-induction-double-rod/engine.ts','simulations/em-induction-double-rod/diagramGeometry.ts',
    'simulations/em-induction-double-rod/viewport.ts','apps/web/src/components/SimulationStage.tsx',
    'apps/web/src/stage/planarFlagshipScenes.ts','packages/export-studio/src/svgRenderer.ts','pnpm-lock.yaml']){
    const from=git(['rev-parse',productBefore+':'+p]),now=git(['rev-parse',source+':'+p]);
    assert.equal(now,from);report.unchangedProduction.push({path:p,blob:now});
  }
  const started=await startDistServer();server=started.server;
  browser=await launchBrowser();report.browser=browser.version();
  const page=await browser.newPage({viewport:{width:1024,height:576},deviceScaleFactor:1,locale:'zh-CN',acceptDownloads:true,serviceWorkers:'block'});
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
  await page.getByTestId('btn-export-studio').click();
  const drawer=page.getByTestId('export-studio-drawer');
  const preview=page.getByTestId('svg-preview-box');
  await preview.locator('svg').waitFor({state:'visible'});
  const [download]=await Promise.all([
    page.waitForEvent('download',{timeout:15000}),page.getByTestId('btn-download-svg').click()
  ]);
  assert.equal(await download.failure(),null);
  assert.equal(download.suggestedFilename(),model+'-diagram.svg');
  const file='actual-worksheet-download.svg',dest=path.join(out,file);
  await download.saveAs(dest);
  const bytes=fs.readFileSync(dest),digest=sha(bytes);
  const picture=await page.evaluate(svg=>{
    const d=new DOMParser().parseFromString(svg,'image/svg+xml'),r=d.documentElement;
    const L=[...r.children].filter(e=>e.localName==='line').map(e=>({
      x1:+e.getAttribute('x1'),y1:+e.getAttribute('y1'),x2:+e.getAttribute('x2'),y2:+e.getAttribute('y2'),
      width:+e.getAttribute('stroke-width'),arrow:e.getAttribute('marker-end')
    }));
    const horizontal=l=>Math.abs(l.y1-l.y2)<.01,vertical=l=>Math.abs(l.x1-l.x2)<.01;
    const plates=L.filter(l=>horizontal(l)&&[1.6,2.6].includes(l.width)).sort((a,b)=>a.y1-b.y1)
      .map(l=>({y:l.y1,x0:Math.min(l.x1,l.x2),x1:Math.max(l.x1,l.x2),length:Math.abs(l.x2-l.x1),width:l.width}));
    const rails=L.filter(l=>horizontal(l)&&l.width===2).sort((a,b)=>a.y1-b.y1);
    const rod=L.filter(l=>vertical(l)&&l.width===3);
    const leads=L.filter(l=>vertical(l)&&l.width===1.5)
      .map(l=>({x:l.x1,top:Math.min(l.y1,l.y2),bottom:Math.max(l.y1,l.y2)})).sort((a,b)=>a.top-b.top);
    const arrows=L.filter(l=>l.arrow);
    const current=rails.map(rail=>arrows.find(a=>horizontal(a)&&Math.abs(a.y1-rail.y1)<.01)).map(a=>a? a.x2-a.x1:null);
    const field=L.filter(l=>l.width===1.2);
    return {isSvg:r.localName==='svg'&&!d.querySelector('parsererror'),viewBox:r.getAttribute('viewBox'),
      labels:[...r.querySelectorAll('text')].map(e=>e.textContent),plates,rails,rod,leads,arrows,current,field};
  },bytes.toString('utf8'));
  report.worksheet={file,bytes:bytes.length,sha256:digest,picture,preview:await shot('native-svg-preview',preview),state:state0};
  await page.getByTestId('btn-close-export-studio').click();
  await drawer.waitFor({state:'detached'});await settle();
  assert.deepEqual(await read(),state0);
  assert.ok(picture.isSvg);assert.equal(picture.viewBox,'0 0 720 380');assert.deepEqual(picture.labels,['E']);
  assert.equal(picture.plates.length,2);assert.equal(picture.rails.length,2);assert.equal(picture.rod.length,1);assert.equal(picture.leads.length,2);
  assert.ok(picture.current[0]>0&&picture.current[1]<0);
  assert.deepEqual(picture.plates.map(p=>p.length),role==='before'?[14,26]:[26,14]);
  if(role==='before')assert.equal(digest,beforeWorksheet,'same native red worksheet bytes as retained grouped run');

  // Bring both exact products to an identical, early paused physical state via their real step control.
  // The on-screen rod already enters the bounded classroom window by this phase; no long playback is run.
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
    for(const mode of ['studio','fullscreen']){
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
      const row={theme,mode,paint,force,intersect,minimumMarkGapCssPx:Math.min(...hits.map(m=>m.gapCssPx)),
        state:await read(),screenshot:await shot('1024x576-'+mode+'-'+theme)};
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
    if(role==='before')assert.ok(r.intersect.length>=1,'historical force/field-mark collision must reproduce in '+r.theme+'/'+r.mode+': '+JSON.stringify(r));
    else assert.ok(r.intersect.length===0&&r.minimumMarkGapCssPx>=2,
      'physical force ink must clear every drawn field mark by ≥2 CSS px in '+r.theme+'/'+r.mode+': '+JSON.stringify(r));
  }
  if(role==='after'){
    const prior=JSON.parse(fs.readFileSync(path.join(root,'before/report.json'),'utf8'));
    assert.equal(prior.status,'REPRODUCED_BOTH_PRODUCT_HOLDS_ON_EXACT_ARCHIVED_BEFORE');
    assert.deepEqual(report.fixedState,prior.fixedState);
    assert.deepEqual(report.worksheet.state,prior.worksheet.state);
    for(const k of ['viewBox','labels','rails','rod','leads','arrows','current','field'])
      assert.deepEqual(report.worksheet.picture[k],prior.worksheet.picture[k],'worksheet geometry/current retained: '+k);
    for(let i=0;i<report.rows.length;i++){
      const a=report.rows[i],b=prior.rows[i];
      assert.deepEqual([a.theme,a.mode,a.state],[b.theme,b.mode,b.state]);
      assert.deepEqual(a.paint.marks,b.paint.marks,'preserve actual position, radius, color, alpha and count of every field mark');
      assert.equal(a.force.text,b.force.text);assert.equal(a.force.font,b.force.font);
      assert.deepEqual(a.paint.labels.filter(l=>!/^F安 =/.test(l.text)),b.paint.labels.filter(l=>!/^F安 =/.test(l.text)),
        'retain other visible labels, including current and velocity positions');
    }
  }
  assert.deepEqual(report.errors,[]);assert.deepEqual(report.consoleErrors,[]);assert.deepEqual(report.external,[]);
  report.status=role==='before'?'REPRODUCED_BOTH_PRODUCT_HOLDS_ON_EXACT_ARCHIVED_BEFORE':'PASS_BATTERY_LOCAL_POLARITY_AND_FORCE_GLYPH_CLEARANCE_ONLY';
}catch(e){report.status='FAILED';report.errors.push(String(e?.stack??e));throw e;}
finally{
  fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(report,null,2)+'\n');
  console.log(JSON.stringify({role,status:report.status,build:report.build,worksheet:report.worksheet?.picture?.plates,
    rows:report.rows.map(r=>({theme:r.theme,mode:r.mode,marks:r.paint.marks.length,force:r.force,hits:r.intersect,gap:r.minimumMarkGapCssPx})),
    error:report.errors},null,2));
  try{await browser?.close();}finally{if(server)await new Promise(resolve=>server.close(resolve));}
}
