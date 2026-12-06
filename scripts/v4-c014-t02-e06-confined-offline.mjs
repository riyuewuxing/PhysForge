import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {pathToFileURL} from 'node:url';
import {launchBrowser} from './visual-audit.mjs';

const mode=process.argv[2],out='artifacts/c014-t02-e06-confined-offline-'+mode;assert.ok(['desktop','phone'].includes(mode));
const manifest=JSON.parse(fs.readFileSync(out+'/provenance.json','utf8'));
const sha=b=>createHash('sha256').update(b).digest('hex');
const assigned={'em-eddy-vortex-field':['vortex-zero-ramp']};
const expectedEddy={
  'betatron-vortex-acceleration':{mode:'betatron-vortex',R:1.2,beta:1.5,q:1.6},
  'eddy-solid-vs-slotted-pendulum':{mode:'eddy-damping-compare',L:1},
  'outer-region-1overr-decay':{mode:'betatron-vortex',R:.8,beta:2,q:1.2},
  'vortex-negative-charge':{mode:'betatron-vortex',q:-1.6},
  'vortex-neutral-crossing':{mode:'betatron-vortex',q:0},
  'vortex-zero-ramp':{mode:'betatron-vortex',R:1.8,beta:0,q:1},
  'eddy-zero-damping':{mode:'eddy-damping-compare',L:1}
};
const expectedWire={
  'dual-opposite-field-2x-emf':{mode:'wireframe-gravity-fall',shape:'square',profile:'dual-opposite',B:1.5,omega:4},
  'triangle-loop-linear-emf':{mode:'wireframe-gravity-fall',shape:'triangle',profile:'single-zone',B:1.8,omega:4},
  'rotating-rod-cutting':{mode:'rotating-rod',shape:'square',profile:'single-zone',B:1.5,omega:4},
  'faraday-copper-disk':{mode:'faraday-disk',shape:'circle',profile:'single-zone',B:1.2,omega:5},
  'wireframe-offgrid-flux':{mode:'wireframe-gravity-fall',shape:'square',profile:'single-zone',B:2,omega:4},
  'disk-driven-power':{mode:'faraday-disk',B:2,omega:3},
  'disk-reverse-drive':{mode:'faraday-disk',B:2,omega:-3},
  'circle-gradient-flux':{mode:'wireframe-gravity-fall',shape:'circle',profile:'linear-gradient',B:1,omega:4}
};
assert.equal(manifest.source,process.env.GITHUB_SHA);
const git=(...a)=>execFileSync('git',a,{encoding:'utf8'}).trim();
assert.equal(git('rev-parse','HEAD'),process.env.GITHUB_SHA);
assert.equal(git('merge-base',manifest.source,'HEAD'),manifest.source);
assert.equal(manifest.files.length,1);

// Inspect real per-frame Canvas strokes and glyph bounds, not a parallel mock diagram.
function install(){
 const proto=CanvasRenderingContext2D.prototype,frames=new WeakMap(),paths=new WeakMap(),active=c=>c.canvas.dataset.testid==='sf-canvas';
 const wrap=(name,fn)=>{const original=proto[name];proto[name]=function(...args){if(active(this))fn(this,args);return Reflect.apply(original,this,args)}};
 const map=(c,x,y)=>{const t=c.getTransform(),b=c.canvas.getBoundingClientRect();return {x:(t.a*x+t.c*y+t.e)*b.width/c.canvas.width,y:(t.b*x+t.d*y+t.f)*b.height/c.canvas.height}};
 wrap('fillRect',(c,[x,y,w,h])=>{const t=c.getTransform();if(x===0&&y===0&&Math.abs(w*t.a-c.canvas.width)<3&&Math.abs(h*t.d-c.canvas.height)<3)frames.set(c.canvas,{paths:[],texts:[]})});
 wrap('beginPath',c=>paths.set(c,[]));
 for(const op of ['moveTo','lineTo'])wrap(op,(c,[x,y])=>paths.get(c)?.push({op,...map(c,x,y)}));
 wrap('arc',(c,[x,y,r])=>{const a=map(c,x,y),b=map(c,x+r,y);paths.get(c)?.push({op:'arc',...a,r:Math.hypot(b.x-a.x,b.y-a.y)})});
 wrap('stroke',(c,args)=>{const f=frames.get(c.canvas),p=paths.get(c);if(f&&p?.length&&!args.length)f.paths.push({color:c.strokeStyle,points:p.slice()})});
 wrap('fillText',(c,[text,x,y])=>{const f=frames.get(c.canvas);if(!f)return;const m=c.measureText(text);f.texts.push({text:String(text),a:map(c,x-m.actualBoundingBoxLeft,y-m.actualBoundingBoxAscent),b:map(c,x+m.actualBoundingBoxRight,y+m.actualBoundingBoxDescent)})});
 window.__sfPaint=()=>{const c=document.querySelector('[data-testid=sf-canvas]'),k=c?.dataset.wireRendered?'wire':'eddy',s=JSON.parse(c?.dataset[k+'Rendered']||'null'),v=JSON.parse(c?.dataset[k+'View']||'null'),f=c&&frames.get(c);return s&&v&&f?{s,v,...f}:null};
}
function crosses(a,b,r){
 let lo=0,hi=1;const dx=b.x-a.x,dy=b.y-a.y;
 for(const [p,q] of [[-dx,a.x-r.left],[dx,r.right-a.x],[-dy,a.y-r.top],[dy,r.bottom-a.y]]){
  if(Math.abs(p)<1e-10){if(q<0)return false;continue}
  const u=q/p;if(p<0)lo=Math.max(lo,u);else hi=Math.min(hi,u);if(lo>hi)return false
 }return true
}
function inspect(f,id){
 assert.ok(f,'missing actual standalone frame');
 const {s,v,paths,texts}=f,rect=t=>({left:Math.min(t.a.x,t.b.x),right:Math.max(t.a.x,t.b.x),top:Math.min(t.a.y,t.b.y),bottom:Math.max(t.a.y,t.b.y)});
 if(id==='vortex-zero-ramp'){
  const ppm=.24*Math.min(v.width,v.height)*v.scale,cx=.45*v.width+v.offsetX,cy=.5*v.height+v.offsetY,R=s.cylinderRadiusR;
  const arc=paths.filter(p=>['#38bdf8','#0369a1'].includes(p.color)).flatMap(p=>p.points).find(a=>a.op==='arc'&&Math.abs(a.x-cx)<1.5&&Math.abs(a.y-cy)<1.5&&Math.abs(a.r-ppm*R)<1.5);
  assert.ok(arc,'actual isolated magnetic circle missing');assert.ok(arc.r*2>.5*Math.min(v.width,v.height),'isolated subject too small');
  assert.ok(arc.x-arc.r>=0&&arc.x+arc.r<=v.width&&arc.y-arc.r>=0&&arc.y+arc.r<=v.height,'isolated circle clipped');
  const captions=texts.filter(t=>t.text.startsWith('柱内 B=')||t.text.startsWith('dB/dt=')||t.text.startsWith('粒子处 |E|='));
  assert.equal(captions.length,3);const boxes=captions.map(rect);
  for(const [i,b] of boxes.entries()){assert.ok(b.left>=0&&b.top>=0&&b.right<=v.width&&b.bottom<=v.height,'isolated caption clipped');assert.ok(captions[i].text.startsWith('柱内 B=')?b.bottom<=arc.y-arc.r-1:b.top>=arc.y+arc.r+1,'caption intersects actual magnetic boundary');}
  for(let i=0;i<boxes.length;i++)for(let j=i+1;j<boxes.length;j++)assert.ok(boxes[i].bottom<=boxes[j].top||boxes[j].bottom<=boxes[i].top,'isolated captions overlap');
  return {kind:'confined-static-magnetic',diameter:2*arc.r,viewport:v,captions:captions.map(t=>({text:t.text,rect:rect(t)}))};
 }
 if(id==='vortex-neutral-crossing'){
  assert.ok(s.particleRadius>4*s.cylinderRadiusR,'neutral did not leave magnetic region');
  const trail=paths.find(p=>['#4ade80','#166534'].includes(p.color)&&p.points.length>2),captions=texts.filter(t=>t.text.startsWith('粒子处 |E|=')||t.text.startsWith('磁区在视窗外'));
  assert.ok(trail,'actual neutral trail missing');assert.equal(captions.length,2);
  for(const t of captions){const r=rect(t);assert.ok(r.left>=0&&r.top>=0&&r.right<=v.width&&r.bottom<=v.height,'neutral caption clipped');
   for(let i=1;i<trail.points.length;i++)assert.ok(!crosses(trail.points[i-1],trail.points[i],{left:r.left-1,right:r.right+1,top:r.top-1,bottom:r.bottom+1}),'neutral trail crosses caption '+t.text)}
  return {kind:'neutral-trail',segments:trail.points.length-1,captions:captions.map(t=>({text:t.text,rect:rect(t)}))}
 }
 if(['rotating-rod','faraday-disk'].includes(s.mode)){
  const ppm=.24*Math.min(v.width,v.height)*v.scale,cx=.45*v.width+v.offsetX,cy=.5*v.height+v.offsetY,r=ppm*s.loopSizeL;
  const arc=paths.flatMap(p=>p.points).find(a=>a.op==='arc'&&Math.abs(a.x-cx)<1.5&&Math.abs(a.y-cy)<1.5&&Math.abs(a.r-r)<1.5);
  assert.ok(arc,'actual rotor contour missing');
  const captions=texts.filter(t=>t.text.startsWith('恒速驱动')||t.text.includes('负载 R='));assert.equal(captions.length,2);
  assert.ok(captions.some(t=>t.text.includes('L=')&&t.text.includes('负载 R=')&&t.text.includes('示意')));
  const boxes=captions.map(rect);for(const b of boxes){assert.ok(b.left>=0&&b.top>=0&&b.right<=v.width&&b.bottom<=v.height,'rotor caption clipped');assert.ok(b.bottom<=arc.y-arc.r-2,'caption intersects actual rotor contour')}
  assert.ok(boxes[0].bottom<=boxes[1].top-2||boxes[1].bottom<=boxes[0].top-2,'header rows overlap');
  return {kind:'rotor-header',arc,captions:captions.map(t=>({text:t.text,rect:rect(t)}))}
 }return {kind:'unchanged-branch'}
}
const errors=[],httpRequests=[],photos={},rows={};
let browser;
try{
  browser=await launchBrowser();
  for(const [model,ids] of Object.entries(assigned)){
    const file=path.resolve(out,model+'.html');
    const meta=manifest.files.find(f=>f.model===model);
    assert.ok(meta,'missing manifest for '+model);
    const bytes=fs.readFileSync(file);
    assert.equal(sha(bytes),meta.sha256,model+' exported HTML hash');
    assert.ok(bytes.length>100_000,model+' export suspiciously small');
    const page=await browser.newPage({viewport:mode==='phone'?{width:390,height:844}:{width:1280,height:720},locale:'zh-CN',offline:true,serviceWorkers:'block'});
    page.on('pageerror',e=>errors.push(model+':'+e.message));
    page.on('request',r=>{if(/^https?:/.test(r.url()))httpRequests.push(r.url());});
    await page.addInitScript(install);
    await page.goto(pathToFileURL(file).href,{waitUntil:'domcontentloaded'});
    assert.equal(await page.evaluate(()=>navigator.onLine),false);
    await page.getByTestId('singlefile-shell').waitFor({state:'visible',timeout:20000});
    const shell=page.getByTestId('singlefile-shell');
    assert.equal(await shell.getAttribute('data-model-id'),model);
    const panelButton=page.getByTestId('sf-toggle-parameters');
    if(await panelButton.getAttribute('aria-expanded')!=='true')await panelButton.click();
    const canvas=page.getByTestId('sf-canvas'),play=page.getByTestId('sf-play-pause');
    const read=()=>canvas.evaluate((c,model)=>JSON.parse(c.dataset[model==='em-eddy-vortex-field'?'eddyRendered':'wireRendered']||'null'),model);
    for(const id of ids){
      if(await panelButton.getAttribute('aria-expanded')!=='true')await panelButton.click();
      const preset=page.locator('[data-testid="sf-preset-list"] [data-preset-id="'+id+'"]');
      await preset.click();
      await page.waitForFunction(id=>{
        const b=document.querySelector('[data-testid="sf-preset-list"] [data-preset-id="'+id+'"]'),
          c=document.querySelector('[data-testid="sf-canvas"]'),
          s=JSON.parse(c?.dataset[document.querySelector('[data-testid="singlefile-shell"]')?.dataset.modelId==='em-eddy-vortex-field'?'eddyRendered':'wireRendered']||'null');
        return b?.getAttribute('aria-pressed')==='true'&&s?.t===0;
      },id,{timeout:8000});
      const initial=await read();
      if(!initial)throw Error('no rendered offline state '+id);
      if(model==='em-eddy-vortex-field'){
        const e=expectedEddy[id];
        assert.equal(initial.mode,e.mode,id+' mode');
        if(e.R!==undefined)assert.equal(initial.cylinderRadiusR,e.R,id+' radius');
        if(e.beta!==undefined)assert.equal(initial.bDotRate,e.beta,id+' dB/dt');
        if(e.q!==undefined)assert.equal(initial.particleChargeRatio,e.q,id+' signed q/m');
        if(e.L!==undefined)assert.equal(initial.pendulumLengthL,e.L,id+' length');
      }else{
        const e=expectedWire[id];
        assert.equal(initial.mode,e.mode,id+' mode');
        if(e.shape)assert.equal(initial.loopShape,e.shape,id+' shape');
        if(e.profile)assert.equal(initial.fieldProfile,e.profile,id+' field');
        if(e.B!==undefined)assert.equal(initial.magneticB,e.B,id+' B');
        if(e.omega!==undefined)assert.equal(initial.omegaRadS,e.omega,id+' omega');
      }
      await panelButton.click();
      await page.getByTestId('sf-parameter-panel').waitFor({state:'hidden'});
      await page.evaluate(async()=>{await document.fonts.ready;for(let i=0;i<4;i++)await new Promise(requestAnimationFrame)});
      assert.equal(await panelButton.getAttribute('aria-expanded'),'false');
      const rect=await canvas.evaluate(c=>{const r=c.getBoundingClientRect();return {left:r.left,top:r.top,right:r.right,bottom:r.bottom,width:r.width,height:r.height,backingWidth:c.width,backingHeight:c.height};});
      assert.ok(rect.width>0&&rect.height>0&&rect.backingWidth>0&&rect.backingHeight>0,id+' offline canvas');
      await play.click();
      await page.waitForFunction(({model,id})=>{
        const c=document.querySelector('[data-testid="sf-canvas"]'),s=JSON.parse(c?.dataset[model==='em-eddy-vortex-field'?'eddyRendered':'wireRendered']||'null');
        return s?.t>(id==='vortex-zero-ramp'?3.25:id==='vortex-neutral-crossing'?9:.12);
      },{model,id},{timeout:45000});
      await play.click();
      await page.waitForFunction(model=>{
        const c=document.querySelector('[data-testid="sf-canvas"]'),key=model==='em-eddy-vortex-field'?'eddyRendered':'wireRendered',
          s=JSON.parse(c?.dataset[key]||'null'),r=Number(document.querySelector('[data-testid="sf-summary-clock"]')?.dataset.sampleTime),
          p=Number(document.querySelector('[data-testid="sf-uplot"]')?.dataset.lastSampleT);
        return s&&Number.isFinite(r)&&Number.isFinite(p)&&Math.abs(s.t-r)<1e-9&&Math.abs(s.t-p)<1e-9;
      },model,{timeout:6000});
      await page.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame)});
      const cover=await canvas.evaluate(c=>{const b=c.getBoundingClientRect(),hits=[];for(const x of [.1,.5,.9])for(const y of [.1,.5,.9]){const el=document.elementFromPoint(b.left+b.width*x,b.top+b.height*y);hits.push({x,y,testid:el?.getAttribute('data-testid'),onCanvas:el===c});}return hits});
      assert.ok(cover.every(h=>h.onCanvas),'actual canvas is covered: '+JSON.stringify(cover));
      const state=await read(),visual=inspect(await page.evaluate(()=>window.__sfPaint()),id),image=await page.screenshot({path:out+'/'+model+'--'+id+'--offline.png',fullPage:true});
      assert.ok(image.length>5000,id+' offline screenshot');
      const key=model+'--'+id,expected=await preset.getAttribute('aria-pressed');
      assert.equal(expected,'true');
      photos[key]={sha256:sha(image),bytes:image.length};
      await page.getByRole('button',{name:'复位',exact:true}).click();
      await page.waitForFunction(model=>JSON.parse(document.querySelector('[data-testid="sf-canvas"]').dataset[model==='em-eddy-vortex-field'?'eddyRendered':'wireRendered']).t===0,model);
      assert.deepEqual(await read(),initial,id+' offline reset changed initial state');
      rows[key]={resetExactly:true,offlineContext:true,file:path.basename(file),fileSha256:meta.sha256,selectedPresetId:id,initial,advancedT:state.t,visual,canvas:rect,cover,parameterPanelClosed:true,offlineFileProtocol:page.url().startsWith('file://'),noHttpRequests:true};
    }
    await page.close();
  }
  assert.deepEqual(errors,[]);assert.deepEqual(httpRequests,[]);
  assert.equal(Object.keys(rows).length,1);
  fs.writeFileSync(out+'/offline-report.json',JSON.stringify({source:manifest.source,auditSource:process.env.GITHUB_SHA,files:manifest.files,rows,photos,errors,httpRequests},null,2)+'\n');
}finally{await browser?.close();}
