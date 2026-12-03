import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {launchBrowser, startDistServer} from './visual-audit.mjs';

// Supplemental evidence only. Existing B4 reports remain the directed physics receipts.
const MODEL='builder-mechanics-lab', BASE='8048394782d7d4d2d924ae49f1aa91d95d7ea704';
const DIST='apps/web/dist', OUT='artifacts/requalification-b4-visual-closure';
const COMPACT=[1280,720], ACCEL=9.8/3;
const ATWOOD_TOP=1.4-Math.sqrt(.28**2-(.28-.22)**2)-.22;
const ATWOOD_END=Math.sqrt(2*(ATWOOD_TOP-.1)/ACCEL);
const PERIOD=2*Math.PI/Math.sqrt(20), CONTACT=(.6-(-1.8)-.5)/2.6;
const CASES=[
  {id:'atwood-udwadia-analytical',scenario:'atwood-constrained',kind:'atwood',mid:.30,guard:ATWOOD_END-.14,end:ATWOOD_END},
  {id:'ideal-spring-oscillator',scenario:'spring-oscillator',kind:'spring',period:PERIOD,end:PERIOD},
  {id:'elastic-equal-mass',scenario:'elastic-collision',kind:'collision',mid:.32,guard:CONTACT-.15,end:1.10,targetMass:1,e:1,postV:[0,2.6]},
  {id:'inelastic-collision',scenario:'elastic-collision',kind:'collision',mid:.32,guard:CONTACT-.15,end:1.10,targetMass:2,e:0,postV:[2.6/3,2.6/3]},
  {id:'incline-slide-impact',scenario:'incline-slide',kind:'incline',mid:.35,guard:1.06,end:1.75,targetMass:1.5}
];
const one=process.env.PHYSFORGE_B4_PRESET;
assert.ok(!one||CASES.some(s=>s.id===one),'Outside the five allowed B4 presets');
const selected=CASES.filter(s=>!one||s.id===one);
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
const git=args=>execFileSync('git',args,{encoding:'utf8'}).trim();
const near=(a,b,eps,label)=>assert.ok(Number.isFinite(a)&&Math.abs(a-b)<=eps,
  JSON.stringify({label,actual:a,expected:b,eps}));
function writePng(bytes,file,expected) {
  assert.equal(bytes.subarray(0,8).toString('hex'),'89504e470d0a1a0a');
  assert.equal(bytes.toString('ascii',12,16),'IHDR');
  const dimensions=[bytes.readUInt32BE(16),bytes.readUInt32BE(20)];
  assert.deepEqual(dimensions,expected,file+' actual PNG dimensions');
  fs.writeFileSync(path.join(OUT,file),bytes);
  return {file,sha256:hash(bytes),dimensions};
}

function installPaintObserver() {
  const native=CanvasRenderingContext2D.prototype;
  const paints=new WeakMap();
  const painted=c=>{
    if(!paints.has(c)) paints.set(c,{labels:[],bodies:[],constraints:[],line:[],arc:null});
    return paints.get(c);
  };
  const get=id=>document.querySelector('[data-testid="'+id+'"]');
  const canvas=()=>get('simulation-canvas');
  const box=(xs,ys)=>({l:Math.min(...xs),r:Math.max(...xs),u:Math.min(...ys),b:Math.max(...ys)});
  const rect=({left,right,top,bottom})=>({l:left,r:right,u:top,b:bottom});
  const colors=new Map([
    ['#38bdf8','blue'],['#bae6fd','blue'],['#f472b6','pink'],['#fbcfe8','pink'],
    ['#fbbf24','amber'],['#fde68a','amber'],['#4ade80','green'],['#bbf7d0','green'],
    ['#94a3b8','metal'],['#cbd5e1','metal'],['#475569','metal'],['#64748b','metal']
  ]);
  const velocity=/^(?:球[12]\b|滑块 [12]\b|m[₁₂]|弹簧振子).*?v[ₓᵧ]=(-?\d+(?:\.\d+)?)\s*m\/s/;
  const labelPattern=/^(?:引擎状态：|球[12]\b|滑块 [12]\b|m[₁₂]|弹簧振子)/;
  let hookError=null;
  // Observe only actual drawing calls, always forwarding unchanged args.
  for(const method of ['beginPath','moveTo','lineTo','arc','fill','stroke','fillRect','fillText']) {
    const real=native[method];
    native[method]=function (...args) {
      try {
        const c=this.canvas;
        if(c?.dataset?.testid==='simulation-canvas') {
          const [x,y,w,h]=args, m=this.getTransform();
          const color=typeof this.fillStyle==='string'?colors.get(this.fillStyle.toLowerCase()):undefined;
          if(method==='fillRect'&&x===0&&y===0&&Math.abs(w*m.a-c.width)<2&&Math.abs(h*m.d-c.height)<2) {
            paints.delete(c);
          } else {
            const p=painted(c);
            // The evidence page uses DPR=1; CSS scale is read from actual canvas
            // in peek(). Draw transforms are preserved here in backing pixels.
            const pt=(a,b)=>[m.a*a+m.c*b+m.e,m.b*a+m.d*b+m.f];
            const shape=pts=>box(pts.map(a=>a[0]),pts.map(a=>a[1]));
            if(method==='beginPath'){p.line=[];p.arc=null;}
            if(method==='moveTo'||method==='lineTo')p.line.push(pt(x,y));
            if(method==='arc'&&h===0&&Math.abs(args[4]-2*Math.PI)<1e-8) {
              const [cx,cy]=pt(x,y),rx=w*Math.hypot(m.a,m.c),ry=w*Math.hypot(m.b,m.d);
              p.arc={kind:'disc',cx,cy,rx,ry,l:cx-rx,r:cx+rx,u:cy-ry,b:cy+ry};
            }
            if(method==='fill'&&color&&p.arc)p.bodies.push({color,...p.arc});
            if(method==='fillRect'&&color)
              p.bodies.push({kind:'rect',color,...shape([pt(x,y),pt(x+w,y),pt(x,y+h),pt(x+w,y+h)])});
            if(method==='stroke'&&p.line.length>=2&&[2.2,2.5].some(v=>Math.abs(v-this.lineWidth)<1e-7)&&
              ['#475569','#cbd5e1','#92400e','#fbbf24'].includes(this.strokeStyle))
              p.constraints.push({color:this.strokeStyle,count:p.line.length,...shape(p.line)});
            if(method==='fillText'&&labelPattern.test(String(x))) {
              // actualBoundingBox coordinates respect the painter's alignment and baseline.
              const t=String(x),q=this.measureText(t),raw=velocity.exec(t)?.[1];
              p.labels.push({text:t,font:this.font,fontPx:Number(/\b([\d.]+)px\b/.exec(this.font)?.[1]||0)*Math.hypot(m.b,m.d),
                ...(raw===undefined?{}:{velocity:Number(raw)}),
                ...shape([pt(y-q.actualBoundingBoxLeft,w-q.actualBoundingBoxAscent),
                  pt(y+q.actualBoundingBoxRight,w+q.actualBoundingBoxDescent)])});
            }
          }
        }
      } catch(e) {hookError=String(e);}
      return real.apply(this,args);
    };
  }
  function peek() {
    if(hookError)throw Error('B4 canvas observation failed: '+hookError);
    const c=canvas();
    if(!c||!c.dataset.b4Rendered)return null;
    const r=c.getBoundingClientRect(),sx=r.width/c.width,sy=r.height/c.height;
    const scale=v=>({...v,l:v.l*sx,r:v.r*sx,u:v.u*sy,b:v.b*sy,
      ...(v.rx===undefined?{}:{cx:v.cx*sx,cy:v.cy*sy,rx:v.rx*sx,ry:v.ry*sy}),
      ...(v.fontPx===undefined?{}:{fontPx:v.fontPx*sy})});
    const ids=['fullscreen-title','fullscreen-formula','fullscreen-controls','right-control-panel','floating-scope-dock','topbar'];
    const overlays=ids.map(id=>[id,get(id)]).filter(([,e])=>e?.getClientRects().length)
      .map(([id,e])=>({id,...rect(e.getBoundingClientRect())}));
    const title=get('fullscreen-title')?.firstElementChild,formula=get('fullscreen-formula');
    const clock=/(?:t\*?\s*=|演示时间)\s*([\d.]+)/.exec(get('topbar')?.textContent||'');
    const p=painted(c);
    return {
      state:JSON.parse(c.dataset.b4Rendered),view:JSON.parse(c.dataset.b4Viewport||'null'),
      viewport:[innerWidth,innerHeight],backing:[c.width,c.height],dpr:devicePixelRatio,
      mode:get('btn-exit-fullscreen-speech')?'fullscreen':'studio',
      theme:document.documentElement.getAttribute('data-theme'),canvas:rect(r),overlays,
      titleFits:!title||title.scrollWidth<=title.clientWidth+2,
      formulaPresent:!!formula?.querySelector('.katex-html'),formulaLayout:formula?.dataset.layout??null,
      documentFits:document.documentElement.scrollWidth<=innerWidth+1&&document.documentElement.scrollHeight<=innerHeight+1,
      clock:clock?Number(clock[1]):null,
      labels:p.labels.map(scale),bodies:p.bodies.map(scale),constraints:p.constraints.map(scale)
    };
  }
  let run=null;
  const targetLabel=v=>v.labels.find(l=>l.text.startsWith('滑块 2')&&Number.isFinite(l.velocity))?.velocity;
  const play=()=>document.querySelector('[data-testid=fullscreen-controls] [data-testid=btn-play-pause]');
  function start(spec) {
    if(run)throw Error('previous capture still active');
    const c=canvas(), initial=peek();
    if(!initial||initial.mode!=='fullscreen'||initial.state.t!==0||
      initial.state.scenario!==spec.scenario||initial.viewport.join('x')!=='1280x720')
      throw Error('unbound compact fullscreen initial state');
    run={rows:[],captures:new Map(),complete:false,error:null,firstTransfer:null,ramp:null,started:performance.now()};
    function snap(name,v,criterion,rolling=false) {
      // Save actual frame pixels before the next paint; encode after pausing.
      if(run.captures.has(name)&&!rolling)return;
      const bmp=run.captures.get(name)?.bmp||document.createElement('canvas');
      if(bmp.width!==c.width||bmp.height!==c.height){bmp.width=c.width;bmp.height=c.height;}
      bmp.getContext('2d').drawImage(c,0,0);
      run.captures.set(name,{bmp,view:v,criterion});
    }
    snap('initial',initial,'selected pose at t=0 before pressing Play');
    function sample() {
      try {
        if(run.complete||run.error)return;
        const v=peek(), s=v?.state;
        if(!s||v.mode!=='fullscreen'||v.viewport.join('x')!=='1280x720'||
          s.scenario!==spec.scenario||v.theme!==initial.theme||v.backing.join('x')!==initial.backing.join('x'))
          throw Error('route/viewport drift during capture');
        const prior=run.rows.at(-1);
        if(prior&&s.t<prior.state.t)throw Error('physical time moved backwards');
        if(prior?.state.t===s.t)return;
        const targetVx=spec.kind==='incline'?targetLabel(v):s.secondaryVx;
        run.rows.push({state:s,wallMs:performance.now()-run.started,view:v.view,targetVx,
          bodies:v.bodies,labels:v.labels});
        if(run.rows.length>650)throw Error('live capture exceeded bounded sample count');
        if(spec.mid!==undefined&&s.t>=spec.mid)snap('mid-motion',v,{firstRenderedAtOrAfterS:spec.mid});
        if(spec.kind==='atwood'){
          if(!s.atwoodAtLimit&&s.t>=spec.guard)snap('last-before-pulley',v,{lastRenderedBefore:'pulley limit',minTimeS:spec.guard},true);
          if(s.atwoodAtLimit===1)snap('first-pulley-limit',v,{analyticTimeS:spec.end,phase:'pre-impact terminal'});
        } else if(spec.kind==='spring'){
          for(let q=1;q<=4;q++)if(s.t>=q*spec.period/4)snap('period-quarter-'+q,v,
            {firstRenderedAtOrAfterS:q*spec.period/4,theoreticalPeriodS:spec.period});
        } else {
          if(spec.kind==='incline'){
            const theta=Math.PI/6,q=Math.cos(theta)*(s.primaryX-initial.state.primaryX)-
              Math.sin(theta)*(s.sliderY-initial.state.sliderY);
            if(run.ramp===null&&(q>=2.73||Math.abs(s.sliderAngle+theta)>.15)){
              run.ramp={q,angle:s.sliderAngle,t:s.t};
              snap('ramp-to-table',v,{definition:'q>=2.73 or pose rotates >0.15rad from plane',...run.ramp});
            }
          }
          const threshold=spec.kind==='incline'?.15:.10;
          if(run.firstTransfer===null){
            if(targetVx>threshold){
              run.firstTransfer=s.t;snap('first-visible-transfer',v,{targetVx,threshold});
            }else if(s.t>=spec.guard&&Number.isFinite(targetVx)){
              snap('last-before-transfer',v,{threshold,targetVx,minTimeS:spec.guard},true);
            }
          }
          if(run.firstTransfer!==null&&s.t>=run.firstTransfer+.13)snap('after-transfer',v,
            {firstRenderedAtOrAfterS:run.firstTransfer+.13});
          if(s.t>=spec.end)snap('late-motion',v,{firstRenderedAtOrAfterS:spec.end});
        }
        if((spec.kind==='atwood'&&s.atwoodAtLimit===1)||(spec.kind!=='atwood'&&s.t>=spec.end)){
          if(spec.kind!=='atwood'){
            const button=play();
            if(button?.getAttribute('aria-label')!=='暂停')throw Error('could not bind real fullscreen Pause');
            button.click();
          }
          run.complete=true;
        }
      } catch(e){run.error=String(e);}
    }
    sample();
    run.observer=new MutationObserver(sample);
    run.observer.observe(c,{attributes:true,attributeFilter:['data-b4-rendered']});
    // An actual native canvas stream complements event PNGs; the requested
    // frame rate is not a performance claim.
    try{
      const mime='video/webm;codecs=vp8';
      if(!c.captureStream||!window.MediaRecorder||!MediaRecorder.isTypeSupported(mime))throw Error('canvas MediaRecorder VP8 unavailable');
      const stream=c.captureStream(24),parts=[];
      run.stream=stream;
      const rec=new MediaRecorder(stream,{mimeType:mime});
      run.rec=rec;
      run.videoDone=new Promise(resolve=>{
        rec.ondataavailable=e=>{if(e.data.size)parts.push(e.data);};
        rec.onstop=()=>resolve({blob:new Blob(parts,{type:'video/webm'})});
        rec.onerror=e=>resolve({error:String(e.error?.message??e)});
      });
      rec.start();
    }catch(e){run.videoError=String(e);}
  }
  async function end(){
    const old=run;
    if(!old)return null;
    old.observer?.disconnect();
    let video=null,videoError=old.videoError;
    try{
      if(old.rec){
        if(old.rec.state!=='inactive')old.rec.stop();
        const v=await Promise.race([old.videoDone,new Promise(resolve=>
          setTimeout(()=>resolve({error:'video stop timeout'}),3500))]);
        if(v.error||!v.blob?.size)videoError=v.error||'empty canvas video';
        else video=await new Promise((resolve,reject)=>{
          const reader=new FileReader();
          reader.onload=()=>resolve(reader.result);reader.onerror=()=>reject(reader.error);
          reader.readAsDataURL(v.blob);
        });
      }
    }catch(e){videoError=String(e);}
    finally{old.stream?.getTracks().forEach(track=>track.stop());run=null;}
    return {rows:old.rows,complete:old.complete,error:old.error,ramp:old.ramp,video,videoError,
      wallDurationMs:performance.now()-old.started,
      captures:Array.from(old.captures,([name,{bmp,view,criterion}])=>({name,view,criterion,png:bmp.toDataURL('image/png')}))};
  }
  window.__pfB4Closure={peek,start,end,ready:()=>!!(run?.complete||run?.error)};
}

const overlap=(a,b)=>Math.min(a.r,b.r)-Math.max(a.l,b.l)>2&&Math.min(a.b,b.b)-Math.max(a.u,b.u)>2;
const envelope=a=>({l:Math.min(...a.map(v=>v.l)),r:Math.max(...a.map(v=>v.r)),
  u:Math.min(...a.map(v=>v.u)),b:Math.max(...a.map(v=>v.b))});
function annotate(v,spec){
  const blockers=[],hints=[];
  const colors=spec.kind==='spring'?['green']:spec.kind==='incline'?['blue','amber']:['blue','pink'];
  const bodies=v.bodies.filter(b=>colors.includes(b.color)&&!(b.kind==='disc'&&b.rx<=10));
  const expected=spec.kind==='spring'?1:2;
  const status=v.labels.find(l=>l.text.startsWith('引擎状态：'));
  const semantic=v.labels.filter(l=>l!==status);
  const apparatus=bodies.slice();
  if(spec.kind==='atwood')apparatus.push(...v.bodies.filter(b=>b.kind==='disc'&&b.color==='metal'&&b.rx>10));
  if(spec.kind==='incline')apparatus.push(...v.bodies.filter(b=>b.kind==='rect'&&b.color==='metal'&&
    b.r-b.l>b.b-b.u&&b.b-b.u>20&&b.r-b.l<4*(b.b-b.u)));
  if(spec.kind==='spring'||spec.kind==='atwood')apparatus.push(...v.constraints);
  const count=semantic.filter(l=>Number.isFinite(l.velocity)).length;
  if(bodies.length!==expected||count!==expected||!status)
    blockers.push({kind:'missing-body-or-label',bodyCount:bodies.length,velocityCount:count,status:status?.text??null});
  if((spec.kind==='spring'||spec.kind==='atwood')&&!v.constraints.length)blockers.push({kind:'missing-rope-or-spring'});
  if(spec.kind==='atwood'&&apparatus.filter(b=>b.kind==='disc'&&b.color==='metal').length!==1)
    blockers.push({kind:'missing-pulley'});
  if(!v.documentFits)blockers.push({kind:'document-overflow'});
  const title=v.overlays.find(o=>o.id==='fullscreen-title'),formula=v.overlays.find(o=>o.id==='fullscreen-formula');
  if(v.mode==='fullscreen'&&(!v.formulaPresent||!v.titleFits||!title||!formula||overlap(title,formula)))
    blockers.push({kind:'fullscreen-title-formula'});
  const width=v.canvas.r-v.canvas.l,height=v.canvas.b-v.canvas.u;
  let safeWidth=width,safeHeight=height;
  for(const o of v.overlays){
    if(['right-control-panel','fullscreen-formula'].includes(o.id)&&o.l>v.canvas.l)safeWidth=Math.min(safeWidth,o.l-v.canvas.l);
    if(['floating-scope-dock','fullscreen-controls'].includes(o.id)&&o.u>v.canvas.u)safeHeight=Math.min(safeHeight,o.u-v.canvas.u);
  }
  const objects=[...bodies.map((b,i)=>({name:'body-'+i,...b})),...v.labels.map(b=>({name:b.text,...b}))];
  for(const o of objects){
    if(o.l<-2||o.u<-2||o.r>width+2||o.b>height+2)blockers.push({kind:'canvas-clip',object:o.name});
    const abs={l:o.l+v.canvas.l,r:o.r+v.canvas.l,u:o.u+v.canvas.u,b:o.b+v.canvas.u};
    for(const chrome of v.overlays)if(overlap(chrome,abs))
      blockers.push({kind:'chrome-overlap',object:o.name,overlay:chrome.id});
  }
  for(const [i,l] of v.labels.entries()){
    for(const r of v.labels.slice(i+1))if(overlap(l,r))blockers.push({kind:'label-overlap',first:l.text,second:r.text});
    for(const b of bodies)if(overlap(l,b))hints.push({kind:'label-and-body-bounds-overlap',label:l.text,color:b.color});
    if(v.viewport[0]===3840&&v.mode==='fullscreen'&&l.fontPx<18)
      hints.push({kind:'4k-small-label-review',text:l.text,fontPx:l.fontPx});
  }
  const bounds=apparatus.length?envelope(apparatus):null;
  const ratio=bounds?[(bounds.r-bounds.l)/safeWidth,(bounds.b-bounds.u)/safeHeight]:null;
  if(ratio&&Math.max(...ratio)<.60)hints.push({kind:'small-subject-review',apparatusRatio:ratio});
  return {blockers,hints,bounds,safeAreaProxy:[safeWidth,safeHeight],apparatusRatio:ratio};
}
function requireFrames(row,spec,trace,paused){
  const t=trace.rows;
  assert.equal(t[0]?.state.t,0,'first observed paint from t=0');
  assert.ok(t.length>=12,'insufficient distinct actual paint samples for '+spec.id);
  assert.ok(trace.complete&&!trace.error,spec.id+': '+(trace.error||'physical endpoint not observed'));
  for(let i=1;i<t.length;i++)assert.ok(t[i].state.t>t[i-1].state.t,'paint sampled out of order');
  for(const f of t){
    const {state:s,labels}=f;
    const expect=spec.kind==='atwood'?[['m₁ ',s.primaryVy],['m₂ ',s.secondaryVy]]:
      spec.kind==='spring'?[['弹簧振子 ',s.primaryVx]]:
      spec.kind==='incline'?[['滑块 1 ',s.primaryVx]]:
      [['球1 ',s.primaryVx],['球2 ',s.secondaryVx]];
    for(const [prefix,n] of expect){
      const text=labels.find(l=>l.text.startsWith(prefix)&&Number.isFinite(l.velocity));
      // An absent item is a visual finding; a painted wrong number is an
      // explicit same-frame state/render mismatch.
      if(text)near(text.velocity,n,.011,'visible velocity label '+prefix);
    }
  }
  const worstGap=Math.max(...t.slice(1).map((f,i)=>f.state.t-t[i].state.t));
  assert.ok(worstGap<.12,'more than .12 s physical time between paints');
  assert.ok(t.slice(1).every(f=>f.state.engineUnavailable===0),'engine reported unavailable');
  const phase=name=>{
    const f=row.keyFrames.find(x=>x.phase===name);
    assert.ok(f,'missing actual keyframe '+name);
    assert.equal(f.view.state.scenario,spec.scenario);
    return f.view.state;
  };
  phase('initial');
  if(spec.kind==='atwood'){
    const a=phase('last-before-pulley'),b=phase('first-pulley-limit');
    phase('mid-motion');
    assert.equal(a.atwoodAtLimit,0);assert.equal(b.atwoodAtLimit,1);
    assert.ok(a.t<b.t&&b.t-a.t<=.12);
    near(b.t,ATWOOD_END,2e-8,'first limit from circle/rectangle geometry');
    near(b.primaryY,ATWOOD_TOP,2e-8,'upper rectangle exact position');
    near(b.primaryY+b.secondaryY,.2,2e-8,'inextensible rope at limit');
    near(b.primaryVy,ACCEL*ATWOOD_END,2e-8,'terminal sample is pre-impact');
    assert.equal(paused.atwoodAtLimit,1);
    row.interval={kind:'terminal-event',lastPreS:a.t,firstTerminalS:b.t,analyticS:ATWOOD_END};
  }else if(spec.kind==='spring'){
    const phases=[];
    for(let q=1;q<=4;q++){
      const b=phase('period-quarter-'+q),target=PERIOD*q/4;
      assert.ok(b.t>=target&&b.t-target<=worstGap+1e-8);
      near(b.primaryX,-.45+1.25*Math.cos(Math.sqrt(20)*b.t),2e-8,'spring q at actual painted time');
      near(b.primaryVx,-1.25*Math.sqrt(20)*Math.sin(Math.sqrt(20)*b.t),2e-8,'spring vx at actual painted time');
      near(b.springMechanicalEnergy,15.625,3e-8,'spring energy');
      phases.push({q,target,actual:b.t});
    }
    assert.ok(paused.t>=PERIOD);
    row.interval={kind:'one-uninterrupted-period',periodS:PERIOD,phases,endS:paused.t};
  }else{
    phase('mid-motion');
    const a=phase('last-before-transfer'),b=phase('first-visible-transfer'),
      c=phase('after-transfer'),end=phase('late-motion');
    assert.equal(b.rapierActive,1);
    assert.ok(a.t<b.t&&b.t-a.t<=.12&&b.t<c.t&&c.t<=end.t);
    assert.ok(end.t>=spec.end&&end.t<=paused.t);
    if(spec.kind==='collision'){
      near(b.t,CONTACT,.055,'first painted transfer near geometric contact estimate');
      near(c.primaryVx,spec.postV[0],.15,'incoming post-contact vx');
      near(c.secondaryVx,spec.postV[1],.15,'target post-contact vx');
      near(c.totalMomentumX,2.6,.03,'isolated collision px before wall contact');
    }else{
      const ramp=phase('ramp-to-table');
      assert.ok(ramp.t<b.t,'ramp transition expected before target motion');
      near(b.t,1.256729464105032,.45,'broad finite-slider contact window');
      assert.ok(t.slice(1).some(f=>f.state.t>b.t&&f.targetVx>.15),'visible target motion after transfer');
      row.interval={rampMarker:trace.ramp,rampDefinition:'finite pose/leading-edge transition, not exact exit-time oracle'};
    }
    row.interval={...row.interval,kind:'representative-motion-window-before-later-boundary-contact',
      lastNoTransferS:a.t,firstVisibleTransferS:b.t,postTransferS:c.t,endS:end.t};
  }
  row.traceSummary={renderedStates:t.length,physicalStartS:t[0].state.t,physicalEndS:t.at(-1).state.t,
    maxPaintGapPhysicalS:worstGap,runWallMsForSamples:t.at(-1).wallMs-t[0].wallMs,
    continuityScope:'paint observations, not every physics tick and not measured fps'};
}

const report={
  format:1,model:MODEL,source:null,product:null,browser:null,environment:null,
  scope:{selected:selected.map(s=>s.id),keyFrames:'unmodified native canvas backing pixels at actual painted states',
    stills:'original Playwright page PNG; never substituted for an event image',
    visual:'numeric findings only, actual original-resolution review required',
    physics:'existing directed analytic/impact records retained; extends viewer intervals and event checkpoints only',
    video:'actual native canvas stream; no performance or fixed-FPS claim'},
  priorReceipts:[
    {run:47154587351,artifact:15750708570,presets:['atwood-udwadia-analytical','ideal-spring-oscillator']},
    {run:47179595554,artifact:15763320168,presets:['elastic-equal-mass'],qualification:'one proven row of a failed run'},
    {run:47182145661,artifact:15763237182,presets:['inelastic-collision','incline-slide-impact']}
  ],
  rows:[],pageErrors:[],externalRequests:[],errors:[],status:'INCOMPLETE'
};
let browser,server;
fs.mkdirSync(OUT,{recursive:true});
try{
  const source=git(['rev-parse','HEAD']),product=process.env.PHYSFORGE_PRODUCT_SHA??'';
  report.source=source;
  assert.match(product,/^[0-9a-f]{40}$/,'Pin PHYSFORGE_PRODUCT_SHA to a real archived build');
  assert.equal(git(['merge-base',BASE,product]),BASE,'requested exact baseline must be in product ancestry');
  const build=JSON.parse(fs.readFileSync(path.join(DIST,'t02-build-provenance.json'),'utf8'));
  const walk=d=>fs.readdirSync(d,{withFileTypes:true}).sort((a,b)=>a.name<b.name?-1:a.name>b.name?1:0).flatMap(e=>{
    const f=path.join(d,e.name);
    return e.isDirectory()?walk(f):e.name==='t02-build-provenance.json'?[]:[[path.relative(DIST,f),hash(fs.readFileSync(f))]];
  });
  assert.equal(build.source,product);
  assert.equal(build.indexSha256,hash(fs.readFileSync(path.join(DIST,'index.html'))));
  assert.equal(build.distSha256,hash(JSON.stringify(walk(DIST))));
  assert.equal(git(['merge-base',product,source]),product,'build must be an ancestor of the harness');
  assert.ok(git(['diff','--name-only',product,source]).split('\n').filter(Boolean)
    .every(n=>/^(scripts\/|docs\/|\.github\/workflows\/)/.test(n)),'product differs from shipped build');
  report.product=build;
  const hosted=await startDistServer();
  server=hosted.server;
  browser=await launchBrowser();
  report.browser=browser.version();
  const page=await browser.newPage({viewport:{width:1280,height:720},deviceScaleFactor:1,locale:'zh-CN',serviceWorkers:'block'});
  page.setDefaultTimeout(16000);
  page.on('pageerror',e=>report.pageErrors.push(String(e.message)));
  page.on('request',r=>{if(/^https?:/.test(r.url())&&!r.url().startsWith(hosted.origin+'/'))report.externalRequests.push(r.url());});
  await page.addInitScript(installPaintObserver);
  await page.goto(hosted.origin+'/PhysForge/?model='+MODEL,{waitUntil:'domcontentloaded'});
  await page.waitForFunction(model=>document.querySelector('[data-testid=app-shell]')?.dataset.modelId===model&&
    !!document.querySelector('[data-testid=preset-select]')&&!!window.__pfB4Closure.peek(),MODEL,{timeout:18000});
  report.environment=await page.evaluate(()=>({ua:navigator.userAgent,platform:navigator.platform,dpr:devicePixelRatio,locale:navigator.language}));
  const top=page.getByTestId('topbar'),full=page.getByTestId('fullscreen-controls'),picker=page.getByTestId('preset-select');
  const peek=()=>page.evaluate(()=>window.__pfB4Closure.peek());
  const settle=()=>page.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);});
  const resize=async ([width,height])=>{
    await page.setViewportSize({width,height});await settle();
    assert.deepEqual((await peek()).viewport,[width,height],'viewport must actually reset before each preset');
  };
  const changeTheme=async name=>{
    if(await page.locator('html').getAttribute('data-theme')!==name){
      const menu=page.getByTestId('tools-menu'),button=page.getByTestId('btn-tools-menu');
      if(!await menu.isVisible())await button.click();
      await page.getByTestId('btn-theme').click();
      await page.waitForFunction(x=>document.documentElement.dataset.theme===x,name);
      if(await menu.isVisible())await button.click();
    }
    await settle();
  };
  const enter=async state=>{
    await page.getByTestId('btn-fullscreen-speech').click();
    await full.waitFor({state:'visible'});await settle();
    assert.deepEqual((await peek()).state,state,'fullscreen entry changed paused physics');
  };
  const exit=async state=>{
    await page.getByTestId('btn-exit-fullscreen-speech').click();
    await picker.waitFor({state:'visible'});await settle();
    assert.deepEqual((await peek()).state,state,'fullscreen exit changed paused physics');
  };
  const still=async (row,spec,phase,viewport,mode,theme,state)=>{
    await settle();
    const v=await peek();
    assert.equal(v.mode,mode);assert.equal(v.theme,theme);
    assert.deepEqual(v.viewport,viewport);assert.equal(v.dpr,1);
    assert.deepEqual(v.state,state,phase+' screenshot state changed');
    const file=spec.id+'-'+phase+'-'+viewport.join('x')+'-'+mode+'-'+theme+'.png';
    const original=writePng(await page.screenshot({type:'png'}),file,viewport);
    row.stills.push({...original,phase,view:v,visual:annotate(v,spec)});
    assert.deepEqual((await peek()).state,state,phase+' screenshot advanced physics');
  };

  async function representativeControls(row,spec){
    const reset=top.getByTestId('btn-reset'),step=top.getByTestId('btn-step');
    await reset.click();await page.waitForFunction(()=>window.__pfB4Closure.peek()?.state.t===0);await settle();
    const v=await peek(),canvas=page.getByTestId('simulation-canvas');
    assert.equal(v.mode,'studio');assert.equal(v.state.atwoodAtLimit,0);
    near(v.state.constraintTensionN,4*9.8/3,2e-8,'initial Atwood tension before drag');
    const slider=page.getByTestId('param-slider-massRatio');
    assert.equal(Number(await slider.inputValue()),2);
    const handle=v.bodies.find(b=>b.kind==='disc'&&b.color==='pink'&&b.rx>=6&&b.rx<=10);
    const pulley=v.bodies.find(b=>b.kind==='disc'&&b.color==='metal'&&b.rx>10);
    assert.ok(handle&&pulley,'actual painted right mass handle and pulley');
    const x=v.canvas.l+handle.cx,y=v.canvas.u+handle.cy,delta=.26*(pulley.r-pulley.l)/.56;
    assert.equal(await canvas.evaluate((c,p)=>document.elementFromPoint(p.x,p.y)===c,{x,y}),true,
      'live handle must be reachable on the workbench');
    await page.mouse.move(x,y);await page.mouse.down();
    try{await page.mouse.move(x,y-delta,{steps:6});}finally{await page.mouse.up();}
    await page.mouse.move(v.canvas.l+24,v.canvas.u+85);
    await page.waitForFunction(()=>Number(document.querySelector('[data-testid=param-slider-massRatio]')?.value)===2.5);
    await settle();
    const drag=await peek();
    assert.equal(drag.state.t,0,'paused drag advanced physics');
    near(drag.state.constraintTensionN,14,2e-8,'painted tension with actual m2=2.5kg');
    assert.match(await page.getByTestId('param-value-massRatio').innerText(),/2\.5\s*kg/);
    assert.ok(drag.labels.some(s=>s.text==='m₂=2.5kg'),'native direct-handle label did not follow parameter');
    const formulas=page.getByTestId('formula-card').locator('.katex-html');
    if(!(await formulas.allTextContents()).some(s=>s.includes('14.000')))
      await page.getByTestId('btn-toggle-formula-values').click();
    await page.waitForFunction(()=>Array.from(document.querySelectorAll('[data-testid=formula-card] .katex-html'))
      .some(e=>e.textContent?.includes('14.000')));
    await still(row,spec,'representative-real-mass-drag',COMPACT,'studio','chalkboard',drag.state);
    await step.click();await page.waitForFunction(()=>window.__pfB4Closure.peek()?.state.t>0);await settle();
    const stepped=(await peek()).state;
    assert.ok(stepped.t<.06,'single step advanced a playback-sized interval');
    near(stepped.primaryVy,4.2*stepped.t,2e-8,'single step responds to new real mass');
    assert.equal(await top.getByTestId('btn-play-pause').getAttribute('aria-label'),'运行');
    await reset.click();await page.waitForFunction(()=>window.__pfB4Closure.peek()?.state.t===0);await settle();
    const resetState=(await peek()).state;
    assert.equal(resetState.atwoodAtLimit,0);assert.equal(resetState.primaryVy,0);
    row.controls={scope:'one live handle, substituted formula, real single step and reset',
      oldMassKg:2,newMassKg:2.5,paintedTensionN:drag.state.constraintTensionN,
      actualDragCss:{x,y,dy:-delta},stepped,resetState};
  }
  for(const spec of selected){
    const row={preset:spec.id,scenario:spec.scenario,stills:[],keyFrames:[],trace:[],
      scope:'supplemental motion and capture only; not strict signoff'};
    report.rows.push(row);
    try{
      await resize(COMPACT);await changeTheme('chalkboard');
      await picker.selectOption(spec.id);
      assert.equal(await picker.inputValue(),spec.id);
      await page.waitForFunction(s=>{
        const f=window.__pfB4Closure.peek();
        return f?.state.scenario===s&&f.state.t===0;
      },spec.scenario);
      await settle();
      const initial=await peek();
      if(spec.targetMass!==undefined)assert.equal(Number(await page.getByTestId('param-slider-massRatio').inputValue()),spec.targetMass);
      if(spec.e!==undefined)assert.equal(Number(await page.getByTestId('param-slider-restitution').inputValue()),spec.e);
      assert.equal(await top.getByTestId('btn-play-pause').getAttribute('aria-label'),'运行');
      await still(row,spec,'initial',COMPACT,'studio','chalkboard',initial.state);
      await enter(initial.state);
      const play=full.getByTestId('btn-play-pause');
      assert.equal(await play.getAttribute('aria-label'),'运行');
      await page.evaluate(s=>window.__pfB4Closure.start(s),spec);
      let playbackError=null,pauseError=null;
      try{
        await play.click();
        await page.waitForFunction(()=>window.__pfB4Closure.ready(),null,{timeout:14000});
      }catch(e){playbackError=e;}
      // Atwood must stop through its own terminal event, not the test's Pause.
      try{
        await page.waitForFunction(()=>document.querySelector('[data-testid=fullscreen-controls] [data-testid=btn-play-pause]')
          ?.getAttribute('aria-label')==='运行',null,{timeout:1500});
      }catch(e){pauseError=e;}
      await settle();
      const trace=await page.evaluate(()=>window.__pfB4Closure.end());
      assert.ok(trace,'no actual monitor result');
      row.trace=trace.rows;
      row.streamWarning=trace.videoError??null;
      row.captureWallMsIncludingDrain=trace.wallDurationMs;
      for(const {name,png,view,criterion} of trace.captures){
        assert.equal(view.mode,'fullscreen');assert.equal(view.theme,'chalkboard');
        assert.deepEqual(view.viewport,COMPACT);assert.equal(view.dpr,1);
        const file=spec.id+'-live-'+name+'.png';
        const original=writePng(Buffer.from(png.split(',')[1],'base64'),file,view.backing);
        row.keyFrames.push({...original,phase:name,criterion,view,visual:annotate(view,spec)});
      }
      if(trace.video){
        const file=spec.id+'-live-canvas.webm',bytes=Buffer.from(trace.video.split(',')[1],'base64');
        assert.equal(bytes.subarray(0,4).toString('hex'),'1a45dfa3','must be native WebM recorder output');
        fs.writeFileSync(path.join(OUT,file),bytes);
        row.clip={file,bytes:bytes.length,sha256:hash(bytes),type:'video/webm',
          viewport:COMPACT,canvasBacking:trace.captures[0].view.backing,
          sampleIntervalS:[trace.rows[0]?.state.t,trace.rows.at(-1)?.state.t],
          timing:'native canvas stream; short initial/paused bracketing'};
      }
      if(playbackError||pauseError)throw playbackError||pauseError;
      const paused=await peek();
      await page.waitForTimeout(160);
      assert.deepEqual((await peek()).state,paused.state,'play control did not freeze');
      requireFrames(row,spec,trace,paused.state);
      await still(row,spec,'paused-result',COMPACT,'fullscreen','chalkboard',paused.state);
      await exit(paused.state);
      await page.waitForFunction(t=>{
        const o=window.__pfB4Closure.peek();return o&&o.clock!==null&&Math.abs(o.clock-t)<=.011;
      },paused.state.t);
      await still(row,spec,'paused-result',COMPACT,'studio','chalkboard',paused.state);
      if(spec.kind==='atwood'){
        // High-risk compact-to-4K terminal layout, not a Cartesian rerun.
        for(const viewport of [[1920,1080],[2560,1440],[3840,2160]]){
          await resize(viewport);
          await still(row,spec,'terminal-layout',viewport,'studio','chalkboard',paused.state);
          await enter(paused.state);
          await still(row,spec,'terminal-layout',viewport,'fullscreen','chalkboard',paused.state);
          await exit(paused.state);
        }
        await changeTheme('projector');
        const large=[3840,2160];
        await enter(paused.state);
        await still(row,spec,'terminal-projection',large,'fullscreen','projector',paused.state);
        await exit(paused.state);
        await resize(COMPACT);await changeTheme('chalkboard');await representativeControls(row,spec);
      }
      if(spec.kind==='incline'){
        const projector=[1920,1080];
        await resize(projector);await changeTheme('projector');
        await enter(paused.state);
        await still(row,spec,'after-transfer-projection',projector,'fullscreen','projector',paused.state);
        await exit(paused.state);
      }
      row.status='CAPTURE_COMPLETE_NOT_REVIEWED';
    }catch(e){
      row.status='CAPTURE_INCOMPLETE';row.error=String(e?.stack??e);
      report.errors.push({preset:spec.id,error:row.error});
      await page.reload({waitUntil:'domcontentloaded'});
      if(await page.getByTestId('btn-exit-fullscreen-speech').isVisible())await page.getByTestId('btn-exit-fullscreen-speech').click();
      await picker.waitFor({state:'visible'});
    }
  }
  report.reviewGaps={
    visualHolds:report.rows.flatMap(r=>[...r.stills,...r.keyFrames].filter(f=>f.visual.blockers.length)
      .map(f=>({file:f.file,blockers:f.visual.blockers}))),
    sizeOverlapProxies:report.rows.flatMap(r=>[...r.stills,...r.keyFrames]
      .filter(f=>f.visual.hints.length).map(f=>({file:f.file,hints:f.visual.hints}))),
    liveClipsMissing:report.rows.filter(r=>!r.clip).map(r=>r.preset),
    manualReview:'NOT_RUN; exact clips and PNGs, all untested controls and hardware remain independent'
  };
  assert.equal(report.rows.length,selected.length);
  assert.deepEqual(report.pageErrors,[]);assert.deepEqual(report.externalRequests,[]);
  if(report.errors.length)throw Error('One or more B4 capture rows are incomplete; see receipt');
  report.status=report.reviewGaps.visualHolds.length||report.reviewGaps.sizeOverlapProxies.length||report.reviewGaps.liveClipsMissing.length
    ?'CAPTURE_COMPLETE_WITH_OPEN_VISUAL_GAPS_NOT_STRICT':'CAPTURE_COMPLETE_NOT_REVIEWED_NOT_STRICT';
}catch(e){
  report.status='CAPTURE_INCOMPLETE_NOT_STRICT';
  report.errors.push({error:String(e?.stack??e)});process.exitCode=1;
}finally{
  fs.writeFileSync(path.join(OUT,'report.json'),JSON.stringify(report,null,2)+'\n');
  try{await browser?.close();}finally{if(server)await new Promise(resolve=>server.close(resolve));}
}
