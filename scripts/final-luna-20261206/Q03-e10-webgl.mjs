import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {inflateSync} from 'node:zlib';
import {launchBrowser,selectPreset,startDistServer} from '../visual-audit.mjs';

const model='em-3d-magnetic-fields',out='artifacts/q03/e10-webgl',dist='apps/web/dist';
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
const cases=[
 ['helmholtz-uniform-core-3d','helmholtz-coil',[.18,.47,.85],{r:1,I:2,q:1.5,v:1.2,z:.7}],
 ['single-loop-biot-savart','single-loop',[.18,.47,.85],{r:1,I:2.5,q:1.2,v:1,z:.8}],
 ['finite-solenoid-3d','finite-solenoid',[.14,.35,.65],{r:.7,I:2,q:1.5,v:.8,z:.9}],
 ['uniform-3d-helical-pitch','uniform-helix',[.78,1.65,3.23],{r:1,I:2,q:1,v:1.5,z:1,B:2}],
 ['uniform-negative-charge','uniform-helix',[.12,.39,.83],{r:1,I:2,q:-4,v:2.4,z:-.7,B:4}],
 ['uniform-negative-field','uniform-helix',[.12,.39,.83],{r:1,I:2,q:4,v:2.4,z:-.7,B:-4}],
 ['uniform-zero-field','uniform-helix',[.2,.5,1],{r:1,I:2,q:1,v:1.5,z:1,B:0}],
 ['uniform-parallel-only','uniform-helix',[.2,.5,1],{r:1,I:2,q:1,v:0,z:1,B:2}],
 ['finite-wire-reverse','straight-wire',[.16,.4,.84],{r:1,I:-2.5,q:1.2,v:1,z:.5}]
];
const near=(a,b,e=3e-6)=>assert.ok(Number.isFinite(a)&&Math.abs(a-b)<=e*Math.max(1,Math.abs(b)),JSON.stringify({a,b,e}));
const xyz=['x','y','z'],photos={},reports={},renderEvidence={},errors=[],outside=[],rowHolds=[];
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const vec=q=>xyz.map(k=>q[k]);
const angles=Array.from({length:768},(_,i)=>{const a=2*Math.PI*(i+.5)/768;return [Math.cos(a),Math.sin(a)];});
const quad=(position,mode,{r,I})=>{
 const [px,py,pz]=vec(position);
 if(mode==='straight-wire'){
  // Independent midpoint line integration rather than endpoint closed formula.
  const b=[0,0,0],n=1600,d=8/n;
  for(let i=0;i<n;i++){const z=-4+(i+.5)*d,den=Math.hypot(px,py,pz-z)**3;b[0]+= -py/den;b[1]+=px/den;}
  return b.map(x=>x*d*I*1e-7);
 }
 const z=mode==='single-loop'?[0]:mode==='helmholtz-coil'?[-r/2,r/2]:Array.from({length:10},(_,i)=>r*(-1.2+2.4*i/9));
 const b=[0,0,0];
 for(const a of z)for(const [c,s] of angles){
  const dl=[-r*s,r*c,0],dr=[px-r*c,py-r*s,pz-a],den=Math.hypot(...dr)**3,k=cross(dl,dr);
  for(let j=0;j<3;j++)b[j]+=k[j]/den;
 }
 return b.map(x=>x*(2*Math.PI/768)*I*1e-7);
};
function scanPng(buffer){
 const b=Buffer.from(buffer);let at=8,width=0,height=0,depth=0,color=0;const idat=[];
 while(at+8<=b.length){const n=b.readUInt32BE(at);const type=b.toString('ascii',at+4,at+8);const data=b.subarray(at+8,at+8+n);at+=12+n;
  if(type==='IHDR'){width=data.readUInt32BE(0);height=data.readUInt32BE(4);depth=data[8];color=data[9];}
  else if(type==='IDAT')idat.push(data);else if(type==='IEND')break;
 }
 assert.equal(depth,8,'PNG bit depth');const channels=color===6?4:color===2?3:0;assert.ok(channels,'PNG RGB/RGBA');
 const stride=width*channels,raw=inflateSync(Buffer.concat(idat)),pixels=Buffer.alloc(stride*height);
 const paeth=(a,b,c)=>{const p=a+b-c,pa=Math.abs(p-a),pb=Math.abs(p-b),pc=Math.abs(p-c);return pa<=pb&&pa<=pc?a:pb<=pc?b:c;};
 for(let y=0;y<height;y++){const row=y*(stride+1),filter=raw[row];for(let x=0;x<stride;x++){
  const v=raw[row+1+x],a=x>=channels?pixels[y*stride+x-channels]:0,up=y?pixels[(y-1)*stride+x]:0,ul=y&&x>=channels?pixels[(y-1)*stride+x-channels]:0;
  const add=filter===0?0:filter===1?a:filter===2?up:filter===3?Math.floor((a+up)/2):filter===4?paeth(a,up,ul):(()=>{throw Error('unknown PNG filter '+filter)})();
  pixels[y*stride+x]=(v+add)&255;
 }}
 const corner=[[0,0],[width-1,0],[0,height-1],[width-1,height-1]].map(([x,y])=>Array.from({length:3},(_,c)=>pixels[y*stride+x*channels+c]));
 const bg=[0,1,2].map(c=>corner.reduce((n,p)=>n+p[c],0)/corner.length);
 let minX=width,minY=height,maxX=-1,maxY=-1,changedPixels=0;
 for(let y=0;y<height;y++)for(let x=0;x<width;x++){const i=y*stride+x*channels;
  const distance=Math.max(Math.abs(pixels[i]-bg[0]),Math.abs(pixels[i+1]-bg[1]),Math.abs(pixels[i+2]-bg[2]));
  if(distance>26){changedPixels++;minX=Math.min(minX,x);minY=Math.min(minY,y);maxX=Math.max(maxX,x);maxY=Math.max(maxY,y);}
 }
 return {width,height,bg:bg.map(Math.round),changedPixels,pixelBounds:{minX,minY,maxX,maxY}};
}
const rect=(r)=>r?{left:r.left,top:r.top,right:r.right,bottom:r.bottom,width:r.width,height:r.height}:null;
function assertInsideBounds(bounds,safe,id){
 assert.ok(bounds&&bounds.visible!==false,JSON.stringify({id,bounds}));
 assert.ok(bounds.left>=safe.left+20&&bounds.right<=safe.right-20&&bounds.top>=safe.top+20&&bounds.bottom<=safe.bottom-20,JSON.stringify({id,bounds,safe}));
}
let browser;
try{
 browser=await launchBrowser();
 const page=await browser.newPage({viewport:{width:1440,height:900},locale:'zh-CN',serviceWorkers:'block'});
 page.on('pageerror',e=>errors.push(e.message));
 page.on('request',r=>{if(/^https?:/.test(r.url())&&!r.url().startsWith(origin+'/'))outside.push(r.url());});
 await page.goto(origin+'/PhysForge/?model='+model);
 const stage=page.getByTestId('three-stage-container');
 await stage.waitFor({state:'visible',timeout:25000});
 const renderer=await page.evaluate(()=>{const g=document.createElement('canvas').getContext('webgl2');if(!g)return null;
  const debug=g.getExtension('WEBGL_debug_renderer_info');return {renderer:debug?g.getParameter(debug.UNMASKED_RENDERER_WEBGL):g.getParameter(g.RENDERER),version:g.getParameter(g.VERSION)};});
 assert.ok(renderer,'browser does not have WebGL2');
 const webglCanvas=stage.locator('canvas').first();await webglCanvas.waitFor({state:'visible',timeout:15000});
 const actualRenderer=await webglCanvas.evaluate(c=>{
  const gl=c.getContext('webgl2');if(!gl)return null;
  const debug=gl.getExtension('WEBGL_debug_renderer_info');
  return {width:c.width,height:c.height,clientWidth:c.clientWidth,clientHeight:c.clientHeight,
    version:gl.getParameter(gl.VERSION),renderer:debug?gl.getParameter(debug.UNMASKED_RENDERER_WEBGL):gl.getParameter(gl.RENDERER),
    drawingBufferWidth:gl.drawingBufferWidth,drawingBufferHeight:gl.drawingBufferHeight};
 });
 assert.ok(actualRenderer&&actualRenderer.width>0&&actualRenderer.height>0&&actualRenderer.drawingBufferWidth>0&&actualRenderer.drawingBufferHeight>0,
  'the mounted ThreeStage canvas must own a live WebGL2 renderer, not a loading placeholder');
 assert.ok(await page.getByTestId('three-vector-legend').isVisible(),'E10 vector legend is missing');
 assert.ok(await page.getByTestId('e10-focus-legend').isVisible(),'E10 view legend is missing');
 const frameMetrics=async()=>stage.evaluate(n=>{
  const frameKey=n.dataset.e10SolenoidBounds?'e10SolenoidBounds':n.dataset.e10WireBounds?'e10WireBounds':null;
  const q=JSON.parse(frameKey?n.dataset[frameKey]:'null');
  const sr=n.getBoundingClientRect(),c=n.querySelector('canvas'),cr=c?.getBoundingClientRect();
  const ids=['e10-legend-stack','three-vector-legend','e10-focus-legend'];
  const legends=Object.fromEntries(ids.map(id=>{const x=n.querySelector('[data-testid="'+id+'"]'),r=x?.getBoundingClientRect();
    return [id,r&&{left:r.left,top:r.top,right:r.right,bottom:r.bottom,width:r.width,height:r.height,visible:!!(r.width&&r.height)}];}));
  return {frame:q,frameKey,stage:{left:sr.left,top:sr.top,right:sr.right,bottom:sr.bottom,width:sr.width,height:sr.height},
    canvas:cr&&{left:cr.left,top:cr.top,right:cr.right,bottom:cr.bottom,width:cr.width,height:cr.height},
    legends,autoFit:n.dataset.e10AutoFit??null};
 });
 const recordCanvas=async(id,suffix)=>{
  const box=await webglCanvas.boundingBox();assert.ok(box&&box.width>200&&box.height>150,JSON.stringify({id,suffix,box}));
  const stageBox=await stage.boundingBox();assert.ok(stageBox&&box.x>=stageBox.x-1&&box.y>=stageBox.y-1&&box.x+box.width<=stageBox.x+stageBox.width+1&&box.y+box.height<=stageBox.y+stageBox.height+1,
    JSON.stringify({id,suffix,box,stageBox}));
  const filename=id+'-'+suffix+'-webgl.png',png=await page.screenshot({path:out+'/'+filename,clip:box}),scan=scanPng(png);
  assert.ok(scan.changedPixels>120,JSON.stringify({id,suffix,scan,renderer:actualRenderer}));
  const info={sha256:digest(png),...scan,canvasBox:box,stageBox};
  renderEvidence[filename]=info;return info;
 };
 const checkFrameMetrics=(id,m)=>{
  const out={},frame=m.frame,key=m.frameKey;
  if(frame&&frame.bounds){
   assert.ok(key==='e10SolenoidBounds'||key==='e10WireBounds',JSON.stringify({id,key,frame}));
   const bodyMode=key==='e10SolenoidBounds'&&frame.mode==='body';
   assert.ok(!bodyMode||frame.body,JSON.stringify({id,mode:frame.mode,body:frame.body}));
   const active=bodyMode?frame.body:frame.bounds;
   // E10 finite-solenoid defaults to the explicitly labeled conductor close-up.
   // Preserve and report whole-domain bounds, but require the active subject envelope
   // to fit its real safe frame; full-domain bounds are required in domain mode.
   assertInsideBounds(active,frame.safe,id+':'+key+':'+(bodyMode?'body':'domain'));
   if(Number.isFinite(frame.overlaps)&&frame.overlaps>0){
    const hold={id,metric:'whole-domain-overlay-overlap',count:frame.overlaps,mode:frame.mode??'domain',overlays:frame.overlays??[]};
    rowHolds.push(hold);console.warn('Q03_REAL_HOLD',JSON.stringify(hold));
   }
   if(Number.isFinite(frame.fitOverlaps)&&frame.fitOverlaps>0){
    const hold={id,metric:'active-fit-overlay-overlap',count:frame.fitOverlaps,mode:frame.mode??'domain',overlays:frame.overlays??[]};
    rowHolds.push(hold);console.warn('Q03_REAL_HOLD',JSON.stringify(hold));
   }
   out[key]={...frame,activeEnvelope:active,activeEnvelopeMode:bodyMode?'body':'domain',
    fullDomainInsideSafe:frame.bounds.left>=frame.safe.left+20&&frame.bounds.right<=frame.safe.right-20&&frame.bounds.top>=frame.safe.top+20&&frame.bounds.bottom<=frame.safe.bottom-20};
  }
  const sb=m.stage,cb=m.canvas;assert.ok(cb&&cb.width>200&&cb.height>150);
  for(const [name,r] of Object.entries(m.legends)){if(name==='e10-legend-stack'&&id!=='finite-solenoid-3d')continue;assert.ok(r?.visible,JSON.stringify({id,name,r}));assert.ok(r.left>=sb.left-1&&r.top>=sb.top-1&&r.right<=sb.right+1&&r.bottom<=sb.bottom+1,JSON.stringify({id,name,r,sb}));}
  assert.ok(m.autoFit==='true'||m.autoFit==='false',JSON.stringify({id,autoFit:m.autoFit}));
  return out;
 };
 const play=page.locator('[data-testid=topbar] [data-testid=btn-play-pause]'),scope=page.getByTestId('btn-expand-oscilloscope');
 if(await scope.isVisible())await scope.click();
 const settle=()=>page.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);});
 const read=async()=>JSON.parse(await stage.getAttribute('data-magnetic-rendered'));
 const checkState=(s,m,mode)=>{
  near(s.currentI,m.I);near(s.qOverM,m.q);near(s.radiusR,m.r);assert.equal(s.geometryType,mode);
  assert.ok(s.fieldDefined&&!s.domainHalted);
  const v=vec(s.velocity),b=vec(s.B),a=vec(s.a),q=mode==='uniform-helix'?m.q:1e6*m.q;
  near(Math.hypot(...v),Math.hypot(m.v,m.z),1e-8);near(v.reduce((n,x,i)=>n+x*a[i],0),0,1e-8);
  for(const [i,f] of cross(v,b).entries())near(q*f,a[i],1e-9);
  if(mode==='uniform-helix'){
   const w=m.B*m.q,arg=w*s.t,C=Math.cos(arg),S=Math.sin(arg);
   near(b[0],0);near(b[1],0);near(b[2],m.B);
   // The Cayley angle differs from the continuum angle by <= (|w|h)^3/12
   // per substep; the published uniform-step bound is |w|h <= 0.002.
   const absoluteVelocityBudget=Math.abs(m.v*arg)*.002**2/12+1e-8;
   assert.ok(Math.hypot(v[0]-m.v*C,v[1]+m.v*S)<=absoluteVelocityBudget,
    JSON.stringify({t:s.t,v,expected:[m.v*C,-m.v*S],absoluteVelocityBudget}));
   near(v[2],m.z,1e-9);
   near(s.position.x,.4+m.v*(w?S/w:s.t));near(s.position.y,w?m.v*(C-1)/w:0);near(s.position.z,-1.2+s.t*m.z);
   return 0;
  }
  const want=quad(s.position,mode,m),err=Math.hypot(...want.map((x,i)=>x-b[i]))/Math.max(1e-9,Math.hypot(...want));
  assert.ok(err<3e-4,JSON.stringify({mode,t:s.t,err,p:s.position,want,b}));return err;
 };
 for(const [id,mode,times,m] of cases){
  await selectPreset(page,id,true);
  await page.waitForFunction(([id,mode])=>{const s=JSON.parse(document.querySelector('[data-testid=three-stage-container]')?.dataset.magneticRendered||'null');return s?.t===0&&s.geometryType===mode&&document.querySelector('[data-testid=preset-select]')?.value===id;},[id,mode]);
  await settle();
  await page.waitForFunction(()=>document.querySelector('[data-testid=three-stage-container]')?.dataset.e10AutoFit==='true',null,{timeout:15000});
  if(['straight-wire','parallel-wires','finite-solenoid'].includes(mode))
    await page.waitForFunction(()=>{const n=document.querySelector('[data-testid=three-stage-container]');return !!(n?.dataset.e10WireBounds||n?.dataset.e10SolenoidBounds);},null,{timeout:15000});
  const start=await stage.evaluate(n=>({field:n.dataset.renderedFieldArrow,force:n.dataset.renderedForceArrow,lines:Number(n.dataset.fieldLineCount),conductors:Number(n.dataset.conductorCount),arrow:Number(n.dataset.currentArrowDirection),currentArrows:Number(n.dataset.currentArrowCount)}));
  if(mode==='uniform-helix')assert.equal(start.conductors,0,id+' uniform field must not invent conductors');
  else assert.ok(start.conductors>0,id+' actual conductor mesh is missing');
  if(mode!=='uniform-helix'&&m.I!==0)assert.ok(start.lines>0,id+' actual computed field mesh is missing');
  const initialFrame=await frameMetrics();const initialBounds=checkFrameMetrics(id,initialFrame);
  if(['straight-wire','parallel-wires','finite-solenoid'].includes(mode))assert.equal(Object.keys(initialBounds).length,1,id+' actual 3D projection bounds missing');
  if(mode==='straight-wire')assert.deepEqual([start.conductors,start.arrow],[1,-1]);
  if(mode==='uniform-helix'&&m.B===0)assert.deepEqual([start.field,start.force,start.lines],['false','false',0]);
  if(id==='uniform-parallel-only')assert.equal(start.force,'false');
  if(mode==='straight-wire')assert.deepEqual([start.conductors,start.arrow],[1,-1]);
  await page.evaluate(()=>{cancelAnimationFrame(window.pfrE10Tick);window.pfrE10=[];
   const fn=()=>{const v=window.pfrE10,s=JSON.parse(document.querySelector('[data-testid=three-stage-container]')?.dataset.magneticRendered||'null');if(s&&s.t>(v.at(-1)?.t??-1))v.push(s);window.pfrE10Tick=requestAnimationFrame(fn);};fn();});
  const points=[];
  const shot=async suffix=>{const n=id+'-'+suffix+'.png',png=await page.screenshot({path:out+'/'+n});photos[n]=digest(png);return recordCanvas(id,suffix);};
  for(const t of times){
   await play.click();
   await page.waitForFunction(t=>JSON.parse(document.querySelector('[data-testid=three-stage-container]')?.dataset.magneticRendered||'null')?.t>=t,t,{timeout:25000});
   await play.click();
   await page.waitForFunction(t=>{const s=JSON.parse(document.querySelector('[data-testid=three-stage-container]')?.dataset.magneticRendered||'null');return s?.t>=t&&Math.abs(s.t-Number(document.querySelector('[data-testid=magnetic-readouts]')?.dataset.sampleTime))<1e-9&&Math.abs(s.t-Number(document.querySelector('[data-testid=uplot-container]')?.dataset.lastSampleT))<1e-9;},t);
   const s=await read();points.push(s);
   near(parseFloat(await page.getByTestId('magnetic-vx').innerText()),s.velocity.x,6e-4);
   await shot(String(points.length));
  }
  const trace=await page.evaluate(()=>{cancelAnimationFrame(window.pfrE10Tick);return window.pfrE10;});
  assert.ok(trace.length>=12*times.at(-1),id+' insufficient rendered samples');
  let maxRelativeFieldError=0;
  for(const s of trace)maxRelativeFieldError=Math.max(maxRelativeFieldError,checkState(s,m,mode));
  for(const s of points)maxRelativeFieldError=Math.max(maxRelativeFieldError,checkState(s,m,mode));
  const last=points.at(-1);
  assert.ok(last.trailCount>1);
  if(mode==='uniform-helix'&&m.B&&m.v)assert.ok(last.t>=2*Math.PI/Math.abs(m.B*m.q));
  // Direct camera ownership check: drag the real WebGL canvas, require a changed
  // rendered image and no physics-state change, then reset to the assigned default.
  const beforeOrbit=await read(),beforeImage=await recordCanvas(id,'orbit-before');
  const camBox=await webglCanvas.boundingBox();assert.ok(camBox);
  await page.mouse.move(camBox.x+camBox.width*.48,camBox.y+camBox.height*.48);
  await page.mouse.down();await page.mouse.move(camBox.x+camBox.width*.62,camBox.y+camBox.height*.54,{steps:8});await page.mouse.up();
  await page.waitForTimeout(250);await settle();
  const afterOrbit=await read();assert.deepEqual(afterOrbit,beforeOrbit,id+' orbit gesture advanced or altered physical state');
  assert.equal(await stage.getAttribute('data-e10-auto-fit'),'false',id+' manual camera did not take ownership');
  const afterImage=await recordCanvas(id,'orbit-after');assert.notEqual(afterImage.sha256,beforeImage.sha256,id+' orbit gesture did not change the actual WebGL pixels');
  const reset=page.getByTestId('btn-reset-view');await reset.waitFor({state:'visible',timeout:10000});await reset.click();
  await page.waitForFunction(()=>document.querySelector('[data-testid=three-stage-container]')?.dataset.e10AutoFit==='true',{timeout:10000});
  const resetMetrics=await frameMetrics(),resetBounds=checkFrameMetrics(id,resetMetrics);
  await page.getByTestId('btn-fullscreen-speech').click();await settle();assert.deepEqual(await read(),last);
  const fullscreenMetrics=await frameMetrics(),fullscreenBounds=checkFrameMetrics(id,fullscreenMetrics);
  await shot('full');
  await page.getByTestId('btn-exit-fullscreen-speech').click();await settle();
  reports[id]={start,points,trace,maxRelativeFieldError,actualRenderer,initialFrame,initialBounds,resetMetrics,resetBounds,fullscreenMetrics,fullscreenBounds};
  const rowRenderEvidence=Object.fromEntries(Object.entries(renderEvidence).filter(([name])=>name.startsWith(id+'-')));
  console.log('Q03_E10_ROW',JSON.stringify({id,traceCount:trace.length,maxRelativeFieldError,actualRenderer,start,initialFrame,initialBounds,resetMetrics,resetBounds,fullscreenMetrics,fullscreenBounds,renderEvidence:rowRenderEvidence}));
 }
 assert.deepEqual(errors,[]);assert.deepEqual(outside,[]);
}finally{
 fs.writeFileSync(out+'/report.json',JSON.stringify({source,build,reports,photos,renderEvidence,errors,outside,rowHolds,completedIds:Object.keys(reports),browser:browser?.version()},null,2)+'\n');
 await browser?.close();await new Promise(resolve=>server.close(resolve));
}
if(rowHolds.length){console.error('Q03_E10_HOLDS',JSON.stringify(rowHolds));process.exitCode=1;}