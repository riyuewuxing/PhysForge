import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';

// Only the accepted 60-degree classroom Bob Studio product, never rebuilt here.
const base='3a7a96f542cde1c0ba9df330c2de3b4184eed154';
const source='a9160add490c09fbf74e3e0fc2fbc1e208740469';
const script='scripts/requalification-m11-bob-studio-cycle-native.mjs';
const workflow='.github/workflows/v4-m11-bob-studio-cycle-native.yml';
const model='mech-shm-resonance',id='large-angle-nonisochronous',L=1.2,angle=Math.PI/3;
const T=2.3595589731466053, view=[1280,720,1];
const out=process.env.PF_M11_PROOF_OUT??'artifacts/requalification-m11-bob-studio-cycle';
const pin=Object.freeze({
  run:47282658392,runHead:'ee11c6039beb2e2410f6a3dd20b432f2a6d40abe',
  artifact:15816229136,zip:'0b3d544263768eb76f1f199107f8bd711c348a6df8ec42a0a92a05d20e0b01c1',bytes:20558209,
  index:'b22539c748e27b9a3577862d4d7e8334b10afcae7a867bcf5b98d53ccf1005b3',
  tree:'6fef94a47af21e2c3e1a0a6adc0749f4c98350bb7ffdb13dc49a3c0c80587f8b',
  stamp:'98ed605155381d860441ea7aa880d38d22d29be669fc8cf2138bc591f1ab804b',files:647,gzip:343315,
  scopedReadback:'docs/v4-m11-bob-47282658392-exact-native-offline-palette-readback.json',
  scopedNative:15816079756, scopedZip:'fd5dd17fd48dca696d4d858c3655cde1e5427577f0d1d4c4361f1042feb87efb',
  groundCycle:{run:47250543868,artifact:15801660028,archiveSha256:'3718125e104c9f5525e2a8183b32cea7ca7626f10f0a189e0b0438df8143e08d'},
  font:'b76b0433203017ca80401b2ee0dd69350349871c4b19d504c34dbdd80541690a',
});
const exactBlobs=Object.freeze({
  'apps/web/src/components/SimulationStage.tsx':'3755de7ffb861ff30b1ee20e0e3ceaf2a18b9360',
  'simulations/mech-shm-resonance/plugin.ts':'8699a1797e8151256e9705a87c4dd7202ec06b54',
  'simulations/mech-shm-resonance/bobStudioFit.ts':'f22b747612108d5cd10f99d1eeea7f20766768b0',
  'simulations/mech-shm-resonance/bobStudioFit.test.ts':'57da9656e0feb4f06dce155b4625f950c6060eb6',
});
const phases=[
  {key:'B-first-downward',expect:T/4},
  {key:'C-left-apex',expect:T/2},
  {key:'D-first-upward',expect:3*T/4},
  {key:'E-right-return',expect:T},
];
const inkPalette=Object.freeze({solidAlpha:255, target:[54,180,237], maxChannel:5, maxSum:10, minimum:5});
const hash=b=>createHash('sha256').update(b).digest('hex');
const git=(...args)=>execFileSync('git',args,{encoding:'utf8'}).trim();
const env=k=>{const value=process.env[k];assert.ok(value,'Missing real runner input '+k);return value;};
const near=(a,b,tol,msg)=>assert.ok(Number.isFinite(a)&&Number.isFinite(b)&&Math.abs(a-b)<=tol,msg+': '+a+' vs '+b);
const write=(name,record)=>fs.writeFileSync(path.join(out,name),JSON.stringify(record,null,2)+'\n');
function verifyExact(root){
  const head=git('rev-parse','HEAD');assert.equal(head,env('GITHUB_SHA'));
  assert.equal(git('merge-base',base,head),base);
  assert.deepEqual(git('diff','--name-only',base,head).split('\n').sort(),[script,workflow].sort());
  for(const p of [script,workflow])
    assert.deepEqual(fs.readFileSync(p),execFileSync('git',['show',head+':'+p]));
  for(const [file,sha] of Object.entries(exactBlobs)){
    assert.equal(git('rev-parse',source+':'+file),sha);
    assert.equal(git('rev-parse',base+':'+file),sha);
  }
  const archive=JSON.parse(fs.readFileSync(path.join(out,'archive-input-receipt.json'),'utf8'));
  assert.deepEqual(archive.dist,{id:pin.artifact,bytes:pin.bytes,sha256:pin.zip,crcEntries:pin.files+1});
  assert.deepEqual(archive.previousRun,{id:pin.run,head:pin.runHead,conclusion:'failure',buildStep:'success'});
  assert.equal(archive.noRebuild,true);
  assert.equal(hash(fs.readFileSync(env('PF_M11_EXACT_ZIP'))),pin.zip);
  assert.equal(hash(fs.readFileSync(env('PF_M11_FONT_PATH'))),pin.font);
  const card=JSON.parse(fs.readFileSync(pin.scopedReadback,'utf8'));
  assert.equal(card.testedProduct,source);assert.equal(card.nativeArchive.id,pin.scopedNative);assert.equal(card.nativeArchive.sha256,pin.scopedZip);
  const mask=card.pixelReadback.tightExpectedCompositedCyan;
  assert.deepEqual([mask.targetRgb,mask.maximumPerChannelDistance,mask.maximumTotalDistance,mask.unchangedMinPerBadge],
    [inkPalette.target,inkPalette.maxChannel,inkPalette.maxSum,inkPalette.minimum]);
  const stamp=path.join(root,'t02-build-provenance.json'),raw=fs.readFileSync(stamp),j=JSON.parse(raw);
  assert.equal(hash(raw),pin.stamp);
  assert.deepEqual(j,{source,run:String(pin.run),indexSha256:pin.index,distSha256:pin.tree,files:pin.files,entryGzipBytes:pin.gzip});
  const walk=d=>fs.readdirSync(d,{withFileTypes:true}).sort((a,b)=>a.name<b.name?-1:a.name>b.name?1:0).flatMap(e=>{
    const p=path.join(d,e.name);
    if(e.isDirectory())return walk(p);
    assert.ok(e.isFile());return p===stamp?[]:[[path.relative(root,p),hash(fs.readFileSync(p))]];
  });
  const tree=walk(root),html=fs.readFileSync(path.join(root,'index.html'));
  assert.equal(tree.length,pin.files);assert.equal(hash(JSON.stringify(tree)),pin.tree);
  assert.equal(hash(html),pin.index);assert.match(html.toString(),/src="\/PhysForge\/assets\/index-[^"]+\.js"/);
  return {head,base,source,...archive,stampSha256:pin.stamp,tree:pin.tree,priorGroundCycle:pin.groundCycle,priorScopedReadback:pin.scopedReadback};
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


function install({phaseBudget}){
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
          if(record?.c===c&&record.rec.state==='recording'){
            record.track.requestFrame();
            if(play()==='运行'&&peek()?.state.t===0)record.zeroPaints++;
          }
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



  const data=blob=>new Promise((ok,fail)=>{const r=new FileReader();r.onerror=fail;r.onload=()=>ok(String(r.result));r.readAsDataURL(blob);});
  function arm(){
    const c=canvas(),initial=peek(),kind='video/webm;codecs=vp8';
    if(record||!initial||initial.state.t!==0||initial.play!=='运行'||!initial.lock||initial.receipt?.status!=='PLACED_FIXED_LEFT')
      throw Error('Actual paused Bob pose missing');
    if(!c.captureStream||!MediaRecorder.isTypeSupported(kind))throw Error('Native VP8 unavailable');
    const stream=c.captureStream(0),track=stream.getVideoTracks()[0];
    if(typeof track?.requestFrame!=='function')throw Error('Native on-paint stream unavailable');
    const r={c,initial,stream,track,kind,trace:[],parts:[],clock:[],images:[],phases:[],bytes:0,zeroPaints:0,confirmed:false};
    record=r;
    const original=(key,f)=>{
      if(!r.images.some(i=>i.key===key))r.images.push({key,frame:f,png:c.toDataURL('image/png')});
    };
    original('A-release-real-canvas',initial);
    const labels=['B-first-downward','C-left-apex','D-first-upward','E-right-return'];
    const bracketed=[
      (a,b)=>a.thetaRad>0&&b.thetaRad<=0&&b.omega<0,
      (a,b)=>a.omega<0&&b.omega>=0&&b.thetaRad<0,
      (a,b)=>a.thetaRad<0&&b.thetaRad>=0&&b.omega>0,
      (a,b)=>a.omega>0&&b.omega<=0&&b.thetaRad>0,
    ];
    const nativeBounded=(f)=>{
      const [w,h]=f.size,canvas=f.canvas;
      const visible={left:Math.max(0,-canvas.left),right:Math.min(w,innerWidth-canvas.left),
        top:Math.max(0,-canvas.top),bottom:Math.min(h,innerHeight-canvas.top)};
      const inside=(a,b)=>a.left>=b.left&&a.right<=b.right&&a.top>=b.top&&a.bottom<=b.bottom;
      const padded=(q,r)=>({left:q.x-r,right:q.x+r,top:q.y-r,bottom:q.y+r});
      const gap=(a,b)=>Math.max(b.left-a.right,a.left-b.right,b.top-a.bottom,a.top-b.bottom);
      const moved=(x)=>({left:x.left-canvas.left,top:x.top-canvas.top,right:x.right-canvas.left,bottom:x.bottom-canvas.top});
      const card=f.card, lock=f.lock;
      if(!f.texts.rod?.ink||!card||!lock||f.receipt?.status!=='PLACED_FIXED_LEFT'||!f.receipt?.painted)return false;
      const shapes=[padded(f.bob,f.bob.r+1),padded(f.pivot,f.pivot.r+.5),...f.support.map(q=>padded(q,1.6)),
        f.texts.rod.ink,padded(f.ghost[1],Math.max(4,.08*f.receipt.anchor.ppm)+1.25)];
      if(shapes.some(b=>gap(b,card)<10||gap(b,lock)<.5))return false;
      const chrome=Object.entries(f.chrome).filter(([k])=>k!=='tools-menu').map(([,x])=>moved(x));
      return [...shapes,card,lock].every(b=>inside(b,visible)&&chrome.every(o=>gap(b,o)>=.5));
    };
    const observer=new MutationObserver(()=>{
      if(r.error)return;
      try{
        const f=peek();
        if(!f||canvas()!==c||f.size.join('x')!==initial.size.join('x'))throw Error('Lost real Bob same-paint canvas');
        const a=r.trace.at(-1)??r.initial;
        if(f.state.t===a.state.t)return;
        if(f.state.t< a.state.t||!r.confirmed||f.state.t>phaseBudget||r.trace.length>=500)
          throw Error('Unexpected native paint timing outside one-cycle budget');
        // Observe extra genuine paint before UI Pause acknowledgement as well.
        r.trace.push(f);
        if(!r.visualRisk&&!nativeBounded(f)){
          r.visualRisk={t:f.state.t,serial:f.serial};
          original('hold-first-real-visual-risk',f);
        }
        const k=r.phases.length;
        if(k<labels.length&&bracketed[k](a.state,f.state)){
          const key=labels[k];
          r.phases.push({key,before:a.state.t,after:f.state.t,serial:f.serial,
            thetaBracket:[a.state.thetaRad,f.state.thetaRad],omegaBracket:[a.state.omega,f.state.omega]});
          original(key+'-real-canvas',f);
        }
      }catch(e){r.error=String(e.stack??e);}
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
  const status=()=>record&&{bytes:record.bytes,phases:record.phases.length,error:record.error??null,started:record.started,zeroPaints:record.zeroPaints};
  const finish=async()=>{
    const r=record;if(!r)return null;
    r.observer.disconnect();
    if(r.rec.state!=='inactive')r.rec.stop();
    const stopped=await Promise.race([r.done,new Promise(ok=>setTimeout(()=>ok(false),5000))]);
    r.stream.getTracks().forEach(t=>t.stop());record=null;
    return {stopped,initial:r.initial,trace:r.trace,clock:r.clock,started:r.started,confirmed:r.confirmed,error:r.error,
      phases:r.phases,visualRisk:r.visualRisk,zeroPaints:r.zeroPaints,final:peek(),images:r.images,
      video:r.parts.length?await data(new Blob(r.parts,{type:r.kind})):null};
  };
  window.__pfM11Follow={peek,inputs,arm,prefix,confirm,status,finish,flush:()=>{if(record?.rec.state==='recording')record.rec.requestData();}};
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

function identity(f,zero=false,bob=true){
  const d=f?.state;assert.ok(d?.mode==='pendulum-compare'&&f.theme==='chalkboard','Actual 2D M11 classroom mode missing');
  assert.equal(d.initialAngleDeg,60);assert.equal(d.lengthL,L);assert.equal(d.gravityG,9.8);
  assert.equal(d.dampingGamma,0);assert.equal(d.driveAccelAmp,0);
  if(bob)assert.ok(f.lock&&f.receipt?.painted&&f.texts.lock?.text.startsWith('随动参考系锁定: '),'Actual Bob observation lock/readout absent');
  else assert.ok(!f.lock&&!f.receipt&&!f.texts.lock,'Ground still owns the stale Bob camera badge or HUD layout');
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
    ['geometryLabel','neutral',g.labels.rod.ink,5],['lock','cyan-lock',g.labels.lock.ink,inkPalette.minimum],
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
  return p.evaluate(async({encoded,checks,inkPalette})=>{
    const raw=Uint8Array.from(atob(encoded),c=>c.charCodeAt(0));
    const img=await createImageBitmap(new Blob([raw],{type:'image/png'}));
    const c=document.createElement('canvas');c.width=img.width;c.height=img.height;
    const ctx=c.getContext('2d',{willReadFrequently:true});ctx.drawImage(img,0,0);img.close();
    const predicates={
      neutral:(r,g,b)=>Math.min(r,g,b)>=137&&Math.max(r,g,b)-Math.min(r,g,b)<=70,
      sky:(r,g,b)=>b>145&&g>100&&b-r>40&&g-r>27,
      green:(r,g,b)=>g>125&&g-r>35&&g-b>21,
      'cyan-lock':(r,g,b)=>{
        const d=[r,g,b].map((v,i)=>Math.abs(v-inkPalette.target[i]));
        return Math.max(...d)<=inkPalette.maxChannel&&d.reduce((a,b)=>a+b,0)<=inkPalette.maxSum;
      },
    };
    return checks.map(row=>{
      const [x,y,r,q]=row.native;
      if(x<0||y<0||r>c.width||q>c.height||x>=r||y>=q)throw Error('Invalid native original ROI '+row.id);
      const px=ctx.getImageData(x,y,r-x,q-y).data;let count=0;
      for(let i=0;i<px.length;i+=4)if(px[i+3]===inkPalette.solidAlpha&&predicates[row.kind](px[i],px[i+1],px[i+2]))count++;
      return {...row,count};
    });
  },{encoded:bytes.toString('base64'),checks,inkPalette});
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
  (row.stills??={})[file]={before,after,v};
  return {before,after,raw,v};
}


async function enroll(p,host,row){
  p.setDefaultTimeout(10000);
  p.on('pageerror',e=>row.errors.push(String(e)));
  p.on('console',m=>{if(row.console.length<40)row.console.push([m.type(),m.text().slice(0,1000)]);});
  await p.route('**/*',r=>{
    const u=new URL(r.request().url());
    if(u.origin===host.origin||u.protocol==='blob:'||u.protocol==='data:')return r.continue();
    row.external.push(u.origin+u.pathname);return r.abort();
  });
  await p.addInitScript(install,{phaseBudget:T+.31});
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
  {
    const speed=top.getByRole('combobox',{name:'播放倍速',exact:true});
    const options=await speed.locator('option').evaluateAll(o=>o.map(x=>x.value));
    const i=options.indexOf(await speed.inputValue()),j=options.indexOf('0.5');
    assert.ok(i>=0&&j>=0&&i!==j);
    for(let k=0;k<Math.abs(i-j);k++)await speed.press(i>j?'ArrowUp':'ArrowDown');
    assert.equal(await speed.inputValue(),'0.5');row.actualRate=Number(await speed.inputValue());
  }
  await settle(p);
  const ground=await peek(p);identity(ground,true,false);
  row.initialGroundOwnership=ground;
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
  return {play,original,ground,tools,menu,select,reset:top.getByTestId('btn-reset')};
}
const dataBytes=v=>Buffer.from(v.split(',')[1],'base64');

function mediaGeometry(f){
  const g=geometry(f,view),bob={x:g.bob.x-g.canvas.left,y:g.bob.y-g.canvas.top};
  const even=x=>Math.floor(x/2)*2;
  const crop=(l,t,r,b)=>{const x=even(l),y=even(t);return{x,y,w:Math.ceil((r-x)/2)*2,h:Math.ceil((b-y)/2)*2};};
  // Lower-rod stripe stays inside the real Canvas even when the pivot itself is lost.
  // It is not a proxy for the visual fit gate: its only job is to prove genuine VP8 motion.
  const drop=.25*g.rod, y=bob.y-drop;
  return {size:f.size,bob,drop,bobCrop:crop(bob.x-15,bob.y-15,bob.x+15,bob.y+15),
    stripe:crop(bob.x-(drop+4)*Math.tan(angle)-14,y-2,bob.x+(drop+4)*Math.tan(angle)+14,y+2)};
}
function decodeMedia(file,geo){
  const probe=process.env.PHYSFORGE_FFPROBE_BIN??'ffprobe',ff=process.env.PHYSFORGE_FFMPEG_BIN??'ffmpeg',opts={timeout:25000,maxBuffer:32*1024*1024};
  const meta=JSON.parse(execFileSync(probe,['-v','error','-select_streams','v:0','-show_streams','-show_frames',
    '-show_entries','stream=codec_name,width,height:frame=pts_time,best_effort_timestamp_time','-of','json',file],opts));
  assert.equal(meta.streams.length,1);assert.deepEqual([meta.streams[0].codec_name,meta.streams[0].width,meta.streams[0].height],['vp8',...geo.size]);
  const n=meta.frames.length;assert.ok(n>=1&&n<=540);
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
    &&v.bob&&dist2(v.bob,geo.bob)<=3.5&&v.rod&&Math.abs(v.rod.x-expected)<=5),'Actual paused zero-frame bob/rod absent');
  return {frames:f.length,initialRodX:f[0].rod.x};
}

function liveMedia(frames,prefix,geo){
  assert.ok(prefix.frames>=1&&frames.length>=prefix.frames+90,'Too few actual native VP8 frames for a full period');
  assert.ok(frames.every((v,i)=>Number.isFinite(v.pts)&&(i===0||v.pts>frames[i-1].pts)&&v.bob&&dist2(v.bob,geo.bob)<=3.5),
    'Native decoded timestamps or stationary Bob raster center not sustained');
  const active=frames.slice(prefix.frames), found=active.filter(v=>v.rod);
  assert.ok(found.length>=Math.max(86,active.length*.89),'Actual native moving rod samples missing');
  const maxGap=Math.max(...found.slice(1).map((v,i)=>v.pts-found[i].pts));
  assert.ok(maxGap<=.18,'Actual on-paint VP8 has a discontinuity: '+maxGap);
  const x=geo.bob.x, extent=(geo.bob.y-(geo.stripe.y+geo.stripe.h/2))*Math.tan(angle);
  assert.ok(prefix.initialRodX<=x-.86*extent,'Prefix true rod is not at its actual release side');
  // Rod is seen in the horizontal stripe on both sides, not only at one crossing.
  const down=found.findIndex(v=>v.rod.x>=x-4);
  assert.ok(down>0&&found.slice(0,down).some(v=>v.rod.x<=x-.72*extent),'Native video never showed the approach to down');
  const opposite=found.findIndex((v,i)=>i>down&&v.rod.x>=x+.86*extent);
  assert.ok(opposite>down,'Native video never showed the opposite release side');
  const up=found.findIndex((v,i)=>i>opposite&&v.rod.x<=x+4);
  assert.ok(up>opposite,'Native video never showed the first upward passage');
  const end=found.at(-1);
  assert.ok(found.slice(up+1).some(v=>v.rod.x<=x-.86*extent)&&end.rod.x<=x-.86*extent,
    'Native video never showed the original side returning');
  const forwardSamples=found.slice(1,opposite+1).filter((v,i)=>v.rod.x>found[i].rod.x+.20).length;
  const backwardSamples=found.slice(opposite+1).filter((v,i)=>v.rod.x<found[opposite+i].rod.x-.20).length;
  assert.ok(forwardSamples>=15&&backwardSamples>=15,'Both native optical motion lobes must be present');
  const downToUp=found[up].pts-found[down].pts;
  near(downToUp,T,.26,'VP8 observed center-to-center wall time at half speed');
  assert.ok(end.pts-found[down].pts>=1.5*T-.28&&end.pts-found[down].pts<=1.5*T+.40,
    'Actual native VP8 ends before return or runs beyond the narrow witness');
  return {decodedFrames:frames.length,activeRodFrames:found.length,maxActivePtsGap:maxGap,
    stationaryBobMaxPx:Math.max(...frames.map(v=>dist2(v.bob,geo.bob))),forwardSamples,backwardSamples,
    opticalOrderPts:[found[down].pts,found[opposite].pts,found[up].pts,end.pts],downToUp,
    note:'VP8 RGB rod-stripe transitions corroborate temporal order. The physical event brackets come separately from true same-paint telemetry.'};
}
function mediaFile(row,file,bytes){
  const at=path.join(out,file);
  fs.writeFileSync(at,bytes);
  const v={file,bytes:bytes.length,sha256:hash(bytes)};
  row.files.push(v);return {...v,path:at};
}
function actualPhases(read){
  assert.deepEqual(read.phases.map(x=>x.key),phases.map(x=>x.key));
  let last=0;
  for(const [i,p] of read.phases.entries()){
    const expect=phases[i].expect;
    assert.ok(p.before>last&&p.after>p.before&&p.before<=expect&&p.after>=expect&&p.after-p.before<=.05,
      'Actual '+p.key+' did not bracket accepted analytic phase '+expect+': '+JSON.stringify(p));
    assert.ok(read.trace.some(f=>f.serial===p.serial&&f.state.t===p.after),'No true same-paint serial for '+p.key);
    last=p.after;
  }
  return read.phases.map((p,i)=>({...p,analyticReuse:phases[i].expect}));
}
function runGeometry(f,a){
  const g=geometryProof(f,view,a,'PLACED_FIXED_LEFT');
  const match=g.labels.lock.text.match(/\((-?\d+\.\d{2}), (-?\d+\.\d{2})\) m$/);
  assert.ok(match,'Actual badge lacks signed x/y readout');
  near(Number(match[1]),L*Math.sin(f.state.thetaRad),.0051,'Actual lock x at this paint');
  near(Number(match[2]),-L*Math.cos(f.state.thetaRad),.0051,'Actual lock y at this paint');
  return g;
}
function groundGeometry(f,seed){
  identity(f,false,false);
  assert.deepEqual(f.viewport,view);assert.deepEqual(f.size,seed.size);assert.deepEqual(f.canvas,seed.canvas);
  const rod=dist2(f.bob,f.pivot),ro=dist2(seed.bob,seed.pivot),p=f.state;
  near(dist2(f.pivot,seed.pivot),0,.60,'New exact reference exit failed to restore original Ground camera pivot');
  near(rod,ro,.27,'Ground camera scale inherited Bob change');
  near(f.bob.x-f.pivot.x,ro*Math.sin(p.thetaRad),.25,'Ground actual x agrees at same held pose');
  near(f.bob.y-f.pivot.y,ro*Math.cos(p.thetaRad),.25,'Ground actual y agrees at same held pose');
  return {pivot:f.pivot,bob:f.bob,rod,groundBeforePivot:seed.pivot,groundBeforeRod:ro,state:p};
}
async function restoreGround(p,row,ctl,held){
  const {tools,menu,select,ground,original}=ctl;
  await tools.click();await menu.waitFor({state:'visible'});
  assert.equal(await select.inputValue(),'shm-bob');await select.press('ArrowUp');
  await until(p,()=>document.querySelector('[data-testid="select-reference-frame"]')?.value==='ground'&&
    window.__pfM11Follow.peek()?.play==='运行'&&!window.__pfM11Follow.peek()?.lock&&!window.__pfM11Follow.peek()?.receipt);
  await tools.click();await menu.waitFor({state:'hidden'});await settle(p);
  const s=await still(p,row,'G-paused-real-Bob-to-Ground-return',view);
  assert.deepEqual(wire(s.before),wire(s.after),'Exact current Ground camera/pose changed while held');
  assert.deepEqual(s.before.state,held.state,'Real Bob-to-Ground transition changed paused solver state');
  const newG=groundGeometry(s.before,ground),same0=groundGeometry(ground,ground);
  near(original.bob.x-ground.pivot.x,0,.60,'Initial camera horizontal anchor must not silently drift');
  near(original.bob.y-ground.pivot.y,76.288,.60,'Measured new fixed anchor versus original Ground basis');
  const j=await journal(p);
  assert.deepEqual(j.filter(e=>e.id==='select-reference-frame'&&e.type==='change').map(e=>[e.value,e.trusted]),
    [['shm-bob',true],['ground',true]]);
  row.groundOwnership={restored:newG,original:same0,actualPng:s.v,pausedTransitionOnly:true,noGroundMotion:true};
}


async function cycle(p,host,row){
  row.phase='native-release-and-armed-recorder';
  const c=await enroll(p,host,row),{play,original,reset}=c;
  assert.deepEqual(original.state,c.ground.state);
  row.bobRelease=original;const g0=runGeometry(original,null);
  const geo=mediaGeometry(original),status=()=>p.evaluate(()=>window.__pfM11Follow.status());
  let started=false,result,waitError=null,read;
  try{
    await p.evaluate(()=>window.__pfM11Follow.arm());started=true;
    let last=0;
    // A known trusted native Reset repaint from the unchanged paused t=0
    // state yields the actual first frames of this recorder. Never Play
    // unless an independently decoded prefix from these exact bytes exists.
    for(let i=0;i<6&&!row.prefix;i++){
      const b=await status();await reset.click();
      try{await p.waitForFunction(n=>window.__pfM11Follow.status()?.zeroPaints>n,b.zeroPaints,{timeout:1500});}
      catch(e){row.primes.push({i,error:e.message.split('\n')[0]});continue;}
      await settle(p);
      const same=await peek(p);assert.deepEqual(wire(same),wire(original),'Real held recorder reset changed the paused scene');
      await p.evaluate(()=>window.__pfM11Follow.flush());
      try{await p.waitForFunction(n=>window.__pfM11Follow.status()?.bytes>n,last,{timeout:1100});}catch{}
      const prefix=await p.evaluate(()=>window.__pfM11Follow.prefix());
      if(!prefix||prefix.bytes<=last)continue;
      last=prefix.bytes;
      const file=path.join(out,'temporary-paused-recorder-prefix.webm'),bytes=dataBytes(prefix.data);
      assert.equal(bytes.length,last);fs.writeFileSync(file,bytes);
      try{
        const proof=prefixWitness(decodeMedia(file,geo),geo);
        await p.evaluate(n=>window.__pfM11Follow.confirm(n),last);
        row.prefix={...proof,...mediaFile(row,'m11-bob-native-same-recorder-paused-prefix.webm',bytes)};
      }catch(e){row.primes.push({i,bytes:last,error:e.message.split('\n')[0]});}
      finally{fs.rmSync(file,{force:true});}
    }
    assert.ok(row.prefix,'No decoded same-recorder held prefix, Play not issued');
    row.phase='live-observation-through-first-true-return';
    await play.click();
    await until(p,()=>{const s=window.__pfM11Follow.status();return s?.phases===4||Boolean(s?.error);},undefined,10000);
  }catch(e){waitError=String(e.stack??e);}
  finally{
    if(started){
      try{
        if(await play.getAttribute('aria-label')==='暂停')await play.click();
        await until(p,()=>window.__pfM11Follow.peek()?.play==='运行');
      }catch(e){waitError??=String(e.stack??e);}
      finally{
        read=await p.evaluate(()=>window.__pfM11Follow.finish());
        if(read){
          if(read.video)row.mediaOriginal=mediaFile(row,'m11-bob-native-through-return.webm',dataBytes(read.video));
          row.phaseOriginals=read.images.map(({key,frame,png:raw})=>{
            const bytes=dataBytes(raw);
            return {key,frame,original:evidence(row,key+'-canvas-raw',bytes,'Exact unchanged native Canvas at this observed paint',frame.size)};
          });
          const name='m11-bob-native-paint-and-encoder-clock.json';
          write(name,Object.fromEntries(Object.entries(read).filter(([k])=>!['video','images'].includes(k))));
          const raw=fs.readFileSync(path.join(out,name));
          row.paintTrace={file:name,sha256:hash(raw),bytes:raw.length};
          if(read.final?.play==='运行'){
            await settle(p);result=await still(p,row,'F-real-pause-after-observed-return',view);
            await p.waitForTimeout(150);
            row.held=await peek(p);
          }
        }
      }
    }
    row.inputs=await journal(p);
    row.beforeNativeGates={waitError,readError:read?.error??null,visualRisk:read?.visualRisk??null,count:read?.trace.length??0,
      phases:read?.phases??[],started:read?.started??null,pauseExists:Boolean(result)};
    write('native-receipt-before-gates.json',row);
  }

  assert.ok(read&&read.stopped&&read.confirmed&&!waitError&&!read.error&&row.mediaOriginal&&row.prefix&&result,
    waitError??read?.error??'Missing authentic recording, complete native cycle or true Pause');
  assert.equal(read.started.t,0);assert.equal(read.started.play,'运行');assert.ok(read.zeroPaints>0);
  assert.deepEqual(wire(result.before),wire(result.after));
  assert.deepEqual(wire(result.after),wire(row.held),'True Pause let the same visible state move');
  assert.equal(result.before.play,'运行');
  const trace=read.trace, terminal=read.phases.at(-1);
  assert.ok(trace.length>=94&&terminal&&result.before.state.t>=terminal.after&&result.before.state.t<=terminal.after+.14);
  row.phases=actualPhases(read);
  assert.ok(row.phaseOriginals.some(x=>x.key==='A-release-real-canvas'));
  for(const q of row.phases)assert.ok(row.phaseOriginals.some(x=>x.key===q.key&&x.frame.serial===q.serial));
  const physical=(trace.at(-1).state.t-trace[0].state.t),wall=(trace.at(-1).at-trace[0].at)/1000, rate=physical/wall;
  assert.ok(rate>=.44&&rate<=.56,'Actual motion does not match 0.5× wall/physical delay: '+rate);
  row.live={rate,physical,wall,paints:trace.length,first:trace[0].state.t,last:trace.at(-1).state.t};
  const rawVideo=fs.readFileSync(row.mediaOriginal.path),rawPrefix=fs.readFileSync(row.prefix.path);
  assert.ok(rawVideo.subarray(0,rawPrefix.length).equals(rawPrefix),'Paused native byte prefix is not from this exact recorder');
  const decoded=decodeMedia(row.mediaOriginal.path,geo);
  write('m11-bob-native-ffprobe-pts-raster.json',decoded);
  row.media=liveMedia(decoded,row.prefix,geo);

  // Native originals, genuine timing trace and VP8 are all retained before
  // assessing the visual gate. Do not paper over a later image defect.
  row.phase='strict-native-composition-and-glyph-checks';
  const pauseGeometry=runGeometry(result.before,g0);
  let prev=original,maxGap=0,maxAnchorMove=0,maxRodScaleMove=0,minRoom=Infinity;
  for(const frame of trace){
    const d=frame.state.t-prev.state.t;
    assert.ok(d>0&&d<=.05&&frame.serial>prev.serial&&frame.at>prev.at,'Missing real on-paint timeline across the cycle');
    const g=runGeometry(frame,g0);
    for(const b of Object.values(g.ink))
      minRoom=Math.min(minRoom,b.left-g.safe.left,g.safe.right-b.right,b.top-g.safe.top,g.safe.bottom-b.bottom);
    maxAnchorMove=Math.max(maxAnchorMove,dist2(g.bob,g0.bob));
    maxRodScaleMove=Math.max(maxRodScaleMove,Math.abs(g.rod-g0.rod));
    maxGap=Math.max(maxGap,d);prev=frame;
  }
  row.visualSummary={maxGap,maxAnchorMove,maxRodScaleMove,minCanvasInkGap:minRoom,observedRodLengthCss:g0.rod,
    letteredFrames:[],scope:'One unchanged fixed Bob camera and independently moving rig. Native tests, not computed envelope alone.'};
  for(const x of row.phaseOriginals){
    if(x.key==='first-measured-visual-risk')continue;
    const g=runGeometry(x.frame,g0),raw=fs.readFileSync(path.join(out,x.original.file));
    assert.equal(hash(raw),x.original.sha256);
    const ink=await pixels(p,raw,probeRegions(g,true,png(raw)));requirePixels(ink);
    row.visualSummary.letteredFrames.push({key:x.key,source:x.original,phase:x.frame.state.t,ink,geometry:g});
  }
  assert.equal(row.visualSummary.letteredFrames.length,5);
  row.pauseInk=await pixels(p,result.raw,probeRegions(pauseGeometry,false,png(result.raw)));requirePixels(row.pauseInk);
  row.fixedPause=pauseGeometry;
  assert.ok(!read.visualRisk,'A real measured post-fix visual risk was retained');

  // For F only: go back once at the real held event. No Ground playback.
  row.phase='trusted-paused-exit-restores-ground-ownership';
  await restoreGround(p,row,c,result.before);
  row.inputs=await journal(p);
  assert.deepEqual(row.inputs.filter(e=>e.id==='btn-play-pause'&&e.type==='click').map(e=>[e.label,e.trusted]),
    [['运行',true],['暂停',true]]);
  assert.ok(row.inputs.some(e=>e.id==='trusted-speed'&&e.type==='change'&&e.value==='0.5'&&e.trusted));
  assert.deepEqual(row.inputs.filter(e=>e.id==='select-reference-frame'&&e.type==='change').map(e=>[e.value,e.trusted]),
    [['shm-bob',true],['ground',true]]);
  assert.ok(!row.inputs.some(e=>e.type==='click'&&['btn-step','btn-fullscreen-speech'].includes(e.id)));
  const changes=row.inputs.filter(e=>e.type==='click'&&e.id==='btn-reset');
  assert.ok(changes.length>0&&changes.every(e=>e.trusted&&e.at<row.inputs.find(e=>e.id==='btn-play-pause'&&e.type==='click').at));
  row.status='PASS_ONE_SCOPED_NATIVE_BOB_CYCLE_AND_GROUND_RETURN_NOT_STRICT';
  row.phase='end';
}
function selfTest(){
  [.5898897432866513,1.1797794865733027,1.769669229859954,2.3595589731466053].forEach((x,i)=>
    near(phases[i].expect,x,1e-14,'Frozen prior oracle fourths'));
  const frames=phases.map((p,i)=>({serial:i+1,state:{t:p.expect+.004}}));
  const fixture={trace:frames,phases:phases.map((p,i)=>({key:p.key,before:p.expect-.004,after:frames[i].state.t,serial:i+1}))};
  assert.equal(actualPhases(fixture).length,4);
  assert.throws(()=>actualPhases({...fixture,phases:fixture.phases.slice(0,1)}),'Reject a quarter-cycle as full');
  assert.throws(()=>actualPhases({...fixture,trace:frames.slice(0,3)}),'Reject a reported but not painted return');
  assert.throws(()=>png(Buffer.alloc(24)));
  const healthy={left:12,right:198,top:72,bottom:216}, rig={left:221,right:864,top:12,bottom:334};
  assert.ok(gap(healthy,rig)>=10);
  assert.ok(!inside(disc({x:545.093,y:-36.262},4),{left:0,top:0,right:1232,bottom:672}));
  assert.deepEqual(inkPalette,{solidAlpha:255,target:[54,180,237],maxChannel:5,maxSum:10,minimum:5});
  const geo={bob:{x:542,y:217},stripe:{x:440,y:170,w:204,h:4}},extent=(geo.bob.y-172)*Math.tan(angle);
  const prefix={frames:2,initialRodX:geo.bob.x-extent};
  const staticFrames=[0,.28].map(pts=>({pts,bob:geo.bob,rod:{x:prefix.initialRodX,y:172}}));
  for(let i=0;i<=2*T*60;i++){
    const t=i/60;
    staticFrames.push({pts:.4+t,bob:geo.bob,rod:{x:geo.bob.x-extent*Math.cos(Math.PI*t/T),y:172}});
  }
  assert.equal(liveMedia(staticFrames,prefix,geo).decodedFrames,staticFrames.length);
  assert.throws(()=>liveMedia(staticFrames.slice(0,180),prefix,geo),'Reject correct prefix and down/apex but no return');
  const shifted=staticFrames.map((x,i)=>i===120?{...x,bob:{x:geo.bob.x+4,y:geo.bob.y}}:x);
  assert.throws(()=>liveMedia(shifted,prefix,geo),'Reject decoded Bob motion despite complete rod phase order');
  return {passed:14,mode:'static exact phase/candidate/counterexample fixtures only; no capture'};
}
async function main(){
  fs.mkdirSync(out,{recursive:true});
  const row={status:'NOT_RUN',phase:'check-exact-archive',viewport:view,files:[],errors:[],external:[],console:[],primes:[]};
  const report={status:'NOT_RUN',source,run:process.env.GITHUB_RUN_ID,strict:false,
    scope:'Only M11 60-degree 1280×720 chalkboard Bob Studio, first return and one paused Ground ownership restoration. No Ground cycle, Story, compact, external hardware, other themes or presets.',
    reused:{priorScopedNativeReadback:pin.scopedReadback,groundCycle:pin.groundCycle,tallStory:47279017353,compactStory:47256404081},
    row};
  let browser,host;
  try{
    const root=path.resolve(env('PF_M11_EXACT_DIST'));
    report.runtime=verifyExact(root);report.selfTest=selfTest();
    const {chromium}=await import(pathToFileURL(path.resolve(env('PHYSFORGE_PLAYWRIGHT_ENTRY'))).href);
    host=await serve(root);
    browser=await chromium.launch({headless:true,executablePath:env('PHYSFORGE_CHROME'),
      args:['--no-sandbox','--disable-dev-shm-usage','--disable-background-networking','--no-proxy-server']});
    report.browser=browser.version();
    const context=await browser.newContext({viewport:{width:view[0],height:view[1]},deviceScaleFactor:view[2],locale:'zh-CN',serviceWorkers:'block'});
    const p=await context.newPage();
    try{await cycle(p,host,row);}finally{await context.close();}
    assert.deepEqual(row.errors,[]);assert.deepEqual(row.external,[]);
    report.status=row.status;
  }catch(e){
    const place=row.phase;
    row.status='HOLD_NATIVE_CYCLE_ROUTE_OR_COMPOSITION';
    row.error=String(e.stack??e);report.status=row.status;report.failedAt=place;process.exitCode=1;
  }finally{
    write('m11-bob-native-cycle-receipt.json',report);
    if(browser)await browser.close();
    if(host)await new Promise(resolve=>host.server.close(resolve));
  }
  console.log(JSON.stringify({status:report.status,source,row:{phase:row.phase,error:row.error,phases:row.phases?.map(p=>p.key),
    native:row.live?.paints,decoded:row.media?.decodedFrames}}));
}
if(process.argv.includes('--self-test'))console.log(JSON.stringify(selfTest()));
else await main();
