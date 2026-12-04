import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';

const source='a9160add490c09fbf74e3e0fc2fbc1e208740469',stageBlob='3755de7ffb861ff30b1ee20e0e3ceaf2a18b9360';
const script='scripts/requalification-m11-bob-studio-fit-native.mjs';
const workflow='.github/workflows/v4-m11-bob-studio-fit-native.yml';
const model='mech-shm-resonance',id='large-angle-nonisochronous',L=1.2,angle=Math.PI/3;
const exactTests=['simulations/mech-shm-resonance/bobStudioFit.test.ts','simulations/mech-shm-resonance/followCardLayout.test.ts'];
const out='artifacts/requalification-m11-bob-studio-fit',dist='apps/web/dist',stamp='t02-build-provenance.json';
const old={
  source:'dd95a63645af2fd126f64b39b509a22f4555ae76',run:47279017353,artifact:15813844191,
  zip:'009576c2fb814438d096d2ebbc1a3b1d916399a5a10e44bce148c904f5650f40',entries:20,
  report:'cc1bb51215ab88141b75dffea07ee824d53628ab553543835d73260a869f1327',
  rawCross:'864abd784f17597d86d371e1efe2f7df4ff90c1473284144062be36052267645',
  image:'m11-60-live-first-downward-canvas-raw.png',size:[1232,672],
  initialRod:177.408,pivot:{x:545.0930247474489,y:-36.26241216611993},bob:{x:542.08,y:141.12},topNeutralPixels:2,
  analyticDown:.5898897432866513,bracket:[.5874999999999986,.5958333333333319],
  scope:'Archived prior Bob composition HOLD and independently proven first segment. No tall Story, Ground, motion cycle or video replay.'
};
const fonts={
  run:'47230312704',artifact:'15785562503',zip:'733c9bfd5a33f2de819501d80cfa597baf5ca3d2e46ec0a31cfb6bc34c245254',
  ttc:'b76b0433203017ca80401b2ee0dd69350349871c4b19d504c34dbdd80541690a'
};
const hash=b=>createHash('sha256').update(b).digest('hex');
const git=(...args)=>execFileSync('git',args,{encoding:'utf8'}).trim();
const need=(k,re=/^\S+$/)=>{const v=process.env[k];assert.ok(v&&re.test(v),'Missing authentic '+k);return v;};
const near=(a,b,tol,msg)=>assert.ok(Number.isFinite(a)&&Number.isFinite(b)&&Math.abs(a-b)<=tol,msg+': '+a+' / '+b);
function proveInputs(){
  const head=git('rev-parse','HEAD');assert.equal(head,need('GITHUB_SHA',/^[a-f0-9]{40}$/));
  assert.equal(git('merge-base',source,head),source);
  assert.deepEqual(git('diff','--name-only',source,head).split('\n').sort(),[script,workflow].sort(),'Only isolated test files may differ');
  for(const name of [script,workflow,'scripts/visual-audit.mjs','scripts/presentation-renderer-audit.mjs'])
    assert.deepEqual(fs.readFileSync(name),execFileSync('git',['show',head+':'+name]),'Actual checked out code diverged '+name);
  assert.equal(git('rev-parse',source+':apps/web/src/components/SimulationStage.tsx'),stageBlob);
  assert.equal(git('rev-parse',source+':simulations/mech-shm-resonance/plugin.ts'),'8699a1797e8151256e9705a87c4dd7202ec06b54');
  assert.equal(git('rev-parse',source+':simulations/mech-shm-resonance/bobStudioFit.ts'),'f22b747612108d5cd10f99d1eeea7f20766768b0');
  assert.equal(git('rev-parse',source+':simulations/mech-shm-resonance/bobStudioFit.test.ts'),'57da9656e0feb4f06dce155b4625f950c6060eb6');
  const receipt=JSON.parse(fs.readFileSync(path.join(out,'rehydrated-inputs.json'),'utf8'));
  const run=need('GITHUB_RUN_ID',/^[1-9]\d+$/);
  assert.equal(receipt.source,source);assert.equal(String(receipt.dist.workflow_run.id),run);
  assert.equal(receipt.dist.workflow_run.head_sha,head);
  assert.equal(receipt.dist.name,'m11-bob-studio-fit-exact-dist');
  const zip=hash(fs.readFileSync(need('M11_EXACT_DIST_ZIP')));assert.equal(receipt.dist.digest,'sha256:'+zip);
  const stampRaw=fs.readFileSync(path.join(dist,stamp)), stampJson=JSON.parse(stampRaw);
  assert.deepEqual(stampRaw,fs.readFileSync(path.join(out,'build','provenance.json')));
  assert.equal(stampJson.source,source);assert.equal(stampJson.run,run);
  assert.ok(stampJson.entryGzipBytes<350*1024&&stampJson.entryGzipBytes>0);
  const entries=d=>fs.readdirSync(d,{withFileTypes:true}).sort((a,b)=>a.name<b.name?-1:a.name>b.name?1:0).flatMap(v=>{
    const p=path.join(d,v.name);assert.ok(v.isDirectory()||v.isFile());
    return v.isDirectory()?entries(p):v.name===stamp?[]:[[path.relative(dist,p),hash(fs.readFileSync(p))]];
  });
  const tree=entries(dist);assert.equal(tree.length,stampJson.files);
  assert.equal(hash(JSON.stringify(tree)),stampJson.distSha256);
  assert.equal(hash(fs.readFileSync(path.join(dist,'index.html'))),stampJson.indexSha256);
  assert.equal(receipt.fonts.digest,'sha256:'+fonts.zip);
  assert.equal(String(receipt.fonts.workflow_run.id),fonts.run);assert.equal(String(receipt.fonts.id),fonts.artifact);
  assert.equal(hash(fs.readFileSync(need('M11_FONTS_ZIP'))),fonts.zip);
  assert.equal(hash(fs.readFileSync(need('M11_FONT_PATH'))),fonts.ttc);
  assert.equal(receipt.baseline.digest,'sha256:'+old.zip);
  assert.equal(String(receipt.baseline.workflow_run.id),String(old.run));assert.equal(receipt.baseline.id,old.artifact);
  assert.equal(hash(fs.readFileSync(need('M11_OLD_ZIP'))),old.zip);
  const earlierImage=fs.readFileSync(path.join(out,'prior-1280-crossing-original.png'));
  assert.equal(hash(earlierImage),old.rawCross);
  assert.deepEqual(png(earlierImage),old.size);
  return {head,source,run,dist:receipt.dist,verifiedZipSha256:zip,files:tree.length,stampSha256:hash(stampRaw),stamp:stampJson,exactTests};
}

function install(){
  const test=id=>document.querySelector('[data-testid="'+id+'"]'),canvas=()=>test('simulation-canvas');
  const transport=()=>(test('fullscreen-controls')||test('topbar'))?.querySelector('[data-testid="btn-play-pause"]');
  const play=()=>transport()?.getAttribute('aria-label');
  const rect=e=>e?.getBoundingClientRect().toJSON()??null,frames=new WeakMap(),inputs=[];
  const point=(m,x,y)=>({x:m.a*x+m.c*y+m.e,y:m.b*x+m.d*y+m.f});
  const box=(m,x,y,w,h)=>{
    const q=[point(m,x,y),point(m,x+w,y),point(m,x,y+h),point(m,x+w,y+h)];
    return {left:Math.min(...q.map(p=>p.x)),top:Math.min(...q.map(p=>p.y)),
      right:Math.max(...q.map(p=>p.x)),bottom:Math.max(...q.map(p=>p.y))};
  };
  const wire=(a,b,e=.003)=>Math.abs(a-b)<=e;
  const css=s=>String(s).toLowerCase().replace(/\s+/g,'');
  const ink=s=>['#e2e8f0','rgb(226,232,240)','rgba(226,232,240,1)'].includes(css(s));
  const lime=s=>['#4ade80','rgb(74,222,128)','rgba(74,222,128,1)'].includes(css(s));
  const blue=s=>['#38bdf8','rgb(56,189,248)','rgba(56,189,248,1)'].includes(css(s));
  const pink=s=>['#f472b6','rgb(244,114,182)','rgba(244,114,182,1)'].includes(css(s));
  const arc=(m,x,y,r)=>({...point(m,x,y),r:r*Math.hypot(m.a,m.b)});
  const proto=CanvasRenderingContext2D.prototype;
  let serial=0,watch=null;
  for(const name of ['fillRect','beginPath','moveTo','lineTo','roundRect','arc','fill','stroke','fillText']){
    const native=proto[name];
    proto[name]=function(...args){
      const c=this.canvas,[x,y,a,b,e]=args;
      if(c?.dataset?.testid==='simulation-canvas'&&test('app-shell')?.dataset.modelId==='mech-shm-resonance'){
        const m=this.getTransform();
        if(name==='fillRect'&&x===0&&y===0&&Math.abs(m.a*a-c.width)<2&&Math.abs(m.d*b-c.height)<2){
          frames.set(c,{serial:++serial,pts:[],texts:{},mark:1+Math.max(0,Math.min(.56,(Math.min(c.clientWidth/1600,c.clientHeight/850)-1)*.4))});
        }
        const f=frames.get(c);
        if(f){
          if(name==='beginPath'){f.pts=[];f.lastArc=null;}
          if((name==='moveTo'||name==='lineTo')&&f.pts.length<=2)f.pts.push(point(m,x,y));
          if(name==='arc'&&b===0&&wire(e,2*Math.PI,.00001))f.lastArc={...arc(m,x,y,a),radius:a};
          if(name==='roundRect'&&a===238&&b===184)f.card=box(m,x,y,a,b);
          if(name==='roundRect'&&x===12&&b===22&&e===6)f.lastLock=box(m,x,y,a,b);
          if(name==='fill'&&f.lastArc&&args.length===0){
            if(blue(this.shadowColor)&&typeof this.fillStyle==='object')f.bob=f.lastArc;
            if(ink(this.fillStyle)&&wire(f.lastArc.radius,4*f.mark,.12))f.pivot=f.lastArc;
            if(lime(this.fillStyle)&&f.lastArc.radius===4)f.referencePoint=f.lastArc;
            if(lime(this.fillStyle)&&f.lastArc.radius===3)f.projection=f.lastArc;
          }
          if(name==='stroke'&&!args.length){
            if(!f.support&&f.pts.length===2&&css(this.strokeStyle)==='#94a3b8'&&wire(this.lineWidth,3*f.mark,.035)&&
              Math.abs(f.pts[0].y-f.pts[1].y)<.05&&Math.abs(f.pts[0].x-f.pts[1].x)>30)
              f.support=f.pts.slice();
            if(f.pts.length===2&&ink(this.strokeStyle)&&wire(this.lineWidth,2.2*f.mark,.035))f.rod=f.pts.slice();
            if(f.pts.length===2&&pink(this.strokeStyle)&&wire(this.lineWidth,1.6)&&this.getLineDash().length)f.ghost=f.pts.slice();
            if(lime(this.strokeStyle)&&f.lastArc?.radius===48)f.reference=f.lastArc;
          }
          if(name==='fillText'){
            const text=String(x);
            const key=text.startsWith('理想刚性杆')?'rod':text.startsWith('线性参考圆')?'card':
              text.startsWith('A = ')?'amplitude':text.startsWith('X = Lθlin')?'projection':text.startsWith('随动参考系锁定: ')?'lock':/^θ₀=\d+°$/.test(text)?'handle':null;
            if(key){
              const dim=this.measureText(text);
              if(key==='lock')f.lock=f.lastLock;
              f.texts[key]={text,font:this.font,backingFontPx:Number(this.font.match(/([\d.]+)px/)?.[1])*Math.hypot(m.a,m.b),ink:box(m,y-dim.actualBoundingBoxLeft,a-dim.actualBoundingBoxAscent,
                dim.actualBoundingBoxLeft+dim.actualBoundingBoxRight,dim.actualBoundingBoxAscent+dim.actualBoundingBoxDescent)};
            }
          }
        }
      }
      return native.apply(this,args);
    };
  }
  const acceptInput=new Set(['btn-tools-menu','select-reference-frame','btn-fullscreen-speech',
    'preset-select','btn-play-pause','btn-reset','btn-step']);
  for(const type of ['click','keydown','input','change'])document.addEventListener(type,e=>{
    const item=e.target?.closest?.('button,select'),id=item?.getAttribute('aria-label')==='播放倍速'?'trusted-speed':item?.dataset.testid??null;
    if(!item||(id!=='trusted-speed'&&!acceptInput.has(id)))return;
    inputs.push({type,id,label:item.getAttribute('aria-label'),key:e.key??null,
      value:item instanceof HTMLSelectElement?item.value:null,trusted:e.isTrusted,at:performance.now()});
  },true);
  function peek(){
    const c=canvas(),p=c&&frames.get(c),s=c?.dataset.shmRendered;
    if(!p||!s||!p.rod||!p.support||!p.pivot||!p.bob||!p.ghost||!p.card||!p.reference||!p.referencePoint||!p.projection)return null;
    return {serial:p.serial,at:performance.now(),size:[c.width,c.height],canvas:rect(c),
      viewport:[innerWidth,innerHeight,devicePixelRatio],theme:document.documentElement.dataset.theme,play:play(),
      state:JSON.parse(s),bob:p.bob,pivot:p.pivot,rod:p.rod,support:p.support,ghost:p.ghost,card:p.card,
      reference:p.reference,referencePoint:p.referencePoint,projection:p.projection,texts:p.texts,lock:p.lock??null,
      receipt:c.dataset.m11FollowCardLayout?JSON.parse(c.dataset.m11FollowCardLayout):null,
      chrome:Object.fromEntries(['topbar','tools-menu','stage-tool-dock','right-control-panel','floating-scope-dock','btn-expand-oscilloscope','left-catalog-sidebar','fullscreen-title','fullscreen-formula','fullscreen-controls','story-hud','story-caption']
        .map(id=>[id,rect(test(id))]).filter(([,b])=>b&&b.width>0&&b.height>0))};
  }

  function arm(){
    const c=canvas(),initial=peek();
    if(watch||!initial||initial.state.t!==0||initial.play!=='运行'||!initial.lock)throw Error('Actual exact paused Bob pose missing');
    const r={c,initial,frames:[],cross:null,error:null};watch=r;
    const obs=new MutationObserver(()=>{
      if(r.error||r.cross)return;
      try{
        const f=peek();
        if(!f||canvas()!==c)throw Error('Lost real Bob Canvas after Play');
        const prior=r.frames.at(-1)??r.initial;
        if(f.state.t===prior.state.t)return;
        if(f.play!=='暂停'||f.state.t<=prior.state.t||f.state.t>.85||r.frames.length>=115)
          throw Error('Actual live first-cross advance outside verified range');
        r.frames.push(f);
        if(prior.state.thetaRad>0&&f.state.thetaRad<=0&&f.state.omega<0)
          r.cross={before:prior.state.t,after:f.state.t,frame:f,original:c.toDataURL('image/png')};
      }catch(e){r.error=String(e.stack??e);}
    });
    obs.observe(c,{attributes:true,attributeFilter:['data-shm-rendered']});r.obs=obs;
  }
  function stop(){
    if(!watch)return null;
    const {obs,c,...data}=watch;obs.disconnect();watch=null;
    return {...data,final:peek()};
  }
  window.__pfM11Follow={peek,inputs,arm,stop,status:()=>({cross:!!watch?.cross,error:watch?.error??null,actualFrames:watch?.frames.length??0})};
}

const get=(p,id)=>p.getByTestId(id),peek=p=>p.evaluate(()=>window.__pfM11Follow.peek());
const until=(p,fn,arg,timeout=10000)=>p.waitForFunction(fn,arg,{timeout});
const settle=p=>p.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);});
const journal=p=>p.evaluate(()=>window.__pfM11Follow.inputs.slice());
const wire=f=>{const {at,serial,...s}=f;return s;};
const width=r=>r.right-r.left;
const height=r=>r.bottom-r.top;
const dist2=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
const gap=(a,b)=>Math.max(b.left-a.right,a.left-b.right,b.top-a.bottom,a.top-b.bottom);
const inside=(a,b,tol=1e-6)=>a.left>=b.left-tol&&a.right<=b.right+tol&&a.top>=b.top-tol&&a.bottom<=b.bottom+tol;
const pad=(r,v)=>({left:r.left-v,right:r.right+v,top:r.top-v,bottom:r.bottom+v});
const disc=(c,r)=>pad({left:c.x,right:c.x,top:c.y,bottom:c.y},r);
const lineBox=(p,q,r)=>pad({left:Math.min(p.x,q.x),right:Math.max(p.x,q.x),top:Math.min(p.y,q.y),bottom:Math.max(p.y,q.y)},r);
const union=all=>({left:Math.min(...all.map(b=>b.left)),right:Math.max(...all.map(b=>b.right)),
  top:Math.min(...all.map(b=>b.top)),bottom:Math.max(...all.map(b=>b.bottom))});

function identity(f,zero=false){
  const d=f?.state;assert.ok(d?.mode==='pendulum-compare'&&f.theme==='chalkboard','Actual 2D M11 classroom mode missing');
  assert.equal(d.initialAngleDeg,60);assert.equal(d.lengthL,L);assert.equal(d.gravityG,9.8);
  assert.equal(d.dampingGamma,0);assert.equal(d.driveAccelAmp,0);
  assert.ok(f.lock&&f.receipt?.painted&&f.texts.lock?.text.startsWith('随动参考系锁定: '),'Actual Bob observation lock/readout absent');
  if(zero){
    assert.equal(d.t,0);assert.equal(f.play,'运行');
    near(d.thetaRad,angle,1e-8,'Actual release angle');near(d.thetaLinearRad,angle,1e-8,'Actual release comparator');
    near(d.omega,0,1e-8,'Actual release rest');
  }
}
function geometry(f,view){
  identity(f);assert.deepEqual(f.viewport,view);
  const [w,h,dpr]=view,c=f.canvas,sx=c.width/f.size[0],sy=c.height/f.size[1];
  near(sx,1/dpr,1e-5,'Actual screen/backing x');near(sy,1/dpr,1e-5,'Actual screen/backing y');
  const point=(q)=>({x:c.left+sx*q.x,y:c.top+sy*q.y,r:(q.r??0)*sx});
  const rect=(b)=>({left:c.left+sx*b.left,right:c.left+sx*b.right,top:c.top+sy*b.top,bottom:c.top+sy*b.bottom});
  const cssR=(b)=>({left:c.left+b.left,right:c.left+b.right,top:c.top+b.top,bottom:c.top+b.bottom});
  const bob=point(f.bob),pivot=point(f.pivot),ghost=point(f.ghost[1]),rod=dist2(bob,pivot),ppm=rod/L;
  const card=rect(f.card),lock=rect(f.lock),support=f.support.map(point),rodEnds=f.rod.map(point),refDot=point(f.referencePoint);
  const labels=Object.fromEntries(Object.entries(f.texts).map(([k,v])=>[k,{...v,fontPx:v.backingFontPx*sx,ink:rect(v.ink)}]));
  assert.ok(labels.rod&&labels.card&&labels.amplitude&&labels.projection&&labels.lock,'Actual caption glyphs missing');
  const safe={left:Math.max(0,c.left),right:Math.min(w,c.right),top:Math.max(0,c.top),bottom:Math.min(h,c.bottom)};
  return {bob,pivot,rod,ppm,ghost,card,lock,support,rodEnds,refDot,labels,safe,chrome:f.chrome,
    receipt:f.receipt,reportedRig:f.receipt.rig?cssR(f.receipt.rig):null,reportedCard:cssR(f.receipt.rect),canvas:c,
    viewport:view,rodStroke:lineBox(rodEnds[0],rodEnds[1],1.25)};
}
function physicalSweep(g){
  // Reuse the independently verified free/comparison amplitude bound.
  // Real Bob stays at the fixed anchor; moving pivot and changing linear
  // ghost are conservatively enveloped about that same observed anchor.
  const R=g.rod,A=R*Math.sin(angle),C=R*(1-Math.cos(angle)),bx=g.bob.x,by=g.bob.y;
  const beam=Math.max(...g.support.map(p=>Math.abs(p.x-g.pivot.x)));
  const label=g.labels.rod.ink;
  const labelL=g.pivot.x-label.left,labelR=label.right-g.pivot.x;
  const labelTop=g.pivot.y-label.top,labelBottom=g.pivot.y-label.bottom;
  const ghostR=Math.max(4,.08*g.ppm)+1.25;
  return union([
    pad({left:bx-A-beam,right:bx+A+beam,top:by-R,bottom:by-R*Math.cos(angle)},1.5),
    pad({left:bx-A-labelL,right:bx+A+labelR,top:by-R-labelTop,bottom:by-R*Math.cos(angle)-labelBottom},1),
    pad({left:bx-A,right:bx+A,top:by-R,bottom:by+C+.18*g.ppm},1),
    {left:bx-2*A-ghostR,right:bx+2*A+ghostR,top:by-C-ghostR,bottom:by+C+ghostR},
    disc(g.bob,g.bob.r+1),
  ]);
}
function geometryProof(f,view,initial,lane){
  const g=geometry(f,view),d=f.state;
  assert.equal(g.receipt.status,lane);assert.ok(g.reportedRig&&g.receipt.anchor);
  assert.ok(g.receipt.clearance>=11.9,'Actual planner provided no padded card lane');
  const expectedLocal={x:g.bob.x-g.canvas.left,y:g.bob.y-g.canvas.top};
  near(g.receipt.anchor.x,expectedLocal.x,.25,'Planner anchor matches actual painted Bob x');
  near(g.receipt.anchor.y,expectedLocal.y,.25,'Planner anchor matches actual painted Bob y');
  near(g.receipt.anchor.ppm,g.ppm,.20,'Actual rigid scale matches planned uniform projection');
  for(const k of ['left','top','right','bottom'])near(g.reportedCard[k],g.card[k],.20,'Reported versus painted HUD card '+k);
  near(dist2(g.rodEnds[0],g.pivot),0,.15,'Actual white rod starts on native pivot');
  near(dist2(g.rodEnds[1],g.bob),0,.15,'Actual white rod ends on true followed bob');
  near(g.bob.x-g.pivot.x,g.rod*Math.sin(d.thetaRad),.25,'True signed nonlinear geometry x');
  near(g.bob.y-g.pivot.y,g.rod*Math.cos(d.thetaRad),.25,'True signed nonlinear geometry y');
  near(g.ghost.x-g.pivot.x,g.rod*Math.sin(d.thetaLinearRad),.25,'Actual separate linear comparison x');
  near(g.ghost.y-g.pivot.y,g.rod*Math.cos(d.thetaLinearRad),.25,'Actual separate linear comparison y');
  assert.ok(g.rod>=100&&g.labels.amplitude.fontPx>=9.28&&g.labels.projection.fontPx>=9.28,'No tiny rig or card pass');
  assert.ok(g.labels.card.text.includes('归一化'),'The separate teaching card must not masquerade as apparatus');
  assert.ok(g.labels.amplitude.text.includes((L*angle).toFixed(3)+' m'));
  assert.ok(g.labels.projection.text.includes((L*d.thetaLinearRad).toFixed(3)+' m'),'Visible card number did not track actual linear comparator');
  const ink={
    support:lineBox(g.support[0],g.support[1],1.6),pivot:disc(g.pivot,g.pivot.r+.5),rod:g.rodStroke,bob:disc(g.bob,g.bob.r+1),
    ghost:disc(g.ghost,Math.max(4,.08*g.ppm)+1.25),geometryLabel:g.labels.rod.ink,card:pad(g.card,1),lock:g.lock,
  };
  for(const k of ['card','amplitude','projection'])assert.ok(inside(g.labels[k].ink,g.card),'Actual card ink leaves card: '+k);
  const clearance={};
  for(const [name,b] of Object.entries(ink)){
    assert.ok(inside(b,g.safe),'Actual '+name+' clips viewport: '+JSON.stringify({b,safe:g.safe,d}));
    clearance[name]={};
    for(const [ch,r] of Object.entries(g.chrome)){
      if(ch==='tools-menu')continue;
      const v=gap(b,r);clearance[name][ch]=v;
      assert.ok(v>=.5,'Actual '+name+' clashes with '+ch+': '+v+' CSS');
    }
    if(name!=='card'&&name!=='lock'){
      assert.ok(gap(b,g.card)>=10,'Real rig ink meets the separate card: '+name);
      assert.ok(gap(b,g.lock)>=.5,'Real rig ink meets the active lock badge: '+name);
    }
  }
  const sweep=physicalSweep(g);
  assert.ok(inside(sweep,g.safe),'Independent conservative analytic sweep leaves actual canvas');
  assert.ok(gap(sweep,g.card)>=10,'Independent physical sweep is not separate from actual card');
  if(initial){
    near(dist2(g.bob,initial.bob),0,.60,'True followed bob moves within fixed camera');
    near(g.rod,initial.rod,.27,'World length changed after initial Bob paint');
    for(const k of ['left','top','right','bottom'])near(g.card[k],initial.card[k],.25,'Card drifts during true motion '+k);
  }
  return {...g,ink,clearance,sweep,sweepCardClearance:gap(sweep,g.card)};
}

function png(b){
  assert.equal(b.subarray(0,8).toString('hex'),'89504e470d0a1a0a');
  assert.equal(b.subarray(12,16).toString('ascii'),'IHDR');
  return [b.readUInt32BE(16),b.readUInt32BE(20)];
}
function evidence(row,name,bytes,desc,dims){
  const file=name+'.png',size=png(bytes);
  const v={file,sha256:hash(bytes),size,bytes:bytes.length,desc};
  fs.writeFileSync(path.join(out,file),bytes);row.files.push(v);
  assert.deepEqual(size,dims,'Native original bitmap dims differ: '+name);
  return v;
}
const shift=(p,c)=>({x:p.x-c.left,y:p.y-c.top});
const shiftRect=(p,c)=>({left:p.left-c.left,right:p.right-c.left,top:p.top-c.top,bottom:p.bottom-c.top});
function probeRegions(g,onCanvas,dims){
  const {canvas:c,viewport}=g,dpr=viewport[2],c0=onCanvas?c:{left:0,top:0};
  const rod={x:g.pivot.x+.43*(g.bob.x-g.pivot.x),y:g.pivot.y+.43*(g.bob.y-g.pivot.y)};
  const support={x:(g.pivot.x+g.support[0].x)/2,y:g.pivot.y};
  const x=[
    ['pivot','neutral',disc(g.pivot,2.5),4],['support','neutral',disc(support,2.4),4],
    ['rod','neutral',disc(rod,2.2),3],['bob','sky',disc(g.bob,.44*g.bob.r),4],
    ['geometryLabel','neutral',g.labels.rod.ink,5],['lock','neutral',g.labels.lock.ink,5],
    ['referenceDot','green',disc(g.refDot,2.4),2],['card','neutral',g.labels.card.ink,5],
    ['amplitude','neutral',g.labels.amplitude.ink,4],['projection','neutral',g.labels.projection.ink,4],
  ];
  return x.map(([id,kind,b,min])=>{
    const l=shiftRect(b,c0);
    const native=[Math.max(0,Math.floor(l.left*dpr)-1),Math.max(0,Math.floor(l.top*dpr)-1),
      Math.min(dims[0],Math.ceil(l.right*dpr)+1),Math.min(dims[1],Math.ceil(l.bottom*dpr)+1)];
    return {id,kind,native,min};
  });
}
async function pixels(p,bytes,checks){
  return p.evaluate(async({encoded,checks})=>{
    const raw=Uint8Array.from(atob(encoded),c=>c.charCodeAt(0));
    const img=await createImageBitmap(new Blob([raw],{type:'image/png'}));
    const c=document.createElement('canvas');c.width=img.width;c.height=img.height;
    const ctx=c.getContext('2d',{willReadFrequently:true});ctx.drawImage(img,0,0);img.close();
    const predicates={
      neutral:(r,g,b)=>Math.min(r,g,b)>=137&&Math.max(r,g,b)-Math.min(r,g,b)<=70,
      sky:(r,g,b)=>b>145&&g>100&&b-r>40&&g-r>27,
      green:(r,g,b)=>g>125&&g-r>35&&g-b>21,
    };
    return checks.map(row=>{
      const [x,y,r,q]=row.native;
      if(x<0||y<0||r>c.width||q>c.height||x>=r||y>=q)throw Error('Invalid native original ROI '+row.id);
      const px=ctx.getImageData(x,y,r-x,q-y).data;let count=0;
      for(let i=0;i<px.length;i+=4)if(px[i+3]===255&&predicates[row.kind](px[i],px[i+1],px[i+2]))count++;
      return {...row,count};
    });
  },{encoded:bytes.toString('base64'),checks});
}
function requirePixels(ink){
  assert.equal(ink.length,10);
  for(const item of ink)assert.ok(item.count>=item.min,'Actual native PNG lacks corroborating '+item.id+' ink');
}
async function still(p,row,file,view){
  const before=await peek(p);
  const raw=await p.screenshot({scale:'device',caret:'initial'});
  const [w,h,dpr]=view;
  const v=evidence(row,file,raw,'Composited unchanged native Playwright device PNG',[w*dpr,h*dpr]);
  const after=await peek(p);
  row.still={before,after,v};
  return {before,after,raw,v};
}

async function enroll(p,host,row,half){
  p.setDefaultTimeout(10000);
  p.on('pageerror',e=>row.errors.push(String(e)));
  p.on('console',m=>{if(row.console.length<40)row.console.push([m.type(),m.text().slice(0,1000)]);});
  await p.route('**/*',r=>{
    const u=new URL(r.request().url());
    if(u.origin===host.origin||u.protocol==='blob:'||u.protocol==='data:')return r.continue();
    row.external.push(u.origin+u.pathname);return r.abort();
  });
  await p.addInitScript(install);
  await p.goto(host.origin+'/PhysForge/?model='+model,{waitUntil:'domcontentloaded'});
  await until(p,()=>window.__pfM11Follow.peek()?.state.mode==='pendulum-compare');
  assert.equal(await p.locator('html').getAttribute('data-theme'),'chalkboard');
  const pick=get(p,'preset-select'),opts=await pick.locator('option[value]:not([value=""])').evaluateAll(o=>o.map(x=>x.value));
  assert.deepEqual(opts.slice(0,2),['small-angle-pendulum-reference',id],'Known actual keyboard adjacency');
  if(await pick.inputValue()!==opts[0])await pick.press('Home');
  await pick.press('ArrowDown');
  await until(p,k=>document.querySelector('[data-testid="preset-select"]')?.value===k&&
    window.__pfM11Follow.peek()?.state.t===0&&window.__pfM11Follow.peek().state.initialAngleDeg===60,id);
  row.selected=await pick.inputValue();
  const top=get(p,'topbar'),play=top.getByTestId('btn-play-pause');
  if(half){
    const speed=top.getByRole('combobox',{name:'播放倍速',exact:true});
    const options=await speed.locator('option').evaluateAll(o=>o.map(x=>x.value));
    const i=options.indexOf(await speed.inputValue()),j=options.indexOf('0.5');
    assert.ok(i>=0&&j>=0&&i!==j);
    for(let k=0;k<Math.abs(i-j);k++)await speed.press(i>j?'ArrowUp':'ArrowDown');
    assert.equal(await speed.inputValue(),'0.5');row.actualRate=Number(await speed.inputValue());
  }
  const tools=get(p,'btn-tools-menu'),menu=get(p,'tools-menu'),select=menu.getByTestId('select-reference-frame');
  await tools.click();await menu.waitFor({state:'visible'});
  assert.equal(await select.inputValue(),'ground');await select.press('ArrowDown');
  await until(p,()=>document.querySelector('[data-testid="select-reference-frame"]')?.value==='shm-bob'&&
    window.__pfM11Follow.peek()?.lock&&window.__pfM11Follow.peek()?.receipt);
  await tools.click();await menu.waitFor({state:'hidden'});await settle(p);
  const original=await peek(p);
  identity(original,true);
  row.enteredBob={receipt:original.receipt,realPlayControl:await play.getAttribute('aria-label')};
  const inputs=await journal(p);
  assert.ok(inputs.some(e=>e.id==='preset-select'&&e.type==='change'&&e.trusted&&e.value===id));
  assert.ok(inputs.some(e=>e.id==='select-reference-frame'&&e.type==='change'&&e.trusted&&e.value==='shm-bob'));
  return {play,original};
}
const dataBytes=v=>Buffer.from(v.split(',')[1],'base64');
async function crossing(p,host,row,view){
  row.phase='actual-select-and-observe-1280-studio-bob';
  const {play,original}=await enroll(p,host,row,true);
  row.initial=original;
  row.phase='actual-half-speed-to-first-downward-only';
  let read,waitError=null;
  await p.evaluate(()=>window.__pfM11Follow.arm());
  try{
    await play.click();
    await until(p,()=>{
      const s=window.__pfM11Follow.status();return s.cross||s.error;
    },undefined,6500);
  }catch(e){waitError=String(e.stack??e);}
  finally{
    try{
      if(await play.getAttribute('aria-label')==='暂停')await play.click();
      await until(p,()=>window.__pfM11Follow.peek()?.play==='运行');
    }finally{read=await p.evaluate(()=>window.__pfM11Follow.stop());}
  }
  assert.ok(read,'No actual Bob transition archive');
  const cr=read.cross,trace=read.frames;
  row.transition={...read,cross:cr?{before:cr.before,after:cr.after,frame:cr.frame}:null,waitError};
  let raw=null;
  if(cr){
    raw=dataBytes(cr.original);
    row.crossOriginal=evidence(row,'bob-1280-native-first-downward-canvas',raw,
      'Native actual Canvas at first observed downward transition; not a reconstructed pose',cr.frame.size);
  }
  await settle(p);
  const observed=await still(p,row,'bob-1280-native-paused-after-first-downward',view);
  row.inputs=await journal(p);
  assert.ok(!waitError&&!read.error&&cr&&raw,waitError??read.error??'Exact first crossing was not observed');
  assert.deepEqual(wire(observed.before),wire(observed.after),'New visible 1280 pause changed through native capture');
  assert.equal(read.final?.play,'运行');
  assert.ok(observed.before.state.t>=cr.after&&observed.before.state.t<=cr.after+.14,'Actual trusted Pause was not immediately after the genuine crossing');
  assert.ok(trace.length>=24&&cr.before<=old.analyticDown&&cr.after>=old.analyticDown&&cr.after-cr.before<=.025,
    'Actual browser did not bracket the already accepted first-downward time');
  const delta=(trace.at(-1).state.t-trace[0].state.t)/((trace.at(-1).at-trace[0].at)/1000);
  assert.ok(delta>=.44&&delta<=.56,'Genuine playback pace incompatible with real 0.5× selector');
  const input=row.inputs.filter(e=>e.id==='btn-play-pause'&&e.type==='click');
  assert.deepEqual(input.map(e=>[e.label,e.trusted]),[['运行',true],['暂停',true]]);
  assert.ok(row.inputs.some(e=>e.id==='trusted-speed'&&e.type==='change'&&e.value==='0.5'&&e.trusted));
  assert.ok(!row.inputs.some(e=>e.type==='click'&&['btn-reset','btn-step','btn-fullscreen-speech'].includes(e.id)));
  row.live={firstDown:[cr.before,cr.after],actualRate:delta,states:trace.length};
  const a=geometryProof(original,view,null,'PLACED_FIXED_LEFT');
  const brokenOldPivot=old.pivot.y;
  const g=geometryProof(cr.frame,view,a,'PLACED_FIXED_LEFT');
  const paused=geometryProof(observed.before,view,a,'PLACED_FIXED_LEFT');
  row.crossGeo=g;row.pauseGeo=paused;
  near(g.rod,old.initialRod,.27,'1280 crossing geometry retains the old painted rod length');
  near(g.bob.x-g.canvas.left,old.bob.x,.60,'1280 retains prior locked horizontal Bob anchor');
  for(const k of ['left','top','right','bottom'])
    near(cr.frame.receipt.rect[k],{left:12,top:72,right:198.2784,bottom:216.013553}[k],.25,'1280 retains actual prior left-card locus '+k);
  {
    let t=0;
    for(const item of trace){
      assert.ok(item.state.t>t&&item.state.t-t<=.05,'Actual trace skipped a live crossing interval');t=item.state.t;
      geometryProof(item,view,a,'PLACED_FIXED_LEFT');
    }
  }
  const earlier=fs.readFileSync(path.join(out,'prior-1280-crossing-original.png'));
  const oldColumn=[{id:'earlierRodAtTop',kind:'neutral',native:[540,0,551,1],min:2}];
  const x=Math.floor(shift(g.pivot,g.canvas).x);
  const [before]=await pixels(p,earlier,oldColumn);
  const [after]=await pixels(p,raw,[{id:'newTopPixelAtActualRodX',kind:'neutral',native:[x-5,0,x+6,1],min:0}]);
  assert.equal(before.count,old.topNeutralPixels,'Exact archived held rod top-row ink not reproduced');
  assert.equal(after.count,0,'New actual rod still reaches the first Canvas row');
  const localPivot=g.pivot.y-g.canvas.top;
  assert.ok(localPivot>=35&&localPivot-brokenOldPivot>=65,'Actual crossing pivot was not elevated into a visibly interior lane');
  row.oldVersusNew={older:{original:old.rawCross,row:before,pivotCanvasY:brokenOldPivot},
    newer:{original:row.crossOriginal.sha256,row:after,pivotCanvasY:localPivot},rod:g.rod,
    compareScope:'Native first-downward crossing bracket only, sampled not a continuous playback proof.'};
  row.crossInk=await pixels(p,raw,probeRegions(g,true,png(raw)));requirePixels(row.crossInk);
  row.pauseInk=await pixels(p,observed.raw,probeRegions(paused,false,png(observed.raw)));requirePixels(row.pauseInk);
}
async function compact(p,host,row,view){
  row.phase='actual-select-and-observe-1024-paused-studio-bob';
  await enroll(p,host,row,false);
  row.phase='native-compact-studio-card-and-rig-t0-only';
  const {before,after,raw}=await still(p,row,'bob-1024x576-dpr2-native-studio-t0',view);
  row.inputs=await journal(p);
  identity(before,true);identity(after,true);
  assert.deepEqual(wire(before),wire(after),'Exact compact paused geometry changed around original still');
  assert.ok(!row.inputs.some(e=>e.type==='click'&&['btn-play-pause','btn-step','btn-reset','btn-fullscreen-speech'].includes(e.id)));
  const g=geometryProof(before,view,null,'PLACED_FIXED_BELOW');row.geometry=g;
  assert.ok(g.card.top>=g.sweep.bottom+10,'Actual compact chart not below the conservative full rig');
  row.ink=await pixels(p,raw,probeRegions(g,false,png(raw)));requirePixels(row.ink);
}

function selfTest(){
  const o={left:49,right:1280,top:49,bottom:720};
  assert.ok(!inside(disc({x:594.093,y:49+old.pivot.y},4),o));
  assert.ok(inside(disc({x:594.093,y:49+40},4),o));
  assert.equal(gap({left:2,right:7,top:2,bottom:7},{left:1,right:6,top:19,bottom:29}),12);
  assert.throws(()=>png(Buffer.alloc(24)));
  const p=Buffer.alloc(24);Buffer.from('89504e470d0a1a0a','hex').copy(p);p.write('IHDR',12);
  p.writeUInt32BE(2048,16);p.writeUInt32BE(1152,20);
  assert.deepEqual(png(p),[2048,1152]);
  assert.ok(old.bracket[0]<old.analyticDown&&old.analyticDown<old.bracket[1]);
  const page={getByTestId(k){return k;}};
  assert.equal(get(page,'select-reference-frame'),'select-reference-frame');
  assert.deepEqual(wire({at:1,serial:2,pose:'same'}),wire({at:20,serial:8,pose:'same'}));
  console.log('M11 Bob Studio guard fixtures passed. Not native/browser evidence.');
}
async function main(){
  fs.mkdirSync(out,{recursive:true});
  const report={source,status:'NOT_RUN',strict:false,old,fonts,checks:[],limits:[
    'One M11 educational 60-degree preset and actual 2D Studio Bob observation only.',
    '1280×720 DPR1 first downward sampled with real half-speed Play and actual Pause. New raw crossing and pause original only; no new WebM.',
    '1024×576 DPR2 held Bob Studio readout and physical rig only; no Play, Step, scrub, Ground evidence collection, reference beyond Bob, or Story.',
    'Earlier accepted tall Story, Ground, and native playback archived separately; no hardware, all themes, all viewports, strict-gate or release claim.'
  ]};
  let host,browser;
  try{
    report.build=proveInputs();
    const {launchBrowser,startDistServer}=await import('./visual-audit.mjs');
    host=await startDistServer();browser=await launchBrowser();report.browser=browser.version();
    for(const [name,view,fn] of [['cross-1280',[1280,720,1],crossing],['paused-compact-1024',[1024,576,2],compact]]){
      const row={name,view,status:'NOT_RUN',phase:'open-exact',files:[],errors:[],console:[],external:[]};report.checks.push(row);
      let p;
      try{
        const [width,height,deviceScaleFactor]=view;
        p=await browser.newPage({viewport:{width,height},deviceScaleFactor,locale:'zh-CN',serviceWorkers:'block'});
        await fn(p,host,row,view);assert.deepEqual(row.errors,[]);assert.deepEqual(row.external,[]);
        row.status='PASS_ONLY_SCOPED_NATIVE_STUDIO_WITNESS';row.phase='complete';
      }catch(e){
        row.status='HOLD_STUDIO_EXECUTION_OR_GEOMETRY';row.error=String(e.stack??e);
        if(p){row.actualAtFailure=await peek(p).catch(()=>null);row.inputs??=await journal(p).catch(()=>[]);}
      }finally{
        fs.writeFileSync(path.join(out,name+'-report.json'),JSON.stringify(row,null,2)+'\n');
        if(p)await p.close();
      }
    }
    report.status=report.checks.every(x=>x.status.startsWith('PASS_'))?'PASS_TWO_SCOPED_M11_STUDIO_WITNESSES_ONLY':'HOLD_SOME_M11_NATIVE_EVIDENCE_RETAINED';
    if(report.status.startsWith('HOLD'))process.exitCode=1;
  }catch(e){report.status='HOLD_OR_NOT_RUN';report.error=String(e.stack??e);process.exitCode=1;}
  finally{
    fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(report,null,2)+'\n');
    console.log(JSON.stringify({source,status:report.status,error:report.error,checks:report.checks.map(r=>({name:r.name,status:r.status,phase:r.phase,error:r.error}))}));
    if(browser)await browser.close();
    if(host)await new Promise(resolve=>host.server.close(resolve));
  }
}
if(process.argv.includes('--self-test'))selfTest();
else await main();
