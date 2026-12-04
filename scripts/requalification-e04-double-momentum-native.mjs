import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { chromium } from 'playwright';
import { startDistServer } from './visual-audit.mjs';

const model='em-induction-double-rod', preset='double-rod-momentum-conservation';
const dist='apps/web/dist', out='artifacts/e04-double-momentum-native';
const tailOnly=process.env.PHYSFORGE_E04_MOMENTUM_SCOPE==='tail';
const product=process.env.PHYSFORGE_PRODUCT_SHA, source=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim();
const walk=p=>fs.readdirSync(p,{withFileTypes:true}).sort((a,b)=>a.name<b.name?-1:a.name>b.name?1:0)
  .flatMap(e=>{const f=path.join(p,e.name);return e.isDirectory()?walk(f):e.name==='t02-build-provenance.json'?[]:[[path.relative(dist,f),sha(fs.readFileSync(f))]];});
const sha=b=>createHash('sha256').update(b).digest('hex');
const close=(x,y,t,m)=>assert.ok(Number.isFinite(x)&&Math.abs(x-y)<=t,m+': actual '+x+', expected '+y);
const eq=t=>{const z=Math.exp(-1.35*t);return {x1:1.5+4*t+2/1.35*(1-z),x2:.3+4*t-4/1.35*(1-z),
  v1:4+2*z,v2:4-4*z,current:3.6*z,Q:12*(1-z*z),K:24+12*z*z};};
const verify=(s,label)=>{
  assert.equal(s.rodMode,'double');assert.equal(s.railWidth,1);assert.equal(s.railWidth2,0);assert.equal(s.magneticB,1.5);
  const e=eq(s.t);for(const name of ['x1','x2','v1','v2','current'])close(s[name],e[name],1e-5,label+' '+name);
  close(2*s.v1+s.v2,12,1e-8,label+' longitudinal momentum');
  return e;
};
fs.mkdirSync(out,{recursive:true});
const report={model,preset,source,product,tailOnly,build:null,browser:null,phases:{},errors:[],external:[],failures:[],holds:[],images:[]};
let browser,server,origin,sharedPage,firstError;
const by=(p,id)=>p.getByTestId(id);
const canvas=p=>by(p,'simulation-canvas');
const atPhase=async(name,fn)=>{
  try{await fn();report.phases[name]='ASSERTED_PENDING_RAW_REVIEW';}
  catch(e){firstError??=e;report.phases[name]='FAILED';report.failures.push({phase:name,error:String(e.stack??e)});
    if(sharedPage&&!sharedPage.isClosed())await shot(sharedPage,'stopped-'+name).catch(()=>{});}
};
const shot=async(p,name)=>{
  const file=name+'.png',b=await p.screenshot({path:path.join(out,file),timeout:11000});
  report.images.push({file,sha256:sha(b),bytes:b.length,viewport:p.viewportSize()});return file;
};
const settle=p=>p.evaluate(async()=>{await document.fonts.ready; await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);});
const waitT=(p,t)=>p.waitForFunction(x=>JSON.parse(document.querySelector('canvas[data-induction-rendered]')?.dataset.inductionRendered??'null')?.t>=x,t,{timeout:22000});
const state=p=>canvas(p).evaluate(c=>JSON.parse(c.dataset.inductionRendered));
const stagePlay=p=>p.locator('[data-testid=fullscreen-controls] [data-testid=btn-play-pause]');
const studioPlay=p=>p.locator('[data-testid=topbar] [data-testid=btn-play-pause]');
const railState=p=>canvas(p).evaluate(c=>{
  const rect=c.getBoundingClientRect(), view=JSON.parse(c.dataset.inductionView??'null');
  const paint=window.__pfDrPaint?.latest();
  const cssRect=b=>({left:b.left-rect.left,right:b.right-rect.left,top:b.top-rect.top,bottom:b.bottom-rect.top});
  const overlays=['right-control-panel','floating-scope-dock','fullscreen-title','fullscreen-formula','fullscreen-controls','story-hud'].flatMap(id=>{
    const el=document.querySelector('[data-testid="'+id+'"]'),b=el?.getBoundingClientRect();
    return b&&b.width>0&&b.height>0&&getComputedStyle(el).visibility!=='hidden'?[{id,...cssRect(b)}]:[];
  });
  return {state:JSON.parse(c.dataset.inductionRendered),view,box:{x:rect.x,y:rect.y,width:rect.width,height:rect.height},backing:[c.width,c.height],
    paint,automatic:c.dataset.inductionAutoFit,overlays};
});
const geometry=(d,label)=>{
  verify(d.state,label);const {view,paint,state:s,box}=d;
  if(!view||paint.rods.length!==2){report.holds.push({label,kind:'actual rod paint count',count:paint.rods.length});return;}
  const ppm=.24*Math.min(view.width,view.height)*view.scale;
  const sx=.45*view.width+view.offsetX,sy=.5*view.height+view.offsetY;
  const drawOrigin=1.2+Math.max(0,s.x1-1.6);
  const hit=(r,o)=>Math.min(r.right,o.right)-Math.max(r.left,o.left)>.6&&Math.min(r.bottom,o.bottom)-Math.max(r.top,o.top)>.6;
  for(const [id,x] of [['rod1',s.x1],['rod2',s.x2]]){
    const r=paint.rods.find(p=>p.id===id);
    if(!r||!Number.isFinite(r.left)){report.holds.push({label,kind:'rod identity',id});continue;}
    const expected={center:sx+(x-drawOrigin)*ppm,top:sy-ppm/2-12,bottom:sy+ppm/2+12};
    if(Math.abs((r.left+r.right)/2-expected.center)>.6||Math.abs(r.top-expected.top)>.6||Math.abs(r.bottom-expected.bottom)>.6)
      report.holds.push({label,kind:'screen projection disagreement: verify paint instrumentation',id,expected,observed:r});
    const obscured=d.overlays.filter(o=>hit(r,o)).map(o=>o.id);
    if(r.left<0||r.right>box.width||r.top<0||r.bottom>box.height||obscured.length)
      report.holds.push({label,kind:'rod clipped or covered',id,obscured,rect:r});
  }
  /* Metallic connected rails have distinct explicit nine-pixel paper stroke or
     full horizontal gradient strokes. Test actual electrical contacts, not ends
     where deliberate free-overhang shading can blend into the background. */
  if(paint.contacts.length!==2)report.holds.push({label,kind:'rail contact paint count',count:paint.contacts.length});
  else for(const rail of paint.contacts){
    const low=Math.min(...paint.rods.map(r=>(r.left+r.right)/2));
    const high=Math.max(...paint.rods.map(r=>(r.left+r.right)/2));
    if(rail.left>low+.6||rail.right<high-.6||Math.min(Math.abs(rail.y-(sy-ppm/2)),Math.abs(rail.y-(sy+ppm/2)))>.6)
      report.holds.push({label,kind:'rail not joined to real conductor contacts',rail,rodX:[low,high]});
  }
};
function paintTap(){
  let rods=[], contacts=[], labels=[], pathPts=[], latest=null, attached=null;
  const p=CanvasRenderingContext2D.prototype;const stage=a=>a.canvas?.dataset?.testid==='simulation-canvas';
  const pxy=(a,x,y)=>{const m=a.getTransform(),r=a.canvas.getBoundingClientRect();return {
    x:(m.a*x+m.c*y+m.e)*r.width/a.canvas.width,y:(m.b*x+m.d*y+m.f)*r.height/a.canvas.height};};
  const vr=(a,x,y,w,h)=>{const f=pxy(a,x,y),g=pxy(a,x+w,y+h);
    return {left:Math.min(f.x,g.x),right:Math.max(f.x,g.x),top:Math.min(f.y,g.y),bottom:Math.max(f.y,g.y)};};
  const f=p.fillRect;p.fillRect=function(x,y,w,h){if(stage(this)&&x===0&&y===0&&w>=this.canvas.width-1&&h>=this.canvas.height-1){rods=[];contacts=[];labels=[];}return f.apply(this,arguments);};
  const raw=p.roundRect;p.roundRect=function(x,y,w,h){
    if(stage(this)&&w>=9&&h>40&&this.shadowBlur===15){
      const c=this.shadowColor.replace(/\s/g,'').toLowerCase();
      const id=/(?:#4acbe9|(?:rgb|rgba)\(74,203,233[,)])/.test(c)?'rod1':/(?:#f472b6|(?:rgb|rgba)\(244,114,182[,)])/.test(c)?'rod2':null;
      if(id)rods.push({id,...vr(this,x,y,w,h)});
    }
    return raw.apply(this,arguments);
  };
  const begin=p.beginPath;p.beginPath=function(){if(stage(this))pathPts=[];return begin.apply(this,arguments);};
  for(const key of ['moveTo','lineTo']){
    const old=p[key];p[key]=function(x,y){if(stage(this))pathPts.push([x,y]);return old.apply(this,arguments);};
  }
  const stroke=p.stroke;p.stroke=function(){
    if(stage(this)&&this.shadowBlur===12&&Math.abs(this.lineWidth-7.2)<.01&&pathPts.length===2){
      const [a,b]=pathPts.map(([x,y])=>pxy(this,x,y));
      if(Math.abs(a.y-b.y)<.01)contacts.push({left:Math.min(a.x,b.x),right:Math.max(a.x,b.x),y:a.y});
    }
    return stroke.apply(this,arguments);
  };
  const ft=p.fillText;p.fillText=function(text,x,y){
    if(stage(this)&&/^(?:F安|I\s*=|杆2|B\s*=|v(?:₁)?\s*=)/.test(text)){
      const s=String(text),m=this.measureText(s),pos=pxy(this,x,y),a=pxy(this,x-m.actualBoundingBoxLeft,y-m.actualBoundingBoxAscent),
        b=pxy(this,x+m.actualBoundingBoxRight,y+m.actualBoundingBoxDescent);
      labels.push({s,font:this.font,color:this.fillStyle,x:pos.x,y:pos.y,left:a.x,right:b.x,top:a.y,bottom:b.y});
    }
    return ft.apply(this,arguments);
  };
  window.__pfDrPaint={
    latest:()=>({rods:rods.slice(-2),contacts:contacts.slice(-2),labels:labels.slice(-12)}),
    sample:()=>latest,
    attach:()=>{
      if(attached)attached.disconnect();
      const c=document.querySelector('[data-testid=simulation-canvas]');
      attached=new MutationObserver(()=>{const v=JSON.parse(c.dataset.inductionRendered??'null');if(v)latest={...v,wallMs:performance.now()};});
      attached.observe(c,{attributes:true,attributeFilter:['data-induction-rendered']});
    }
  };
}
async function setup(width,height,{record=false}={}){
  const viewport={width,height};
  const opts={viewport,deviceScaleFactor:1,locale:'zh-CN',serviceWorkers:'block',acceptDownloads:true};
  if(record)opts.recordVideo={dir:path.join(out,'recorder-tmp'),size:viewport};
  const c=await browser.newContext(opts);
  await c.addInitScript(paintTap);
  const p=await c.newPage();sharedPage=p;p.setDefaultTimeout(12000);
  p.on('pageerror',e=>report.errors.push(e.message));
  p.on('console',m=>{if(m.type()==='error')report.errors.push(m.text());});
  p.on('response',r=>{if(r.status()>=400)report.errors.push(r.status()+' '+r.url());});
  p.on('request',r=>{if(/^https?:/.test(r.url())&&!r.url().startsWith(origin+'/'))report.external.push(r.url());});
  await p.goto(origin+'/PhysForge/?model='+model);
  await p.waitForFunction(id=>document.querySelector('[data-testid=app-shell]')?.dataset.modelId===id,model);
  await by(p,'preset-select').selectOption(preset);
  await p.waitForFunction(id=>{
    const s=JSON.parse(document.querySelector('canvas[data-induction-rendered]')?.dataset.inductionRendered??'null');
    return document.querySelector('[data-testid=preset-select]')?.value===id&&s?.rodMode==='double'&&s.v1===6&&s.v2===0&&s.t===0;
  },preset);
  await settle(p);
  return {c,p};
}
async function onlineVideo(){
  const {c,p}=await setup(1280,720,{record:true});const vid=p.video();assert.ok(vid);
  assert.equal(await p.getByLabel('播放倍速').inputValue(),'1');
  const rows=[];const result=report.video={targetPhysicsS:5.2,cueFrames:[],initial:null,paused:null};
  try{
    const initial=await railState(p);geometry(initial,'direct t=0');result.initial=initial;result.cueFrames.push(await shot(p,'01-studio-initial'));
    await p.evaluate(()=>{
      window.__pfDrPaint.attach();
      const a={rows:[],transport:[],open:true};window.__pfDrClip=a;
      document.addEventListener('click',e=>{if(e.target?.closest('[data-testid=topbar] [data-testid=btn-play-pause]'))a.transport.push({wallMs:performance.now(),trusted:e.isTrusted});},true);
      let last=-1;
      const raf=()=>{if(!a.open)return;const d=window.__pfDrPaint.sample();if(d&&d.t>last){last=d.t;a.rows.push(d);}requestAnimationFrame(raf);};
      requestAnimationFrame(raf);
    });
    assert.equal(await studioPlay(p).getAttribute('aria-label'),'运行');
    await studioPlay(p).click();
    await waitT(p,1/1.35);
    result.mid=await railState(p);geometry(result.mid,'direct about one tau');
    result.cueFrames.push(await shot(p,'02-studio-running-one-tau'));
    await waitT(p,result.targetPhysicsS);
    assert.equal(await studioPlay(p).getAttribute('aria-label'),'暂停');
    await studioPlay(p).click();await settle(p);
    const paused=await railState(p);result.paused=paused;geometry(paused,'direct late');
    const late=verify(paused.state,'direct paused late');
    const panel=await p.evaluate(()=>Object.fromEntries(['kineticEnergy','jouleHeat'].map(k=>[k,document.querySelector('[data-testid="e04-energy-'+k+'"]')?.textContent])));
    close(Number.parseFloat(panel.kineticEnergy),late.K,.00051,'rendered K/J');
    close(Number.parseFloat(panel.jouleHeat),late.Q,.00051,'rendered Q/J');
    result.energy={panel,expectedK:late.K,expectedQ:late.Q};
    await p.waitForTimeout(280);assert.deepEqual(await state(p),paused.state,'actual pause must hold the entire physical frame');
    result.cueFrames.push(await shot(p,'03-studio-paused-late'));
    const trace=await p.evaluate(()=>{window.__pfDrClip.open=false;return window.__pfDrClip;});
    rows.push(...trace.rows);result.transport=trace.transport;
    assert.equal(trace.transport.length,2);assert.ok(trace.transport.every(e=>e.trusted));
    result.wallPlaybackS=(trace.transport[1].wallMs-trace.transport[0].wallMs)/1000;
    result.trace={uniquePaintTimes:rows.length,physicsFromS:rows[0]?.t,physicsThroughS:rows.at(-1)?.t,
      maxPhysicsGapS:Math.max(...rows.slice(1).map((e,i)=>e.t-rows[i].t)),
      maxRAFGapS:Math.max(...rows.slice(1).map((e,i)=>(e.wallMs-rows[i].wallMs)/1000))};
    assert.ok(rows.length>=100&&rows.at(-1).t>=result.targetPhysicsS&&result.trace.maxPhysicsGapS<.15,'missing actual RAF sequence');
    for(let i=0;i<rows.length;i++){
      const s=rows[i];verify(s,'trace '+i);
      if(i)assert.ok(s.x1>rows[i-1].x1&&s.x2>=rows[i-1].x2&&s.v1<=rows[i-1].v1&&s.v2>=rows[i-1].v2&&s.current<rows[i-1].current);
    }
    fs.writeFileSync(path.join(out,'native-render-trace.json'),JSON.stringify(rows));
    // The native recorder stops at the end of the paused phase, not after unrelated controls.
  } catch(e){await shot(p,'stopped-in-native-studio').catch(()=>{});throw e;}
  finally{
    await c.close();sharedPage=null;
    try{
      const file='stock-double-rod-genuine-browser.webm',dest=path.join(out,file);
      await vid.saveAs(dest);
      if(fs.existsSync(path.join(out,'recorder-tmp')))fs.rmSync(path.join(out,'recorder-tmp'),{recursive:true,force:true});
      const probe=JSON.parse(execFileSync('ffprobe',['-v','error','-count_frames','-show_entries','stream=codec_name,width,height,nb_read_frames:format=duration','-of','json',dest],{encoding:'utf8'}));
      const b=fs.readFileSync(dest);const stream=probe.streams[0];result.media={file,bytes:b.length,sha256:sha(b),duration:Number(probe.format.duration),...stream};
      assert.equal(stream.width,1280);assert.equal(stream.height,720);
      assert.ok(Number(stream.nb_read_frames)>120&&result.media.duration>=result.wallPlaybackS,'incomplete native recording');
      execFileSync('ffmpeg',['-v','error','-xerror','-i',dest,'-f','null','-'],{stdio:'pipe'});
    }catch(e){report.failures.push({phase:'native-video-decode',error:String(e.stack??e)});firstError??=e;}
  }
}

async function controlsRoute(){
  const {p,c}=await setup(1280,720);
  try{
    const step=p.locator('[data-testid=topbar] [data-testid=btn-step]');
    await step.click();await waitT(p,.015);await settle(p);
    const paused=await state(p);verify(paused,'stable near-launch control state');
    await studioControls(p,paused);
  }catch(e){await shot(p,'stopped-in-studio-controls').catch(()=>{});throw e;}
  finally{await c.close();sharedPage=null;}
}
async function studioControls(p,paused){
  const result=report.studio={oldValidity:'L7 had the same default shared speeds; this adds actual mixed channels, reference path, and independent current/force layers.'};
  const A=by(p,'scope-channel-a');
  const plot=()=>p.evaluate(()=>{
    const wrap=document.querySelector('[data-testid=uplot-container]'),dock=document.querySelector('[data-testid=floating-scope-dock]');
    const btn=k=>{const el=document.querySelector('[data-testid=scope-channel-'+k+']');return {key:el?.dataset.channelKey,text:el?.textContent,title:el?.title};};
    return {a:btn('a'),b:btn('b'),axes:dock?.dataset.scopeUnits,point:JSON.parse(wrap?.dataset.e04LastSample??'null'),count:Number(wrap?.dataset.sampleCount)};
  });
  const waitScope=(a,b,units)=>p.waitForFunction(({a,b,units})=>document.querySelector('[data-testid=scope-channel-a]')?.dataset.channelKey===a&&
    document.querySelector('[data-testid=scope-channel-b]')?.dataset.channelKey===b&&document.querySelector('[data-testid=floating-scope-dock]')?.dataset.scopeUnits===units&&
    document.querySelector('[data-testid=uplot-container]')?.dataset.plotChannelA===a&&document.querySelector('[data-testid=uplot-container]')?.dataset.plotChannelB===b,{a,b,units});
  if(!await A.isVisible())await by(p,'btn-expand-oscilloscope').click();
  await waitScope('v1','v2','shared');result.defaultScope=await plot();
  close(result.defaultScope.point.t,paused.t,1e-8,'velocity scope sample time');
  close(result.defaultScope.point.a,paused.v1,1e-8,'scope velocity 1');close(result.defaultScope.point.b,paused.v2,1e-8,'scope velocity 2');
  await A.click();await waitScope('v2','v2','shared');
  await A.click();await waitScope('current','v2','separate');
  result.mixedScope=await plot();close(result.mixedScope.point.a,paused.current,1e-9,'mixed-axis same current');
  close(result.mixedScope.point.b,paused.v2,1e-9,'mixed-axis same v2');
  assert.match(result.mixedScope.a.title,/\(A\)/);assert.match(result.mixedScope.b.title,/\(m\/s\)/);
  await shot(p,'04-studio-actual-dual-unit-scope');
  await A.click();await waitScope('kineticEnergy','v2','separate');
  await A.click();await waitScope('jouleHeat','v2','separate');
  await A.click();await waitScope('v1','v2','shared');
  await by(p,'btn-tools-menu').click();const reference=by(p,'select-reference-frame');
  const available=await reference.locator('option').evaluateAll(os=>os.map(o=>[o.value,o.textContent]));
  assert.deepEqual(available.map(o=>o[0]),['ground','rod1']);
  await reference.selectOption('rod1');
  const chosen=await reference.inputValue();
  await by(p,'btn-tools-menu').click();await settle(p);
  const follow=await railState(p);assert.equal(chosen,'rod1');
  await by(p,'btn-tools-menu').click();await reference.selectOption('ground');
  assert.equal(await reference.inputValue(),'ground');
  await by(p,'btn-tools-menu').click();await settle(p);
  const ground=await railState(p);
  assert.deepEqual(ground.state,paused);assert.deepEqual(follow.state,paused);
  result.reference={available,chosen,followOffset:follow.view.offsetX,groundOffset:ground.view.offsetX,physicalStateExact:true};
  // An actual positive current/large Ampère pose is needed for native layer checks;
  // the late physics sample is intentionally below the render arrow thresholds.
  await by(p,'preset-select').selectOption(preset);await settle(p);
  if((await state(p)).t!==0)await p.locator('[data-testid=topbar] [data-testid=btn-reset]').click();
  await p.waitForFunction(()=>JSON.parse(document.querySelector('canvas[data-induction-rendered]')?.dataset.inductionRendered??'null')?.t===0);
  const detail=by(p,'right-control-panel').locator('details').first();
  if(await detail.getAttribute('open')===null)await detail.locator('summary').click();
  const cases=[['感应电流方向箭头','current'],['安培力与外力矢量','force']];
  const buffers=[];
  const pixels=p=>canvas(p).evaluate(c=>{const a=c.getContext('2d').getImageData(0,0,c.width,c.height).data;
    let x=2166136261,y=0;for(let i=0;i<a.length;i++){x=Math.imul(x^a[i],16777619);y=(y+a[i])>>>0;}
    (window.__pfLayerFrames??=[]).push(new Uint8Array(a));return {w:c.width,h:c.height,hash:x>>>0,sampleTotal:y};});
  for(const [name,id] of cases){
    const l=by(p,'right-control-panel').getByLabel(name,{exact:true});
    assert.equal(await l.isChecked(),true);
    const before=await pixels(p);await l.uncheck();await settle(p);const off=await pixels(p);
    await l.check();await settle(p);const restored=await pixels(p);
    const equality=await p.evaluate(()=>{
      const a=window.__pfLayerFrames.splice(0),[A,B,C]=a;
      let off=0,restored=0;
      if(!A||!B||!C||A.length!==B.length||A.length!==C.length)return null;
      for(let i=0;i<A.length;i+=4){
        if(A[i]!==B[i]||A[i+1]!==B[i+1]||A[i+2]!==B[i+2]||A[i+3]!==B[i+3])off++;
        if(A[i]!==C[i]||A[i+1]!==C[i+1]||A[i+2]!==C[i+2]||A[i+3]!==C[i+3])restored++;
      }
      return {off,restored};
    });
    assert.ok(equality?.off>40,'actual layer off must change Canvas pixels for '+id);
    assert.equal(equality.restored,0,'whole original backing buffer restores for '+id);
    buffers.push({name,id,before,off,restored,equality});
  }
  result.layers=buffers;
  const before=await state(p);
  const slider=by(p,'param-slider-magneticB'),b0=Number(await slider.inputValue());
  await slider.press('ArrowRight');
  const actualB=Number(await slider.inputValue());assert.ok(actualB>b0);
  await p.waitForFunction(B=>JSON.parse(document.querySelector('canvas[data-induction-rendered]')?.dataset.inductionRendered??'null')?.magneticB===B,actualB);
  const after=await state(p);close(after.current,actualB*6/2.5,1e-10,'trusted B control drives actual induction');
  await slider.press('ArrowLeft');await p.waitForFunction(B=>JSON.parse(document.querySelector('canvas[data-induction-rendered]')?.dataset.inductionRendered??'null')?.magneticB===B,b0);
  assert.deepEqual(await state(p),before,'restored parameter state');
  const step=p.locator('[data-testid=topbar] [data-testid=btn-step]');
  await step.click();await waitT(p,.015);await settle(p);
  const stepped=await state(p);close(stepped.t,1/60,1e-9,'trusted paused one-step');verify(stepped,'one step');
  const cp=await plot();close(cp.point.t,stepped.t,1e-9,'scope steps with real Canvas');
  await p.locator('[data-testid=topbar] [data-testid=btn-reset]').click();
  await p.waitForFunction(()=>JSON.parse(document.querySelector('canvas[data-induction-rendered]')?.dataset.inductionRendered??'null')?.t===0);
  assert.deepEqual(await state(p),before,'trusted reset original stock');
  result.step={b0,actualB,BFrame:after,stepped,scope:cp,exactReset:true};
  await worksheet(p);
}
async function worksheet(p){
  const before=await state(p);verify(before,'worksheet actual pose');
  await by(p,'btn-export-studio').click();await by(p,'export-studio-drawer').waitFor({state:'visible'});
  const preview=by(p,'svg-preview-box');await preview.locator('svg').waitFor({state:'visible'});
  const ready=p.waitForEvent('download',{timeout:12500});await by(p,'btn-download-svg').click();const download=await ready;
  assert.equal(await download.failure(),null);assert.equal(download.suggestedFilename(),model+'-diagram.svg');
  const file='stock-double-rod-actual-worksheet.svg',dest=path.join(out,file);await download.saveAs(dest);
  const bytes=fs.readFileSync(dest),shape=await preview.evaluate((el,xml)=>{
    const doc=new DOMParser().parseFromString(xml,'image/svg+xml'),svg=doc.documentElement;
    const lines=Array.from(svg.children).filter(l=>l.localName==='line').map(l=>Object.fromEntries(
      [['x1','x1'],['y1','y1'],['x2','x2'],['y2','y2'],['w','stroke-width']].map(([k,v])=>[k,+l.getAttribute(v)]).concat([['arrow',Boolean(l.getAttribute('marker-end'))]])));
    const y=l=>Math.abs(l.y1-l.y2)<.01, x=l=>Math.abs(l.x1-l.x2)<.01;
    const rails=lines.filter(l=>l.w===2&&y(l)&&!l.arrow).sort((a,b)=>a.y1-b.y1);
    const rods=lines.filter(l=>l.w===3&&x(l)&&!l.arrow).sort((a,b)=>a.x1-b.x1);
    const arrows=lines.filter(l=>l.arrow);
    const across=arrows.filter(y).sort((a,b)=>a.y1-b.y1), along=arrows.filter(x).sort((a,b)=>a.x1-b.x1);
    return {valid:svg.localName==='svg'&&!doc.querySelector('parsererror,script,image,foreignObject'),viewBox:svg.getAttribute('viewBox'),
      sameLines:Array.from(el.querySelector('svg')?.children??[]).filter(l=>l.localName==='line').length===lines.length,
      joins:rails.length===2&&rods.length===2&&rods.every(r=>[Math.min(r.y1,r.y2),Math.max(r.y1,r.y2)]
        .every((v,i)=>Math.abs(v-rails[i].y1)<.02&&r.x1>=Math.min(rails[i].x1,rails[i].x2)&&r.x1<=Math.max(rails[i].x1,rails[i].x2))),
      rails,rods,across,along,lineCount:lines.length};
  },bytes.toString('utf8'));
  const png='08-double-rod-actual-worksheet-preview.png',n=await preview.screenshot({path:path.join(out,png),timeout:10000});
  report.images.push({file:png,sha256:sha(n),bytes:n.length,capture:'native export-preview locator'});
  report.worksheet={file,sha256:sha(bytes),bytes:bytes.length,before,shape};
  assert.ok(shape.valid&&shape.sameLines&&shape.joins,'native worksheet must contain the two true rods and common rails');
  assert.equal(shape.across.length,2);assert.equal(shape.along.length,2);
  assert.ok(shape.across[0].x2<shape.across[0].x1&&shape.across[1].x2>shape.across[1].x1&&
    shape.along[0].y2>shape.along[0].y1&&shape.along[1].y2<shape.along[1].y1,'native worksheet current directions must close the same loop');
  await by(p,'btn-close-export-studio').click();await settle(p);
  assert.deepEqual(await state(p),before,'worksheet open/return cannot alter stock state');
  report.worksheet.exactReturn=true;
}

async function tailLayers(){
  const {p,c}=await setup(1280,720);report.tailLayers=[];
  try{
    const panel=by(p,'right-control-panel'), detail=panel.locator('details').first();
    if(await detail.getAttribute('open')===null)await detail.locator('summary').click();
    const capture=async(name)=>{
      const v=await canvas(p).evaluate(async(el,key)=>{
        const ctx=el.getContext('2d'), bounds=()=>{const b=el.getBoundingClientRect();return [b.x,b.y,b.width,b.height];};
        const snap=()=>{const s=el.dataset.inductionRendered,v=el.dataset.inductionView, pixels=ctx.getImageData(0,0,el.width,el.height);
          const bytes=pixels.data;let a=2166136261;for(let i=0;i<bytes.length;i++)a=Math.imul(a^bytes[i],16777619);
          return {params:JSON.parse(s),camera:JSON.parse(v),box:bounds(),w:el.width,h:el.height,signature:JSON.stringify([s,v,bounds(),el.width,el.height,a>>>0]),bytes,a:a>>>0};};
        const trace=[];let expect=-1,matched=0,prev='',last;
        for(let i=0;i<28;i++){
          await new Promise(requestAnimationFrame);last=snap();
          expect=last.signature===prev?expect:i;matched=last.signature===prev?matched+1:1;prev=last.signature;
          trace.push({index:i,hash:last.a,t:last.params.t,camera:[last.camera.scale,last.camera.offsetX,last.camera.offsetY]});
          if(matched>=5&&i-expect>=4)break;
        }
        (window.__pfDrTailPixels??={})[key]=last.bytes;
        return {params:last.params,camera:last.camera,box:last.box,backing:[last.w,last.h],trace,matched,
          png:el.toDataURL('image/png').split(',')[1]};
      },name);
      const bytes=Buffer.from(v.png,'base64'),file=name+'.png';delete v.png;
      fs.writeFileSync(path.join(out,file),bytes);
      report.images.push({file,sha256:sha(bytes),bytes:bytes.length,capture:'uncomposited native HTMLCanvasElement PNG'});
      return {...v,file};
    };
    for(const [name,key] of [['感应电流方向箭头','current'],['安培力与外力矢量','force']]){
      const input=panel.getByLabel(name,{exact:true});
      await input.scrollIntoViewIfNeeded();assert.equal(await input.isChecked(),true);
      const before=await capture('layer-'+key+'-before');
      await input.uncheck();assert.equal(await input.isChecked(),false);
      const off=await capture('layer-'+key+'-off');
      await input.check();assert.equal(await input.isChecked(),true);
      const back=await capture('layer-'+key+'-restored');
      const diff=await canvas(p).evaluate((el,k)=>{
        const raw=window.__pfDrTailPixels,A=raw['layer-'+k+'-before'],B=raw['layer-'+k+'-off'],C=raw['layer-'+k+'-restored'];
        const compare=(S,T)=>{let n=0,l=el.width,t=el.height,r=0,b=0;
          if(!S||!T||S.length!==T.length)return {count:-1,box:null};
          for(let i=0;i<S.length;i+=4){
            if(S[i]===T[i]&&S[i+1]===T[i+1]&&S[i+2]===T[i+2]&&S[i+3]===T[i+3])continue;
            const x=(i/4)%el.width,y=Math.floor(i/(4*el.width));n++;l=Math.min(l,x);r=Math.max(r,x);t=Math.min(t,y);b=Math.max(b,y);
          }return {count:n,box:n?[l,t,r+1,b+1]:null};};
        return {off:compare(A,B),restored:compare(A,C)};
      },key);
      const item={key,before,off,back,diff};report.tailLayers.push(item);
      assert.equal(before.params.t,0);verify(before.params,'layer stable t=0');
      assert.deepEqual(back.params,before.params,'restored physical state');assert.deepEqual(off.params,before.params,'layer only changes presentation');
      const xy=d=>[d.camera.scale,d.camera.offsetX,d.camera.offsetY,d.backing,d.box];
      const same=JSON.stringify(xy(before))===JSON.stringify(xy(back))&&JSON.stringify(xy(before))===JSON.stringify(xy(off));
      if(!same||[before,off,back].some(x=>x.matched<5)||diff.off.count<=40||diff.restored.count!==0)
        report.holds.push({label:'native layer '+key,kind:'restore or isolate raw Canvas',sameCamera:same,stable:[before.matched,off.matched,back.matched],diff});
    }
  }catch(e){await shot(p,'stopped-in-tail-layers').catch(()=>{});throw e;}
  finally{await c.close();sharedPage=null;}
}
async function tailWorksheet(){
  const {c,p}=await setup(1280,720);
  try{await worksheet(p);}
  catch(e){await shot(p,'stopped-in-tail-worksheet').catch(()=>{});throw e;}
  finally{await c.close();sharedPage=null;}
}
async function story(){
  const {p,c}=await setup(1024,576);report.story={flats:[]};
  try{
    await by(p,'btn-fullscreen-speech').click();
    await by(p,'btn-toggle-story').click();await by(p,'story-caption').waitFor({state:'visible'});
    const spatial=by(p,'three-stage-container');
    await p.waitForFunction(()=>{const b=document.querySelector('[data-testid=three-stage-container]');
      const v=JSON.parse(b?.dataset.inductionSpatialBounds??'null');return b?.dataset.morphT==='0'&&Boolean(b?.dataset.storyCameraApplied)&&v&&!v.animating&&v.bounds?.visible;},undefined,{timeout:22000});
    const opening=await spatial.evaluate(el=>{
      const c=el.querySelector('canvas'),box=c.getBoundingClientRect(),gl=c&&(c.getContext('webgl2')??c.getContext('webgl'));
      const overlays=['fullscreen-formula','fullscreen-controls','story-hud'].flatMap(id=>{
        const b=document.querySelector('[data-testid="'+id+'"]')?.getBoundingClientRect();
        return b&&b.width&&b.height?[{id,left:b.left-box.left,right:b.right-box.left,top:b.top-box.top,bottom:b.bottom-box.top}]:[];
      });
      if(gl)window.__pfDrStoryGl=gl;
      return {mode:el.dataset.morphT,version:gl?.getParameter(gl.VERSION),isContextLost:gl?.isContextLost(),canvas:[c.width,c.height],cssCanvas:[box.width,box.height],overlays,
        applied:JSON.parse(el.dataset.storyCameraApplied??'null'),spatial:JSON.parse(el.dataset.inductionSpatialBounds)};
    });
    report.story.opening={...opening,caption:await by(p,'story-caption').innerText(),img:await shot(p,'05-story-authored-webgl-opening')};
    assert.match(opening.version,/WebGL/);assert.equal(opening.isContextLost,false);assert.ok(opening.spatial.points>=100);
    assert.equal(opening.applied.morphT,0);close(opening.applied.visibleHeight,4.8,1e-9,'actual authored 3D keyframe');
    const b=opening.spatial.bounds,s=opening.spatial.safe;
    const overlap=opening.overlays.filter(o=>Math.min(b.right,o.right)-Math.max(b.left,o.left)>.6&&
      Math.min(b.bottom,o.bottom)-Math.max(b.top,o.top)>.6);
    report.story.opening.overlayHits=overlap;
    if(!opening.spatial.automatic||!s)report.holds.push({label:'authored 3D opening',kind:'H77 authored opening automatic safe-fit inactive; fixed authored view genuinely present',automatic:opening.spatial.automatic,safe:s,bounds:b});
    if(overlap.length||b.left<0||b.top<0||b.right>opening.cssCanvas[0]||b.bottom>opening.cssCanvas[1])
      report.holds.push({label:'authored 3D opening',kind:'native mesh envelope clipped or overlaps actual UI',bounds:b,overlap});
    await p.evaluate(()=>{
      const m={seq:[],record:true};window.__pfDrStoryMorph=m;
      const f=()=>{if(!m.record)return;const e=document.querySelector('[data-testid=three-stage-container]');
        const t=e?+e.dataset.morphT:null;
        if(t!==m.seq.at(-1)?.t)m.seq.push({t,wallMs:performance.now()});
        requestAnimationFrame(f);
      };requestAnimationFrame(f);
    });
    // Third beat directly from first is an actual authored supported route.
    async function freeze(beat){
      await p.getByRole('button',{name:new RegExp('第 '+beat+' 镜')}).click();
      const badge=by(p,'story-freeze-badge'), keyword=beat===2?'接近共速':'累计焦耳热';
      await p.waitForFunction(k=>document.querySelector('[data-testid=story-freeze-badge]')?.textContent?.includes(k),keyword,{timeout:30000});
      await badge.waitFor({state:'visible'});
      const text=(await badge.innerText()).trim();assert.ok(text.includes(keyword));
      await p.waitForFunction(()=>!document.querySelector('[data-testid=three-stage-container]')&&
        Boolean(document.querySelector('canvas[data-induction-rendered]')),undefined,{timeout:13000});
      await settle(p);
      const d=await railState(p),t=d.state.t,exp=verify(d.state,'authored freeze '+beat);
      const target=beat===2?Math.log(3.6/.05)/1.35:Math.log(12/.1)/2.7;
      assert.ok(t>=target-1/240&&t<target+.045,'authored classroom freeze time '+beat+': '+t+' vs '+target);
      assert.ok(beat===2?d.state.current<=.05+1e-8:exp.Q>=11.9-1e-6);
      assert.equal(await stagePlay(p).getAttribute('aria-label'),'运行');
      const img=await shot(p,beat===2?'07-story-common-speed-freeze':'06-story-direct-energy-freeze');
      report.story.flats.push({beat,text,analyticTarget:target,mode:'auto-freeze threshold observation, not an engine event',img,frame:d});
      geometry(d,'actual authored beat '+beat);
      if(d.automatic!=='true')report.holds.push({label:'authored Story beat '+beat,kind:'H76 flat Story fit inactive at freeze',auto:d.automatic});
      await p.waitForTimeout(300);assert.deepEqual(await state(p),d.state,'physical time must hold in Story freeze '+beat);
    }
    await freeze(3);
    report.story.morph=await p.evaluate(()=>{const s=window.__pfDrStoryMorph;s.record=false;return s.seq;});
    assert.ok(report.story.morph.some(x=>x.t>0&&x.t<1),'true painted 3D→2D morph evidence missing');
    await p.waitForFunction(()=>window.__pfDrStoryGl?.isContextLost()===true,undefined,{timeout:9000});
    await freeze(2);
    await by(p,'btn-exit-fullscreen-speech').click();await canvas(p).waitFor({state:'visible'});
    await settle(p);report.story.return={preset:await by(p,'preset-select').inputValue(),frame:await state(p)};
    assert.equal(report.story.return.preset,preset);assert.equal(report.story.return.frame.rodMode,'double');
  } catch(e){await shot(p,'stopped-in-authored-story').catch(()=>{});throw e;}
  finally{await c.close();sharedPage=null;}
}
try{
  assert.match(product??'',/^[a-f0-9]{40}$/);
  const build=JSON.parse(fs.readFileSync(path.join(dist,'t02-build-provenance.json'),'utf8'));report.build=build;
  assert.equal(build.source,product);assert.equal(sha(fs.readFileSync(path.join(dist,'index.html'))),build.indexSha256);
  assert.equal(sha(JSON.stringify(walk(dist))),build.distSha256);
  ({origin,server}=await startDistServer());
  browser=await chromium.launch({headless:true,args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});report.browser=browser.version();
  if(tailOnly){
    assert.equal(build.run,'47416702882');assert.equal(build.distSha256,'77bc54593c2ca0f8e161e31d8f17148df1d74790c9c5ba729042e84e4ee3ca90');
    await atPhase('tail-current-force-layer',tailLayers);
    await atPhase('tail-worksheet',tailWorksheet);
    await atPhase('authored-story',story);
  }else{
    await atPhase('continuous',onlineVideo);
    await atPhase('studio-controls',controlsRoute);
    await atPhase('authored-story',story);
  }
  assert.deepEqual(report.errors,[]);assert.deepEqual(report.external,[]);
}catch(e){if(!firstError)report.failures.push({phase:'runner',error:String(e.stack??e)});firstError??=e;}
finally{
  report.status=firstError?'RED_INSPECT_EXACT_RESULTS':(report.holds.length?'HOLD_NATIVE_GEOMETRY':'NATIVE_ASSERTIONS_PASS_ORIGINAL_REVIEW_PENDING');
  fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(report,null,2)+'\n');
  if(browser)await browser.close().catch(()=>{});
  if(server)await new Promise(resolve=>server.close(resolve));
  console.log(JSON.stringify({status:report.status,phases:report.phases,holdCount:report.holds.length,media:report.video?.media,errors:report.errors,failures:report.failures}));
}
if(firstError||report.holds.length)process.exitCode=1;
