import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {pathToFileURL} from 'node:url';

const pinFile=new URL('./requalification-m11-60-tall-bob-pins.json',import.meta.url);
const pins=JSON.parse(fs.readFileSync(pinFile,'utf8'));
const model='mech-shm-resonance',id='large-angle-nonisochronous';
const spec={id,angle:60,L:1.2,caption:'大角度非线性摆 vs 谐振幽灵摆 (60°)'};
const angle=spec.angle*Math.PI/180, Tdown=pins.historical.trueGroundCycle.firstDownwardAnalyticT;
const out=process.env.PF_M11_PROOF_OUT??'artifacts/requalification-m11-60-tall-bob';
let scope='m11-60';
const hash=b=>createHash('sha256').update(b).digest('hex');
const near=(a,b,tol,msg)=>assert.ok(Number.isFinite(a)&&Number.isFinite(b)&&Math.abs(a-b)<=tol,msg+': '+a+' vs '+b);
const env=name=>{const v=process.env[name];assert.ok(v,'Missing '+name);return v;};
function verifyDist(root){
  const stampFile=path.join(root,'t02-build-provenance.json'),raw=fs.readFileSync(stampFile),j=JSON.parse(raw);
  const walk=d=>fs.readdirSync(d,{withFileTypes:true}).sort((a,b)=>a.name<b.name?-1:a.name>b.name?1:0).flatMap(e=>{
    const p=path.join(d,e.name);
    if(e.isDirectory())return walk(p);
    assert.ok(e.isFile());
    return p===stampFile?[]:[[path.relative(root,p),hash(fs.readFileSync(p))]];
  });
  const files=walk(root),html=fs.readFileSync(path.join(root,'index.html'));
  assert.equal(hash(raw),pins.dist.stampSha256);assert.equal(files.length,pins.dist.files);
  assert.equal(hash(JSON.stringify(files)),pins.dist.treeSha256);assert.equal(hash(html),pins.dist.indexSha256);
  assert.deepEqual(j,{source:pins.product,run:String(pins.dist.run),indexSha256:pins.dist.indexSha256,distSha256:pins.dist.treeSha256,entryGzipBytes:pins.dist.entryGzipBytes});
  assert.match(html.toString(),/src="\/PhysForge\/assets\/index-[^"]+\.js"/);
  return j;
}

async function serve(root){
  const types={'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.mjs':'text/javascript; charset=utf-8','.js':'text/javascript; charset=utf-8','.json':'application/json; charset=utf-8','.svg':'image/svg+xml','.wasm':'application/wasm','.woff2':'font/woff2','.woff':'font/woff','.ttf':'font/ttf','.png':'image/png'};
  const server=http.createServer((req,res)=>{
    let p;
    try{p=decodeURIComponent(new URL(req.url,'http://127.0.0.1').pathname);}catch{res.writeHead(400).end();return;}
    const base='/PhysForge/';
    if(!p.startsWith(base)){res.writeHead(404).end();return;}
    const file=path.resolve(root,p.slice(base.length)||'index.html');
    if(!file.startsWith(root+path.sep)||!fs.existsSync(file)||!fs.statSync(file).isFile()){res.writeHead(404).end();return;}
    res.writeHead(200,{'content-type':types[path.extname(file)]??'application/octet-stream','cache-control':'no-store'});
    fs.createReadStream(file).pipe(res);
  });
  await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',resolve);});
  return {server,origin:'http://127.0.0.1:'+server.address().port};
}

// Native Canvas observer derived from the exact previous paused M11 witnesses; current source/paint stays intact.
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
  let serial=0,record=null;
  for(const name of ['fillRect','beginPath','moveTo','lineTo','roundRect','arc','fill','stroke','fillText']){
    const native=proto[name];
    proto[name]=function(...args){
      const c=this.canvas,[x,y,a,b,e]=args;
      if(c?.dataset?.testid==='simulation-canvas'&&test('app-shell')?.dataset.modelId==='mech-shm-resonance'){
        const m=this.getTransform();
        if(name==='fillRect'&&x===0&&y===0&&Math.abs(m.a*a-c.width)<2&&Math.abs(m.d*b-c.height)<2){
          frames.set(c,{serial:++serial,pts:[],texts:{},mark:1+Math.max(0,Math.min(.56,(Math.min(c.clientWidth/1600,c.clientHeight/850)-1)*.4))});
          if(record?.c===c&&record.rec.state==='recording'){record.track.requestFrame();if(play()==='运行')record.zeroPaints++;}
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
  const acceptInput=new Set(['btn-tools-menu','select-reference-frame','btn-fullscreen-speech','btn-toggle-story',
    'btn-exit-fullscreen-speech','preset-select','btn-play-pause','btn-reset','btn-step']);
  for(const type of ['click','keydown','input','change'])document.addEventListener(type,e=>{
    const item=e.target?.closest?.('button,select'),id=item?.getAttribute('aria-label')==='播放倍速'?'trusted-speed':item?.dataset.testid??null;
    if(!item||(id!=='trusted-speed'&&!acceptInput.has(id)&&!item.closest('[data-testid="story-hud"],[data-testid="story-blackout"]')))return;
    inputs.push({type,id,label:item.getAttribute('aria-label'),key:e.key??null,
      value:item instanceof HTMLSelectElement?item.value:null,trusted:e.isTrusted,at:performance.now()});
  },true);
  function peek(){
    const c=canvas(),p=c&&frames.get(c),s=c?.dataset.shmRendered;
    if(!p||!s||!p.rod||!p.pivot||!p.bob||!p.ghost||!p.card||!p.reference||!p.referencePoint||!p.projection)return null;
    return {serial:p.serial,at:performance.now(),size:[c.width,c.height],canvas:rect(c),
      viewport:[innerWidth,innerHeight,devicePixelRatio],theme:document.documentElement.dataset.theme,play:play(),
      state:JSON.parse(s),bob:p.bob,pivot:p.pivot,rod:p.rod,ghost:p.ghost,card:p.card,
      reference:p.reference,referencePoint:p.referencePoint,projection:p.projection,texts:p.texts,lock:p.lock??null,
      receipt:c.dataset.m11FollowCardLayout?JSON.parse(c.dataset.m11FollowCardLayout):null,
      chrome:Object.fromEntries(['topbar','tools-menu','stage-tool-dock','right-control-panel','floating-scope-dock','btn-expand-oscilloscope','left-catalog-sidebar','fullscreen-title','fullscreen-formula','fullscreen-controls','story-hud','story-caption']
        .map(id=>[id,rect(test(id))]).filter(([,b])=>b&&b.width>0&&b.height>0))};
  }
  const data=blob=>new Promise((ok,fail)=>{const r=new FileReader();r.onerror=fail;r.onload=()=>ok(String(r.result));r.readAsDataURL(blob);});
  function arm(){
    const c=canvas(),initial=peek(),kind='video/webm;codecs=vp8';
    if(record||!initial||initial.state.t!==0||initial.play!=='运行'||!initial.lock||initial.receipt?.status!=='PLACED_FIXED_LEFT')throw Error('No actual paused Bob-follow to record');
    if(!c.captureStream||!MediaRecorder.isTypeSupported(kind))throw Error('Native VP8 unavailable');
    const stream=c.captureStream(0),track=stream.getVideoTracks()[0];
    if(typeof track?.requestFrame!=='function')throw Error('On-paint capture unavailable');
    const r={c,initial,stream,track,kind,trace:[],parts:[],clock:[],images:[],bytes:0,zeroPaints:0,confirmed:false};
    record=r;
    const original=(name,f)=>{if(!r.images.some(i=>i.name===name))r.images.push({name,frame:f,png:c.toDataURL('image/png')});};
    const observer=new MutationObserver(()=>{
      if(r.error)return;
      try {
        const f=peek();if(!f||f.size.join('x')!==initial.size.join('x'))throw Error('Lost actual same-paint M11 Canvas telemetry');
        const prior=r.trace.at(-1)??r.initial;
        if(f.state.t===prior.state.t)return;
        if(!r.confirmed||f.state.t<=prior.state.t||f.state.t>.94||r.trace.length>=175)throw Error('Non-monotone or out-of-scope native playback');
        r.trace.push(f);
        // The real browser bitmap is exported untouched. Do not paint a synthetic pivot onto a clipped frame.
        if(f.pivot.y-f.pivot.r<0)original('live-first-measured-canvas-edge',f);
        if(prior.state.thetaRad>0&&f.state.thetaRad<=0&&f.state.omega<0){
          r.crossing={before:prior.state.t,after:f.state.t};original('live-first-downward',f);
        }
      }catch(e){r.error=String(e);}
    });
    observer.observe(c,{attributes:true,attributeFilter:['data-shm-rendered']});r.observer=observer;
    r.rec=new MediaRecorder(stream,{mimeType:kind});
    r.rec.onstart=()=>{const f=peek();r.started={t:f?.state.t,play:f?.play,at:performance.now()};};
    r.done=new Promise(ok=>{
      r.rec.ondataavailable=e=>{if(e.data.size){r.parts.push(e.data);r.bytes+=e.data.size;r.clock.push({bytes:e.data.size,t:peek()?.state.t,at:performance.now()});}};
      r.rec.onstop=()=>ok(true);r.rec.onerror=e=>{r.error=String(e.error??'native recorder failure');ok(false);};
    });
    r.rec.start(125);
  }
  const held=()=>Boolean(record&&!record.error&&!record.confirmed&&record.started?.t===0&&record.started.play==='运行'&&peek()?.state.t===0&&play()==='运行');
  async function prefix(){
    if(!held()||!record.bytes)return null;
    const parts=record.parts.slice();
    return {bytes:parts.reduce((n,b)=>n+b.size,0),data:await data(new Blob(parts,{type:record.kind}))};
  }
  const confirm=n=>{if(!held()||n<=0||n>record.bytes)throw Error('Authentic same-recorder zero not held');record.confirmed=true;};
  const status=()=>record&&Object.fromEntries(['bytes','crossing','error','started','zeroPaints'].map(k=>[k,record[k]]));
  const finish=async()=>{
    const r=record;if(!r)return null;
    r.observer.disconnect();
    if(r.rec.state!=='inactive')r.rec.stop();
    const stopped=await Promise.race([r.done,new Promise(ok=>setTimeout(()=>ok(false),5000))]);
    r.stream.getTracks().forEach(t=>t.stop());record=null;
    return {stopped,initial:r.initial,trace:r.trace,clock:r.clock,started:r.started,confirmed:r.confirmed,error:r.error,
      crossing:r.crossing,zeroPaints:r.zeroPaints,final:peek(),images:r.images,
      video:r.parts.length?await data(new Blob(r.parts,{type:r.kind})):null};
  };
  window.__pfM11Follow={peek,inputs,arm,prefix,confirm,status,finish,flush:()=>{if(record?.rec.state==='recording')record.rec.requestData();}};
}

const get=(p,id)=>p.getByTestId(id),peek=p=>p.evaluate(()=>window.__pfM11Follow.peek());
const until=(p,fn,arg)=>p.waitForFunction(fn,arg,{timeout:10000});
const settle=p=>p.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);});
const journal=p=>p.evaluate(()=>window.__pfM11Follow.inputs.slice());
const mag=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
const gap=(a,b)=>Math.max(b.left-a.right,a.left-b.right,b.top-a.bottom,a.top-b.bottom);
const inside=(a,b,tol=1e-6)=>a.left>=b.left-tol&&a.right<=b.right+tol&&a.top>=b.top-tol&&a.bottom<=b.bottom+tol;
const pad=(a,p)=>({left:a.left-p,top:a.top-p,right:a.right+p,bottom:a.bottom+p});
const disc=(a,r)=>pad({left:a.x,right:a.x,top:a.y,bottom:a.y},r);

function radians(s){return s.angle*Math.PI/180;}
function physicalEnvelope(pivot,ppm,s){
  const {L}=s,q=radians(s);
  // For both conservative free pendulums released from rest at ±q, energy
  // fixes |theta|≤q. The full rod path is the filled fan 0≤r≤L; this
  // rectangle conservatively contains its body/ghost disks at every phase.
  const swing=L*Math.sin(q)*ppm,ghost=.08*ppm,bob=.06*ppm,stroke=2;
  return {
    rods:pad({left:pivot.x-swing,right:pivot.x+swing,top:pivot.y,bottom:pivot.y+L*ppm},stroke),
    bobSweep:pad({left:pivot.x-swing,right:pivot.x+swing,top:pivot.y+L*Math.cos(q)*ppm,bottom:pivot.y+L*ppm},Math.max(4,bob)+stroke),
    ghostSweep:pad({left:pivot.x-swing,right:pivot.x+swing,top:pivot.y+L*Math.cos(q)*ppm,bottom:pivot.y+L*ppm},Math.max(4,ghost)+stroke),
    guideAndSupport:{left:pivot.x-.324*ppm-stroke,right:pivot.x+.324*ppm+stroke,top:pivot.y-stroke,bottom:pivot.y+(L+.18)*ppm+stroke}
  };
}
function clearance(bodies,chrome,bound){
  const result={};
  for(const [label,ink] of Object.entries(bodies)){
    assert.ok(inside(ink,bound),label+' leaves actual visible Canvas: '+JSON.stringify({ink,bound}));
    result[label]={};
    for(const [name,r] of Object.entries(chrome)){
      const clearance=gap(ink,r);
      result[label][name]=clearance;
      assert.ok(clearance>=.5,label+' meets '+name+' with clearance '+clearance.toFixed(3)+' CSS px');
    }
  }
  return result;
}
function zero(f,s){
  assert.ok(f?.state.mode==='pendulum-compare'&&f.theme==='chalkboard'&&f.play==='运行','Paused chalkboard M11 frame missing');
  assert.equal(f.state.t,0);assert.equal(f.state.initialAngleDeg,s.angle);assert.equal(f.state.lengthL,s.L);
  assert.equal(f.state.gravityG,9.8);assert.equal(f.state.dampingGamma,0);assert.equal(f.state.driveAccelAmp,0);
  near(f.state.thetaRad,radians(s),1e-8,'Release angle');
  near(f.state.thetaLinearRad,radians(s),1e-8,'Linear comparator release angle');
  near(f.state.omega,0,1e-8,'Release angular velocity');
}
function analyze(f,s,story){
  zero(f,s);
  const [w,h,dpr]=f.viewport,v=f.canvas;
  const sx=v.width/f.size[0],sy=v.height/f.size[1];
  near(sx,1/dpr,1e-5,'Actual CSS/backing x scale');near(sy,1/dpr,1e-5,'Actual CSS/backing y scale');
  const point=q=>({x:v.left+q.x*sx,y:v.top+q.y*sy});
  const rect=q=>({left:v.left+q.left*sx,right:v.left+q.right*sx,top:v.top+q.top*sy,bottom:v.top+q.bottom*sy});
  const pivot=point(f.pivot),bob=point(f.bob),rod=f.rod.map(point),ghost=f.ghost.map(point);
  const ref=point(f.reference),refDot=point(f.referencePoint),projection=point(f.projection),refRadius=f.reference.r*sx;
  const rodCss=mag(pivot,bob),ppm=rodCss/s.L,q=radians(s);
  near(mag(rod[0],pivot),0,.18,'Native solid rod pivot');
  near(mag(rod[1],bob),0,.18,'Native solid rod bob');
  near(mag(ghost[0],pivot),0,.18,'Native ghost rod pivot');
  near(mag(ghost[1],bob),0,.18,'Native ghost leads neither body at true release');
  near((bob.y-pivot.y)/rodCss,Math.cos(q),.00008,'Actual physical bob height');
  near((bob.x-pivot.x)/rodCss,Math.sin(q),.00008,'Actual physical bob signed excursion');
  near(f.bob.r*sx,.06*ppm,.25,'Native physical radius from true world scale');
  near(refDot.x-ref.x,refRadius,.08,'Normalized circle release dot is at +1');
  near(refDot.y,ref.y,.08,'Normalized circle release axis');
  near(projection.x,refDot.x,.08,'Normalized circle projection x');
  near(projection.y,ref.y,.08,'Normalized circle projection y');
  const card=rect(f.card),texts=Object.fromEntries(Object.entries(f.texts).map(([name,t])=>[
    name,{text:t.text,fontPx:t.backingFontPx*sx,ink:rect(t.ink)}
  ]));
  const expected={
    rod:'理想刚性杆 · 无阻尼自由摆',card:'线性参考圆（归一化）',
    amplitude:'A = '+(s.L*q).toFixed(3)+' m',projection:'X = Lθlin = '+(s.L*q).toFixed(3)+' m',
    handle:'θ₀='+s.angle+'°'
  };
  for(const [k,t] of Object.entries(expected)){
    assert.equal(texts[k]?.text,t);assert.ok(Number.isFinite(texts[k].fontPx)&&texts[k].fontPx>0);
    assert.ok(texts[k].ink.right>texts[k].ink.left&&texts[k].ink.bottom>texts[k].ink.top,k+' has no real ink box');
  }
  for(const k of ['card','amplitude','projection'])assert.ok(inside(texts[k].ink,card),k+' leaves its native card');
  assert.ok(f.chrome['fullscreen-formula']&&f.chrome['fullscreen-controls']&&f.chrome['fullscreen-title']);
  if(story)assert.ok(f.chrome['story-hud']&&f.chrome['story-caption'],'No real Story caption and HUD');
  const bound={left:Math.max(0,v.left),right:Math.min(w,v.right),top:Math.max(0,v.top),bottom:Math.min(h,v.bottom)};
  const world=physicalEnvelope(pivot,ppm,s);
  const objects={...world,bobAtRelease:disc(bob,f.bob.r*sx+1),card:pad(card,.6),
    rodLabel:texts.rod.ink,cardLabel:texts.card.ink,amplitude:texts.amplitude.ink,projection:texts.projection.ink,handleLabel:texts.handle.ink};
  const chrome=Object.fromEntries(Object.entries(f.chrome).filter(([k])=>k.startsWith('fullscreen-')||k.startsWith('story-')));
  const bounds=clearance(objects,chrome,bound);
  for(const [k,b] of Object.entries(world))assert.ok(gap(b,card)>=.5,k+' can obscure the normalized card');
  return {viewport:f.viewport,pivot,bob,rodCss,ppm,bobRadiusCss:f.bob.r*sx,ghostRadiusCss:.08*ppm,
    ref,refDot,card,refRadius,texts,objects,clearance:bounds,chrome,bound};
}

function pngDimensions(source){
  assert.ok(source.byteLength>=33);
  assert.equal(source.subarray(0,8).toString('hex'),'89504e470d0a1a0a');
  assert.equal(source.subarray(12,16).toString(),'IHDR');
  return [source.readUInt32BE(16),source.readUInt32BE(20)];
}
async function nativeImage(p,row,name){
  const {width:w,height:h}=p.viewportSize(),dpr=await p.evaluate(()=>devicePixelRatio);
  const bytes=await p.screenshot({scale:'device'});
  const size=pngDimensions(bytes);assert.deepEqual(size,[w*dpr,h*dpr]);
  const file=scope+'--'+name+'.png';fs.writeFileSync(path.join(out,file),bytes);
  const proof={file,sha256:hash(bytes),size,bytes:bytes.length,css:[w,h],dpr};
  row.files.push(proof);return {bytes,proof};
}
function pixelProbes(g){
  const lerp=(a,b,t)=>a+(b-a)*t,u=.43;
  const rod={x:lerp(g.pivot.x,g.bob.x,u),y:lerp(g.pivot.y,g.bob.y,u)};
  return [
    ['pivot','neutral',disc(g.pivot,2.5),4],
    ['rod','neutral',disc(rod,2.2),3],
    ['bob','sky',disc(g.bob,.40*g.bobRadiusCss),4],
    ['referenceDot','green',disc(g.refDot,2.4),2],
    ['normalizedTitle','neutral',g.texts.card.ink,5],
    ['normalizedAmplitude','neutral',g.texts.amplitude.ink,4],
    ['normalizedProjection','neutral',g.texts.projection.ink,4]
  ];
}
async function nativePixels(p,original,g){
  const checks=pixelProbes(g),dpr=g.viewport[2];
  const pixels=await p.evaluate(async({data,checks,dpr})=>{
    // Decode the already captured original. No simulation draw, synthetic pose
    // or alteration of the evidence image occurs on this detached surface.
    const png=Uint8Array.from(atob(data),c=>c.charCodeAt(0));
    const shot=await createImageBitmap(new Blob([png],{type:'image/png'}));
    const sampled=document.createElement('canvas');sampled.width=shot.width;sampled.height=shot.height;
    const ctx=sampled.getContext('2d',{willReadFrequently:true});ctx.drawImage(shot,0,0);shot.close();
    const predicates={
      neutral:(r,g,b)=>Math.min(r,g,b)>=137&&Math.max(r,g,b)-Math.min(r,g,b)<=70,
      sky:(r,g,b)=>b>145&&g>100&&b-r>40&&g-r>27,
      green:(r,g,b)=>g>125&&g-r>35&&g-b>21
    };
    return checks.map(([id,color,b,min])=>{
      const x=Math.max(0,Math.floor(b.left*dpr)-1),y=Math.max(0,Math.floor(b.top*dpr)-1);
      const r=Math.min(sampled.width,Math.ceil(b.right*dpr)+1),q=Math.min(sampled.height,Math.ceil(b.bottom*dpr)+1);
      if(r<=x||q<=y)throw Error('Invalid pixel region '+id);
      const raw=ctx.getImageData(x,y,r-x,q-y).data;
      let n=0;
      for(let i=0;i<raw.length;i+=4)if(raw[i+3]===255&&predicates[color](raw[i],raw[i+1],raw[i+2]))n++;
      return {id,color,region:[x,y,r,q],pixelCount:n,min};
    });
  },{data:original.bytes.toString('base64'),checks,dpr});
  return pixels;
}
function verifyPixels(pixels){
  assert.equal(pixels.length,7);
  for(const b of pixels)assert.ok(b.pixelCount>=b.min,'Missing composited original '+b.id+' pixels: '+b.pixelCount);
}

async function open(page,host,row){
  page.setDefaultTimeout(12000);
  page.on('pageerror',e=>row.errors.push(e.message));
  await page.route('**/*',r=>{
    const u=new URL(r.request().url());
    if(u.origin===host.origin||u.protocol==='blob:'||u.protocol==='data:')return r.continue();
    row.external.push(u.origin);return r.abort();
  });
  await page.addInitScript(install);
  await page.goto(host.origin+'/PhysForge/?model='+model,{waitUntil:'domcontentloaded'});
  await until(page,()=>window.__pfM11Follow.peek()?.state.mode==='pendulum-compare');
  assert.equal(await page.locator('html').getAttribute('data-theme'),'chalkboard');
  const pick=get(page,'preset-select'),visible=await pick.locator('option[value]:not([value=""])').evaluateAll(o=>o.map(x=>x.value));
  assert.deepEqual(visible.slice(0,2),['small-angle-pendulum-reference',id]);
  if(await pick.inputValue()!==visible[0])await pick.press('Home');
  await pick.press('ArrowDown');
  await until(page,id=>document.querySelector('[data-testid="preset-select"]')?.value===id&&
    window.__pfM11Follow.peek()?.state.t===0&&window.__pfM11Follow.peek().state.initialAngleDeg===60,id);
  await settle(page);
  assert.ok((await journal(page)).some(e=>e.id==='preset-select'&&e.type==='change'&&e.trusted&&e.value===id));
}
async function tallStory(page,host,row){
  scope='m11-60-tall-story';
  await open(page,host,row);
  const f=await peek(page);zero(f,spec);assert.deepEqual(f.viewport,[1024,768,2]);
  await get(page,'btn-fullscreen-speech').click();
  await get(page,'fullscreen-controls').waitFor({state:'visible'});
  await get(page,'btn-toggle-story').click();
  const hud=get(page,'story-hud'),named='第 2 镜：'+spec.caption;
  const beat=hud.getByRole('button',{name:named,exact:true});
  await beat.click();
  await until(page,n=>{
    const f=window.__pfM11Follow.peek();
    return document.querySelector('[data-testid="story-hud"] button[aria-current="step"]')?.getAttribute('aria-label')===n&&
      f?.state.initialAngleDeg===60&&f.state.t===0;
  },named);
  await settle(page);
  const before=await peek(page),shot=await nativeImage(page,row,'stock-beat2-actual-1024x768-dpr2');
  row.beforeGates={frame:before,original:shot.proof};write(row.name+'-before-gates.json',row.beforeGates);
  assert.deepEqual(before.viewport,[1024,768,2]);assert.equal(await get(page,'story-caption').innerText(),spec.caption);
  assert.equal(await beat.getAttribute('aria-current'),'step');
  assert.ok(!(await get(page,'story-caption').evaluate(e=>e.scrollHeight>e.clientHeight+1||e.scrollWidth>e.clientWidth+1)),'Story caption is clipped');
  const g=analyze(before,spec,true);row.geometry=g;
  assert.ok(g.rodCss>=180,'Actual tall physical rod smaller than the supported compact baseline');
  assert.ok(g.texts.rod.fontPx>=13&&g.texts.card.fontPx>=10&&g.texts.amplitude.fontPx>=9.5&&g.texts.projection.fontPx>=9.5,
    'Actual primary/secondary ink size below the reviewed compact treatment');
  row.originalPixels=await nativePixels(page,shot,g);verifyPixels(row.originalPixels);
  assert.deepEqual((await peek(page)).state,before.state);
  const c=before.canvas,h=g.chrome;
  row.realStorySafeLane={left:24,top:Math.max(24,h['fullscreen-title'].bottom-c.top+18),
    right:Math.min(c.width-24,h['fullscreen-formula'].left-c.left-24),
    bottom:Math.min(c.height-24,h['fullscreen-controls'].top-c.top-18,h['story-hud'].top-c.top-18)};
  const clicks=(await journal(page)).filter(x=>x.type==='click'&&x.trusted);
  assert.ok(clicks.some(x=>x.id==='btn-fullscreen-speech')&&clicks.some(x=>x.id==='btn-toggle-story')&&clicks.some(x=>x.label===named));
  assert.ok(!(await journal(page)).some(e=>['btn-play-pause','btn-step'].includes(e.id)));
  row.interactions=await journal(page);
  row.status='PASS_NATIVE_TALL_STORY_BEAT2_PAUSED_ONLY';
}
function studioGeometry(f){
  assert.ok(f?.state.mode==='pendulum-compare');
  assert.deepEqual(f.viewport,[1280,720,1]);
  const c=f.canvas,a=c.width/f.size[0],b=c.height/f.size[1];
  near(a,1,1e-5,'Studio x backing');near(b,1,1e-5,'Studio y backing');
  const p=q=>({x:c.left+a*q.x,y:c.top+b*q.y});
  const r=q=>({left:c.left+a*q.left,right:c.left+a*q.right,top:c.top+b*q.top,bottom:c.top+b*q.bottom});
  const pivot=p(f.pivot),bob=p(f.bob),rod=mag(pivot,bob),ghost=p(f.ghost[1]),ppm=rod/spec.L;
  const texts=Object.fromEntries(Object.entries(f.texts).map(([n,t])=>[n,{...t,ink:r(t.ink),fontPx:t.backingFontPx*a}]));
  return {pivot,bob,rod,ghost,ppm,texts,card:r(f.card),lock:f.lock?r(f.lock):null,bobR:f.bob.r*a,pivotR:f.pivot.r*a,
    canvas:c,visible:{left:Math.max(0,c.left),right:Math.min(1280,c.right),top:Math.max(0,c.top),bottom:Math.min(720,c.bottom)},chrome:f.chrome};
}
function observeLive(c,initial){
  const g0=studioGeometry(initial),frames=c.trace;
  assert.ok(c.confirmed&&c.stopped&&c.started?.t===0&&c.started.play==='运行'&&!c.error,c.error??'invalid actual recorder lifecycle');
  assert.ok(frames.length>=24&&c.crossing&&c.final?.play==='运行','insufficient live paint evidence or missing true pause');
  const visual=[],time=[];
  const put=(kind,name,g,f,b)=>visual.push({kind,name,t:f.state.t,theta:f.state.thetaDeg,ink:b,visible:g.visible,serial:f.serial});
  const sameInitial=g0.rod;
  for(const [i,f] of [initial,...frames].entries()){
    const g=studioGeometry(f),q=f.state.thetaRad,qLin=f.state.thetaLinearRad;
    assert.equal(f.state.lengthL,spec.L);assert.equal(f.state.initialAngleDeg,60);
    assert.equal(f.state.dampingGamma,0);assert.equal(f.state.driveAccelAmp,0);
    assert.ok(f.lock&&f.receipt,'No native follow lock/card receipt in actual playback');
    near(mag(g.bob,g0.bob),0,.60,'The real followed bob stays locked onscreen');
    near(g.rod,sameInitial,.27,'The reference frame must not change rod length');
    near(g.bob.x-g.pivot.x,sameInitial*Math.sin(q),.25,'Physical signed x geometry');
    near(g.bob.y-g.pivot.y,sameInitial*Math.cos(q),.25,'Physical signed y geometry');
    near(g.ghost.x-g.pivot.x,sameInitial*Math.sin(qLin),.25,'Real ghost x instead of replacement animation');
    near(g.ghost.y-g.pivot.y,sameInitial*Math.cos(qLin),.25,'Real ghost y instead of replacement animation');
    if(i>0){
      const prev=i===1?initial:frames[i-2],dt=f.state.t-prev.state.t;
      assert.ok(dt>0&&dt<=.05);
      time.push(dt);
    }
    const supports={support:{left:g.pivot.x-.324*g.ppm-2,right:g.pivot.x+.324*g.ppm+2,top:g.pivot.y-g.pivotR-2,bottom:g.pivot.y+g.pivotR+2},
      rodInk:pad({left:Math.min(g.pivot.x,g.bob.x),right:Math.max(g.pivot.x,g.bob.x),
        top:Math.min(g.pivot.y,g.bob.y),bottom:Math.max(g.pivot.y,g.bob.y)},2),
      trueBob:disc(g.bob,g.bobR+1),ghostBob:disc(g.ghost,.08*g.ppm+1),card:pad(g.card,1),rodLabel:g.texts.rod.ink};
    for(const [name,b] of Object.entries(supports)){
      if(!inside(b,g.visible))put('NATIVE_INK_OUTSIDE_VISIBLE_CANVAS',name,g,f,b);
      for(const [id,r] of Object.entries(g.chrome))if(gap(b,r)<.5)put('NATIVE_INK_UNDER_'+id,name,g,f,b);
    }
    if(f.receipt.status!=='PLACED_FIXED_LEFT'||f.receipt.painted!==true||gap(g.lock,g.card)<10)
      put('FOLLOW_CARD_OR_LOCK_LAYOUT_NOT_SUSTAINED','card',g,f,g.card);
    for(const k of ['left','top','right','bottom'])if(Math.abs(g.card[k]-g0.card[k])>.25)
      put('CARD_DRIFTS_DURING_TRUE_MOTION',k,g,f,g.card);
  }
  const at=frames.findIndex(f=>f.state.thetaRad<=0&&f.state.omega<0);
  assert.ok(at>=1,'No true phase sign transition in live data');
  const a=frames[at-1],b=frames[at];assert.deepEqual(c.crossing,{before:a.state.t,after:b.state.t});
  assert.ok(a.state.t<=Tdown&&b.state.t>=Tdown,'Independent existing phase not bracketed by real first crossing');
  assert.ok(c.final.state.t>=b.state.t&&c.final.state.t<=b.state.t+.14,'Pause late or before actual crossing');
  const first=frames[0],last=frames.at(-1),rate=(last.state.t-first.state.t)/((last.at-first.at)/1000);
  assert.ok(rate>=.44&&rate<=.56,'Actual physical/wall clock is not 0.5x: '+rate);
  const clips=visual.filter(o=>o.kind==='NATIVE_INK_OUTSIDE_VISIBLE_CANVAS');
  const specific={firstClippedPivot:clips.find(o=>o.name==='support')??null,crossing:clips.filter(o=>o.serial===b.serial)};
  return {frames:frames.length,firstLiveT:first.state.t,lastLiveT:last.state.t,rate,maxPhysicalPaintGap:Math.max(...time),crossing:c.crossing,
    visible:kMin(clips,'ink','top'),holds:visual,clipping:specific,phaseDoesNotReproveGroundCycle:true};
}
function kMin(items,b,k){return items.length?Math.min(...items.map(x=>x[b][k])):null;}
const dataBytes=s=>Buffer.from(s.split(',')[1],'base64');
const close=(a,b,t)=>a&&b&&mag(a,b)<=t;
function mediaGeometry(f){
  const g=studioGeometry(f),bob={x:g.bob.x-g.canvas.left,y:g.bob.y-g.canvas.top};
  const even=x=>Math.floor(x/2)*2;
  const crop=(l,t,r,b)=>{const x=even(l),y=even(t);return{x,y,w:Math.ceil((r-x)/2)*2,h:Math.ceil((b-y)/2)*2};};
  // Lower-rod stripe stays inside the real Canvas even when the pivot itself is lost.
  // It is not a proxy for the visual fit gate: its only job is to prove genuine VP8 motion.
  const drop=.25*g.rod, y=bob.y-drop;
  return {size:f.size,bob,drop,bobCrop:crop(bob.x-15,bob.y-15,bob.x+15,bob.y+15),
    stripe:crop(bob.x-(drop+4)*Math.tan(angle)-14,y-2,bob.x+48,y+2)};
}
function decodeMedia(file,geo){
  const probe=process.env.PHYSFORGE_FFPROBE_BIN??'ffprobe',ff=process.env.PHYSFORGE_FFMPEG_BIN??'ffmpeg',opts={timeout:25000,maxBuffer:32*1024*1024};
  const meta=JSON.parse(execFileSync(probe,['-v','error','-select_streams','v:0','-show_streams','-show_frames',
    '-show_entries','stream=codec_name,width,height:frame=pts_time,best_effort_timestamp_time','-of','json',file],opts));
  assert.equal(meta.streams.length,1);assert.deepEqual([meta.streams[0].codec_name,meta.streams[0].width,meta.streams[0].height],['vp8',...geo.size]);
  const n=meta.frames.length;assert.ok(n>=1&&n<=210);
  const crop=b=>{
    assert.ok(b.x>=0&&b.y>=0&&b.x+b.w<=geo.size[0]&&b.y+b.h<=geo.size[1]);
    const buffer=execFileSync(ff,['-nostdin','-hide_banner','-loglevel','error','-threads','1','-i',file,'-an','-sn',
      '-vf','crop='+b.w+':'+b.h+':'+b.x+':'+b.y,'-pix_fmt','rgb24','-vsync','0','-f','rawvideo','pipe:1'],opts);
    const len=b.w*b.h*3;assert.equal(buffer.length,n*len);
    return (i,blue)=>pointFromRgb(buffer.subarray(i*len,(i+1)*len),b,blue);
  };
  const bob=crop(geo.bobCrop),stripe=crop(geo.stripe);
  return meta.frames.map((f,i)=>({pts:Number(f.best_effort_timestamp_time??f.pts_time),bob:bob(i,true),rod:stripe(i,false)}));
}
function pointFromRgb(raw,b,blue){
  let n=0,xs=0,ys=0;
  for(let y=0,i=0;y<b.h;y++)for(let x=0;x<b.w;x++,i+=3){
    const [r,g,u]=[raw[i],raw[i+1],raw[i+2]];
    if(blue?(g>=103&&u>=155&&g-r>=35&&u-r>=55):(r>=170&&g>=172&&u>=176&&Math.max(r,g,u)-Math.min(r,g,u)<45)){
      n++;xs+=x+.5;ys+=y+.5;
    }
  }
  return n>=(blue?26:4)&&n<=(blue?600:60)?{x:b.x+xs/n,y:b.y+ys/n,n}:null;
}
function prefixWitness(f,geo){
  const expected=geo.bob.x-(geo.bob.y-(geo.stripe.y+geo.stripe.h/2))*Math.tan(angle);
  assert.ok(f.length>=1&&f.length<=24&&f.every((v,i)=>Number.isFinite(v.pts)&&(i===0||v.pts>f[i-1].pts)
    &&close(v.bob,geo.bob,3.5)&&v.rod&&Math.abs(v.rod.x-expected)<=5),'Actual paused zero-frame bob/rod absent');
  return {frames:f.length,initialRodX:f[0].rod.x};
}
function liveMedia(frames,w,geo){
  assert.ok(w.frames>=1&&frames.length>=w.frames+22);
  assert.ok(frames.every((v,i)=>Number.isFinite(v.pts)&&(i===0||v.pts>frames[i-1].pts)&&close(v.bob,geo.bob,3.5)));
  const active=frames.slice(w.frames),found=active.filter(v=>v.rod);
  assert.ok(found.length>=Math.max(18,active.length*.89),'Native VP8 moving rod samples missing');
  const maxGap=Math.max(...found.slice(1).map((v,i)=>v.pts-found[i].pts));
  const travel=found.at(-1).rod.x-w.initialRodX;
  const changed=found.filter((v,i)=>i>0&&v.rod.x>found[i-1].rod.x+.20).length;
  assert.ok(maxGap<=.18&&changed>=15&&travel>=.75*geo.drop*Math.tan(angle),'Actual native stripe continuity failed');
  assert.ok(found.some(v=>v.rod.x>=geo.bob.x-4),'Actual native rod did not reach downward column');
  return {decodedFrames:frames.length,activeRodFrames:found.length,maxActivePtsGap:maxGap,forwardPixelSamples:changed,travel,stationaryBobMaxPx:Math.max(...frames.map(v=>mag(v.bob,geo.bob)))};
}

const write=(name,value)=>fs.writeFileSync(path.join(out,name),JSON.stringify(value,null,2)+'\n');
function evidence(row,name,bytes){
  const file='m11-60-'+name;
  fs.writeFileSync(path.join(out,file),bytes);
  const proof={file,bytes:bytes.length,sha256:hash(bytes)};row.files.push(proof);
  return {...proof,path:path.join(out,file)};
}
async function studio(page,host,row){
  scope='m11-60-studio';
  await open(page,host,row);
  const ground=await peek(page);zero(ground,spec);
  const top=get(page,'topbar'),tools=get(page,'btn-tools-menu'),menu=get(page,'tools-menu'),select=menu.getByTestId('select-reference-frame');
  const play=top.getByTestId('btn-play-pause'),reset=top.getByTestId('btn-reset');
  const speed=top.getByRole('combobox',{name:'播放倍速',exact:true});
  const options=await speed.locator('option').evaluateAll(o=>o.map(x=>x.value));
  const current=options.indexOf(await speed.inputValue()),half=options.indexOf('0.5');
  assert.ok(current>=0&&half>=0&&current!==half);
  for(let i=0;i<Math.abs(current-half);i++)await speed.press(current>half?'ArrowUp':'ArrowDown');
  assert.equal(await speed.inputValue(),'0.5');
  await tools.click();await menu.waitFor({state:'visible'});assert.equal(await select.inputValue(),'ground');
  await select.press('ArrowDown');
  await until(page,()=>document.querySelector('[data-testid="select-reference-frame"]')?.value==='shm-bob'&&
    window.__pfM11Follow.peek()?.lock);
  await tools.click();await menu.waitFor({state:'hidden'});await settle(page);
  const initial=await peek(page),g=studioGeometry(ground),f=studioGeometry(initial);
  zero(initial,spec);assert.deepEqual(initial.state,ground.state);
  assert.ok(initial.lock&&initial.receipt?.status==='PLACED_FIXED_LEFT');
  near(mag(f.bob,g.pivot),0,.6,'Actual native frame locks to the true bob');
  near(f.pivot.x-g.pivot.x,-g.rod*Math.sin(angle),.6,'Signed paused x reference');
  near(f.pivot.y-g.pivot.y,-g.rod*Math.cos(angle),.6,'Signed paused y reference');
  row.initial={raw:initial,geometry:f,prefixNote:'Prior paused t0 validation reused; this same-recorder pose only anchors live playback.'};
  const geo=mediaGeometry(initial),status=()=>page.evaluate(()=>window.__pfM11Follow.status());
  let started=false,capped=null;
  try{
    await page.evaluate(()=>window.__pfM11Follow.arm());started=true;
    let prefix=null,last=0;
    for(let i=0;i<6&&!prefix;i++){
      const b=await status();await reset.click();
      try{await page.waitForFunction(n=>window.__pfM11Follow.status()?.zeroPaints>n,b.zeroPaints,{timeout:1500});}
      catch(e){row.primes.push({i,error:e.message.split('\n')[0]});continue;}
      await settle(page);
      const same=await peek(page);assert.deepEqual(same.state,initial.state);
      assert.ok(same.lock&&same.receipt?.status==='PLACED_FIXED_LEFT','Recorder repaint altered the actual reference');
      await page.evaluate(()=>window.__pfM11Follow.flush());
      try{await page.waitForFunction(n=>window.__pfM11Follow.status()?.bytes>n,last,{timeout:1100});}catch{}
      const candidate=await page.evaluate(()=>window.__pfM11Follow.prefix());
      if(!candidate||candidate.bytes<=last)continue;
      last=candidate.bytes;
      const bytes=dataBytes(candidate.data),p=path.join(out,'temporary-same-recorder-prefix.webm');
      assert.equal(bytes.length,last);fs.writeFileSync(p,bytes);
      try{
        const physical=prefixWitness(decodeMedia(p,geo),geo);
        await page.evaluate(n=>window.__pfM11Follow.confirm(n),last);
        prefix={...physical,...evidence(row,'bob-same-recorder-zero.webm',bytes)};
      }catch(e){row.primes.push({i,bytes:last,error:e.message.split('\n')[0]});}
      finally{fs.rmSync(p,{force:true});}
    }
    assert.ok(prefix,'No decoded same-recorder zero prefix; did not press Play');
    row.prefix=prefix;
    await play.click();
    await page.waitForFunction(()=>{const s=window.__pfM11Follow.status();return Boolean(s?.crossing||s?.error);},undefined,{timeout:10000});
  }finally{
    if(started){
      try{
        if(await play.getAttribute('aria-label')==='暂停')await play.click();
        await until(page,()=>window.__pfM11Follow.peek()?.play==='运行');
      }finally{
        capped=await page.evaluate(()=>window.__pfM11Follow.finish());
        if(capped){
          if(capped.video)row.video=evidence(row,'bob-original-continuous.webm',dataBytes(capped.video));
          row.nativeFrames=capped.images.map(({name,frame,png})=>{
            const bytes=dataBytes(png),size=pngDimensions(bytes);
            return {frame,original:{...evidence(row,name+'-canvas-raw.png',bytes),size}};
          });
          write(row.name+'-paint-trace.json',Object.fromEntries(Object.entries(capped).filter(([k])=>!['video','images'].includes(k))));
          if(capped.final){
            const before=await peek(page),shot=await nativeImage(page,row,'actual-studio-pause-at-crossing');
            row.actualPause={original:shot.proof,before};
            await page.waitForTimeout(150);const after=await peek(page);
            row.actualPause.after=after;
            write(row.name+'-before-gates.json',row.actualPause);
          }
        }
      }
    }
  }
  assert.ok(capped&&row.video&&row.prefix&&row.actualPause,'Incomplete genuine capture archive');
  assert.deepEqual(row.actualPause.before.state,row.actualPause.after.state,'Physical state advanced after real Pause');
  assert.equal(row.actualPause.after.play,'运行');assert.equal(await speed.inputValue(),'0.5');
  const input=await journal(page);row.interactions=input;
  assert.ok(input.some(e=>e.id==='select-reference-frame'&&e.type==='change'&&e.value==='shm-bob'&&e.trusted));
  assert.ok(input.some(e=>e.id==='trusted-speed'&&e.type==='change'&&e.value==='0.5'&&e.trusted));
  assert.deepEqual(input.filter(e=>e.id==='btn-play-pause'&&e.type==='click').map(e=>[e.label,e.trusted]),[['运行',true],['暂停',true]]);
  assert.ok(!input.some(e=>e.id==='btn-step'&&e.type==='click'));
  const joined=fs.readFileSync(row.video.path);
  assert.ok(joined.subarray(0,row.prefix.bytes).equals(fs.readFileSync(row.prefix.path)),'Native initial bytes do not belong to the live recorder');
  row.motion=observeLive(capped,initial);
  row.media=liveMedia(decodeMedia(row.video.path,geo),row.prefix,geo);
  row.continuousStatus='VERIFIED_NATIVE_BOB_FOLLOW_TO_FIRST_DOWNWARD_ONLY';
  assert.ok(row.nativeFrames.some(e=>e.original.file.includes('live-first-downward')&&e.frame.state.thetaRad<=0),'Actual original crossing frame absent');
  if(row.motion.clipping.firstClippedPivot){
    assert.ok(row.nativeFrames.some(e=>e.original.file.includes('canvas-edge')&&e.frame.pivot.y-e.frame.pivot.r<0),
      'A genuine first-edge Canvas bitmap is required for the pivot clipping hold');
  }
  row.status=row.motion.holds.length?'HOLD_ACTUAL_LIVE_BOB_FOLLOW_COMPOSITION':'PASS_NATIVE_BOB_FOLLOW_QUARTER_ONLY';
}
function selfTest(){
  assert.ok(pins.reuseVerification.sameWholeBuild!==true);
  assert.ok(pins.reuseVerification.pathBlobs.every(e=>/^[0-9a-f]{40}$/.test(e.identicalBlob)));
  assert.ok(pins.reuseVerification.stage.sameExactM11Spans.every(e=>e.equal));
  const boundary=pins.historical.bobZero.analyticCaveat;
  near(boundary.bobCssY-boundary.rodCss,boundary.pivotExpectedAtFirstDownCssY,1e-5,'Retained prediction, not native proof');
  assert.ok(boundary.pivotExpectedAtFirstDownCssY<boundary.canvasTop);
  const geo={bob:{x:540,y:141},drop:44,stripe:{x:440,y:95,w:160,h:4}};
  const x=geo.bob.x-geo.drop*Math.tan(angle);
  const f=[{pts:0,bob:geo.bob,rod:{x,y:97}},{pts:.04,bob:geo.bob,rod:{x,y:97}}];
  const w=prefixWitness(f,geo);
  assert.throws(()=>prefixWitness([{...f[0],rod:null}],geo));
  const data=[...f,...Array.from({length:30},(_,i)=>({pts:.08+.04*i,bob:geo.bob,rod:{x:x+(geo.bob.x-x)*i/29,y:97}}))];
  liveMedia(data,w,geo);
  assert.throws(()=>liveMedia(data.map(x=>({...x,rod:f[0].rod})),w,geo));
  assert.throws(()=>liveMedia(data.map((x,i)=>i<18?x:{...x,pts:x.pts+.35}),w,geo));
  assert.throws(()=>liveMedia(data.map((x,i)=>i<12?x:{...x,bob:{x:geo.bob.x+20,y:141}}),w,geo));
  return {nativeDecoderRuleFixtureOnly:true,rejectsFakeStill:true,rejectsMissingZero:true,rejectsTimeHole:true,rejectsMovingFollowedBob:true};
}
async function main(){
  fs.mkdirSync(out,{recursive:true});
  const root=path.resolve(env('PF_M11_EXACT_DIST')),runtime=verifyDist(root),oracle=selfTest();
  const {chromium}=await import(pathToFileURL(path.resolve(env('PHYSFORGE_PLAYWRIGHT_ENTRY'))).href);
  const host=await serve(root);
  const report={status:'NOT_RUN',strict:false,product:pins.product,workflow:process.env.GITHUB_SHA,run:process.env.GITHUB_RUN_ID,oracle,runtime,pins,
    originalScope:pins.scope,noBuild:true,noOtherPresetEvidence:true,rows:[]};
  let browser;
  try{
    browser=await chromium.launch({headless:true,executablePath:env('PHYSFORGE_CHROME'),args:['--no-sandbox','--disable-dev-shm-usage','--disable-background-networking','--no-proxy-server']});
    report.browser=browser.version();
    for(const [name,w,h,dpr,fn] of [['tall-story',1024,768,2,tallStory],['live-bob',1280,720,1,studio]]){
      const row={name,viewport:[w,h,dpr],files:[],errors:[],external:[],primes:[],status:'NOT_RUN'};report.rows.push(row);
      const c=await browser.newContext({viewport:{width:w,height:h},deviceScaleFactor:dpr,locale:'zh-CN',serviceWorkers:'block'});
      try{
        await fn(await c.newPage(),host,row);
        assert.deepEqual(row.errors,[]);assert.deepEqual(row.external,[]);
      }catch(e){row.status='HOLD_EXECUTION_OR_NATIVE_GATE';row.error=String(e.stack??e);}
      finally{write(name+'-report.json',row);await c.close();}
    }
    report.status=report.rows.every(r=>r.status.startsWith('PASS_'))?'PASS_SCOPED_M11_60_TWO_SEGMENTS_NOT_STRICT':'HOLD_M11_60_TALL_OR_LIVE_BOB';
    if(report.status.startsWith('HOLD'))process.exitCode=1;
  }finally{
    write('artifact-receipt.json',report);
    if(browser)await browser.close();
    await new Promise(resolve=>host.server.close(resolve));
  }
  console.log(JSON.stringify({status:report.status,rows:report.rows.map(x=>({name:x.name,status:x.status,continuousStatus:x.continuousStatus}))}));
}
if(process.argv.includes('--self-test'))console.log(JSON.stringify({mode:'STATIC_FIXTURES_ONLY_NO_BROWSER',...selfTest()}));
else await main();
