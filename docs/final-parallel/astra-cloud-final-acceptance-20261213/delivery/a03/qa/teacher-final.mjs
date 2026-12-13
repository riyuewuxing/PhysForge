// Real teacher downloads, from the named stock only. All contexts are
// anonymous, local to the public runner and have no saved teaching data.
import fs from 'node:fs';
import assert from 'node:assert/strict';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {startSubpathServer,launchBrowser,basePrefix,oppositeIndex,isAllowedRequest} from './server.mjs';
const {PF_HOST:host,PF_UI_PRODUCT:product,PF_ART_SOURCE:source,GITHUB_SHA:runner}=process.env;
const part=Number(process.env.PF_PART), read=f=>JSON.parse(fs.readFileSync(new URL(f,import.meta.url)));
const permits=read('./shards.json'),groups=read('./teacher.json');
const writable=Object.entries(permits).filter(([k])=>k!=='native-fixed').flatMap(([,v])=>v);
assert.equal(new Set(writable).size,220);assert.equal(groups.length,11);
assert.deepEqual(groups.flat().sort(),writable.slice().sort());
assert.ok(Number.isInteger(part)&&part>=0&&part<groups.length);
const projectionAudit=process.env.PF_PROJECTION_AUDIT==='1';
const amended=process.env.PF_READING_CHECK==='1';
const handoff='mech-conical-turntable/turntable-breakout';
const affected=writable.filter(k=>k===handoff||k.startsWith('em-induction-double-rod/')||k.startsWith('builder-circuit-mna/'));
if(amended){assert.equal(affected.length,16);assert.equal(part,0);assert.ok(!projectionAudit);}
const selection=amended?affected:projectionAudit?["builder-mechanics-lab/newtons-cradle-chain","builder-optics-ray/parallel-glass-slab","em-induction-double-rod/single-rod-battery-drive","modern-rutherford-bohr/bohr-balmer-ensemble-vs-single","optics-wave-interference/air-wedge-flat-fringes","optics-wave-interference/air-wedge-concave-defect","optics-wave-interference/newtons-rings-standard","optics-wave-interference/grating-missing-order-3","optics-wave-interference/wedge-zero-angle","optics-wave-interference/wedge-convex-defect","optics-wave-interference/newton-bright-center","optics-wave-interference/grating-rational-missing","optics-wave-interference/grating-single-slit","optics-wave-interference/grating-overlap-invalid","optics-wave-interference/newton-dense-outer-rings"]:groups[part];
if(projectionAudit){
  assert.equal(part,0);assert.equal(new Set(selection).size,15);
  assert.deepEqual(selection.slice().sort(),writable.filter(k=>k.startsWith('optics-wave-interference/')||['bohr-balmer-ensemble-vs-single','parallel-glass-slab','newtons-cradle-chain','single-rod-battery-drive'].includes(k.split('/')[1])).sort());
}
assert.match(host,/^(root|pages)$/);assert.equal(basePrefix,host==='root'?'/':'/PhysForge/');
const sha=b=>createHash('sha256').update(b).digest('hex');
const out='evidence/teacher';fs.mkdirSync(out,{recursive:true});
const report={source,product,runner,host,part,basePrefix,scope:'anonymous, allowed 2-D teacher actions only, no fixed-only stocks',rows:[]};
const save=()=>fs.writeFileSync(out+'/report.json',JSON.stringify(report,null,2)+'\n');
const {server,origin}=await startSubpathServer();
assert.equal((await fetch(origin+oppositeIndex)).status,404);
const browser=await launchBrowser();report.browser=browser.version();
report.ffmpeg=execFileSync('ffmpeg',['-version'],{encoding:'utf8'}).split('\n')[0];

// Keep stationary, paused and physically null conditions separate from
// dynamic trials. Never start a paused-only, Bohr, static event or Hall/flow
// plate, and never pretend a stationary video verifies dynamic motion.
const staticFamily=new Set(['astro-orbital-mechanics','stse-gravity-assist-rendezvous',
  'comp-relativity-quantum-tunneling','modern-rutherford-bohr','modern-photoelectric-compton',
  'stse-em-devices-suite','optics-wave-interference','em-transformer-grid']);
const stationary=new Set(['boat-zero-speed','zero-angle-equilibrium','conical-pendulum-rest','lc-zero-excitation',
  'millikan-oil-drop-balance','fdtd-overlap-invalid','vortex-zero-ramp','equivalent-gravity-zero','equivalent-rod-compression','deflection-neutral']);
function physicalStill(model,key){
  return staticFamily.has(model)||stationary.has(key)
    ||(model==='em-capacitor-millikan'&&!key.startsWith('millikan-'))
    ||(model==='builder-circuit-mna'&&!/^(rc-|bridge-)/.test(key))
    ||(model==='thermo-cycles-kinetic-md'&&!/^(md-|kinetic-md-)/.test(key))
    ||(model==='thermo-piston-gas-laws'&&!key.startsWith('cylinder-'));
}
async function png(p,bytes){
  assert.equal(bytes.subarray(0,8).toString('hex'),'89504e470d0a1a0a');
  const size=[bytes.readUInt32BE(16),bytes.readUInt32BE(20)];
  const stats=await p.evaluate(async b64=>{
    const img=new Image();img.src='data:image/png;base64,'+b64;await img.decode();
    const c=document.createElement('canvas');c.width=360;c.height=240;
    const g=c.getContext('2d');g.fillStyle='white';g.fillRect(0,0,360,240);g.drawImage(img,0,0,360,240);
    const pix=g.getImageData(0,0,360,240).data;let ink=0,paper=0;
    for(let i=0;i<pix.length;i+=4){
      if(Math.min(pix[i],pix[i+1],pix[i+2])<216)ink++;
      if(Math.min(pix[i],pix[i+1],pix[i+2])>243)paper++;
    }
    return {size:[img.naturalWidth,img.naturalHeight],ink,paper};
  },bytes.toString('base64'));
  assert.deepEqual(stats.size,size);assert.ok(stats.ink>20&&stats.paper>20,JSON.stringify(stats));return stats;
}
function decode(file,source,held){
  const video=JSON.parse(execFileSync('ffprobe',['-v','error','-show_streams','-of','json',file])).streams.find(s=>s.codec_type==='video');
  assert.deepEqual([video.width,video.height],[source.width,source.height]);
  // Full stream, no synthetic FPS resampling. Hash a physical decoded RGB
  // thumbnail per real video frame and retain the source WebM verbatim.
  const cmd=['-v','error','-threads','1','-i',file,'-map','0:v:0','-vf','scale=96:56','-fps_mode','passthrough','-pix_fmt','rgb24','-f','rawvideo','-'];
  const raw=execFileSync('ffmpeg',cmd,{maxBuffer:128*1024*1024}),n=96*56*3;
  assert.equal(raw.length%n,0);assert.ok(raw.length>=2*n);
  const frames=[];let maxDiff=0;
  for(let i=0;i<raw.length;i+=n){
    const frame=raw.subarray(i,i+n);let d=0;for(let p=0;p<n;p++)d+=Math.abs(frame[p]-raw[p]);
    maxDiff=Math.max(maxDiff,d/n);frames.push(sha(frame));
  }
  return {codec:video.codec_name,count:frames.length,distinct:new Set(frames).size,maxDiff,frames,held};
}
async function session(id){
  const [model,key]=id.split('/');assert.match(id,/^[A-Za-z0-9_-]+\/[A-Za-z0-9_-]+$/);
  assert.ok(!permits['native-fixed'].includes(id)&&writable.includes(id));
  const d=out+'/'+id;fs.mkdirSync(d,{recursive:true});
  const ctx=await browser.newContext({viewport:{width:1440,height:900},deviceScaleFactor:1,locale:'zh-CN',serviceWorkers:'block',acceptDownloads:true});
  const p=await ctx.newPage();p.setDefaultTimeout(12000);
  const row={id,model,key,objects:[],errors:[],status:'HOLD'};report.rows.push(row);
  p.on('pageerror',e=>row.errors.push(e.message.slice(0,190)));
  p.on('response',r=>{if(r.status()>=400)row.errors.push('HTTP '+r.status()+' '+new URL(r.url()).pathname);});
  await ctx.route('**/*',route=>isAllowedRequest(route.request().url(),origin)?route.continue():(row.errors.push('outside local base'),route.abort()));
  const b=k=>p.getByTestId(k),scene=b('simulation-canvas');
  const transport=p.locator('header [data-testid=btn-play-pause]:visible').first();
  const settle=()=>p.evaluate(()=>document.fonts.ready.then(()=>new Promise(ok=>requestAnimationFrame(()=>requestAnimationFrame(()=>ok(true))))));
  async function grab(label){
    if(projectionAudit) {
      const bounds=await p.evaluate(()=>({w:innerWidth,h:innerHeight,full:!!document.fullscreenElement,stage:!!document.querySelector('[data-testid="presentation-stage-area"] > [data-testid="fullscreen-title"].absolute'),surface:document.querySelector('[data-testid="app-shell"]')?.getAttribute('data-presentation-surface')}));
      assert.deepEqual(bounds,{w:1440,h:900,full:false,stage:false,surface:'off'});
      (row.modeAtFrame??={})[label]=bounds;
    }
    const frame=await scene.evaluate(el=>({
      w:el.width,h:el.height,src:el.toDataURL('image/png').split(',')[1],
      clock:document.querySelector('header .tabular-nums')?.textContent??'',
      traces:Object.entries(el.dataset).filter(([k,v])=>k.endsWith('Rendered')&&v?.startsWith('{')).map(([k,v])=>{
        const state=JSON.parse(v);return {k,t:state.t??null,kind:state.mode??state.device??null,
          outer:state.outerTime??null,count:state.remainingCount??null,expected:state.expectedRemainingCount??null};
      })
    }));
    const bytes=Buffer.from(frame.src,'base64'),file=label+'.png';fs.writeFileSync(d+'/'+file,bytes);
    return {file,sha256:sha(bytes),bytes:bytes.length,width:frame.w,height:frame.h,clock:frame.clock,traces:frame.traces};
  }
  async function dl(button,format){
    const [download]=await Promise.all([p.waitForEvent('download',{timeout:26000}),b(button).click()]);
    const original=download.suggestedFilename();assert.equal(path.basename(original),original);
    const file=format+path.extname(original);assert.match(file,/^[\w-]+\.[A-Za-z0-9]+$/);
    await download.saveAs(d+'/'+file);const bytes=fs.readFileSync(d+'/'+file);
    assert.ok(bytes.length>64);row.objects.push({file,format,original,sha256:sha(bytes),bytes:bytes.length});return bytes;
  }
  async function open(){
    await b('btn-export-studio').click();await b('export-studio-drawer').waitFor({state:'visible'});
  }
  try{
    row.phase='entry';await p.goto(origin+basePrefix+'?model='+model+'&preset='+key,{waitUntil:'load',timeout:28000});
    const shell=p.locator('[data-testid="app-shell"][data-model-id="'+model+'"][data-active-preset="'+key+'"]');
    await shell.waitFor();await settle();
    if(model==='em-3d-magnetic-fields'){
      // The studio's 3D switch lives inside the Tools popover. Recording the
      // 2D worksheet is a real camera change, not a hidden-canvas readback.
      await b('btn-tools-menu').click();
      const view=b('btn-view-3d');await view.waitFor();
      row.viewBefore=await view.innerText();
      if(row.viewBefore.includes('切回 2D')){
        await view.click();await b('three-stage-container').waitFor({state:'detached',timeout:22000});
      }
      if(await b('tools-menu').isVisible())await b('btn-tools-menu').click();
    }
    await scene.waitFor({state:'visible'});await settle();await shell.waitFor();
    const disabled=await transport.isDisabled();
    const held=disabled||physicalStill(model,key);const limited=permits['native-limit'].includes(id);
    if(['exp-electrical-error-lab','builder-optics-ray','builder-circuit-mna','mech-dynamic-equilibrium'].includes(model)){
      const sweep=model==='mech-dynamic-equilibrium'||['tir-water-air','rc-charging-curve','rc-discharging-curve','bridge-capacitor-polarity'].includes(key);
      assert.equal(disabled,!sweep,'classroom clock ownership');
    }
    row.initial={disabled,held,limited,clock:await p.locator('header .tabular-nums').first().innerText()};
    // Preserve a paper and JSON snapshot before time changes.
    row.phase='paper';await open();
    const svg=await dl('btn-download-svg','diagram');
    const sheet=await p.evaluate(xml=>{
      const doc=new DOMParser().parseFromString(xml,'image/svg+xml'),e=doc.documentElement;
      return {error:!!doc.querySelector('parsererror'),w:Number(e.getAttribute('width')),h:Number(e.getAttribute('height')),
        box:e.getAttribute('viewBox'),marks:doc.querySelectorAll('line,path,polygon,polyline,rect,circle,ellipse').length,
        labels:[...doc.querySelectorAll('text')].map(t=>t.textContent),title:doc.querySelector('title')?.textContent,
        external:!!doc.querySelector('script,foreignObject,iframe,image[href^=http]')};
    },svg.toString('utf8'));row.sheet=sheet;
    assert.ok(!sheet.error&&!sheet.external&&sheet.w>0&&sheet.h>0&&!/\bNaN\b/.test(svg));
    assert.equal(sheet.box,'0 0 '+sheet.w+' '+sheet.h);
    row.print=await png(p,await dl('btn-download-png-600','print6x'));
    assert.deepEqual(row.print.size,[sheet.w*6,sheet.h*6]);
    await b('tab-export-tikz').click();
    const tex=(await dl('btn-download-tikz','tikz')).toString('utf8');
    assert.ok(tex.includes('\\begin{tikzpicture}')&&tex.includes('\\end{tikzpicture}')&&!/\bNaN\b/.test(tex));
    row.texMarks=(tex.match(/\\(?:draw|fill|path|node)/g)??[]).length;
    await b('tab-export-media').click();
    const saved=JSON.parse(await dl('btn-export-preset-json','preset'));assert.equal(saved.modelId,model);assert.equal(saved.schemaVersion,'2.0');
    assert.ok(saved.params&&typeof saved.params==='object'&&Array.isArray(saved.visibleLayers)&&saved.visibleLayers.length>0);
    row.paramCount=Object.keys(saved.params).length;row.layerCount=saved.visibleLayers.length;
    if(model==='modern-nuclear-recoil-decay')assert.equal(saved.params.mode,'half-life-mc');
    if(model==='modern-rutherford-bohr')assert.equal(saved.params.mode,'bohr');
    if(model==='stse-em-devices-suite')assert.equal(saved.params.device,key==='flowmeter-open-circuit'?'em-flowmeter':'hall-sensor');
    // Only these exact control stocks are held. A real tilt, voltage or
    // charge change isn't authorised as a surrogate for a null case.
    if(['equivalent-gravity-zero','equivalent-rod-compression'].includes(key)){
      const x=saved.params;
      assert.deepEqual([x.mode,x.eqFieldAccelX,x.eqFieldAccelY,x.initialAngleDeg],
        key==='equivalent-gravity-zero'?['equivalent-gravity',0,9.8,35]:['equivalent-gravity',0,12,0]);
    }
    if(key==='deflection-neutral')assert.deepEqual([saved.params.mode,saved.params.testChargeRatio],['deflection-tube',0]);
    if(model==='em-induction-double-rod'){
      row.fieldRings=(svg.toString().match(/<circle [^>]* r="6\.5"/g)??[]).length;
      assert.ok(!svg.includes('r="0.035"')&&row.fieldRings>0,'field symbols lost to subpixel projection');
      if(key==='double-rod-momentum-conservation')assert.ok(sheet.labels.some(x=>x.includes('v1 = 6.00')&&x.includes('v2 = 0.00')));
    }
    if(key==='newtons-cradle-chain')assert.ok(sheet.labels.some(x=>x.includes('未过轨端'))&&sheet.labels.some(x=>x.includes('vy = 0.00')));
    if(model==='comp-relativity-quantum-tunneling')assert.equal(saved.params.mode,'minkowski-relativity');
    row.phase='recording';
    if(!held&&limited){
      // Only the explicitly approved moving limited stocks. No new motion
      // control has been added to any of those families.
      assert.ok(['em-ac-field-oscilloscope','mech-collision-recoil','mech-projectile-coupling','modern-nuclear-recoil-decay'].includes(model));
      await b('btn-close-export-studio').click();
      if(model==='mech-projectile-coupling')await p.locator('select[aria-label="播放倍速"]:visible').first().selectOption('0.25');
      await transport.click();await open();await b('tab-export-media').click();
    }
    await b('btn-toggle-webm-record').click();
    await p.waitForFunction(()=>document.querySelector('[data-testid=btn-toggle-webm-record]').innerText.includes('停止'));
    const first=await grab('start');
    const control=b(await b('btn-recording-oil-transport').isVisible()?'btn-recording-oil-transport':'btn-recording-transport');
    row.clockButton=await control.isVisible();
    if(!held&&!limited){
      assert.equal(row.clockButton,true);assert.equal(await control.isEnabled(),true);
      assert.equal(await transport.getAttribute('aria-label'),'运行');
      await control.click();
    } else if(held)assert.equal(await transport.getAttribute('aria-label'),'运行');
    // The first callback on a busy headless decoder needn't be frame 1.
    // Increase the stationary capture, not the frame or duration tolerance.
    await p.waitForTimeout(held?1800:1150);
    if(id===handoff){
      // A real end-of-track event races any attempt to pause at 1.15 s.
      // Observe the actual terminal state and the frozen product; never click by force.
      await control.filter({hasText:'已到终点'}).waitFor({state:'visible',timeout:4800});
      assert.ok(await control.isDisabled());assert.equal(await control.getAttribute('aria-pressed'),'false');
      const a=await grab('terminal');await p.waitForTimeout(260);
      const b=await grab('retained');assert.equal(a.sha256,b.sha256);
      const t=a.traces.find(r=>r.k==='turntableRendered')?.t;
      assert.ok(Math.abs(t-1.0333174456914243)<1e-7);
      assert.equal(b.traces.find(r=>r.k==='turntableRendered')?.t,t);
      row.naturalStop={a,b,t};
    }else if(!held&&!limited&&await control.isEnabled()&&await transport.getAttribute('aria-label')==='暂停')await control.click();
    const last=await grab('end');row.sourceFrames=[first,last];
    const movie=await dl('btn-toggle-webm-record','movie');assert.equal(movie.subarray(0,4).toString('hex'),'1a45dfa3');assert.ok(movie.length>1000&&movie.includes(Buffer.from('V_VP')));
    row.phase='strobe';
    row.strobe=await png(p,await dl('btn-strobe-composite','strobe'));
    assert.ok(row.strobe.size[0]>=960&&row.strobe.size[1]>=560);
    await p.waitForFunction(()=>!!document.querySelector('[data-testid="btn-strobe-composite"]').dataset.exposureTimes);
    const times=JSON.parse(await b('btn-strobe-composite').getAttribute('data-exposure-times'));row.samples=times;
    assert.ok(times.length>0&&times.length<=12&&times.every((v,i)=>Number.isFinite(v)&&(i===0||v>times[i-1])));
    await b('tab-export-svg').click();await b('btn-refresh-worksheet').click();
    row.paperAfter=Number(await b('btn-refresh-worksheet').getAttribute('data-sample-time'));assert.ok(row.paperAfter>=times.at(-1)-1e-10);
    row.phase='decoders';
    row.native=await p.evaluate(async({movie,source,held})=>{
 const bin=x=>Uint8Array.from(atob(x),v=>v.charCodeAt(0)),v=document.createElement('video'),im=new Image(),url=URL.createObjectURL(new Blob([bin(movie)],{type:'video/webm'}));v.muted=true;v.playsInline=true;v.preload='auto';const cvs=document.createElement('canvas');cvs.width=96;cvs.height=56;const cx=cvs.getContext('2d',{willReadFrequently:true});
 const draw=el=>{cx.clearRect(0,0,96,56);cx.drawImage(el,0,0,96,56);return cx.getImageData(0,0,96,56).data;};const dif=(a,b)=>{let s=0,n=0;for(let k=0;k<a.length;k++)if(k%4!==3){s+=Math.abs(a[k]-b[k]);n++;}return s/n;};
 try{im.src='data:image/png;base64,'+source;await im.decode();const original=draw(im);v.src=url;await new Promise((ok,no)=>{v.onloadeddata=ok;v.onerror=()=>no(Error('native playback failed: '+v.error?.message));});const frames=[];let first=null,active=true;
 const sample=(stamp,meta)=>{if(!active)return;const pix=draw(v);if(!first)first=pix;frames.push({mediaTime:meta.mediaTime,presented:meta.presentedFrames,sourceRGB:dif(original,pix),firstRGB:dif(first,pix)});if(!v.ended)v.requestVideoFrameCallback(sample);};
 v.requestVideoFrameCallback(sample);const ending=new Promise((ok,no)=>{const t=setTimeout(()=>no(Error('native recorded stream did not reach end')),7000);v.onended=()=>{clearTimeout(t);ok();};});await v.play();await ending;active=false;if(!frames.length)throw Error('native video decoded no source frames');return {width:v.videoWidth,height:v.videoHeight,held,frames,actualNativePlayback:true};
 }finally{v.pause();v.removeAttribute('src');v.load();URL.revokeObjectURL(url);}
    },{movie:movie.toString('base64'),source:fs.readFileSync(d+'/'+first.file).toString('base64'),held});
    row.ffmpeg=decode(d+'/'+row.objects.find(x=>x.format==='movie').file,first,held);
    assert.deepEqual([row.native.width,row.native.height],[first.width,first.height]);const frames=row.native.frames;
    assert.ok(frames.length>=2&&frames.at(-1).mediaTime>frames[0].mediaTime);
    if(held){
      assert.ok(times.every(t=>t===0)&&row.paperAfter===0,'held clock advanced');
      assert.equal(first.sha256,last.sha256,'held canvas changed');
      assert.ok(frames.at(-1).mediaTime-frames[0].mediaTime>.5);
      assert.ok(frames.every(x=>x.sourceRGB<10&&x.firstRGB<2)&&row.ffmpeg.maxDiff<2,'held video changed');
    }else{
      assert.ok(times.length>1&&times.at(-1)>times[0],'missing capture history');
      assert.notEqual(first.sha256,last.sha256,'no scene change despite live transport');
      assert.ok(row.ffmpeg.distinct>1&&row.ffmpeg.maxDiff>0&&frames.some(x=>x.firstRGB>0),'video did not change');
    }
    assert.ok(sheet.marks>2&&sheet.labels.length>0&&row.texMarks>2,'worksheet needs inspection');
    assert.equal(row.objects.length,6);assert.equal(new Set(row.objects.map(o=>o.format)).size,6);
    assert.deepEqual(row.errors,[]);row.phase='complete';row.status=held?'HELD_ARTIFACTS':'LIVE_ARTIFACTS';
  }catch(err){
    row.detail=String(err.stack??err).slice(0,1800);
    await p.screenshot({path:d+'/hold.png'}).catch(()=>{});
  }finally{await ctx.close();save();console.log(id,row.status,row.phase,row.detail?.slice(0,180));}
}
try{for(const id of selection)await session(id);}
finally{await browser.close();server.close();save();}
assert.equal(report.rows.length,selection.length);assert.ok(report.rows.every(r=>r.status!=='HOLD'));
