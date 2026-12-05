import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {launchBrowser,startDistServer} from './visual-audit.mjs';

const baseline='453365a4279b215a0aac2802737f8b9ba1d49522',model='comp-chaos-normal-coriolis',
  preset='coriolis-rotating-disk',dist='apps/web/dist',out='artifacts/v4-night-cl6-c02-legend',beforeDir='artifacts/cl6-c02-before';
const git=(...a)=>execFileSync('git',a,{encoding:'utf8'}).trim();
const sha=x=>createHash('sha256').update(x).digest('hex');
const source=git('rev-parse','HEAD');
const originals=[],captures=[],findings=[];
fs.mkdirSync(out,{recursive:true});
assert.equal(git('merge-base',baseline,source),baseline);
const allowed=git('diff','--name-only',baseline,source).split('\n').filter(Boolean).filter(f=>
  f!=='LUNA_CL6_RUN_STATE.json'&&!/^(scripts\/|docs\/|\.github\/workflows\/)v4-night-cl6-/.test(f));
assert.deepEqual(allowed,['simulations/comp-chaos-normal-coriolis/plugin.ts'],'product changes must be solely the approved C02 model-owned path');
const manifest=p=>fs.readdirSync(p,{withFileTypes:true}).sort((a,b)=>a.name<b.name?-1:a.name>b.name?1:0).flatMap(e=>{
  const f=path.join(p,e.name);return e.isDirectory()?manifest(f):e.name==='t02-build-provenance.json'?[]:[[path.relative(dist,f),sha(fs.readFileSync(f))]];
});
const memberHashes=manifest(dist),prov={source,tree:git('rev-parse','HEAD^{tree}'),siteBase:'/PhysForge/',
  distFiles:memberHashes.length,distSha256:sha(JSON.stringify(memberHashes)),indexSha256:sha(fs.readFileSync(dist+'/index.html')),
  node:process.version,lockfileSha256:sha(fs.readFileSync('pnpm-lock.yaml'))};
fs.writeFileSync(dist+'/t02-build-provenance.json',JSON.stringify(prov,null,2)+'\n');
fs.writeFileSync(out+'/dist-manifest.json',JSON.stringify(memberHashes,null,2)+'\n');
const oldBytes=fs.readFileSync(beforeDir+'/report.json');
assert.equal(sha(oldBytes),'e4520aa02850d8a1a337225d83cdfb48f4ce2dd5fd483d0df67007d0191b5940');
const old=JSON.parse(oldBytes);
assert.equal(old.product,baseline);assert.equal(old.harnessSource,'17b05f2b1cf41b0e8c2095211c0cddf67943402b');
const oldPaint=v=>old.rows.find(r=>r.preset===preset&&r.viewport===v)?.stage;
for(const v of ['390x844','1920x1080','3840x2160']){
  const s=oldPaint(v);assert.ok(s&&s.capture.labels.length>0);
  const file=s.photo;assert.equal(file,path.basename(file));
  const bytes=fs.readFileSync(beforeDir+'/'+file);assert.equal(sha(bytes),old.shots[file].sha256);
  originals.push({viewport:v,file,sha256:sha(bytes)});
}
const isLegend=x=>x.text.startsWith('同一长度比例')||x.text.startsWith('双系位置偏差 ');
const originalLegend=oldPaint('390x844').capture.labels.find(isLegend);
assert.ok(originalLegend.left<0||originalLegend.right>oldPaint('390x844').canvas.width,'missing exact negative control for the old portrait crop');

function installPaintProbe(){
  const list=new WeakMap(),proto=CanvasRenderingContext2D.prototype;
  window.__nightCL6Paint=list;
  const frame=ctx=>{
    const cv=ctx.canvas,tid=cv.getAttribute?.('data-testid');
    if(tid!=='simulation-canvas'&&tid!=='sf-canvas')return null;
    if(!list.has(cv))list.set(cv,{labels:[],marks:[],traces:[],path:null,cycle:0});
    return list.get(cv);
  };
  const map=(ctx,x,y)=>{
    const m=ctx.getTransform(),c=ctx.canvas;
    // Map backing-buffer device pixels to the wrapper's current CSS space.
    const w=c.clientWidth/c.width,h=c.clientHeight/c.height;
    return {x:(m.a*x+m.c*y+m.e)*w,y:(m.b*x+m.d*y+m.f)*h};
  };
  const wrap=(name,inspect)=>{
    const f=proto[name];
    proto[name]=function(...args){const r=frame(this);if(r)inspect(r,this,args);return f.apply(this,args);};
  };
  const beginFrame=(r,c,[x,y,w,h])=>{
    if(x===0&&y===0&&Math.abs(w-c.canvas.clientWidth)<=2&&Math.abs(h-c.canvas.clientHeight)<=2){
      r.labels=[];r.marks=[];r.traces=[];r.path=null;r.cycle++;
    }
  };
  // This product paints its full-surface background with fillRect, not
  // clearRect. The two dark background passes precede all model paint.
  wrap('fillRect',beginFrame);wrap('clearRect',beginFrame);
  wrap('beginPath',r=>{r.path=null;});
  const point=(r,c,[x,y])=>{
    if(!r.path)r.path={n:0,head:null,tail:null,left:Infinity,right:-Infinity,top:Infinity,bottom:-Infinity};
    const p=map(c,x,y),o=r.path;o.n++;o.head??=p;o.tail=p;
    o.left=Math.min(o.left,p.x);o.right=Math.max(o.right,p.x);o.top=Math.min(o.top,p.y);o.bottom=Math.max(o.bottom,p.y);
  };
  wrap('moveTo',point);wrap('lineTo',point);
  wrap('stroke',(r,c)=>{if(r.path?.n>=2&&r.traces.length<220)r.traces.push({...r.path,color:String(c.strokeStyle),width:c.lineWidth});});
  wrap('arc',(r,c,[x,y,radius])=>{if(r.marks.length<160)r.marks.push({kind:'arc',...map(c,x,y),radius});});
  wrap('strokeRect',(r,c,[x,y,w,h])=>{if(r.marks.length<160)r.marks.push({kind:'rect',...map(c,x+w/2,y+h/2),width:w,height:h});});
  wrap('fillText',(r,c,[str,x,y])=>{
    if(r.labels.length>=220)return;
    const met=c.measureText(String(str)),a=map(c,x-met.actualBoundingBoxLeft,y-met.actualBoundingBoxAscent),
      b=map(c,x+met.actualBoundingBoxRight,y+met.actualBoundingBoxDescent);
    r.labels.push({text:String(str),font:c.font,color:String(c.fillStyle),at:map(c,x,y),
      left:a.x,right:b.x,top:a.y,bottom:b.y});
  });
}


const views=[['390x844',390,844,2],['1920x1080',1920,1080,1],['3840x2160',3840,2160,1]];
const settle=p=>p.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);});
const box=(l,r)=>l.left<r.right-1&&l.right>r.left+1&&l.top<r.bottom-1&&l.bottom>r.top+1;
const waitCanvas=p=>p.waitForFunction(()=>{
  const c=document.querySelector('[data-testid=simulation-canvas]'),a=JSON.parse(c?.dataset.advancedMechanicsRendered??'null');
  return a?.mode==='coriolis-disk'&&JSON.parse(c.dataset.referenceLane??'null')?.automatic===true;
});
async function raw(p,label){
  await settle(p);
  const data=await p.evaluate(()=>{
    const canvas=document.querySelector('[data-testid=simulation-canvas]'),r=canvas.getBoundingClientRect(),
      trace=window.__nightCL6Paint.get(canvas),
      mask=id=>{const e=document.querySelector('[data-testid="'+id+'"]');return e?e.getBoundingClientRect().toJSON():null;};
    return {canvas:r.toJSON(),dpr:devicePixelRatio,lane:JSON.parse(canvas.dataset.referenceLane),
      render:JSON.parse(canvas.dataset.advancedMechanicsRendered),capture:trace,
      surfaces:{formula:mask('fullscreen-formula'),controls:mask('fullscreen-controls'),title:mask('fullscreen-title')}};
  });
  assert.ok(data.capture?.cycle>0&&data.capture.labels.length>3);
  const file=label+'.png',bytes=await p.screenshot({path:out+'/'+file});
  data.original={file,sha256:sha(bytes)};
  return data;
}
function wraps(s,caption){
  const legends=s.capture.labels.filter(isLegend);
  assert.equal(legends.length,2,'exact legend must become two painted lines, no deleted units');
  const body=legends.map(x=>x.text).join(' · ');
  if(caption)assert.equal(body,caption,'preserve every character in original quantitative context');
  assert.match(body,/同一长度比例 · 参考圆半径 [\d.]+ m · 双系位置偏差 [\d.e+-]+ m/);
  for(const l of legends){
    assert.ok(l.left>=3.9&&l.right<=s.canvas.width-3.9&&l.top>=0&&l.bottom<=s.canvas.height,'still cropped: '+JSON.stringify(l));
    for(const n of s.capture.labels.filter(x=>!isLegend(x)))assert.ok(!box(l,n),'legend touches other real painted text '+n.text);
    const absolute={left:s.canvas.x+l.left,right:s.canvas.x+l.right,top:s.canvas.y+l.top,bottom:s.canvas.y+l.bottom};
    for(const [event,a] of Object.entries(s.surfaces)){
      if(a)assert.ok(!box(absolute,a),'legend collides with '+event);
    }
  }
  const radii=s.capture.labels.filter(l=>/^r=/.test(l.text));
  assert.equal(radii.length,2,'missing one of the independently painted radius labels');
  const clearance=Math.min(...legends.map(l=>l.top))-Math.max(...radii.map(l=>l.bottom));
  assert.ok(clearance>=3.5,'less than 3.5 CSS px actual ink clearance below the radius labels '+clearance);
  assert.ok(legends[1].top-legends[0].bottom>=1,'wrapped lines overlap');
  return legends;
}
function frameFence(a,b){
  assert.deepEqual(a.render,b.render,'letter layout must not alter rendered physical state/bounds');
  assert.deepEqual(a.lane,b.lane,'letter layout must not alter fit and camera');
  // Underlying circles, track strokes and all the non-legend glyphs must stay
  // identical. The old and new audits use the same real paint hook.
  assert.deepEqual(a.capture.marks,b.capture.marks,'diagram marks changed');
  assert.deepEqual(a.capture.traces,b.capture.traces,'paths or transforms changed');
  assert.deepEqual(a.capture.labels.filter(x=>!isLegend(x)),b.capture.labels.filter(x=>!isLegend(x)),'unrelated captions changed');
}
async function crop(browser,v,origin,rawDir,original,label){
  const b=fs.readFileSync(path.join(rawDir,original)),p=await browser.newPage();
  try{
    const labels=v.capture.labels.filter(isLegend),r=v.canvas,scale=v.dpr,
      left=Math.max(0,Math.floor(scale*(r.x+Math.min(...labels.map(l=>l.left))-10))),
      top=Math.max(0,Math.floor(scale*(r.y+Math.min(...labels.map(l=>l.top))-14))),
      right=Math.min(Math.round(scale*windowWidth(v)),Math.ceil(scale*(r.x+Math.max(...labels.map(l=>l.right))+10))),
      bottom=Math.ceil(scale*(r.y+Math.max(...labels.map(l=>l.bottom))+16));
    const bytes=Buffer.from(await p.evaluate(async({raw,left,top,right,bottom})=>{
      const im=await createImageBitmap(new Blob([Uint8Array.from(atob(raw),c=>c.charCodeAt(0))],{type:'image/png'}));
      const c=document.createElement('canvas'),h=Math.min(im.height,bottom)-top;
      c.width=Math.min(im.width,right)-left;c.height=h;
      c.getContext('2d').drawImage(im,left,top,c.width,c.height,0,0,c.width,c.height);
      im.close();return c.toDataURL('image/png').split(',')[1];
    },{raw:b.toString('base64'),left,top,right,bottom}),'base64');
    const f=label+'-native-crop.png';fs.writeFileSync(out+'/'+f,bytes);
    const data=bytes.toString('base64');
    for(let i=0;i<data.length;i+=6000)console.log('CL6_C02_CROP '+label+' '+i/6000+' '+data.slice(i,i+6000));
    return {file:f,sha256:sha(bytes),sourcePNG:original,sourceSha256:sha(b),origin,devicePixelCrop:{left,top,right,bottom}};
  }finally{await p.close()}
}
const windowWidth=v=>v.dpr===2?390:Math.ceil(v.canvas.right);
let browser,server;
try{
  browser=await launchBrowser();server=await startDistServer();
  for(const [label,width,height,deviceScaleFactor] of views){
    const context=await browser.newContext({viewport:{width,height},deviceScaleFactor,locale:'zh-CN',serviceWorkers:'block'});
    try{
      const p=await context.newPage(),errors=[],external=[];
      await p.addInitScript(installPaintProbe);
      p.on('pageerror',e=>errors.push(e.message));
      await p.route('**/*',r=>{const u=new URL(r.request().url());if(/^https?:$/.test(u.protocol)&&u.origin!==server.origin){external.push(u.origin);return r.abort()}return r.continue()});
      const url=new URL('/PhysForge/',server.origin);url.searchParams.set('model',model);url.searchParams.set('preset',preset);
      await p.goto(url.href);
      await p.waitForFunction(model=>document.querySelector('[data-testid=app-shell]')?.dataset.modelId===model,model);
      const sel=p.getByTestId('preset-select');
      if(!await sel.isVisible()){
        await p.getByTestId('btn-tools-menu').click();await p.getByTestId('btn-tools-parameter-panel').click();
      }
      assert.equal(await sel.inputValue(),preset);
      if(width===390)await p.getByTestId('btn-close-parameter-panel').click();
      await p.getByTestId('btn-fullscreen-speech').click();await waitCanvas(p);
      const a=oldPaint(label),b=await raw(p,label+'-after');
      const caseResult={viewport:label,before:a,after:b,errors,external};
      captures.push(caseResult);
      frameFence(a,b);
      if(width===390){
        caseResult.nativeCrops=[await crop(browser,a,baseline,beforeDir,a.photo,'portrait-before'),
          await crop(browser,b,source,out,b.original.file,'portrait-after')];
        caseResult.legend=wraps(b,originalLegend.text);
        caseResult.radiusLabels=b.capture.labels.filter(l=>/^r=/.test(l.text));
        const run=p.getByTestId('fullscreen-controls').getByTestId('btn-play-pause');
        await run.click();await p.waitForFunction(()=>{
          const c=document.querySelector('[data-testid=simulation-canvas]'),a=JSON.parse(c?.dataset.advancedMechanicsRendered??'null');
          return a?.t>=5.28;
        },null,{timeout:22000});
        await run.click();const end=await raw(p,label+'-after-one-turn');
        caseResult.afterTurn=end;
        caseResult.lateLegend=wraps(end);
        caseResult.nativeCrops.push(await crop(browser,end,source,out,end.original.file,'portrait-late'));
      }else{
        assert.deepEqual(b.capture.labels,a.capture.labels,'wide text must stay byte-for-byte in the measured draw record');
      }
      assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
      console.log('CL6_C02_CHECK '+JSON.stringify({label,image:b.original,legend:caseResult.legend??b.capture.labels.filter(isLegend),
        radiusLabels:caseResult.radiusLabels??null,
        late:caseResult.afterTurn?{time:caseResult.afterTurn.render.t,labels:caseResult.lateLegend,
          radiusLabels:caseResult.afterTurn.capture.labels.filter(l=>/^r=/.test(l.text)),image:caseResult.afterTurn.original}:null}));
    }catch(e){findings.push({viewport:label,error:String(e.stack??e)});}
    finally{await context.close();}
  }
}catch(e){findings.push({error:String(e.stack??e)});}
finally{
 const j=JSON.stringify({source,baseline,prov,originalLegend,originals,captures,findings},null,2)+'\n';
 fs.writeFileSync(out+'/report.json',j);
 console.log('CL6_C02_REPORT '+JSON.stringify({source,baseline,prov,checks:captures.length,findings:findings.map(f=>({viewport:f.viewport,error:f.error.split('\n').slice(0,5)})),reportSha256:sha(j)}));
 try{await browser?.close();}finally{if(server)await new Promise(resolve=>server.server.close(resolve));}
 assert.equal(captures.length,3);assert.deepEqual(findings,[],'CL6 C02 label repair still has an open verification issue');
}
