import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';

// Only the accepted 60-degree classroom Bob Study product, never rebuilt here.
const base='3a7a96f542cde1c0ba9df330c2de3b4184eed154';
const source='a9160add490c09fbf74e3e0fc2fbc1e208740469';
const script='scripts/requalification-m11-bob-studio-return-only-native.mjs';
const workflow='.github/workflows/v4-m11-bob-studio-return-only-native.yml';
const model='mech-shm-resonance',id='large-angle-nonisochronous',L=1.2,angle=Math.PI/3;
const view=[1280,720,1];
const out=process.env.PF_M11_PROOF_OUT??'artifacts/requalification-m11-bob-studio-return-only';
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
const hash=b=>createHash('sha256').update(b).digest('hex');
const git=(...args)=>execFileSync('git',args,{encoding:'utf8'}).trim();
const env=k=>{const value=process.env[k];assert.ok(value,'Missing real runner input '+k);return value;};
const near=(a,b,tol,msg)=>assert.ok(Number.isFinite(a)&&Number.isFinite(b)&&Math.abs(a-b)<=tol,msg+': '+a+' vs '+b);
const write=(name,record)=>fs.writeFileSync(path.join(out,name),JSON.stringify(record,null,2)+'\n');
function requireExactProofPaths(actual,expected=[script,workflow]){
  assert.ok(Array.isArray(actual)&&actual.every(x=>typeof x==='string'));
  const sorted=actual.slice().sort();
  assert.deepEqual(sorted,expected.slice().sort(),'Only the exact inert G script and intended workflow may differ');
  return sorted;
}
function verifyCheckedOutProof(){
  const head=git('rev-parse','HEAD');assert.equal(head,env('GITHUB_SHA'));
  assert.equal(git('merge-base',base,head),base);
  const files=requireExactProofPaths(git('diff','--name-only',base,head).split('\n'));
  for(const p of files)
    assert.deepEqual(fs.readFileSync(p),execFileSync('git',['show',head+':'+p]));
  return {head,files};
}
function verifyExact(root){
  const {head}=verifyCheckedOutProof();
  for(const [file,sha] of Object.entries(exactBlobs)){
    assert.equal(git('rev-parse',source+':'+file),sha);
    assert.equal(git('rev-parse',base+':'+file),sha);
  }
  const archive=JSON.parse(fs.readFileSync(path.join(out,'archive-input-receipt.json'),'utf8'));
  assert.deepEqual(archive.dist,{id:pin.artifact,bytes:pin.bytes,sha256:pin.zip,crcEntries:pin.files+1});
  assert.deepEqual(archive.previousRun,{id:pin.run,head:pin.runHead,conclusion:'failure',buildStep:'success'});
  assert.equal(archive.noRebuild,true);
  assert.deepEqual(archive.preservedBobCycle,{run:47284716901,activation:'08b10bc5f3b75322b03f30313ace95f12603d0e0',conclusion:'failure',
    artifact:15816948710,bytes:5008253,sha256:'d899a954638779040d62745ac53d3d63f050d04c650cd22bf305a55ba82e6a8b',scope:'A–F verified separately; no cycle rerun'});
  assert.equal(hash(fs.readFileSync(env('PF_M11_EXACT_ZIP'))),pin.zip);
  assert.equal(hash(fs.readFileSync(env('PF_M11_FONT_PATH'))),pin.font);
  const card=JSON.parse(fs.readFileSync(pin.scopedReadback,'utf8'));
  assert.equal(card.testedProduct,source);assert.equal(card.nativeArchive.id,pin.scopedNative);assert.equal(card.nativeArchive.sha256,pin.scopedZip);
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
  let serial=0;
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
    'preset-select','btn-play-pause','btn-reset','btn-step','btn-reset-view']);
  for(const type of ['click','keydown','input','change'])document.addEventListener(type,e=>{
    const item=e.target?.closest?.('button,select'),id=item?.getAttribute('aria-label')==='播放倍速'?'trusted-speed':item?.dataset.testid??null;
    if(!item||(id!=='trusted-speed'&&!acceptInput.has(id)))return;
    inputs.push({type,id,label:item.getAttribute('aria-label'),key:e.key??null,
      value:item instanceof HTMLSelectElement?item.value:null,trusted:e.isTrusted,at:performance.now()});
  },true);
  document.addEventListener('wheel',e=>{
    if(e.target!==canvas())return;
    inputs.push({type:'wheel',id:'simulation-canvas',trusted:e.isTrusted,deltaY:e.deltaY,x:e.clientX,y:e.clientY,at:performance.now()});
  },true);
  function peek(){
    const c=canvas(),p=c&&frames.get(c),s=c?.dataset.shmRendered;
    if(!p||!s||!p.rod||!p.support||!p.pivot||!p.bob||!p.ghost||!p.card||!p.reference||!p.referencePoint||!p.projection)return null;
    return {serial:p.serial,at:performance.now(),size:[c.width,c.height],canvas:rect(c),
      viewport:[innerWidth,innerHeight,devicePixelRatio],theme:document.documentElement.dataset.theme,play:play(),
      zoom:test('viewport-zoom-badge')?.textContent?.trim()??null,
      state:JSON.parse(s),bob:p.bob,pivot:p.pivot,rod:p.rod,support:p.support,ghost:p.ghost,card:p.card,
      reference:p.reference,referencePoint:p.referencePoint,projection:p.projection,texts:p.texts,lock:p.lock??null,
      receipt:c.dataset.m11FollowCardLayout?JSON.parse(c.dataset.m11FollowCardLayout):null,
      chrome:Object.fromEntries(['topbar','tools-menu','stage-tool-dock','right-control-panel','floating-scope-dock','btn-expand-oscilloscope','left-catalog-sidebar','fullscreen-title','fullscreen-formula','fullscreen-controls','story-hud','story-caption']
        .map(id=>[id,rect(test(id))]).filter(([,b])=>b&&b.width>0&&b.height>0))};
  }

  window.__pfM11Follow={peek,inputs};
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
async function still(p,row,file,view){
  const before=await peek(p);
  const raw=await p.screenshot({scale:'device',caret:'initial'});
  const [w,h,dpr]=view;
  const v=evidence(row,file,raw,'Composited unchanged native Playwright device PNG',[w*dpr,h*dpr]);
  const after=await peek(p);
  (row.stills??={})[file]={before,after,v};
  return {before,after,raw,v};
}



const dia=f=>dist2(f.bob,f.pivot);
function nativeGeometry(f){
  assert.deepEqual(f.viewport,view);
  assert.deepEqual(f.size,[1232,672]);
  near(f.canvas.width,f.size[0],1e-5,'Real CSS-to-back x');
  near(f.canvas.height,f.size[1],1e-5,'Real CSS-to-back y');
  const rod=dia(f),q=f.state;
  near(f.bob.x-f.pivot.x,rod*Math.sin(q.thetaRad),.25,'Actual signed nonlinear x at the same held pose');
  near(f.bob.y-f.pivot.y,rod*Math.cos(q.thetaRad),.25,'Actual signed nonlinear y at the same held pose');
  near(f.ghost[1].x-f.pivot.x,rod*Math.sin(q.thetaLinearRad),.25,'Actual held comparator x');
  near(f.ghost[1].y-f.pivot.y,rod*Math.cos(q.thetaLinearRad),.25,'Actual held comparator y');
  assert.ok(f.bob.r>4&&f.pivot.r>=4);
  return {pivot:f.pivot,bob:f.bob,rod,zoom:f.zoom,layout:f.receipt?.status??null,card:f.card};
}
function automaticBob(f,ground){
  identity(f,true);assert.deepEqual(f.state,ground.state);assert.deepEqual(f.canvas,ground.canvas);
  const b=nativeGeometry(f),g=nativeGeometry(ground);
  assert.equal(f.zoom,'100%');assert.equal(f.receipt.status,'PLACED_FIXED_LEFT');
  assert.ok(f.receipt.rig&&f.receipt.anchor&&f.receipt.clearance>=11.9);
  near(b.rod,g.rod,.27,'Automatic Bob uses original world scale');
  near(b.bob.x-g.pivot.x,0,.60,'Automatic Bob has no horizontal correction');
  near(b.bob.y-g.pivot.y,76.288,.60,'Automatic Bob uses measured fixed camera correction');
  near(f.receipt.anchor.x,b.bob.x,.25,'Auto anchor agrees with real Bob x');
  near(f.receipt.anchor.y,b.bob.y,.25,'Auto anchor agrees with real Bob y');
  // The same physical state has both a nonzero signed physical shift and
  // the separate presentation shift. A zero world pose could mask this.
  near(b.pivot.x-g.pivot.x,-g.rod*Math.sin(angle),.60,'True Bob signed reference x');
  near(b.pivot.y-g.pivot.y,76.288-g.rod*Math.cos(angle),.60,'True Bob signed y plus separate camera');
  return {bob:b,ground:g,frameShift:{x:-g.rod*Math.sin(angle),y:-g.rod*Math.cos(angle)},cameraShift:{x:b.bob.x-g.pivot.x,y:b.bob.y-g.pivot.y}};
}
function unownedAfterWheel(f,automatic){
  identity(f,true);assert.deepEqual(f.state,automatic.state);assert.deepEqual(f.canvas,automatic.canvas);
  assert.ok(!f.receipt?.anchor&&!f.receipt?.rig,'Fixed Bob auto-fit still owns a real manually zoomed view');
  const g=nativeGeometry(f);
  near(g.rod/dia(automatic),1/1.12,.006,'One supported manual mouse wheel zoom shape ratio');
  assert.equal(f.zoom,'89%');
  const surface={left:Math.max(0,-f.canvas.left),top:Math.max(0,-f.canvas.top),
    right:Math.min(f.size[0],view[0]-f.canvas.left),bottom:Math.min(f.size[1],view[1]-f.canvas.top)};
  return {...g,autoLayoutReleased:true,ownershipIsNotLayoutSignoff:true,manualRawViewport:surface,
    actualManualCardVisible:inside(g.card,surface)};
}
function sameGround(g,initial){
  identity(g,true,false);identity(initial,true,false);
  assert.deepEqual(g.state,initial.state);assert.deepEqual(g.canvas,initial.canvas);
  const f=nativeGeometry(g),i=nativeGeometry(initial);
  assert.equal(g.zoom,'100%');
  near(dist2(f.pivot,i.pivot),0,.60,'Ground restores its own original camera, not the Bob fit');
  near(dist2(f.bob,i.bob),0,.60,'Authored same-state Ground Bob returns to its original CSS location');
  near(f.rod,i.rod,.27,'Ground restores correct uniform geometric scale');
  return {restored:f,initial:i,worldState:g.state};
}
async function open(p,host,row){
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
  const pick=get(p,'preset-select'),opts=await pick.locator('option[value]:not([value=""])').evaluateAll(o=>o.map(x=>x.value));
  assert.deepEqual(opts.slice(0,2),['small-angle-pendulum-reference',id]);
  if(await pick.inputValue()!==opts[0])await pick.press('Home');
  await pick.press('ArrowDown');
  await until(p,k=>document.querySelector('[data-testid="preset-select"]')?.value===k&&
    window.__pfM11Follow.peek()?.state.t===0&&window.__pfM11Follow.peek()?.state.initialAngleDeg===60,id);
  row.selected=await pick.inputValue();
  await settle(p);
  return {tools:get(p,'btn-tools-menu'),menu:get(p,'tools-menu')};
}
async function captureHeld(p,row,file){
  await settle(p);
  const s=await still(p,row,file,view);
  await p.waitForTimeout(150);
  const p150=await peek(p);
  row.stills[file].extraHold=p150;
  assert.deepEqual(wire(s.before),wire(s.after),'Exact physical+camera pose changed in native screenshot: '+file);
  assert.deepEqual(wire(s.after),wire(p150),'Exact physical+camera pose changed during held interval: '+file);
  return s.before;
}
async function ownership(p,host,row){
  const {tools,menu}=await open(p,host,row);
  row.phase='G0-native-Ground-camera-and-unchanged-60-degree-state';
  const ground=await captureHeld(p,row,'G0-native-ground-before-reference-change');
  identity(ground,true,false);assert.equal(ground.zoom,'100%');
  row.groundBefore=nativeGeometry(ground);
  row.phase='G1-native-paused-auto-Bob-entry';
  await tools.click();await menu.waitFor({state:'visible'});
  const select=menu.getByTestId('select-reference-frame');
  assert.equal(await select.inputValue(),'ground');await select.press('ArrowDown');
  await until(p,()=>document.querySelector('[data-testid="select-reference-frame"]')?.value==='shm-bob'&&
     window.__pfM11Follow.peek()?.receipt?.anchor&&window.__pfM11Follow.peek()?.play==='运行');
  await tools.click();await menu.waitFor({state:'hidden'});
  const bob=await captureHeld(p,row,'G1-native-auto-bob-at-the-same-paused-pose');
  row.autoEntry=automaticBob(bob,ground);

  // §6 F enumerates zoom/pan for applicable paths. The changed product's
  // auto-camera guard expressly yields to manual zoom. One real wheel event
  // in the actual Canvas proves that edge; no manual composition pass inferred.
  row.phase='G2-native-manual-ownership-while-still-paused';
  const pos={x:bob.canvas.left+bob.bob.x+18,y:bob.canvas.top+bob.bob.y+28};
  row.wheelTarget=pos;
  assert.equal(await p.evaluate(({x,y})=>document.elementFromPoint(x,y)?.dataset.testid,pos),'simulation-canvas');
  await p.mouse.move(pos.x,pos.y);await p.mouse.wheel(0,96);
  await until(p,()=>window.__pfM11Follow.peek()?.zoom==='89%'&&window.__pfM11Follow.peek()?.play==='运行');
  const manual=await captureHeld(p,row,'G2-native-manual-zoom-kept-at-the-paused-pose');
  row.manual=unownedAfterWheel(manual,bob);

  row.phase='G3-real-camera-recenter-without-physics-reset';
  await get(p,'btn-reset-view').click();
  await until(p,()=>window.__pfM11Follow.peek()?.zoom==='100%'&&window.__pfM11Follow.peek()?.receipt?.anchor);
  const recentered=await captureHeld(p,row,'G3-native-recenter-restores-Bob-auto-camera');
  row.autoRecenter=automaticBob(recentered,ground);
  near(dist2(recentered.bob,bob.bob),0,.60,'Native recenter returned to original fixed Bob location');
  near(dist2(recentered.pivot,bob.pivot),0,.60,'Native recenter returned to original fixed Bob mount');

  row.phase='G-native-paused-Bob-to-Ground-restores-prior-camera';
  await tools.click();await menu.waitFor({state:'visible'});
  assert.equal(await select.inputValue(),'shm-bob');await select.press('ArrowUp');
  await until(p,()=>document.querySelector('[data-testid="select-reference-frame"]')?.value==='ground'&&
    window.__pfM11Follow.peek()?.play==='运行'&&!window.__pfM11Follow.peek()?.lock&&!window.__pfM11Follow.peek()?.receipt);
  await tools.click();await menu.waitFor({state:'hidden'});
  const restored=await captureHeld(p,row,'G4-native-same-pose-Bob-to-Ground-camera-restored');
  row.restoredGround=sameGround(restored,ground);
  assert.deepEqual(restored.state,recentered.state);
  row.inputs=await journal(p);
  assert.ok(row.inputs.some(e=>e.id==='preset-select'&&e.type==='change'&&e.trusted&&e.value===id));
  assert.deepEqual(row.inputs.filter(e=>e.id==='select-reference-frame'&&e.type==='change').map(e=>[e.value,e.trusted]),
    [['shm-bob',true],['ground',true]]);
  const wheels=row.inputs.filter(e=>e.type==='wheel');
  assert.equal(wheels.length,1);assert.ok(wheels[0].trusted&&wheels[0].deltaY>0);
  const resetViews=row.inputs.filter(e=>e.id==='btn-reset-view'&&e.type==='click');
  assert.equal(resetViews.length,1);assert.ok(resetViews[0].trusted&&resetViews[0].at>wheels[0].at);
  assert.ok(!row.inputs.some(e=>['btn-play-pause','btn-step','btn-reset','btn-fullscreen-speech','trusted-speed'].includes(e.id)),
    'G-only witness cannot Play, Step, reset physics, change speed, or enter presentation');
  row.status='PASS_EXACT_PAUSED_MANUAL_HANDOFF_AND_GROUND_RESTORATION_ONLY';
  row.phase='end';
}
function selfTest(){
  near(Math.round(100/1.12),89,0,'Actual Studio wheel uses this one step');
  assert.ok(Math.abs(76.288-177.408*Math.cos(angle)+12.416)<1e-9);
  assert.ok(Math.abs(177.408*Math.sin(angle)-153.6398348345897)<1e-8);
  const a={serial:24,at:30,state:{t:0,thetaRad:angle}},b={serial:25,at:60,state:{t:0,thetaRad:angle}};
  assert.deepEqual(wire(a),wire(b));
  assert.notDeepEqual(wire(a),wire({...b,state:{...b.state,thetaRad:angle-.01}}));
  assert.notDeepEqual(wire(a),wire({...b,state:{...b.state,t:1/240}}));
  // These two paths are the *actual* file delta of the failed 20c4633f
  // activation against base, not names inferred from the stale JS constant.
  const committedFixture=[
    '.github/workflows/v4-m11-bob-studio-return-only-native.yml',
    'scripts/requalification-m11-bob-studio-return-only-native.mjs',
  ];
  assert.deepEqual(requireExactProofPaths(committedFixture),committedFixture);
  assert.throws(()=>requireExactProofPaths(committedFixture,[
    '.github/workflows/v4-m11-bob-studio-cycle-native.yml',committedFixture[1],
  ]),'Regresses the precise rejected pre-browser stale workflow filename');
  assert.throws(()=>requireExactProofPaths([...committedFixture,'apps/web/src/components/SimulationStage.tsx']),
    'The exact guard must still reject a product file');
  return {passed:9,mode:'static pose, projection and actual failed-activation path guard; no browser'};
}
async function main(){
  fs.mkdirSync(out,{recursive:true});
  const row={status:'NOT_RUN',phase:'check-exact-archive',viewport:view,files:[],errors:[],external:[],console:[]};
  const report={status:'NOT_RUN',source,run:process.env.GITHUB_RUN_ID,strict:false,
    scope:'G only: one real 1280×720 classroom Studio nonzero 60-degree initial pose; manual wheel/recenter and real Bob-to-Ground handoff. No active physics, prior A–F not replayed, no additional layouts, hardware or models.',row};
  let browser,host,p;
  try{
    const root=path.resolve(env('PF_M11_EXACT_DIST'));
    report.runtime=verifyExact(root);report.selfTest=selfTest();
    const {chromium}=await import(pathToFileURL(path.resolve(env('PHYSFORGE_PLAYWRIGHT_ENTRY'))).href);
    host=await serve(root);
    browser=await chromium.launch({headless:true,executablePath:env('PHYSFORGE_CHROME'),
      args:['--no-sandbox','--disable-dev-shm-usage','--disable-background-networking','--no-proxy-server']});
    report.browser=browser.version();
    const ctx=await browser.newContext({viewport:{width:view[0],height:view[1]},deviceScaleFactor:view[2],locale:'zh-CN',serviceWorkers:'block'});
    p=await ctx.newPage();
    await ownership(p,host,row);
    assert.deepEqual(row.errors,[]);assert.deepEqual(row.external,[]);
    report.status=row.status;
  }catch(e){
    row.status=report.status='HOLD_SCOPED_PAUSED_OWNERSHIP_WITNESS';
    row.error=String(e.stack??e);process.exitCode=1;
    if(p){
      row.inputs??=await journal(p).catch(()=>[]);
      row.actualAtFailure=await peek(p).catch(()=>null);
    }
  }finally{
    write('m11-bob-G-return-native-receipt.json',report);
    if(browser)await browser.close();
    if(host)await new Promise(resolve=>host.server.close(resolve));
  }
  console.log(JSON.stringify({status:report.status,source,phase:row.phase,error:row.error,files:row.files.length}));
}
if(process.argv.includes('--self-test')){
  const result=selfTest();
  // The offline readback supplies only the actual immutable compare result.
  // The real preflight independently reads its committed Git names/bytes.
  if(process.argv.includes('--archive-diff-stdin'))
    result.archiveComparePaths=requireExactProofPaths(JSON.parse(fs.readFileSync(0,'utf8')));
  if(process.argv.includes('--committed-tree'))result.committed=verifyCheckedOutProof();
  console.log(JSON.stringify(result));
}
else await main();
