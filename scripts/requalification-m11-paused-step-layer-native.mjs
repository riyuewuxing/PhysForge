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
const script='scripts/requalification-m11-paused-step-layer-native.mjs';
const workflow='.github/workflows/v4-m11-paused-step-layer-native.yml';
const model='mech-shm-resonance',id='large-angle-nonisochronous',L=1.2,angle=Math.PI/3;
const view=[1280,720,1];
const out=process.env.PF_M11_PROOF_OUT??'artifacts/requalification-m11-paused-step-layer';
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
  assert.deepEqual(archive.pausedG,{run:47286124220,head:'5809ab70812228fc54452346c94f1150ff68435c',conclusion:'success',
    artifact:15817107781,sha256:'da9c3ded61122a74efe0aca409ff958e6f8385632280a05699fc85754ee410be'});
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


const masterDom=Object.freeze({
  expander:'更多参数与图层',referenceCircle:'参考圆投影联动',
  step:'btn-step',scopeRoot:'uplot-container',readout:'shm-readouts',
});
function readSourceAt(file){return execFileSync('git',['show',source+':'+file],{encoding:'utf8'});}
function verifyDomContract(src){
  assert.match(src.app,/data-testid="btn-step"[^>]*onClick=\{store\.triggerStepOnce\}/);
  assert.match(src.panel,/<summary[^>]*>更多参数与图层/);
  assert.match(src.panel,/type="checkbox"[^>]*onChange=\{\(\) => onToggleLayer\(layer\.id\)\}/);
  assert.match(src.plugin,/\{ id: 'referenceCircle', label: '参考圆投影联动', defaultVisible: true \}/);
  assert.match(src.plugin,/activeLayers\.has\('referenceCircle'\)/);
  assert.match(src.stage,/const FIXED_DT = 1 \/ 240;/);
  assert.match(src.stage,/for \(let i = 0; i < 4; i\+\+\) \{\s+const res = plugin\.engine\.step\(cur, params, FIXED_DT\);/);
  return {...masterDom,nativeStepDt:1/60,sourceContractOnly:true};
}
function actualSourceContract(){
  return verifyDomContract({
    app:readSourceAt('apps/web/src/App.tsx'),
    panel:readSourceAt('apps/web/src/components/RightControlPanel.tsx'),
    plugin:readSourceAt('simulations/mech-shm-resonance/plugin.ts'),
    stage:readSourceAt('apps/web/src/components/SimulationStage.tsx'),
  });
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


function install(refCaption){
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
    'preset-select','btn-play-pause','btn-reset','btn-step','btn-reset-view','btn-expand-oscilloscope']);
  for(const type of ['click','keydown','input','change'])document.addEventListener(type,e=>{
    const item=e.target?.closest?.('button,select,input[type="checkbox"],summary');
    const name=item?.closest('label')?.textContent?.trim();
    const id=item?.matches('input[type="checkbox"]')&&name===refCaption?'referenceCircle-checkbox':
      item?.matches('summary')&&item.textContent?.startsWith('更多参数与图层')?'layers-summary':
      item?.getAttribute('aria-label')==='播放倍速'?'trusted-speed':item?.dataset.testid??null;
    if(!item||(!['trusted-speed','referenceCircle-checkbox','layers-summary'].includes(id)&&!acceptInput.has(id)))return;
    inputs.push({type,id,label:item.getAttribute('aria-label')??name??null,key:e.key??null,
      checked:item instanceof HTMLInputElement?item.checked:null,
      value:item instanceof HTMLSelectElement?item.value:null,trusted:e.isTrusted,at:performance.now()});
  },true);
  function peek(){
    const c=canvas(),p=c&&frames.get(c),s=c?.dataset.shmRendered;
    if(!p||!s||!p.rod||!p.support||!p.pivot||!p.bob||!p.ghost)return null;
    const plot=test('uplot-container'),sample=test('shm-readouts');
    const numeric=v=>v===undefined||v===null||v.trim()===''?null:Number(v);
    return {serial:p.serial,at:performance.now(),size:[c.width,c.height],canvas:rect(c),
      viewport:[innerWidth,innerHeight,devicePixelRatio],theme:document.documentElement.dataset.theme,play:play(),
      zoom:test('viewport-zoom-badge')?.textContent?.trim()??null,
      state:JSON.parse(s),bob:p.bob,pivot:p.pivot,rod:p.rod,support:p.support,ghost:p.ghost,card:p.card??null,
      reference:p.reference??null,referencePoint:p.referencePoint??null,projection:p.projection??null,texts:p.texts,lock:p.lock??null,
      scope:{readoutT:numeric(sample?.dataset.sampleTime),plotT:numeric(plot?.dataset.lastSampleT),plotCount:numeric(plot?.dataset.sampleCount),
        plotVisible:Boolean(plot&&rect(plot).height>0&&getComputedStyle(plot).visibility!=='hidden'),
        channelA:test('scope-channel-a')?.dataset.channelKey??null,channelB:test('scope-channel-b')?.dataset.channelKey??null},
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



const STEP_DT=1/60;
const dataBytes=v=>Buffer.from(v.split(',')[1],'base64');
const brief=f=>({canvas:f.canvas,bob:f.bob,pivot:f.pivot,rod:f.rod,support:f.support,ghost:f.ghost,lock:f.lock,viewport:f.viewport});
function needBob(f){
  assert.ok(f?.lock&&f.texts.lock?.text.startsWith('随动参考系锁定: '));
  const d=f.state;
  assert.ok(d?.mode==='pendulum-compare'&&f.theme==='chalkboard');
  assert.equal(d.initialAngleDeg,60);assert.equal(d.lengthL,L);assert.equal(d.gravityG,9.8);
  assert.equal(d.dampingGamma,0);assert.equal(d.driveAccelAmp,0);
  assert.equal(f.play,'运行');assert.deepEqual(f.viewport,view);
  return d;
}
function requireScope(f,exactT,needsActualTrace){
  near(f.state.t,exactT,1e-10,'Canvas physical clock');
  near(f.scope.readoutT,exactT,1e-10,'Actual M11 readout sample time');
  near(f.scope.plotT,exactT,1e-10,'Actual rendered uPlot dataset time');
  assert.equal(f.scope.channelA,'thetaRad');assert.equal(f.scope.channelB,'thetaLinearRad');
  assert.ok(Number.isInteger(f.scope.plotCount)&&f.scope.plotCount>0);
  if(needsActualTrace)assert.ok(f.scope.plotVisible&&f.scope.plotCount>=2,'Actual uPlot unresolved after a new sample');
}
function cardOn(f){
  needBob(f);
  assert.equal(f.receipt?.status,'PLACED_FIXED_LEFT');assert.ok(f.receipt.painted&&f.receipt.anchor);
  assert.ok(f.card&&f.reference&&f.referencePoint&&f.projection&&f.texts.card&&f.texts.amplitude&&f.texts.projection);
  assert.ok(f.texts.card.text.includes('归一化'));
  assert.ok(f.texts.projection.text.includes((L*f.state.thetaLinearRad).toFixed(3)+' m'));
  for(const k of ['card','amplitude','projection'])assert.ok(inside(f.texts[k].ink,f.card),'Actual source glyph leaves reference card '+k);
}
function cardOff(f){
  needBob(f);
  assert.ok(!f.receipt&&!f.card&&!f.reference&&!f.referencePoint&&!f.projection,'ReferenceCircle was not actually absent on the new real native paint');
  assert.ok(!f.texts.card&&!f.texts.amplitude&&!f.texts.projection,'Supposedly hidden reference values still painted');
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
  await p.addInitScript(install,masterDom.referenceCircle);
  await p.goto(host.origin+'/PhysForge/?model='+model,{waitUntil:'domcontentloaded'});
  await until(p,()=>window.__pfM11Follow.peek()?.state.mode==='pendulum-compare');
  const pick=get(p,'preset-select'),opts=await pick.locator('option[value]:not([value=""])').evaluateAll(o=>o.map(x=>x.value));
  assert.deepEqual(opts.slice(0,2),['small-angle-pendulum-reference',id]);
  if(await pick.inputValue()!==opts[0])await pick.press('Home');
  await pick.press('ArrowDown');
  await until(p,k=>document.querySelector('[data-testid="preset-select"]')?.value===k&&
     window.__pfM11Follow.peek()?.state.t===0&&window.__pfM11Follow.peek()?.state.initialAngleDeg===60,id);
  const scope=get(p,'btn-expand-oscilloscope');
  if(await scope.isVisible()){await scope.click();row.expandedScope=true;}
  const tools=get(p,'btn-tools-menu'),menu=get(p,'tools-menu');
  await tools.click();await menu.waitFor({state:'visible'});
  const ref=menu.getByTestId('select-reference-frame');
  assert.equal(await ref.inputValue(),'ground');await ref.press('ArrowDown');
  await until(p,()=>document.querySelector('[data-testid="select-reference-frame"]')?.value==='shm-bob'&&
     window.__pfM11Follow.peek()?.receipt?.anchor&&window.__pfM11Follow.peek()?.play==='运行');
  await tools.click();await menu.waitFor({state:'hidden'});
  await settle(p);
  const panel=get(p,'right-control-panel');
  const expander=panel.locator('details > summary').filter({hasText:masterDom.expander});
  assert.equal(await expander.count(),1);
  if(!await expander.evaluate(el=>el.parentElement.open))await expander.click();
  const toggle=panel.getByRole('checkbox',{name:masterDom.referenceCircle,exact:true});
  await toggle.waitFor({state:'visible'});assert.equal(await toggle.count(),1);
  assert.equal(await toggle.evaluate(e=>e.type),'checkbox');
  await settle(p);
  return {toggle,button:get(p,'topbar').getByTestId(masterDom.step)};
}
function cardRois(f){
  return ['card','amplitude','projection'].map(key=>{
    const b=f.texts[key].ink;
    return {key,min:key==='card'?5:4,box:[Math.max(0,Math.floor(b.left)-1),Math.max(0,Math.floor(b.top)-1),
      Math.min(f.size[0],Math.ceil(b.right)+1),Math.min(f.size[1],Math.ceil(b.bottom)+1)]};
  });
}
async function readGlyphRegions(p,raw,rois){
  return await p.evaluate(async({encoded,rois})=>{
    const raw=Uint8Array.from(atob(encoded),v=>v.charCodeAt(0));
    const image=await createImageBitmap(new Blob([raw],{type:'image/png'}));
    const c=document.createElement('canvas');c.width=image.width;c.height=image.height;
    const ctx=c.getContext('2d',{willReadFrequently:true});ctx.drawImage(image,0,0);image.close();
    return rois.map(({box:[x,y,r,b],...row})=>{
      if(x<0||y<0||r>c.width||b>c.height||x>=r||y>=b)throw Error('Bad exact reference text ROI '+row.key);
      const v=ctx.getImageData(x,y,r-x,b-y).data;let count=0;
      for(let i=0;i<v.length;i+=4)if(v[i+3]===255&&Math.min(v[i],v[i+1],v[i+2])>=137&&Math.max(v[i],v[i+1],v[i+2])-Math.min(v[i],v[i+1],v[i+2])<=70)count++;
      return {...row,box:[x,y,r,b],count};
    });
  },{encoded:raw.toString('base64'),rois});
}
function requireOnOffOn(a,b,c){
  assert.deepEqual(a.map(x=>x.key),['card','amplitude','projection']);
  assert.deepEqual(a.map(x=>x.box),b.map(x=>x.box));assert.deepEqual(a.map(x=>x.box),c.map(x=>x.box));
  for(let i=0;i<a.length;i++){
    assert.ok(a[i].count>=a[i].min&&b[i].count===0&&c[i].count===a[i].count,
      'Actual native card region did not change on→off→same on: '+JSON.stringify([a[i],b[i],c[i]]));
  }
}
async function capture(p,row,key){
  // Keep first-generation evidence even if a later exact time or glyph gate
  // fails. Observe Native Canvas, DOM and a real full-window capture as-is.
  const before=await peek(p);
  const raw=await p.evaluate(()=>document.querySelector('[data-testid="simulation-canvas"]')?.toDataURL('image/png')??null);
  const windowShot=await p.screenshot({scale:'device',caret:'initial'});
  if(raw){
    const bytes=dataBytes(raw),dims=before?.size??png(bytes);
    evidence(row,key+'-Canvas-original',bytes,'Untouched live Canvas PNG; not a reconstructed pose',dims);
  }
  evidence(row,key+'-window-original',windowShot,'Untouched native browser viewport PNG',[1280,720]);
  const after=await peek(p);await p.waitForTimeout(150);
  const held=await peek(p);
  row.stills??={};row.stills[key]={before,after,held};
  return {before,after,held,raw:raw?dataBytes(raw):null};
}
function requireHeld(x,label){
  assert.ok(x.before&&x.after&&x.held&&x.raw,'Missing native held trace '+label);
  assert.deepEqual(wire(x.before),wire(x.after),'Native state/geometry drift around original '+label);
  assert.deepEqual(wire(x.after),wire(x.held),'Native held state/geometry drift after original '+label);
  return x.before;
}
async function stepsAndLayer(p,host,row){
  row.phase='F0-real-paused-target-and-reference';
  const {toggle,button}=await open(p,host,row);
  const initialOn=await toggle.isChecked();
  const raw0=await capture(p,row,'F0-at-real-60-degree-release');
  const pre=requireHeld(raw0,'F0');
  cardOn(pre);requireScope(pre,0,false);
  assert.equal(initialOn,true);assert.ok(await button.isEnabled());
  near(pre.state.thetaRad,angle,1e-8,'Actual initial angle');near(pre.state.omega,0,1e-8,'Initial rest');

  row.phase='F1-one-native-step-before-scoring';
  await button.click();
  let stepWait=null;
  try{await until(p,n=>window.__pfM11Follow.peek()?.serial>n,pre.serial,4000);}
  catch(e){stepWait=String(e.stack??e);}
  await settle(p);
  const raw1=await capture(p,row,'F1-after-one-trusted-paused-Step-layer-on');
  row.stepWait=stepWait;
  const heldPose=requireHeld(raw1,'F1');
  // If a Step accidentally starts continuous time, do not take more action.
  assert.equal(heldPose.play,'运行');
  const layerSerial=heldPose.serial;
  row.phase='F2-native-uncheck-reference-circle';
  await toggle.click();
  let offWait=null;
  try{await until(p,n=>window.__pfM11Follow.peek()?.serial>n,layerSerial,4000);}
  catch(e){offWait=String(e.stack??e);}
  await settle(p);
  const raw2=await capture(p,row,'F2-real-reference-circle-unchecked');
  const unchecked=!(await toggle.isChecked());
  const off=requireHeld(raw2,'F2');
  assert.equal(off.play,'运行');

  row.phase='F3-native-check-reference-circle-again';
  await toggle.click();
  let onWait=null;
  try{await until(p,n=>window.__pfM11Follow.peek()?.serial>n,off.serial,4000);}
  catch(e){onWait=String(e.stack??e);}
  await settle(p);
  const raw3=await capture(p,row,'F3-real-reference-circle-rechecked');
  const checked=await toggle.isChecked();
  row.waits={stepWait,offWait,onWait};row.inputs=await journal(p);
  write('before-scored-native-step-layer.json',row);
  const restored=requireHeld(raw3,'F3');
  assert.ok(!stepWait&&!offWait&&!onWait,stepWait??offWait??onWait??'native receipt timing');
  row.phase='F-step-real-clock-and-scope';
  requireScope(heldPose,STEP_DT,true);
  assert.equal(heldPose.scope.plotCount,pre.scope.plotCount+1,'Exactly one true Step should create one new plotted sample');
  assert.ok(heldPose.state.thetaRad<pre.state.thetaRad&&heldPose.state.omega<0,'Real 60-degree release did not advance toward vertical');
  near(dist2(heldPose.bob,pre.bob),0,.60,'Actual fixed Bob point changes during one Step');
  near(dist2(heldPose.bob,heldPose.pivot),dist2(pre.bob,pre.pivot),.27,'Actual rod scale changes during one Step');
  const stepClicks=row.inputs.filter(e=>e.id==='btn-step'&&e.type==='click');
  assert.equal(stepClicks.length,1);assert.ok(stepClicks[0].trusted);
  row.step={realClicks:1,t0:pre.state.t,t1:heldPose.state.t,scope:heldPose.scope,status:'PASS_SCOPED_ONE_NATIVE_STEP'};

  row.phase='F-layer-real-pixels-and-unchanged-body';
  assert.ok(unchecked&&checked);
  cardOn(heldPose);cardOff(off);cardOn(restored);
  assert.deepEqual(off.state,heldPose.state);assert.deepEqual(restored.state,heldPose.state);
  assert.deepEqual(brief(off),brief(heldPose));assert.deepEqual(brief(restored),brief(heldPose));
  assert.deepEqual(off.scope,heldPose.scope);assert.deepEqual(restored.scope,heldPose.scope);
  assert.deepEqual(restored.card,heldPose.card);
  const rois=cardRois(heldPose);
  const glyph=[];
  for(const x of [raw1,raw2,raw3])glyph.push(await readGlyphRegions(p,x.raw,rois));
  row.layer={glyph,traceTime:off.state.t,bodyUnchanged:true,scopeUnchanged:true};
  requireOnOffOn(...glyph);
  const toggled=row.inputs.filter(e=>e.id==='referenceCircle-checkbox'&&e.type==='change');
  assert.deepEqual(toggled.map(e=>[e.checked,e.trusted]),[[false,true],[true,true]]);
  assert.ok(toggled.every(e=>e.at>stepClicks[0].at));
  assert.deepEqual(row.inputs.filter(e=>e.id==='select-reference-frame'&&e.type==='change').map(e=>[e.value,e.trusted]),[['shm-bob',true]]);
  assert.ok(!row.inputs.some(e=>['btn-play-pause','btn-reset','btn-reset-view','btn-fullscreen-speech','trusted-speed'].includes(e.id)));
  row.layer.status='PASS_SCOPED_REAL_REFERENCECIRCLE_OFF_AND_ON';
  row.status='PASS_F_SCOPED_ONE_STEP_AND_NATIVE_LAYER_TOGGLES_ONLY';
  row.phase='end';
}
function selfTest(){
  const tuple=[workflow,script].sort();
  assert.deepEqual(requireExactProofPaths(tuple),tuple);
  assert.throws(()=>requireExactProofPaths([...tuple,'apps/web/src/App.tsx']));
  assert.throws(()=>requireExactProofPaths(tuple,['.github/workflows/v4-m11-bob-studio-return-only-native.yml',script]));
  const a=['card','amplitude','projection'].map((key,i)=>({key,box:[i,1,i+9,6],min:i===0?5:4,count:7}));
  const b=a.map(v=>({...v,count:0}));
  requireOnOffOn(a,b,a);
  assert.throws(()=>requireOnOffOn(a,a,a),'Reject layer toggled DOM but same native card still showing');
  assert.throws(()=>requireOnOffOn(a,b,b),'Reject missing refreshed card');
  near(STEP_DT,4/240,1e-12,'Only the exact shared fixed-step route');
  return {passed:7,mode:'offline exact file guard, one-step and card/rejection fixtures; no browser'};
}
async function main(){
  fs.mkdirSync(out,{recursive:true});
  const row={status:'NOT_RUN',phase:'check-exact-archive',viewport:view,files:[],errors:[],external:[],console:[]};
  const report={status:'NOT_RUN',source,run:process.env.GITHUB_RUN_ID,strict:false,
    scope:'One paused positive native Step, then intentional referenceCircle off/on at same held engine state. A–F cycle, G camera restoration, compact and Story not replayed.',row};
  let browser,host,p;
  try{
    const root=path.resolve(env('PF_M11_EXACT_DIST'));
    report.runtime=verifyExact(root);report.domContract=actualSourceContract();report.selfTest=selfTest();
    const {chromium}=await import(pathToFileURL(path.resolve(env('PHYSFORGE_PLAYWRIGHT_ENTRY'))).href);
    host=await serve(root);
    browser=await chromium.launch({headless:true,executablePath:env('PHYSFORGE_CHROME'),
      args:['--no-sandbox','--disable-dev-shm-usage','--disable-background-networking','--no-proxy-server']});
    report.browser=browser.version();
    const ctx=await browser.newContext({viewport:{width:view[0],height:view[1]},deviceScaleFactor:view[2],locale:'zh-CN',serviceWorkers:'block'});
    p=await ctx.newPage();
    await stepsAndLayer(p,host,row);
    assert.deepEqual(row.errors,[]);assert.deepEqual(row.external,[]);
    report.status=row.status;
  }catch(e){
    row.status=report.status='HOLD_F_NATIVE_STEP_OR_REFERENCECIRCLE';
    row.error=String(e.stack??e);process.exitCode=1;
    if(p){
      row.inputs??=await journal(p).catch(()=>[]);
      row.actualAtFailure=await peek(p).catch(()=>null);
      if(!row.files.length){
        try{
          evidence(row,'before-controls-first-native-failure',await p.screenshot({scale:'device',caret:'initial'}),
            'Authentic viewport from the stopped path, not claimed as an accepted F original',[1280,720]);
        }catch(rawError){row.failureCaptureError=String(rawError.stack??rawError);}
      }
      try{await capture(p,row,'actual-native-state-at-observed-hold');}catch{}
    }
  }finally{
    write('m11-F-step-layer-native-receipt.json',report);
    if(browser)await browser.close();
    if(host)await new Promise(resolve=>host.server.close(resolve));
  }
  console.log(JSON.stringify({status:report.status,source,phase:row.phase,error:row.error,files:row.files.length,
    step:row.step?.status,layer:row.layer?.status}));
}
if(process.argv.includes('--self-test')){
  const r=selfTest();
  if(process.argv.includes('--archive-diff-stdin'))r.archiveComparePaths=requireExactProofPaths(JSON.parse(fs.readFileSync(0,'utf8')));
  if(process.argv.includes('--source-contract-stdin'))r.domContract=verifyDomContract(JSON.parse(fs.readFileSync(0,'utf8')));
  if(process.argv.includes('--committed-tree')){r.commit=verifyCheckedOutProof();r.domContract=actualSourceContract();}
  console.log(JSON.stringify(r));
}else await main();
