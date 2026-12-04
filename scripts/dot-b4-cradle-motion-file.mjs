import fs from 'node:fs';
import assert from 'node:assert/strict';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {launchBrowser,startDistServer} from './visual-audit.mjs';
const out='artifacts/b4-cradle-motion-file',model='builder-mechanics-lab',preset='newtons-cradle-chain';
fs.mkdirSync(out,{recursive:true});const r={source:execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),status:'HOLD',errors:[],requests:[]};
function installObserver(){
  const proto=CanvasRenderingContext2D.prototype, paints=new WeakMap();
  const colors=new Map([['#38bdf8','blue'],['#f472b6','pink'],['#fbbf24','amber'],['#4ade80','green']]);
  const fresh=()=>({discs:[],rail:[],labels:[],pathDisc:null});
  const get=id=>document.querySelector('[data-testid="'+id+'"]');
  const canvas=()=>get('simulation-canvas');
  let hookError=null, sweep=null;
  const box=el=>{
    const r=el.getBoundingClientRect();
    return {left:r.left,right:r.right,top:r.top,bottom:r.bottom,width:r.width,height:r.height};
  };
  for(const method of ['beginPath','arc','fill','fillRect','fillText']){
    const original=proto[method];
    proto[method]=function(...args){
      try{
        const c=this.canvas;
        if(c?.dataset?.testid==='simulation-canvas'){
          const [x,y,w,h]=args, m=this.getTransform();
          const pt=(a,b)=>[m.a*a+m.c*b+m.e,m.b*a+m.d*b+m.f];
          if(method==='fillRect'&&x===0&&y===0&&Math.abs(w*m.a-c.width)<2&&Math.abs(h*m.d-c.height)<2){
            paints.set(c,fresh());
          }else{
            if(!paints.has(c))paints.set(c,fresh());
            const p=paints.get(c), ink=String(this.fillStyle).toLowerCase(), color=colors.get(ink);
            if(method==='beginPath')p.pathDisc=null;
            if(method==='arc'&&x===0&&y===0&&h===0&&Math.abs(args[4]-2*Math.PI)<1e-8){
              p.pathDisc={center:pt(x,y),rx:w*Math.hypot(m.a,m.c),ry:w*Math.hypot(m.b,m.d)};
            }
            if(method==='fill'&&p.pathDisc&&color)p.discs.push({color,...p.pathDisc});
            if(method==='fillRect'&&ink==='#475569'&&w>20*h&&h>0){
              p.rail.push({corners:[pt(x,y),pt(x+w,y),pt(x+w,y+h),pt(x,y+h)]});
            }
            if(method==='fillText'&&/^球[1-4]\s+vₓ=/.test(String(x)))p.labels.push({text:x,anchor:pt(y,w),font:this.font});
          }
        }
      }catch(e){hookError=String(e);}
      return original.apply(this,args);
    };
  }
  function peek(){
    if(hookError)throw Error('B4 original-paint hook: '+hookError);
    const c=canvas(), p=c&&paints.get(c);
    if(!c?.dataset.b4Rendered||!c.dataset.b4Viewport||!p)return null;
    return {
      state:JSON.parse(c.dataset.b4Rendered),view:JSON.parse(c.dataset.b4Viewport),
      autoFit:c.dataset.b4AutoFit==='true',
      canvas:box(c),backing:[c.width,c.height],viewport:[innerWidth,innerHeight],
      dpr:devicePixelRatio,theme:document.documentElement.dataset.theme,
      fullscreen:!!get('btn-exit-fullscreen-speech'),discs:p.discs,rail:p.rail,labels:p.labels,
      overlays:['fullscreen-title','fullscreen-formula','fullscreen-controls']
        .map(id=>[id,get(id)]).filter(([,el])=>el?.getClientRects().length).map(([id,el])=>({id,...box(el)}))
    };
  }
  function arm(config){
    if(sweep)throw Error('sweep already armed');
    const c=canvas(), p=peek();
    if(!p||p.state.t!==0||!p.fullscreen||p.state.scenario!==config.scenario)
      throw Error('arm only at the selected fullscreen zero-time pose');
    sweep={trace:[],captures:new Map(),level:null,descent:null,clear:null,error:null,done:false};
    const capture=(phase,frame,definition)=>{
      const bmp=sweep.captures.get(phase)?.bmp||document.createElement('canvas');
      if(bmp.width!==c.width||bmp.height!==c.height){bmp.width=c.width;bmp.height=c.height;}
      bmp.getContext('2d').drawImage(c,0,0);
      sweep.captures.set(phase,{bmp,frame,definition});
    };
    const observe=()=>{
      try{
        if(sweep.done||sweep.error)return;
        const f=peek(), s=f?.state;
        if(!s||s.scenario!==config.scenario||!f.fullscreen||f.dpr!==1||f.theme!=='chalkboard'||
          f.viewport.join('x')!==config.size.join('x')||f.backing.join('x')!==p.backing.join('x'))
          throw Error('preset/route/viewport drift during rail-exit capture');
        if(s.engineUnavailable)throw Error('Rapier engine unavailable');
        const w=config.window, t=s.t;
        if(t<w.startS)return;
        const prior=sweep.trace.at(-1);
        if(prior?.state.t===t)return;
        if(prior&&prior.state.t>t)throw Error('painted physical time moved backward');
        if(sweep.trace.length>=200||t>w.endByS)throw Error('bounded rail-exit interval finished without all measurements');
        sweep.trace.push(f);
        const target=f.discs.find(b=>b.color==='green'), v=f.view;
        if(!target||f.rail.length!==1||f.discs.length!==4)throw Error('one rail and four actual ball paint calls required');
        const ppm=Math.min(v.width,v.height)*.24*v.scale;
        if(!(ppm>0))throw Error('invalid same-paint camera');
        const x=(target.center[0]/f.dpr-.45*v.width-v.offsetX)/ppm;
        const y=(.50*v.height+v.offsetY-target.center[1]/f.dpr)/ppm;
        const tag={t,x,y};
        if(!sweep.descent&&x>=w.levelMinX&&x<=config.edge&&Math.abs(y-(config.railTop+config.radius))<=w.levelToleranceM){
          sweep.level=tag;
          capture('last-level-before-right-edge',f,'last observed near-level ball centre still inside the finite rail');
        }
        if(sweep.level&&!sweep.descent&&x>=config.edge-.03&&y<sweep.level.y-w.descentDeltaM){
          sweep.descent=tag;
          capture('first-measurable-descent-near-edge',f,'first observed fall above the declared displacement resolution, not exact contact loss');
        }
        if(!sweep.clear&&x-config.radius>config.edge+w.beyondRightM){
          sweep.clear=tag;
          capture('first-disc-clear-to-right',f,'entire disc is horizontally beyond the finite rectangular rail, with explicit margin');
        }
        if(sweep.clear&&sweep.descent&&t>=sweep.clear.t+w.afterClearS){
          capture(config.finalPhase,f,'measured post-clearance motion; QA manually pauses, engine has no rail-exit halt');
          const play=get('fullscreen-controls')?.querySelector('[data-testid="btn-play-pause"][aria-label="暂停"]');
          if(!play)throw Error('failed to bind actual fullscreen pause');
          play.click();
          sweep.done=true;
        }
      }catch(e){sweep.error=String(e);}
    };
    sweep.observer=new MutationObserver(observe);
    sweep.observer.observe(c,{attributes:true,attributeFilter:['data-b4-rendered']});
  }
  function finish(){
    if(!sweep)return null;
    sweep.observer.disconnect();
    const {trace,level,descent,clear,error,done}=sweep;
    const images=Array.from(sweep.captures,([phase,{bmp,frame,definition}])=>({
      phase,frame,definition,png:bmp.toDataURL('image/png').split(',')[1]
    }));
    sweep=null;
    return {trace,level,descent,clear,error,done,images};
  }
  window.__pfCradleRailExit={peek,arm,finish,ready:()=>Boolean(sweep?.done||sweep?.error)};
}

const snap=async(p,n)=>{const file=n+'.png',b=await p.screenshot();fs.writeFileSync(path.join(out,file),b);return{file,sha256:createHash('sha256').update(b).digest('hex')}};
const settle=p=>p.evaluate(async()=>{await document.fonts.ready;for(let n=0;n<4;n++)await new Promise(requestAnimationFrame)});
const native=p=>p.evaluate(()=>window.__pfCradleRailExit.peek());
const readfile=p=>p.getByTestId('sf-canvas').evaluate(c=>JSON.parse(c.dataset.b4Rendered||'null'));
let browser,server;
try{
 const main=await startDistServer();server=main.server;browser=await launchBrowser();
 const wc=await browser.newContext({viewport:{width:1280,height:720},locale:'zh-CN',acceptDownloads:true,recordVideo:{dir:out,size:{width:1280,height:720}}});const w=await wc.newPage();w.on('pageerror',e=>r.errors.push(e.message));await w.addInitScript(installObserver);
 await w.goto(main.origin+'/PhysForge/?model='+model);
 await w.waitForFunction(m=>document.querySelector('[data-testid=app-shell]')?.dataset.modelId===m,model);
 await w.getByTestId('preset-select').selectOption(preset);await w.waitForFunction(()=>window.__pfCradleRailExit.peek()?.state.scenario==='newtons-cradle');await settle(w);
 const initial=await native(w);assert.equal(initial.state.t,0);assert.equal(initial.discs.length,4);r.initial=await snap(w,'real-cradle-at-rest');
 await w.getByTestId('btn-fullscreen-speech').click();const play=w.getByTestId('fullscreen-controls').getByTestId('btn-play-pause');await play.waitFor();
 await w.evaluate(()=>{
   const c=document.querySelector('[data-testid=simulation-canvas]'),track=[];window.__trace=track;
   const draw=()=>{const q=window.__pfCradleRailExit.peek();if(!q||q.state.t===track.at(-1)?.t)return;
    const green=q.discs.find(x=>x.color==='green'),v=q.view,ppm=Math.min(v.width,v.height)*.24*v.scale;if(!green||!(ppm>0))return;
    track.push({t:q.state.t,green:{x:(green.center[0]/q.dpr-.45*v.width-v.offsetX)/ppm,y:(.5*v.height+v.offsetY-green.center[1]/q.dpr)/ppm},colors:q.discs.map(d=>d.color)});};
   draw();new MutationObserver(draw).observe(c,{attributes:true,attributeFilter:['data-b4-rendered']});
 });
 await play.click();await w.waitForFunction(()=>window.__pfCradleRailExit.peek()?.state.t>2.16);await play.click();await settle(w);
 r.paused=await native(w);r.rail=await snap(w,'true-cradle-free-fall-paused');
 const fulltrace=await w.evaluate(()=>window.__trace);r.trace=fulltrace;
 assert.ok(fulltrace.length>=45&&fulltrace.some(x=>x.t<.05&&x.green.x<1.1));
 assert.ok(fulltrace.some(x=>x.t>=1.95&&x.green.x>5.24)&&fulltrace.at(-1).green.y<-1.2);
 assert.ok(fulltrace.every((x,i)=>x.colors.length===4&&(!i||x.t>fulltrace[i-1].t)));
 for(let i=1;i<fulltrace.length;i++)assert.ok(fulltrace[i].t-fulltrace[i-1].t<.13);
 await w.getByTestId('btn-exit-fullscreen-speech').click();await settle(w);
 await w.getByTestId('btn-export-studio').click();const box=w.getByTestId('svg-preview-box');await box.locator('svg').waitFor();
 const task=w.waitForEvent('download');await w.getByTestId('btn-download-svg').click();const dst=path.join(out,'cradle-real-fallen-ball-worksheet.svg');await(await task).saveAs(dst);const buf=fs.readFileSync(dst);
 r.svg=await box.evaluate((b,xml)=>{const s=new DOMParser().parseFromString(xml,'image/svg+xml').documentElement,els=[...s.querySelectorAll('circle')];return {root:s.localName,circles:els.map(q=>[+q.getAttribute('cx'),+q.getAttribute('cy')]),lines:s.querySelectorAll('line').length,rectangles:s.querySelectorAll('rect').length,previewCircles:b.querySelector('svg')?.querySelectorAll('circle').length};},buf.toString('utf8'));
 r.svg.sha256=createHash('sha256').update(buf).digest('hex');r.svg.original=await snap(w,'real-cradle-worksheet-preview');
 assert.equal(r.svg.root,'svg');assert.ok(r.svg.circles.length>=4&&r.svg.previewCircles===r.svg.circles.length&&r.svg.rectangles>=1,JSON.stringify(r.svg));
 const rec=w.video();await w.close();await wc.close();const video=path.join(out,'real-cradle-full-contact-to-freefall.webm');await rec.saveAs(video);
 const media=fs.readFileSync(video);r.video={bytes:media.length,sha256:createHash('sha256').update(media).digest('hex')};assert.ok(media.length>20000);
 const local=path.resolve(out,'real-cradle-stock.html'), bb=fs.readFileSync(local);
 const oc=await browser.newContext({viewport:{width:1280,height:800},locale:'zh-CN',offline:true,serviceWorkers:'block'}),p=await oc.newPage();
 p.on('pageerror',e=>r.errors.push(e.message));await p.route(/^https?:\/\//,z=>{r.requests.push(z.request().url());return z.abort();});
 await p.goto(pathToFileURL(local).href);await p.getByTestId('sf-canvas').waitFor();await settle(p);const baseline=await readfile(p);
 assert.equal(baseline.scenario,'newtons-cradle');assert.equal(baseline.t,0);r.file={bytes:bb.length,sha256:createHash('sha256').update(bb).digest('hex'),before:await snap(p,'actual-disconnected-cradle-at-rest')};
 await p.getByRole('button',{name:'单步',exact:true}).press('Enter');await p.waitForFunction(()=>JSON.parse(document.querySelector('[data-testid=sf-canvas]').dataset.b4Rendered||'{}').t>0);await settle(p);
 r.file.step=await readfile(p);assert.ok(Math.abs(r.file.step.t-1/60)<1e-8);
 r.file.actualStepPNG=await snap(p,'actual-disconnected-cradle-step');
 await p.getByRole('button',{name:'复位',exact:true}).click();await settle(p);assert.deepEqual(await readfile(p),baseline);
 r.file.after=await snap(p,'actual-file-cradle-reset');
 assert.deepEqual(r.requests,[]);assert.deepEqual(r.errors,[]);r.status='PASS_SCOPED';
}catch(e){r.error=String(e.stack??e);process.exitCode=1;}
finally{await browser?.close();await new Promise(z=>server?.close(z)??z());fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(r,null,2)+'\n');console.log(JSON.stringify({status:r.status,error:r.error,trace:r.trace?.length,svg:r.svg,bytes:r.video?.bytes}));}
