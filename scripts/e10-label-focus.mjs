import assert from 'node:assert/strict';
import fs from 'node:fs';
import {execFileSync} from 'node:child_process';
import {pathToFileURL} from 'node:url';
import {createHash} from 'node:crypto';
import {chromium} from 'playwright';

function checkE10(raw){
  const s=raw.position?raw:{...raw,position:{x:raw.x,y:raw.y,z:raw.z},velocity:{x:raw.vx,y:raw.vy,z:raw.vz},B:{x:raw.bxT,y:raw.byT,z:raw.bzT},a:{x:raw.ax,y:raw.ay,z:raw.az}};
  const t=s.t,p=s.position,v=s.velocity,B=s.B,a=s.a,qm=s.qOverM*(s.geometryType==='uniform-helix'?1:1e6);
  const check=(label,got,want,tol=3e-5)=>{if(!Number.isFinite(got)||Math.abs(got-want)>tol*Math.max(1,Math.abs(want)))throw Error('E10 '+label+' '+JSON.stringify({got,want,s}));};
  if(!B||!a)throw Error('E10 unexpected undefined field');
  const speed=Math.hypot(v.x,v.y,v.z);
  check('speed',speed,Math.hypot(s.vPerp,s.vParallel),1e-8);
  check('ax',a.x,qm*(v.y*B.z-v.z*B.y),1e-9);
  check('ay',a.y,qm*(v.z*B.x-v.x*B.z),1e-9);
  check('az',a.z,qm*(v.x*B.y-v.y*B.x),1e-9);
  check('specific work',v.x*a.x+v.y*a.y+v.z*a.z,0,1e-8);
  if(s.geometryType==='uniform-helix'){
    const w=qm*s.uniformBz,c=Math.cos(w*t),sn=Math.sin(w*t);
    check('Bx',B.x,0);check('By',B.y,0);check('Bz',B.z,s.uniformBz);
    check('vx',v.x,s.vPerp*c);check('vy',v.y,-s.vPerp*sn);check('vz',v.z,s.vParallel,1e-9);
    check('x',p.x,.4+(w===0?s.vPerp*t:s.vPerp/w*sn));
    check('y',p.y,w===0?0:s.vPerp/w*(c-1));
    check('z',p.z,-1.2+s.vParallel*t,1e-9);
  }else if(s.geometryType==='straight-wire'){
    const rho=Math.hypot(p.x,p.y),M=1e-7*s.currentI/rho*((4-p.z)/Math.hypot(rho,4-p.z)+(4+p.z)/Math.hypot(rho,4+p.z));
    check('finite-wire Bx',B.x,-M*p.y/rho,1e-12);check('finite-wire By',B.y,M*p.x/rho,1e-12);check('finite-wire Bz',B.z,0,1e-12);
  }
  return s;
}
const origin=process.env.AUDIT_ORIGIN;
if(!origin)throw Error('AUDIT_ORIGIN required');
const dir='artifacts/e10-label-focus';fs.mkdirSync(dir,{recursive:true});
const results=[],errors=[];
const browser=await chromium.launch({headless:true});
try{
  for(const test of [{name:'desktop',width:1440,height:900},{name:'compact',width:1024,height:768},{name:'projector',width:1440,height:900}]){
    const context=await browser.newContext({viewport:{width:test.width,height:test.height},deviceScaleFactor:1,serviceWorkers:'block'});
    try{
      const page=await context.newPage();
      page.on('pageerror',e=>errors.push(String(e)));
      page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
      page.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+r.url());});
      page.on('request',r=>{if(/^https?:/.test(r.url())&&!r.url().startsWith(origin+'/'))errors.push('external '+r.url());});
      await page.addInitScript(()=>{
        const proto=CanvasRenderingContext2D.prototype,records=new WeakMap();
        const target=c=>c.canvas.dataset.testid==='simulation-canvas';
        const state=c=>{if(!records.has(c))records.set(c,{segments:[],forceSegments:[],path:[],lastArc:null,labels:[]});return records.get(c);};
        const wrap=(name,observe)=>{const original=proto[name];proto[name]=function(...args){if(target(this))observe(this,args);return Reflect.apply(original,this,args);};};
        wrap('fillRect',(c,[x,y,w,h])=>{if(x===0&&y===0&&w>=c.canvas.width-1&&h>=c.canvas.height-1)records.set(c,{segments:[],forceSegments:[],path:[],lastArc:null,labels:[]});});
        wrap('beginPath',c=>{state(c).path=[];});
        wrap('moveTo',(c,[x,y])=>state(c).path.push({x,y,move:true}));
        wrap('lineTo',(c,[x,y])=>state(c).path.push({x,y}));
        wrap('arc',(c,[x,y,r])=>{state(c).lastArc={x,y,r};});
        wrap('stroke',c=>{const s=state(c),dest=['#67e8f9','#0369a1'].includes(c.strokeStyle)?s.segments:['#fb7185','#be123c'].includes(c.strokeStyle)?s.forceSegments:null;if(dest){for(let i=1;i<s.path.length;i++){if(!s.path[i].move)dest.push([s.path[i-1].x,s.path[i-1].y,s.path[i].x,s.path[i].y]);}}});
        wrap('fillText',(c,[text,x,y])=>{
          const s=state(c),m=c.measureText(text);
          const box={left:x-m.actualBoundingBoxLeft,right:x+m.actualBoundingBoxRight,top:y-m.actualBoundingBoxAscent,bottom:y+m.actualBoundingBoxDescent};
          if(text==='B'||text==='v'||text==='a洛')s.labels.push({text,...box});
          if(/^v⊥=/.test(text)){window.__e10LabelFrame={text,x,y,box,anchor:s.lastArc,segments:s.segments.slice(),forceSegments:s.forceSegments.slice(),labels:s.labels.slice(),font:c.font,color:c.fillStyle,width:c.canvas.width,height:c.canvas.height};}
        });
      });
      const url=new URL(origin+'/PhysForge/');url.searchParams.set('model','em-3d-magnetic-fields');
      await page.goto(url.href,{waitUntil:'networkidle'});
      await page.waitForFunction(()=>document.querySelector('[data-testid="app-shell"]')?.dataset.modelId==='em-3d-magnetic-fields');
      if(test.name==='projector'&&await page.evaluate(()=>document.documentElement.dataset.theme)!=='projector'){
        const menu=page.getByTestId('tools-menu'),tools=page.getByTestId('btn-tools-menu');
        if(!await menu.isVisible())await tools.click();await page.getByTestId('btn-theme').click();
        await page.waitForFunction(()=>document.documentElement.dataset.theme==='projector');if(await menu.isVisible())await tools.click();
      }
      await page.getByTestId('btn-fullscreen-speech').click();
      const toggle=page.getByTestId('btn-view-3d-fullscreen');
      await toggle.waitFor({state:'visible'});
      if((await toggle.textContent())?.includes('3D 空间'))await toggle.click();
      const stage=page.getByTestId('three-stage-container');await stage.waitFor({state:'visible',timeout:20000});
      await page.waitForFunction(()=>Number(document.querySelector('[data-testid="three-stage-container"]')?.dataset.morphT)===0,null,{timeout:15000});
      const t=await page.getByTestId('topbar').textContent();
      await toggle.click();await stage.waitFor({state:'detached',timeout:20000});
      const canvas=page.getByTestId('simulation-canvas');await canvas.waitFor({state:'visible'});
      await page.mouse.move(3,3);
      await page.waitForFunction(()=>window.__e10LabelFrame?.anchor&&window.__e10LabelFrame?.segments.length>0);
      const result=await page.evaluate(()=>window.__e10LabelFrame);
      await page.screenshot({path:dir+'/'+test.name+'.png'});
      const {box,anchor,segments,forceSegments,labels}=result;
      assert.equal(anchor.r,7,'idle handle should remain visible');
      assert(result.y-anchor.y>=18,'label baseline must clear axial line');
      assert(box.top-anchor.y>=6,'actual text ink must clear drag anchor axis');
      assert(box.left>=0&&box.right<=result.width&&box.top>=0&&box.bottom<=result.height,'label clipped');
      const overlap=(a,b)=>a.left<b.right&&a.right>b.left&&a.top<b.bottom&&a.bottom>b.top;
      assert(!labels.some(l=>overlap(box,l)),'vector label overlap');
      // Clip each actual painted magnetic-field segment against the label's ink rectangle.
      const intersects=(box)=>([x,y,X,Y])=>{
        const dx=X-x,dy=Y-y;let lo=0,hi=1;
        for(const [p,q] of [[-dx,x-box.left],[dx,box.right-x],[-dy,y-box.top],[dy,box.bottom-y]]){
          if(Math.abs(p)<1e-12){if(q<0)return false;continue;}
          const a=q/p;if(p<0)lo=Math.max(lo,a);else hi=Math.min(hi,a);if(lo>hi)return false;
        }return true;
      };
      const intersections=segments.filter(intersects(box));
      const forceLabel=labels.find(l=>l.text==='a洛');assert(forceLabel&&forceSegments.length,'missing rendered force label or vector');
      const forceIntersections=[...segments,...forceSegments].filter(intersects(forceLabel));
      if(test.name==='projector')assert.equal(result.color,'#075985','projector contrast');
      results.push({name:test.name,text:result.text,color:result.color,anchor,box,labels,segments:segments.length,forceSegments:forceSegments.length,intersections,forceIntersections,viewport:[result.width,result.height]});
      console.log('E10_LABEL',JSON.stringify(results.at(-1)));
      assert.equal(intersections.length,0,'field line crosses actual label ink');
      assert.equal(forceIntersections.length,0,'field or force vector crosses acceleration label ink');
      const timeOf=s=>s?.match(/t\s*=\s*([0-9.]+)\s*s/)?.[1];
      assert(timeOf(t)!==undefined&&timeOf(await page.getByTestId('topbar').textContent())===timeOf(t),'paused time changed');
      await toggle.click();await stage.waitFor({state:'visible',timeout:20000});
      await page.waitForFunction(()=>Number(document.querySelector('[data-testid="three-stage-container"]')?.dataset.morphT)===0,null,{timeout:15000});
    }finally{await context.close();}
  }
  const file=dir+'/e10-offline.html';
  execFileSync(process.execPath,['apps/singlefile-exporter/export.mjs','--model','em-3d-magnetic-fields','--preset','uniform-negative-charge','--out',file],{stdio:'inherit',timeout:90000});
  const bytes=fs.readFileSync(file);assert(bytes.length<2500000,'offline budget');
  const offline=await browser.newContext({viewport:{width:1440,height:900},offline:true});
  try{
    const page=await offline.newPage();
    page.on('pageerror',e=>errors.push(String(e)));
    page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
    page.on('request',r=>{if(/^https?:/.test(r.url()))errors.push('offline external '+r.url());});
    await page.addInitScript(()=>{
      const p=CanvasRenderingContext2D.prototype,frames=new WeakMap(),target=c=>c.canvas.dataset.testid==='sf-canvas';
      const fresh=()=>({path:[],segments:[]});
      const frame=c=>{if(!frames.has(c))frames.set(c,fresh());return frames.get(c);};
      const wrap=(name,fn)=>{const original=p[name];p[name]=function(...args){if(target(this))fn(this,args);return Reflect.apply(original,this,args);};};
      const reset=(c,[x,y,w,h])=>{if(x===0&&y===0&&w>=c.canvas.width-1&&h>=c.canvas.height-1){frames.set(c,fresh());window.__e10OfflineForce=null;}};
      wrap('fillRect',reset);wrap('clearRect',reset);
      wrap('beginPath',c=>frame(c).path=[]);
      wrap('moveTo',(c,[x,y])=>frame(c).path.push({x,y,move:true}));
      wrap('lineTo',(c,[x,y])=>frame(c).path.push({x,y}));
      wrap('stroke',c=>{if(['#67e8f9','#0369a1','#fb7185','#be123c','#fbbf24','#92400e','#b45309'].includes(c.strokeStyle)){const f=frame(c);for(let i=1;i<f.path.length;i++){if(!f.path[i].move)f.segments.push([f.path[i-1].x,f.path[i-1].y,f.path[i].x,f.path[i].y,c.strokeStyle]);}}});
      wrap('fillText',(c,[text,x,y])=>{
        if(text!=='a洛')return;
        const m=c.measureText(text),box={left:x-m.actualBoundingBoxLeft,right:x+m.actualBoundingBoxRight,top:y-m.actualBoundingBoxAscent,bottom:y+m.actualBoundingBoxDescent};
        const segments=frame(c).segments;
        const cross=([x,y,X,Y])=>{const dx=X-x,dy=Y-y;let lo=0,hi=1;for(const [p,q] of [[-dx,x-box.left],[dx,box.right-x],[-dy,y-box.top],[dy,box.bottom-y]]){if(Math.abs(p)<1e-12){if(q<0)return false;continue;}const a=q/p;if(p<0)lo=Math.max(lo,a);else hi=Math.min(hi,a);if(lo>hi)return false;}return true;};
        window.__e10OfflineForce={box,segments:segments.length,intersections:segments.filter(cross)};
      });
    });
    await page.goto(pathToFileURL(process.cwd()+'/'+file).href);
    const states={};
    for(const [id,geometry,qm] of [['uniform-negative-charge','uniform-helix',-4],['uniform-zero-field','uniform-helix',1],['finite-wire-reverse','straight-wire',1.2]]){
      if(id!=='uniform-negative-charge')await page.locator('[data-preset-id="'+id+'"]').click();
      await page.waitForFunction(({geometry,qm})=>{const s=JSON.parse(document.querySelector('[data-testid="sf-canvas"]')?.dataset.magneticRendered||'null');return s?.geometryType===geometry&&s.qOverM===qm&&s.t===0;},{geometry,qm});
      checkE10(JSON.parse(await page.getByTestId('sf-canvas').getAttribute('data-magnetic-rendered')));
      await page.getByTestId('sf-play-pause').click();
      await page.waitForFunction(()=>JSON.parse(document.querySelector('[data-testid="sf-canvas"]')?.dataset.magneticRendered||'null')?.t>.4);
      await page.getByTestId('sf-play-pause').click();
      await page.waitForFunction(()=>{const s=JSON.parse(document.querySelector('[data-testid="sf-canvas"]')?.dataset.magneticRendered||'null'),p=Number(document.querySelector('[data-testid="sf-uplot"]')?.dataset.lastSampleT),t=Number(document.querySelector('[data-testid="sf-magnetic-readouts"]')?.dataset.sampleTime);return s&&Math.abs(s.t-t)<1e-9&&Math.abs(s.t-p)<1e-9;});
      states[id]=checkE10(JSON.parse(await page.getByTestId('sf-canvas').getAttribute('data-magnetic-rendered')));
      await page.screenshot({path:dir+'/offline-'+id+'.png'});
      if(id!=='uniform-zero-field'){
        const f=await page.evaluate(()=>window.__e10OfflineForce);
        assert(f&&f.segments>0,'missing actual offline acceleration label or strokes');
        console.log('E10_OFFLINE_FORCE',JSON.stringify({id,...f}));
        assert.equal(f.intersections.length,0,'offline acceleration label crosses physical vector or field line');
      }
    }
    results.push({name:'offline',bytes:bytes.length,sha256:createHash('sha256').update(bytes).digest('hex'),states});
    console.log('E10_OFFLINE',JSON.stringify(results.at(-1)));
  }finally{await offline.close();}
  assert.deepEqual(errors,[]);
}finally{
  fs.writeFileSync(dir+'/report.json',JSON.stringify({results,errors},null,2));
  await browser.close();
}
