import assert from 'node:assert/strict';import fs from 'node:fs';import {createHash} from 'node:crypto';import {launchBrowser,startDistServer} from '../../../../scripts/visual-audit.mjs';
const base=process.env.PF_BASE,pack=process.env.PF_CLASSROOM,positive={"t02a":{"model":"thermo-cycles-kinetic-md","data":{"kinetic-md-300-maxwell":{"mode":"kinetic-md-box","particleCountN":300,"mdSpeedScale":1},"md-400-pollen":{"mode":"kinetic-md-box","particleCountN":400,"brownianPollen":true},"md-fast-sample":{"mode":"kinetic-md-box","particleCountN":200,"mdSpeedScale":2}}},"t02b":{"model":"thermo-cycles-kinetic-md","data":{"carnot-ideal-cycle":{"mode":"cycle-carnot","tHotK":600,"tColdK":300},"rect-pv-thermo-cycle":{"mode":"cycle-rect-pv","compressionRatioV2OverV1":2.2},"carnot-crossed-reservoirs":{"mode":"cycle-carnot","tHotK":400,"tColdK":450},"rect-pv-wide":{"mode":"cycle-rect-pv","compressionRatioV2OverV1":4,"rectPressureRatio":3}}},"x02a":{"model":"exp-electrical-error-lab","data":{"emf-voltmeter-across-source":{"mode":"emf-inner-outer","emfVolts":3,"rInternalOhm":1.5},"half-bias-rg-bias":{"mode":"half-bias-rg","rgTrueOhm":120,"halfBiasSupplyV":3},"bulb-divider-vs-limit":{"mode":"bulb-iv-curve","emfVolts":4.5,"rheostatTapFrac":0.5},"caliper-micrometer-drill":{"mode":"caliper-micrometer","vernierDivisions":"50","targetVernierMm":23.46}}}};const rule=positive[pack];assert.ok(pack==='t02b'&&rule&&['pages','root'].includes(base));const {model,data}=rule;const keys=Object.keys(data);if(base==='pages')keys.reverse();
const d='evidence/exports-'+base+'-'+pack;fs.mkdirSync(d,{recursive:true});const sha=b=>createHash('sha256').update(b).digest('hex');
const s=await startDistServer(),browser=await launchBrowser(),prefix=base==='root'?'/':'/PhysForge/';const r={product:process.env.PF_PRODUCT,source:process.env.GITHUB_SHA,base,pack,rows:[],scope:'Real teacher workbench export controls; offline pupil host has no authoring Export Studio. Deliberately authoring a held classroom asset, never sends Play. Pupil file is a viewer; active molecular dynamics, analytic cycles and circuit solving are independently tested, not inferred from holding an initial source for recording.'};
try{for(const key of keys){const row={key,model,objects:[],errors:[],status:'HOLD'},ctx=await browser.newContext({viewport:{width:1440,height:900},deviceScaleFactor:1,serviceWorkers:'block',acceptDownloads:true,locale:'zh-CN'}),p=await ctx.newPage();p.setDefaultTimeout(13000);
p.on('pageerror',e=>row.errors.push(e.message));p.on('request',req=>{if(/^https?:/.test(req.url())&&!req.url().startsWith(s.origin+'/'))row.errors.push('external HTTP');});
const b=x=>p.getByTestId(x);async function dl(button,format){const [dl]=await Promise.all([p.waitForEvent('download',{timeout:30000}),b(button).click()]);const f=key+'-'+format+'-'+dl.suggestedFilename();await dl.saveAs(d+'/'+f);const bytes=fs.readFileSync(d+'/'+f);assert.ok(bytes.length>64);row.objects.push({format,file:f,bytes:bytes.length,sha256:sha(bytes)});return bytes;}
try{await p.goto(s.origin+prefix+'?model='+model+'&preset='+key);await p.waitForFunction(m=>document.querySelector('[data-testid=app-shell]')?.dataset.modelId===m,model);
if(!await b('preset-select').isVisible())await b('rail-btn-parameters').click();assert.equal(await b('preset-select').inputValue(),key);const transport=b('btn-play-pause');assert.equal(await transport.getAttribute('aria-label'),'运行','authored product must be paused');row.mode=data[key].mode;row.initialObservedClock=await b('simulation-canvas').evaluate(el=>el.dataset.thermalRendered?JSON.parse(el.dataset.thermalRendered).t:null);assert.equal(row.initialObservedClock,0);
await b('btn-export-studio').click();await b('export-studio-drawer').waitFor({state:'visible'});await b('tab-export-svg').click();
const svg=(await dl('btn-download-svg','svg')).toString('utf8'),inspect=await p.evaluate(x=>{const y=new DOMParser().parseFromString(x,'image/svg+xml');return {error:y.querySelector('parsererror')?.textContent||null,w:Number(y.documentElement.getAttribute('width')),h:Number(y.documentElement.getAttribute('height')),lines:y.querySelectorAll('path,line,polygon,polyline,circle,ellipse').length,labels:[...y.querySelectorAll('text')].map(x=>x.textContent)}},svg);assert.equal(inspect.error,null);assert.ok(inspect.lines>3&&inspect.labels.length>=2);if(pack.startsWith('t02')){assert.equal(inspect.w,1060);assert.equal(inspect.h,680);}else{assert.ok(inspect.w>=640&&inspect.h>=360,'X02 authored technical worksheet dimensions');}row.worksheet=inspect;
const pr=await dl('btn-download-png-600','print6x');assert.equal(pr.subarray(0,8).toString('hex'),'89504e470d0a1a0a');row.printPixels=[pr.readUInt32BE(16),pr.readUInt32BE(20)];assert.deepEqual(row.printPixels,[inspect.w*6,inspect.h*6]);
await b('tab-export-tikz').click();const tex=(await dl('btn-download-tikz','tikz')).toString('utf8');assert.ok(tex.includes('\\begin{tikzpicture}')&&tex.includes('\\end{tikzpicture}'));assert.ok((tex.match(/\\draw/g)||[]).length>2);
await b('tab-export-media').click();const preset=JSON.parse((await dl('btn-export-preset-json','scene')).toString('utf8'));assert.equal(preset.modelId,model);assert.equal(preset.schemaVersion,'2.0');for(const [k,v] of Object.entries(data[key]))assert.equal(preset.params[k],v,'exported same immutable authored parameter '+k);assert.ok(preset.visibleLayers.length>=1);row.params=preset.params;
const st=await dl('btn-strobe-composite','strobe');assert.equal(st.subarray(0,8).toString('hex'),'89504e470d0a1a0a');row.strobePixels=[st.readUInt32BE(16),st.readUInt32BE(20)];assert.ok(row.strobePixels[0]>=960&&row.strobePixels[1]>=560);
// Keep the production WebM pipeline unmodified. Observe real stream state,
// MediaRecorder timeslices and the paint clock returned by the browser.
// No injected clicks or frames. The reference uninstrumented artifact is
// independently decoded below. Fail the same original >500ms contract.
row.clock=await p.evaluateHandle(()=>{
 const t=performance.now(),now=()=>performance.now()-t;
 const timing={timeOrigin:performance.timeOrigin+t,visible:document.visibilityState,dpr:devicePixelRatio,frames:[],slices:[],events:[],longTasks:[],copies:[]};
 const record=(key,extra=null)=>timing.events.push([key,now(),extra]);
 new PerformanceObserver(b=>{for(const e of b.getEntries())timing.longTasks.push([e.startTime-t,e.duration]);}).observe({type:'longtask'});
 function tick(n){timing.frames.push(n-t);if(timing.frames.length<450)requestAnimationFrame(tick);}
 requestAnimationFrame(tick);
 document.addEventListener('visibilitychange',()=>record('visibility',document.visibilityState));
 const can=HTMLCanvasElement.prototype,cap=can.captureStream;
 let orig=null;
 can.captureStream=function(...a){const stream=cap.apply(this,a);orig=this;const track=stream.getVideoTracks()[0];window.__actualTrack=track;
  record('capture',[this.width,this.height,a[0],track.getSettings().frameRate]);
  for(const k of ['mute','unmute','ended'])track.addEventListener(k,()=>record(k));
  return stream;};
 const proto=CanvasRenderingContext2D.prototype,di=proto.drawImage;
 proto.drawImage=function(...a){const copy=this.canvas===orig,n=copy?now():null,r=di.apply(this,a);if(copy)timing.copies.push([n,now()]);return r;};
 const btn=document.querySelector('[data-testid=btn-toggle-webm-record]');
 const recordBtn=()=>record('record-ui',[btn.textContent,btn.disabled,btn.getAttribute('aria-busy')]);
 new MutationObserver(recordBtn).observe(btn,{childList:true,subtree:true,characterData:true,attributes:true,attributeFilter:['aria-busy','disabled']});
 recordBtn();
 const rec=MediaRecorder.prototype,start=rec.start;
 rec.start=function(...a){record('start-call',[...a,this.videoBitsPerSecond]);for(const k of ['start','stop','pause','resume','error'])this.addEventListener(k,()=>record(k,[this.mimeType,this.state]));
  this.addEventListener('dataavailable',e=>timing.slices.push([now(),e.data.size,e.timecode]));
  return start.apply(this,a);};
 for(const fn of ['requestData','stop']){const original=rec[fn];rec[fn]=function(...args){record(fn+'-call',this.state);return original.apply(this,args);};}
 return timing;
});
const startedAt=performance.now();
await b('btn-toggle-webm-record').click();await p.waitForFunction(()=>document.querySelector('[data-testid=btn-toggle-webm-record]').innerText.includes('停止'));
const keepFrame=async label=>{const s=await b('simulation-canvas').evaluate(el=>({data:el.toDataURL('image/png'),width:el.width,height:el.height,field:el.dataset.thermalRendered?JSON.parse(el.dataset.thermalRendered):null}));const bytes=Buffer.from(s.data.split(',')[1],'base64'),f=key+'-'+label+'-source.png';fs.writeFileSync(d+'/'+f,bytes);return {file:f,sha256:sha(bytes),width:s.width,height:s.height,t:s.field?.t??null};};row.beforeFirst=performance.now()-startedAt;const firstFrame=await keepFrame('first');const t1=firstFrame.t;await p.waitForTimeout(1100);const lastFrame=await keepFrame('last');const t2=lastFrame.t;row.sourceFrames=[firstFrame,lastFrame];assert.equal(t1,t2);assert.equal(t1,0);assert.equal(firstFrame.sha256,lastFrame.sha256,'actual native held source pixels do not evolve');assert.equal(await transport.getAttribute('aria-label'),'运行');row.recordedClock=[t1,t2];row.beforeClick=performance.now()-startedAt;const movie=await dl('btn-toggle-webm-record','webm');row.afterDownload=performance.now()-startedAt;row.clock=await row.clock.jsonValue();assert.equal(movie.subarray(0,4).toString('hex'),'1a45dfa3');assert.ok(movie.length>1000&&movie.includes(Buffer.from('webm'))&&movie.includes(Buffer.from('V_VP')));row.actualPlayback=await p.evaluate(async ({movie,source,held})=>{
 const bin=x=>Uint8Array.from(atob(x),v=>v.charCodeAt(0)),v=document.createElement('video'),im=new Image(),url=URL.createObjectURL(new Blob([bin(movie)],{type:'video/webm'}));v.muted=true;v.playsInline=true;v.preload='auto';const cvs=document.createElement('canvas');cvs.width=96;cvs.height=56;const cx=cvs.getContext('2d',{willReadFrequently:true});
 const draw=el=>{cx.clearRect(0,0,96,56);cx.drawImage(el,0,0,96,56);return cx.getImageData(0,0,96,56).data;};const dif=(a,b)=>{let s=0,n=0;for(let k=0;k<a.length;k++)if(k%4!==3){s+=Math.abs(a[k]-b[k]);n++;}return s/n;};
 try{im.src='data:image/png;base64,'+source;await im.decode();const original=draw(im);v.src=url;await new Promise((ok,no)=>{v.onloadeddata=ok;v.onerror=()=>no(Error('native playback failed: '+v.error?.message));});const frames=[];let first=null,active=true;
 const sample=(stamp,meta)=>{if(!active)return;const pix=draw(v);if(!first)first=pix;frames.push({mediaTime:meta.mediaTime,presented:meta.presentedFrames,sourceRGB:dif(original,pix),firstRGB:dif(first,pix)});if(!v.ended)v.requestVideoFrameCallback(sample);};
 v.requestVideoFrameCallback(sample);const ending=new Promise((ok,no)=>{const t=setTimeout(()=>no(Error('native recorded stream did not reach end')),7000);v.onended=()=>{clearTimeout(t);ok();};});await v.play();await ending;active=false;if(!frames.length)throw Error('native video decoded no source frames');return {width:v.videoWidth,height:v.videoHeight,held,frames,actualNativePlayback:true};
 }finally{v.pause();v.removeAttribute('src');v.load();URL.revokeObjectURL(url);}
},{movie:movie.toString('base64'),source:fs.readFileSync(d+'/'+firstFrame.file).toString('base64'),held:true});assert.equal(row.actualPlayback.width,firstFrame.width);assert.equal(row.actualPlayback.height,firstFrame.height);{assert.ok(row.actualPlayback.frames.length>1);assert.ok(row.actualPlayback.frames.at(-1).mediaTime-row.actualPlayback.frames[0].mediaTime>0.5);assert.ok(row.actualPlayback.frames.every(x=>x.sourceRGB<10&&x.firstRGB<2),'native held playback differs from source: '+JSON.stringify(row.actualPlayback.frames));}
const events=row.clock.events,live=events.find(e=>e[0]==='start'),shown=events.find(e=>e[0]==='record-ui'&&e[2][0].includes('停止'));
assert.ok(live&&shown&&shown[1]>=live[1]&&shown[2][1]===false,'no live UI before a native start');
assert.ok(events.some(t=>t[0]==='record-ui'&&t[2][1]&&t[2][0].includes('启动')),'show codec activation distinctly');
assert.equal(await p.evaluate(()=>window.__actualTrack.readyState),'ended');
if(key==='rect-pv-wide'){
 let cancelledDownload=false;p.once('download',()=>{cancelledDownload=true});
 await b('btn-toggle-webm-record').click();
 await p.waitForFunction(()=>window.__actualTrack.readyState==='live');
 await b('btn-close-export-studio').click();
 await p.waitForFunction(()=>window.__actualTrack.readyState==='ended');
 await p.waitForTimeout(280);assert.equal(cancelledDownload,false);
 row.closeWhileRecording={track:'ended',extraDownload:false,clock:await b('simulation-canvas').evaluate(el=>JSON.parse(el.dataset.thermalRendered).t)};
 assert.equal(row.closeWhileRecording.clock,0);
}
assert.deepEqual(row.errors,[]);row.status='PASS';
 }catch(e){if(typeof row.clock?.jsonValue==='function')row.clock=await row.clock.jsonValue();row.error=String(e.stack||e);await p.screenshot({path:d+'/'+key+'-HOLD.png'}).catch(()=>{});}finally{r.rows.push(row);await ctx.close();}}}finally{fs.writeFileSync(d+'/report.json',JSON.stringify(r,null,2));await browser.close();await new Promise(y=>s.server.close(y));}if(r.rows.length!==keys.length||r.rows.some(x=>x.status!=='PASS'))process.exitCode=1;
