import fs from 'node:fs';
import assert from 'node:assert/strict';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {launchBrowser,startDistServer} from './visual-audit.mjs';
const out='artifacts/b4-cradle-wide-readable',model='builder-mechanics-lab',preset='newtons-cradle-chain';
fs.mkdirSync(out,{recursive:true});const report={source:execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),cases:[],pageErrors:[],status:'HOLD'};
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
            if(method==='fillText'&&/^球[1-4]\s+vₓ=/.test(String(x))){
              const q=this.measureText(x),pos=pt(y,w);
              p.labels.push({text:x,anchor:pos,font:this.font,ink:{left:pos[0]-q.actualBoundingBoxLeft,right:pos[0]+q.actualBoundingBoxRight,top:pos[1]-q.actualBoundingBoxAscent,bottom:pos[1]+q.actualBoundingBoxDescent}});
            }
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
      overlays:['fullscreen-title','fullscreen-formula','fullscreen-controls','story-hud']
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

const settle=p=>p.evaluate(async()=>{await document.fonts.ready;for(let n=0;n<5;n++)await new Promise(requestAnimationFrame)});
const get=p=>p.evaluate(()=>window.__pfCradleRailExit.peek());
const snap=async(p,n)=>{const file=n+'.png',b=await p.screenshot();fs.writeFileSync(path.join(out,file),b);return {file,sha256:createHash('sha256').update(b).digest('hex')};};
const gap=(a,b)=>Math.max(a.left-b.right,b.left-a.right,a.top-b.bottom,b.top-a.bottom);
function metrics(f){
 assert.equal(f.discs.length,4);const by=f.discs.map(q=>{
  const r={left:f.canvas.left+(q.center[0]-q.rx)/f.dpr,right:f.canvas.left+(q.center[0]+q.rx)/f.dpr,
   top:f.canvas.top+(q.center[1]-q.ry)/f.dpr,bottom:f.canvas.top+(q.center[1]+q.ry)/f.dpr};
  return{color:q.color,r,pixelDiameter:2*q.rx/f.dpr,obstacleGaps:f.overlays.map(b=>[b.id,gap(r,b)]),
    viewportGaps:[r.left-f.canvas.left,f.canvas.right-r.right,r.top-f.canvas.top,f.canvas.bottom-r.bottom]};
 });return {state:f.state,v:f.view,cameras:f.autoFit,labels:f.labels,discs:by,overlays:f.overlays,rail:f.rail,canvas:f.canvas};
}
let browser,server;
try{
 const h=await startDistServer();server=h.server;browser=await launchBrowser();
 for(const [width,height] of [[1920,1080],[2560,1440],[3840,2160]]){
  const a={width,height};report.cases.push(a);const c=await browser.newContext({viewport:{width,height},deviceScaleFactor:1,locale:'zh-CN'}),p=await c.newPage();
  p.setDefaultTimeout(12000);p.on('pageerror',e=>report.pageErrors.push(e.message));
  try{
   await p.addInitScript(installObserver);await p.goto(h.origin+'/PhysForge/?model='+model);
   await p.waitForFunction(m=>document.querySelector('[data-testid=app-shell]')?.dataset.modelId===m,model);
   await p.getByTestId('preset-select').selectOption(preset);
   await p.waitForFunction(()=>window.__pfCradleRailExit.peek()?.state.scenario==='newtons-cradle');
   if(width===3840)await p.getByLabel('播放倍速',{exact:true}).selectOption('0.5');
   await p.getByTestId('btn-fullscreen-speech').click();await p.getByTestId('fullscreen-formula').waitFor();await settle(p);
   a.direct=metrics(await get(p));a.direct.original=await snap(p,width+'-direct-cradle-at-rest');
   await p.getByTestId('btn-toggle-story').click();const hud=p.getByTestId('story-hud');await hud.waitFor();
   const beat=hud.getByRole('button',{name:/多球连锁动量传递/});await beat.click();
   await p.waitForFunction(()=>window.__pfCradleRailExit.peek()?.state.scenario==='newtons-cradle');await settle(p);
   a.story=metrics(await get(p));a.story.original=await snap(p,width+'-actual-cradle-story-at-rest');
   assert.equal(a.story.state.t,0);a.beat=await p.getByTestId('story-progress').textContent();
   if(width===3840){const play=p.getByTestId('fullscreen-controls').getByTestId('btn-play-pause');
    await play.click();await p.waitForFunction(()=>window.__pfCradleRailExit.peek()?.state.t>=2.03);await play.click();await settle(p);
    a.late=metrics(await get(p));a.late.original=await snap(p,width+'-actual-cradle-story-after-rail');assert.ok(a.late.state.t<2.35);}
   for(const v of [a.direct,a.story,a.late].filter(Boolean)){
    assert.equal(v.labels.length,4);
    const expected=width===3840?20:width===2560?16:14;
    const boxes=v.labels.map(q=>{assert.ok(parseFloat(q.font.match(/([\d.]+)px/)?.[1]||'0')>=expected,JSON.stringify(q));return q.ink;});
    for(let i=0;i<boxes.length;i++)for(let j=i+1;j<boxes.length;j++)assert.ok(gap(boxes[i],boxes[j])>=1,JSON.stringify(boxes));
   }
   for(const v of [a.story,a.late].filter(Boolean)){
    assert.equal(v.rail.length,1);const aa=v.rail[0].corners.map(x=>x[0]);
    assert.ok(Math.min(...aa)>8&&Math.max(...aa)<v.canvas.width-8,JSON.stringify({width,aa}));
   }
   const flags=[a.direct,a.story,a.late].filter(Boolean).flatMap((v,i)=>v.discs.flatMap(d=>[...d.obstacleGaps.filter(([,n])=>n<5).map(([k,n])=>[i,d.color,k,n]),...d.viewportGaps.map((n,i)=>[i,n]).filter(([,n])=>n<5).map(x=>[i,d.color,'canvas edge '+x[0],x[1]])]));
   a.flags=flags;a.status=flags.length?'HOLD_OCCLUSION':'NATIVE_COORDINATES_CLEAR';
  }catch(e){a.error=String(e.stack??e);a.status='HOLD';try{a.stopped=await snap(p,width+'-native-stopped')}catch{}}
  finally{await c.close();}
 }
 assert.deepEqual(report.pageErrors,[]);report.status=report.cases.every(c=>c.status==='NATIVE_COORDINATES_CLEAR')?'NATIVE_COORDINATES_CLEAR':'HOLD';if(report.status==='HOLD')process.exitCode=1;
}catch(e){report.error=String(e.stack??e);process.exitCode=1;}
finally{await browser?.close();await new Promise(r=>server?.close(r)??r());fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify({status:report.status,cases:report.cases.map(c=>[c.width,c.status,c.error,c.flags])}));}
