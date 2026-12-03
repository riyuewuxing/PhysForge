import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const PRODUCT = '65400adfef0466f37abe4eb51b89104a3936c70f';
const DIST = 'apps/web/dist', OUT = 'artifacts/requalification-b4-atwood-compact-exact';
const MODEL = 'builder-mechanics-lab', PRESET = 'atwood-udwadia-analytical', SCENARIO = 'atwood-constrained';
const SIZE = [1280,720], FULL = [944,582], STUDIO = [1232,672], SPEED = .5;
const VIDEO_ONLY = process.env.PHYSFORGE_B4_ATWOOD_VIDEO_ONLY==='1';
const VIDEO_REQUIRED = VIDEO_ONLY || process.env.PHYSFORGE_B4_ATWOOD_REQUIRE_VIDEO==='1';
const FFPROBE = process.env.PHYSFORGE_FFPROBE_BIN || 'ffprobe';
const FFMPEG = process.env.PHYSFORGE_FFMPEG_BIN || 'ffmpeg';
class VideoGateOpen extends Error {}
const RP = .28, PY = 1.4, HALF_L = .22, HALF_R = .24, START = .10;
const CEILING = PY-Math.sqrt(RP**2-(RP-HALF_L)**2)-HALF_L;
const ENVELOPE = {minX:-.50,maxX:.52,minY:2*START-CEILING-HALF_R,maxY:PY+RP};
const PRIOR = {compact:{run:47210375237,artifact:15774359695,
  product:PRODUCT,zipSha256:'a4badda0511d0ede1ee4f9f8a4993cced46f6a668cb1621ef16627b70c38f28c',
  scope:'reuse the verified compact fit, actual force and layer controls, tooltip, exact terminal and 86 rendered states; prior VP8 was not pre-armed'},
  wideAnd4K:{run:47200938010,artifact:15771497389,
  product:'bf26285de266ea15b8dc6168eaeb3a537ccc2713',zipSha256:'351159851c5e9cf9b3eacbea1278ad37212425c2600a4947515838caf7518787',
  scope:'unchanged wide/4K camera; scoped fonts/hover and prior real compact studio mass drag; prior small VP8 not proof of full timing'}};

const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const git = (...args) => execFileSync('git',args,{encoding:'utf8'}).trim();
function near(actual,expected,epsilon,key){
  assert.ok(Number.isFinite(actual)&&Math.abs(actual-expected)<=epsilon,
    JSON.stringify({key,actual,expected,epsilon}));
}
function tree(directory){
  return fs.readdirSync(directory,{withFileTypes:true}).sort((a,b)=>a.name<b.name?-1:a.name>b.name?1:0).flatMap(d=>{
    const file=path.join(directory,d.name);
    assert.ok(d.isFile()||d.isDirectory(),'unexpected entry '+file);
    return d.isDirectory()?tree(file):d.name==='t02-build-provenance.json'?[]:[[path.relative(DIST,file),hash(fs.readFileSync(file))]];
  });
}
function verifyDist(source){
  const product=process.env.PHYSFORGE_PRODUCT_SHA??PRODUCT, run=process.env.PHYSFORGE_PRODUCT_BUILD_RUN??'';
  assert.match(product,/^[a-f0-9]{40}$/,'exact product SHA');
  assert.match(run,/^[0-9]+$/,'set exact PHYSFORGE_PRODUCT_BUILD_RUN');
  assert.equal(git('merge-base',PRODUCT,product),PRODUCT,'product must include the integrated compact fit');
  assert.equal(git('merge-base',product,source),product,'product must be an ancestor of the harness');
  assert.ok(git('diff','--name-only',product,source).split('\n').filter(Boolean)
    .every(n=>/^(scripts\/|docs\/|\.github\/workflows\/)/.test(n)),'harness differs in shipped production files');
  const raw=fs.readFileSync(path.join(DIST,'t02-build-provenance.json'));
  const build=JSON.parse(raw), entries=tree(DIST), files=new Map(entries);
  assert.equal(build.source,product);
  assert.equal(String(build.run),run);
  assert.equal(build.indexSha256,files.get('index.html'));
  assert.equal(build.distSha256,hash(JSON.stringify(entries)),'complete real dist tree hash');
  const pin=process.env.PHYSFORGE_PRODUCT_DIST_SHA256;
  if(pin)assert.equal(build.distSha256,pin,'caller-pinned T02 digest');
  const html=fs.readFileSync(path.join(DIST,'index.html'),'utf8');
  const entry=/<script\b[^>]*\btype=["']module["'][^>]*\bsrc=["']\/PhysForge\/(assets\/[^"']+\.js)["']/.exec(html)?.[1];
  assert.ok(entry&&files.has(entry),'real compiled HTML module host');
  return {build,entry,files,manifestSha256:hash(raw)};
}
function inspectHost(page, origin, pinned, report){
  const reads=[];
  page.on('response',r=>{
    const u=new URL(r.url());
    if(u.origin!==origin||!u.pathname.startsWith('/PhysForge/'))return;
    const name=u.pathname.slice('/PhysForge/'.length)||'index.html';
    if(name!=='index.html'&&!/^assets\/.+\.js$/.test(name))return;
    reads.push((async()=>{
      assert.equal(r.status(),200);
      assert.equal(r.fromServiceWorker(),false);
      const bytes=await r.body(), digest=hash(bytes);
      assert.equal(digest,pinned.files.get(name),'live response mismatch '+name);
      return {name,digest,bytes:bytes.length,atwoodModel:name.endsWith('.js')&&bytes.includes(Buffer.from(PRESET))};
    })().catch(e=>({name,error:String(e)})));
  });
  return async()=>{
    report.served=await Promise.all(reads);
    assert.ok(report.served.every(r=>!r.error),JSON.stringify(report.served.filter(r=>r.error)));
    for(const file of ['index.html',pinned.entry])assert.ok(report.served.some(a=>a.name===file),'missing browser response '+file);
    assert.ok(report.served.some(r=>r.atwoodModel),'actual analytic B4 plugin JS did not load');
  };
}

// The wrapper only observes existing drawing instructions, then forwards them
// unchanged. A Native keyframe is copied after the matching data-b4-rendered write.
function install(){
  const proto=CanvasRenderingContext2D.prototype, frames=new WeakMap();
  const get=id=>document.querySelector('[data-testid="'+id+'"]'), canvas=()=>get('simulation-canvas');
  const blank=()=>({bodies:[],labels:[],cards:[],rope:null,path:[],arc:null});
  const inkMap=new Map([['#38bdf8','blue'],['#bae6fd','blue'],['#f472b6','pink'],['#fbcfe8','pink'],
    ['#9d174d','pink'],['#94a3b8','metal'],['#cbd5e1','metal']]);
  let hookError=null, active=null;
  const rect=({left,right,top,bottom})=>({l:left,r:right,u:top,b:bottom});
  const fit=(a,b)=>({l:Math.min(a[0],b[0]),r:Math.max(a[0],b[0]),u:Math.min(a[1],b[1]),b:Math.max(a[1],b[1])});
  for(const method of ['beginPath','moveTo','lineTo','arc','fill','stroke','fillRect','roundRect','fillText']){
    const real=proto[method];
    proto[method]=function(...args){
      try{
        const c=this.canvas;
        if(c?.dataset?.testid==='simulation-canvas'){
          const [x,y,w,h]=args, m=this.getTransform(), ink=String(this.fillStyle).toLowerCase(), color=inkMap.get(ink);
          if(method==='fillRect'&&x===0&&y===0&&Math.abs(w*m.a-c.width)<2&&Math.abs(h*m.d-c.height)<2){
            frames.set(c,blank());
            // Ask the real track to capture this app-owned repaint, before the
            // canvas is painted. This also covers the app's terminal repaint.
            if(active?.canvas===c){
              active.coverPaints++;
              active.track?.requestFrame?.();
            }
          }else{
            if(!frames.has(c))frames.set(c,blank());
            const p=frames.get(c), pt=(a,b)=>[m.a*a+m.c*b+m.e,m.b*a+m.d*b+m.f];
            if(method==='beginPath'){p.path=[];p.arc=null;}
            if(method==='moveTo'||method==='lineTo')p.path.push(pt(x,y));
            if(method==='arc'&&h===0&&Math.abs(args[4]-2*Math.PI)<1e-8){
              const [cx,cy]=pt(x,y),rx=w*Math.hypot(m.a,m.c),ry=w*Math.hypot(m.b,m.d);
              p.arc={cx,cy,rx,ry,l:cx-rx,r:cx+rx,u:cy-ry,b:cy+ry};
            }
            if(method==='fill'&&color&&p.arc)p.bodies.push({kind:'disc',color,ink,...p.arc});
            if(method==='fillRect'&&color)p.bodies.push({kind:'box',color,ink,...fit(pt(x,y),pt(x+w,y+h))});
            if(method==='roundRect'&&Number.isFinite(w)&&Number.isFinite(h))p.cards.push(fit(pt(x,y),pt(x+w,y+h)));
            if(method==='stroke'&&p.path.length===5&&Math.abs(this.lineWidth-2.2)<1e-7&&
              ['#475569','#cbd5e1'].includes(String(this.strokeStyle)))p.rope=p.path.slice();
            if(method==='fillText'&&/^(?:m[₁₂](?:\s+vᵧ|=|g)|T\s*=|引擎状态：)/.test(String(x))){
              const q=this.measureText(x), fontPx=Number(/\b([\d.]+)px\b/.exec(this.font)?.[1]||0)*Math.hypot(m.b,m.d);
              p.labels.push({text:x,ink,fontPx,...fit(pt(y-q.actualBoundingBoxLeft,w-q.actualBoundingBoxAscent),
                pt(y+q.actualBoundingBoxRight,w+q.actualBoundingBoxDescent))});
            }
          }
        }
      }catch(e){hookError=String(e);}
      return real.apply(this,args);
    };
  }
  function peek(){
    if(hookError)throw Error(hookError);
    const c=canvas(), p=c&&frames.get(c);
    if(!c?.dataset.b4Rendered||!p)return null;
    const r=c.getBoundingClientRect(), sx=r.width/c.width, sy=r.height/c.height;
    const map=q=>({...q,l:q.l*sx,r:q.r*sx,u:q.u*sy,b:q.b*sy,
      ...(q.rx===undefined?{}:{cx:q.cx*sx,cy:q.cy*sy,rx:q.rx*sx,ry:q.ry*sy}),
      ...(q.fontPx===undefined?{}:{fontPx:q.fontPx*sy})});
    const overlays=['fullscreen-title','fullscreen-formula','fullscreen-controls','topbar','right-control-panel','floating-scope-dock']
      .map(id=>[id,get(id)]).filter(([,el])=>el?.getClientRects().length)
      .map(([id,el])=>({id,...rect(el.getBoundingClientRect())}));
    const title=get('fullscreen-title')?.firstElementChild;
    const full=get('btn-exit-fullscreen-speech'), play=full?get('fullscreen-controls')?.querySelector('[data-testid="btn-play-pause"]'):
      get('topbar')?.querySelector('[data-testid="btn-play-pause"]');
    return {state:JSON.parse(c.dataset.b4Rendered),view:JSON.parse(c.dataset.b4Viewport||'null'),
      dpr:devicePixelRatio,viewport:[innerWidth,innerHeight],backing:[c.width,c.height],canvas:rect(r),
      mode:full?'fullscreen':'studio',theme:document.documentElement.dataset.theme,play:play?.getAttribute('aria-label')??null,
      formulaLayout:get('fullscreen-formula')?.dataset.layout??null,
      titleFits:!!title&&title.scrollWidth<=title.clientWidth+2,overlays,
      bodies:p.bodies.map(map),labels:p.labels.map(map),cards:p.cards.map(map),rope:p.rope?.map(([x,y])=>[x*sx,y*sy])??null};
  }
  const blobData=blob=>new Promise(resolve=>{
    const fr=new FileReader();
    fr.onload=()=>resolve(String(fr.result).split(',')[1]);
    fr.onerror=()=>resolve(null);
    fr.readAsDataURL(blob);
  });
  function arm({scenario,lastGate,mid}){
    if(active)throw Error('recording already armed');
    const c=canvas(), first=peek();
    if(first?.mode!=='fullscreen'||first.state.scenario!==scenario||first.state.t!==0||first.play!=='运行')
      throw Error('expected actual fullscreen paused pose at physical zero');
    const r=active={canvas:c,trace:[],images:new Map(),error:null,complete:false,armMs:performance.now(),
      coverPaints:0,pausedPaints:0,parts:[],chunks:[],bytes:0,preplay:null};
    function snap(name,v){
      const copy=r.images.get(name)?.copy||document.createElement('canvas');
      if(copy.width!==c.width||copy.height!==c.height){copy.width=c.width;copy.height=c.height;}
      copy.getContext('2d').drawImage(c,0,0);
      r.images.set(name,{copy,v});
    }
    function sample(){
      try{
        if(r.complete||r.error)return;
        const v=peek(), s=v?.state;
        if(!s||s.scenario!==scenario||v.mode!=='fullscreen'||v.dpr!==1||v.theme!==first.theme||
          v.backing.join('x')!==first.backing.join('x')||v.viewport.join('x')!==first.viewport.join('x'))
          throw Error('capture left the exact B4 fullscreen stage');
        if(s.t===0&&v.play==='运行')r.pausedPaints++;
        const prev=r.trace.at(-1)?.state;
        if(prev&&s.t<prev.t)throw Error('physical time went backward');
        if(prev?.t===s.t)return;
        if(r.trace.length>=220)throw Error('too many unique physical samples');
        r.trace.push({...v,wallMs:performance.now()-r.armMs});
        if(s.t>=mid&&!r.images.has('mid-motion'))snap('mid-motion',v);
        if(s.t>=lastGate&&s.atwoodAtLimit!==1)snap('last-before-first-pulley-contact',v);
        if(s.atwoodAtLimit===1){snap('first-pulley-contact',v);r.complete=true;}
      }catch(e){r.error=String(e);}
    }
    snap('initial',first);
    sample();
    r.observer=new MutationObserver(sample);
    r.observer.observe(c,{attributes:true,attributeFilter:['data-b4-rendered']});
    try{
      const mime='video/webm;codecs=vp8';
      if(!c.captureStream||!window.MediaRecorder||!MediaRecorder.isTypeSupported(mime))throw Error('native Canvas VP8 recorder unavailable');
      r.stream=c.captureStream(0);
      r.track=r.stream.getVideoTracks()[0];
      r.captureMode='manual request during real app repaint';
      if(typeof r.track?.requestFrame!=='function'){
        r.stream.getTracks().forEach(track=>track.stop());
        r.stream=c.captureStream(30);
        r.track=null;
        r.captureMode='automatic canvas track requested 30fps';
      }
      r.rec=new MediaRecorder(r.stream,{mimeType:mime});
      r.rec.onstart=()=>{
        const v=peek();
        r.started={wallMs:performance.now()-r.armMs,t:v?.state.t,play:v?.play};
      };
      r.videoDone=new Promise(resolve=>{
        r.rec.ondataavailable=e=>{
          if(!e.data?.size)return;
          const v=peek(), bytes=e.data.size;
          r.parts.push(e.data);
          r.chunks.push({bytes,t:v?.state.t,play:v?.play,wallMs:performance.now()-r.armMs});
          r.bytes+=bytes;
        };
        r.rec.onstop=()=>resolve({stopped:true});
        r.rec.onerror=e=>resolve({error:String(e.error?.message??e)});
      });
      r.rec.start(125);
    }catch(e){r.videoError=String(e);}
    return armState();
  }
  function armState(){
    const r=active;
    return r&&{start:r.started??null,coverPaints:r.coverPaints,pausedPaints:r.pausedPaints,bytes:r.bytes,
      chunks:r.chunks.slice(),recorderState:r.rec?.state??null,error:r.videoError??null,captureMode:r.captureMode??null};
  }
  function flush(){
    const r=active;
    if(r?.rec?.state==='recording')r.rec.requestData();
    return armState();
  }
  async function prefix(){
    const r=active, v=peek();
    if(!r||v?.state.t!==0||v?.play!=='运行'||!r.started||r.started.t!==0||r.started.play!=='运行')return null;
    const metadata=armState(), parts=r.parts.slice();
    return {...metadata,pngState:v.state,pausedPlayLabel:v.play,
      data:parts.length?await blobData(new Blob(parts,{type:'video/webm'})):null};
  }
  function confirm(prelude){
    const r=active, v=peek();
    if(!r||r.rec?.state!=='recording'||v?.state.t!==0||v?.play!=='运行'||
      r.started?.t!==0||r.started?.play!=='运行'||prelude.bytes<=0||r.bytes<prelude.bytes)
      throw Error('could not bind decoded prelude to still-paused live recorder');
    r.preplay={...prelude,confirmedWallMs:performance.now()-r.armMs};
    return r.preplay;
  }
  async function finish(){
    const r=active;
    if(!r)return null;
    r.observer.disconnect();
    let video=null,error=r.videoError??null;
    if(r.rec&&r.rec.state!=='inactive'){
      await new Promise(resolve=>setTimeout(resolve,155));
      if(r.rec.state!=='inactive')r.rec.stop();
    }
    if(r.videoDone){
      const result=await Promise.race([r.videoDone,new Promise(resolve=>setTimeout(()=>resolve({error:'VP8 drain timed out'}),1800))]);
      error=error??result.error??null;
      if(r.bytes)video=await blobData(new Blob(r.parts,{type:'video/webm'}));
    }
    r.stream?.getTracks().forEach(track=>track.stop());
    const images=Array.from(r.images,([phase,k])=>({phase,view:k.v,png:k.copy.toDataURL('image/png').split(',')[1]}));
    active=null;
    return {trace:r.trace,images,video,videoError:error,preplay:r.preplay,start:r.started??null,
      chunks:r.chunks,captureMode:r.captureMode,coverPaints:r.coverPaints,complete:r.complete,error:r.error};
  }
  window.__pfAtwoodCompact={peek,arm,armState,flush,prefix,confirm,finish,ready:()=>Boolean(active?.complete||active?.error)};
}

const span = b=>[b.r-b.l,b.b-b.u];
const overlaps = (a,b)=>a.l<b.r&&a.r>b.l&&a.u<b.b&&a.b>b.u;
const contains=(outer,inner,pad=0)=>inner.l>=outer.l+pad&&inner.r<=outer.r-pad&&inner.u>=outer.u+pad&&inner.b<=outer.b-pad;
const center=b=>[(b.l+b.r)/2,(b.u+b.b)/2];
const velocityLabels = v => v.labels.filter(x=>/^m[₁₂]\s+vᵧ/.test(x.text));
const massLabel = v => v.labels.find(x=>/^m₂=\d+\.\d+kg$/.test(x.text));
const forceLabels = v => v.labels.filter(x=>/^(?:T|m[₁₂]g)\s*=/.test(x.text));
function b4Geometry(f,params){
  const s=f.state,v=f.view;
  assert.ok(s&&v,'missing same-paint state');
  assert.equal(s.scenario,SCENARIO);assert.equal(f.dpr,1);assert.deepEqual(f.viewport,SIZE);
  assert.deepEqual(f.backing,f.mode==='fullscreen'?FULL:STUDIO);
  assert.deepEqual([v.width,v.height],f.backing);
  near(f.canvas.r-f.canvas.l,v.width,.25,'actual canvas CSS width');
  near(f.canvas.b-f.canvas.u,v.height,.25,'actual canvas CSS height');
  const p=Math.min(v.width,v.height)*.24*v.scale, ox=.45*v.width+v.offsetX, oy=.50*v.height+v.offsetY;
  const x=n=>ox+p*n,y=n=>oy-p*n;
  const left=f.bodies.find(q=>q.kind==='box'&&q.color==='blue');
  const right=f.bodies.find(q=>q.kind==='box'&&q.color==='pink');
  const pulley=f.bodies.find(q=>q.kind==='disc'&&q.color==='metal');
  const handle=f.bodies.find(q=>q.kind==='disc'&&q.color==='pink'&&q.rx>=6&&q.rx<=10);
  const a=params.g*(params.mass-1)/(params.mass+1), displacement=.5*a*s.t*s.t;
  near(s.primaryX,-RP,1e-8,'physics fixed left horizontal position');
  near(s.primaryY,START+displacement,2e-8,'physical analytic left height');
  near(s.secondaryY,START-displacement,2e-8,'physical analytic right height');
  near(s.primaryVy,a*s.t,2e-8,'physical left signed vertical velocity');
  near(s.secondaryVy,-a*s.t,2e-8,'physical right signed vertical velocity');
  near(s.constraintTensionN,2*params.mass*params.g/(1+params.mass),2e-8,'analytic tension');
  assert.ok(left&&right&&pulley&&handle&&f.rope?.length===5,'missing actual Atwood mass, rope, pulley or handle paint');
  for(const [b,bx,by,r] of [[left,-RP,s.primaryY,HALF_L],[right,RP,s.secondaryY,HALF_R],[pulley,0,PY,RP]]){
    const [cx,cy]=center(b);near(cx,x(bx),.2,'painted signed x');near(cy,y(by),.2,'painted signed y');
    const [w,h]=span(b);near(w,2*r*p,.2,'painted width');near(h,2*r*p,.2,'painted height');
  }
  for(const [i,wx,wy] of [[0,-RP,s.primaryY+HALF_L],[1,-RP,PY],[2,RP,s.secondaryY+HALF_R],[3,RP,PY],[4,-RP,PY]]){
    near(f.rope[i][0],x(wx),.2,'rope horizontal anchor '+i);near(f.rope[i][1],y(wy),.2,'rope vertical anchor '+i);
  }
  near(handle.cx,x(RP),.2,'m₂ handle true horizontal anchor');
  near(handle.cy,y(s.secondaryY+HALF_R+.5),.2,'m₂ handle true vertical anchor');
  const physical={l:x(ENVELOPE.minX),r:x(ENVELOPE.maxX),u:y(ENVELOPE.maxY),b:y(ENVELOPE.minY)};
  return {p,ox,oy,left,right,pulley,handle,physical};
}
function verifyFrame(f,params,{hovered=false,labelsOn=true}={}){
  const g=b4Geometry(f,params), labels=velocityLabels(f), mass=massLabel(f);
  assert.equal(labels.length,labelsOn?2:0,'actual velocity label layer');
  assert.ok(mass&&mass.text==='m₂='+params.mass.toFixed(1)+'kg','actual mass caption value');
  near(mass.fontPx,hovered?12:11,.18,'actual compact mass caption size');
  near(g.handle.rx,hovered?9:7,.2,'hover did not activate or return to idle');
  if(f.theme==='projector'){
    assert.equal(g.handle.ink,'#9d174d');
    if(!hovered)assert.equal(mass.ink,'#9d174d');
  }
  const labelStatus=f.labels.find(l=>l.text.startsWith('引擎状态：'));
  assert.ok(labelStatus,'actual status paint missing');
  near(labelStatus.fontPx,13,.18,'compact status font retained');
  if(f.state.atwoodAtLimit===1)assert.match(labelStatus.text,/首次接触滑轮/);
  if(labelsOn){
    const l=labels.find(q=>q.text.startsWith('m₁')),r=labels.find(q=>q.text.startsWith('m₂'));
    for(const [b,vy] of [[l,f.state.primaryVy],[r,f.state.secondaryVy]]){
      near(b.fontPx,13,.18,'compact velocity font retained');
      near(Number(/vᵧ=(-?[\d.]+)/.exec(b.text)?.[1]),vy,.00501,'signed physical speed glyph');
    }
    assert.ok(l.r<g.left.l-2&&r.l>g.right.r+2,'velocity labels must stay outside their own bodies');
    assert.ok(!overlaps(l,mass)&&!overlaps(r,mass),'velocity and mass captions overlap');
  }
  assert.ok(!overlaps(mass,g.right)&&!overlaps(mass,g.pulley),'actual mass caption overlaps an apparatus body');
  const card=hovered?f.cards.find(a=>contains(a,mass)):null;
  if(hovered){
    assert.ok(card,'actual hover card does not contain its real glyphs');
    near(card.b-card.u,22,.2,'compact hover card height');
    for(const b of [g.left,g.right,g.pulley,...labels])
      assert.ok(!overlaps(card,b),'actual hover card obscures a mass, pulley or velocity label');
  }
  if(f.mode==='fullscreen'){
    assert.equal(f.formulaLayout,'docked');
    assert.equal(f.titleFits,true,'actual fullscreen title must not truncate');
    near(g.p,149.30873247172119,.25,'exact compact ppm on live new fit');
    near((g.physical.b-g.physical.u)/(FULL[1]-42-24),.76,.002,'true apparatus vertical safe-span ratio');
    const safe={l:24,r:FULL[0]-24,u:42,b:FULL[1]-24};
    for(const b of [g.physical,mass,...labels,...(card?[card]:[])]){
      assert.ok(contains(safe,b,1),'actual fit glyph/shape left safe stage '+JSON.stringify(b));
      const inPage={l:b.l+f.canvas.l,r:b.r+f.canvas.l,u:b.u+f.canvas.u,b:b.b+f.canvas.u};
      for(const o of f.overlays.filter(z=>z.id.startsWith('fullscreen-')))assert.ok(!overlaps(inPage,o),'overlap '+o.id);
    }
    const kept=f.overlays.filter(z=>z.id.startsWith('fullscreen-')).map(o=>o.id).sort();
    assert.deepEqual(kept,['fullscreen-controls','fullscreen-formula','fullscreen-title']);
  }else{
    near(g.p,140.57142857142858,.25,'workbench camera unchanged');
    near(f.view.offsetX,-78.4,.25,'workbench x offset unchanged');
    near(f.view.offsetY,-40.32,.25,'workbench y offset unchanged');
  }
  return {...g,velocityCount:labels.length,tooltip:card,formulaLayout:f.formulaLayout};
}

function writePng(bytes,name,dimensions){
  assert.equal(bytes.subarray(0,8).toString('hex'),'89504e470d0a1a0a');
  assert.deepEqual([bytes.readUInt32BE(16),bytes.readUInt32BE(20)],dimensions);
  fs.writeFileSync(path.join(OUT,name),bytes);
  return {file:name,dimensions,sha256:hash(bytes),bytes:bytes.length};
}
function runBinary(bin,args,bytes,maxBuffer){
  return execFileSync(bin,args,{input:bytes,timeout:22000,maxBuffer,stdio:['pipe','pipe','pipe']});
}
// Coarse raster only to locate the colored masses in the genuine decoded
// clip. It does not create frames, modify originals, or assign physical t to PTS.
function decodeCenters(rgb, width, height, g, canvas){
  const frames=[], stride=width*height*3;
  assert.equal(rgb.length%stride,0,'decoded RGB frame stride');
  const color=(pix,i,pink)=>pink?pix[i]>168&&pix[i]-pix[i+1]>52&&pix[i+2]>94:
    pix[i+2]>172&&pix[i+1]>100&&pix[i+2]-pix[i]>100&&pix[i+1]-pix[i]>65;
  const detect=(offset,b,pink)=>{
    const x=Math.floor(center(b)[0]*width/canvas[0]);
    let start=-1,long=[-1,-1];
    for(let y=0;y<=height;y++){
      let n=0;
      if(y<height)for(let j=x-2;j<=x+2;j++)n+=Number(color(rgb,offset+(y*width+j)*3,pink));
      if(n>=3&&start<0)start=y;
      if(n<3&&start>=0){if(y-start>long[1]-long[0])long=[start,y];start=-1;}
    }
    if(long[0]<0||long[1]-long[0]<(b.b-b.u)*height/canvas[1]*.55)return null;
    return (g.oy-(long[0]+long[1])/2*canvas[1]/height)/g.p;
  };
  for(let i=0;i<rgb.length;i+=stride)frames.push([detect(i,g.left,false),detect(i,g.right,true)]);
  return frames;
}
const DEC_X=236, DEC_Y=146;
const poseMatches=(pair,expected,threshold=.042)=>Boolean(pair&&pair.every((q,i)=>Number.isFinite(q)&&Math.abs(q-expected[i])<=threshold));
function readVideo(bytes,first,geom){
  const metadata=JSON.parse(runBinary(FFPROBE,['-v','error','-select_streams','v:0','-show_frames','-show_streams',
    '-show_entries','stream=codec_name,width,height:frame=best_effort_timestamp_time','-of','json','pipe:0'],bytes,2e6));
  const [stream]=metadata.streams??[], pts=(metadata.frames??[]).map(q=>Number(q.best_effort_timestamp_time));
  assert.ok(stream&&pts.length>0&&pts.every(Number.isFinite),'no finite decoded VP8 frame timestamps');
  assert.equal(stream.codec_name,'vp8');
  assert.deepEqual([stream.width,stream.height],first.backing);
  const gaps=pts.slice(1).map((q,i)=>q-pts[i]);
  assert.ok(gaps.every(q=>q>0),'non-increasing decoded VP8 PTS');
  const rgb=runBinary(FFMPEG,['-v','error','-i','pipe:0','-map','0:v:0','-vf','scale=236:146:flags=area',
    '-fps_mode','passthrough','-pix_fmt','rgb24','-f','rawvideo','pipe:1'],bytes,15e6);
  const centers=decodeCenters(rgb,DEC_X,DEC_Y,geom,first.backing);
  assert.equal(centers.length,pts.length,'independent raster frame count differs from timestamps');
  return {codec:stream.codec_name,pts,centers,maxGapSec:Math.max(0,...gaps)};
}
function inspectPrelude(bytes,first,geom){
  assert.equal(bytes.subarray(0,4).toString('hex'),'1a45dfa3','exact pre-Play bytes are not a native WebM prefix');
  const media=readVideo(bytes,first,geom), expected=[first.state.primaryY,first.state.secondaryY];
  assert.ok(media.centers.every(pair=>poseMatches(pair,expected)),
    'pre-Play prefix lacks recognizable, stationary zero-time masses');
  return {bytes:bytes.length,sha256:hash(bytes),codec:media.codec,frames:media.pts.length,
    firstPtsSec:media.pts[0],lastPtsSec:media.pts.at(-1),firstPoseM:media.centers[0],lastPoseM:media.centers.at(-1)};
}
function inspectVideo(bytes,media,first,last,geom,preludeBytes){
  const report={status:'UNVERIFIED_MEDIA',recorderStart:media.start,preplay:media.preplay,
    source:'native Chromium Canvas capture, independent video clock',captureMode:media.captureMode};
  try{
    const {codec,pts,centers,maxGapSec}=readVideo(bytes,first,geom);
    const expectedStart=[first.state.primaryY,first.state.secondaryY], expectedEnd=[last.state.primaryY,last.state.secondaryY];
    const firstMoved=centers.findIndex((p,i)=>i>=media.preplay.frames&&p.every(Number.isFinite)&&!poseMatches(p,expectedStart,.035));
    const reachedEnd=centers.findIndex((p,i)=>i>firstMoved&&poseMatches(p,expectedEnd));
    const motionStart=firstMoved-1, motion=firstMoved>0&&reachedEnd>motionStart?pts.slice(motionStart,reachedEnd+1):[];
    const gaps=motion.slice(1).map((q,i)=>q-motion[i]);
    const found=centers.filter(pair=>pair.every(Number.isFinite));
    let changes=0,unexpectedReversals=0;
    for(let i=1;i<found.length;i++){
      const [l,r]=found[i], [l0,r0]=found[i-1];
      if(Math.max(Math.abs(l-l0),Math.abs(r-r0))>.007)changes++;
      if(l-l0<-.035||r-r0>.035)unexpectedReversals++;
    }
    const startPose=poseMatches(centers[0],expectedStart), endPose=poseMatches(centers.at(-1),expectedEnd);
    assert.ok(preludeBytes&&bytes.subarray(0,preludeBytes.length).equals(preludeBytes),
      'pre-Play media prefix did not belong to this exact original live VP8');
    assert.equal(hash(preludeBytes),media.preplay.sha256,'confirmed prefixed stream hash');
    const movingSpanSec=motion.length>1?motion.at(-1)-motion[0]:0;
    const movingMaxGapSec=motion.length>1?Math.max(...gaps):null;
    Object.assign(report,{codec,frameCount:pts.length,ptsSec:pts,spanSec:pts.at(-1)-pts[0],maxGapSec,
      moving:{firstIndex:motion.length?motionStart:null,lastIndex:motion.length?reachedEnd:null,frames:motion.length,
        spanSec:movingSpanSec,maxGapSec:movingMaxGapSec},
      rasterMassEndpointsM:{first:centers[0],last:centers.at(-1)},decodedMassFrames:found.length,
      changes,unexpectedReversals,startPose,endPose,
      criteria:'true pre-Play decodable paused prefix; 0.5x moving witness ≥18 decoded frames, ≥.9 s and ≤.125 s PTS gap, ≥12 changed mass frames and both endpoint poses; idle prime/hold timings separately reported; not an FPS benchmark'});
    report.status=report.recorderStart?.t===0&&report.recorderStart?.play==='运行'&&media.preplay.frames>=1&&
      motion.length>=18&&movingSpanSec>=.9&&movingMaxGapSec<=.125&&startPose&&endPose&&found.length>=.9*pts.length&&
      changes>=12&&unexpectedReversals===0?'DECODED_BOUNDED_ENDPOINTS_NOT_FPS_SIGNOFF':'CLIP_WITNESS_INCOMPLETE';
  }catch(e){
    report.error=String(e.code==='ENOENT'?'pinned ffprobe or ffmpeg unavailable':e.message||e).slice(0,500);
  }
  return report;
}

async function main(){
  const report={format:2,model:MODEL,preset:PRESET,status:'INCOMPLETE',
    scope:VIDEO_ONLY?'1280x720 native VP8 witness only; reuse exact prior compact controls/layout':'1280x720 compact classroom only',
    strict:'NOT_REVIEWED',prior:PRIOR,stills:[],keyFrames:[],trace:[],served:[],controls:{},primerAttempts:[],
    errors:[],warnings:[],pageErrors:[],externalRequests:[]};
  let browser,host,page,armed=false;
  fs.mkdirSync(OUT,{recursive:true});
  try{
    report.source=git('rev-parse','HEAD');
    const pending=verifyDist(report.source);
    report.product={...pending.build,entry:pending.entry,manifestSha256:pending.manifestSha256};
    const {launchBrowser,startDistServer}=await import('./visual-audit.mjs');
    host=await startDistServer();browser=await launchBrowser();
    report.browser=browser.version();
    page=await browser.newPage({viewport:{width:SIZE[0],height:SIZE[1]},deviceScaleFactor:1,locale:'zh-CN',serviceWorkers:'block'});
    page.setDefaultTimeout(15000);
    page.on('pageerror',e=>report.pageErrors.push(String(e)));
    await page.route('**/*',route=>{
      const u=new URL(route.request().url());
      if(u.origin===host.origin||['data:','blob:'].includes(u.protocol))return route.continue();
      report.externalRequests.push(u.origin+u.pathname);return route.abort();
    });
    const exactHost=inspectHost(page,host.origin,pending,report);
    await page.addInitScript(install);
    await page.goto(host.origin+'/PhysForge/?model='+MODEL,{waitUntil:'domcontentloaded'});
    const picker=page.getByTestId('preset-select'),top=page.getByTestId('topbar'),full=page.getByTestId('fullscreen-controls');
    const right=page.getByTestId('right-control-panel'), speech=page.getByTestId('btn-fullscreen-speech');
    const peek=()=>page.evaluate(()=>window.__pfAtwoodCompact.peek());
    const settle=()=>page.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);});
    const awaitPaint=(match,data)=>page.waitForFunction(match,data);
    async function setTheme(name){
      if(await page.locator('html').getAttribute('data-theme')===name)return;
      const menu=page.getByTestId('tools-menu'), toggle=page.getByTestId('btn-tools-menu');
      if(!await menu.isVisible())await toggle.click();
      await page.getByTestId('btn-theme').click();
      await awaitPaint(n=>document.documentElement.dataset.theme===n,name);
      if(await menu.isVisible())await toggle.click();
      await settle();
    }
    const mode=async (expected, state)=>{
      if(expected==='fullscreen'){await speech.click();await full.waitFor({state:'visible'});}
      else{await page.getByTestId('btn-exit-fullscreen-speech').click();await picker.waitFor({state:'visible'});}
      await awaitPaint(([m,w,h])=>{
        const p=window.__pfAtwoodCompact.peek();return p?.mode===m&&p.view?.width===w&&p.view?.height===h;
      },[expected,...(expected==='fullscreen'?FULL:STUDIO)]);
      await settle();const v=await peek();assert.deepEqual(v.state,state,'fullscreen switch changed actual physical state');return v;
    };
    await picker.waitFor({state:'visible'});
    assert.equal(await page.getByTestId('app-shell').getAttribute('data-model-id'),MODEL);
    await setTheme('chalkboard');
    await picker.selectOption(PRESET);
    assert.equal(await picker.inputValue(),PRESET);
    await awaitPaint(s=>{const p=window.__pfAtwoodCompact.peek();return p?.state.scenario===s&&p.state.t===0;},SCENARIO);
    const params={mass:Number(await right.getByTestId('param-slider-massRatio').inputValue()),
      g:Number(await right.getByTestId('param-slider-gravity').inputValue())};
    assert.equal(params.mass,2);
    assert.ok(params.g>=9.79&&params.g<=9.84,'real preset gravity');
    report.parameters=params;
    const acceleration=params.g/3, endTime=Math.sqrt(2*(CEILING-START)/acceleration);
    const still=async (phase,opts={})=>{
      await settle();const a=await peek(), g=verifyFrame(a,params,opts);
      const arr=await page.screenshot(), b=await peek();
      assert.deepEqual(b.state,a.state,'full-page original moved during capture');
      report.stills.push({...writePng(arr,phase+'.png',SIZE),phase,view:b,geometry:g});
      return b;
    };
    const speed=top.getByLabel('播放倍速',{exact:true});
    await speed.selectOption('0.5');
    assert.equal(Number(await speed.inputValue()),SPEED);
    let studio;
    if(VIDEO_ONLY){
      await settle();studio=await peek();
      assert.equal(studio.state.t,0);
      report.controls={scalarSpeed:SPEED,reusedExactCompactControls:PRIOR.compact.artifact};
    }else{
      const layer=right.getByRole('checkbox',{name:'瞬时速度读数标签'});
      if(!await layer.isVisible())await right.locator('summary').filter({hasText:'更多参数与图层'}).click();
      assert.equal(await layer.isChecked(),true);
      const priorLayer=await peek();
      await layer.uncheck();
      await awaitPaint(()=>window.__pfAtwoodCompact.peek()?.labels.every(x=>!/^m[₁₂]\s+vᵧ/.test(x.text)));
      const hidden=await still('studio-real-velocity-layer-off',{labelsOn:false});
      assert.deepEqual(hidden.state,priorLayer.state);
      await layer.check();
      await awaitPaint(()=>window.__pfAtwoodCompact.peek()?.labels.filter(x=>/^m[₁₂]\s+vᵧ/.test(x.text)).length===2);
      const step=top.getByTestId('btn-step');
      await step.click();
      await awaitPaint(()=>window.__pfAtwoodCompact.peek()?.state.t>0);
      await settle();
      const stepped=await peek();
      near(stepped.state.t,1/60,1e-10,'real single-step is four fixed solver steps even at 0.5x');
      assert.equal(stepped.play,'运行');
      verifyFrame(stepped,params);
      await top.getByTestId('btn-reset').click();
      await awaitPaint(()=>window.__pfAtwoodCompact.peek()?.state.t===0);
      assert.equal(Number(await speed.inputValue()),SPEED);
      studio=await still('studio-restored-layer-zero');
      assert.equal(studio.state.t,0);
      report.controls={actualVelocityLayerToggle:true,scalarSpeed:SPEED,
        singleStepPhysicalS:stepped.state.t,resetZeroBeforePresentation:true};
    }
    const first=await mode('fullscreen',studio.state);
    async function hover(phase,state){
      const v=await peek(), geom=verifyFrame(v,params);
      assert.deepEqual(v.state,state);
      const x=geom.handle.cx+v.canvas.l,y=geom.handle.cy+v.canvas.u;
      assert.equal(await page.getByTestId('simulation-canvas').evaluate((c,[x,y])=>document.elementFromPoint(x,y)===c,[x,y]),true);
      await page.mouse.move(x,y);
      await awaitPaint(()=>window.__pfAtwoodCompact.peek()?.bodies.some(b=>b.kind==='disc'&&b.color==='pink'&&Math.abs(b.rx-9)<.2));
      const shown=await still(phase,{hovered:true});
      assert.deepEqual(shown.state,state);assert.deepEqual(shown.view,v.view);
      await page.mouse.move(v.canvas.l+22,v.canvas.u+70);
      await awaitPaint(()=>window.__pfAtwoodCompact.peek()?.bodies.some(b=>b.kind==='disc'&&b.color==='pink'&&Math.abs(b.rx-7)<.2));
      return {x,y,hoverGlyph:massLabel(shown),anchorPreserved:true};
    }
    if(!VIDEO_ONLY){
      await still('fullscreen-chalkboard-zero');
      const fbd=full.getByTestId('btn-stage-fbd');
      assert.equal(await fbd.getAttribute('aria-pressed'),'false');
      await fbd.click();
      await awaitPaint(()=>window.__pfAtwoodCompact.peek()?.labels.filter(x=>/^(?:T|m[₁₂]g)\s*=/.test(x.text)).length===4);
      const f=await still('fullscreen-real-force-overlay');
      assert.deepEqual(f.state,first.state);assert.deepEqual(f.view,first.view);
      const measured=forceLabels(f), clearFbd=[];
      for(const l of measured){
        const [name,val]=l.text.split('=').map(q=>q.trim());
        const expected=name==='T' ? f.state.constraintTensionN : name==='m₁g'?params.g:params.g*params.mass;
        near(parseFloat(val),expected,.00501,'actual rendered force '+name);
        for(const q of [...velocityLabels(f),massLabel(f)])if(q&&overlaps(q,l))clearFbd.push({force:l.text,hit:q.text});
      }
      const forceInks=measured.map(q=>({...q,l:q.l+f.canvas.l,r:q.r+f.canvas.l,u:q.u+f.canvas.u,b:q.b+f.canvas.u}));
      for(const ink of forceInks)for(const o of f.overlays.filter(a=>a.id.startsWith('fullscreen-')))
        if(overlaps(o,ink))clearFbd.push({force:ink.text,hit:o.id});
      const forceClips=measured.filter(q=>!contains({l:0,r:FULL[0],u:0,b:FULL[1]},q)).map(q=>q.text);
      report.controls.forceOverlay={visibleNames:measured.map(l=>l.text),observedOverlap:clearFbd,clippedGlyphs:forceClips};
      if(clearFbd.length||forceClips.length)report.warnings.push('Optional force-layer ink overlaps default labels/chrome or is clipped; retain visual hold.');
      await fbd.click();
      await awaitPaint(()=>window.__pfAtwoodCompact.peek()?.labels.every(x=>!/^(?:T|m[₁₂]g)\s*=/.test(x.text)));
      assert.equal(await fbd.getAttribute('aria-pressed'),'false');
      report.controls.fullscreenChalkboardHover=await hover('fullscreen-actual-hover-zero',first.state);
    }
    const armedState=await page.evaluate(o=>window.__pfAtwoodCompact.arm(o),{scenario:SCENARIO,lastGate:endTime-.10,mid:.30});
    armed=true;report.recorderArm=armedState;
    await exactHost(); // Preserve exact browser provenance even if the video-only primer fails.
    const geometry=verifyFrame(first,params);
    const reset=full.getByTestId('btn-reset'), play=full.getByTestId('btn-play-pause');
    const savePrefix=bytes=>{
      const file='pre-play-native-prefix.webm';
      fs.writeFileSync(path.join(OUT,file),bytes);
      return {file,bytes:bytes.length,sha256:hash(bytes)};
    };
    let preludeBytes=null,lastCandidate=null,lastTried=0;
    // Idle Atwood does not redraw. A real Reset at the already paused, selected
    // zero pose causes the production app to repaint without changing physics,
    // camera, labels, or the Play state. No hidden step or QA drawing occurs.
    for(let attempt=1;attempt<=7&&!preludeBytes&&!armedState.error;attempt++){
      const previous=await page.evaluate(()=>window.__pfAtwoodCompact.armState());
      await reset.click();
      let paintObserved=true;
      try{
        await page.waitForFunction(n=>window.__pfAtwoodCompact.armState()?.pausedPaints>n,previous.pausedPaints,{timeout:1000});
      }catch{paintObserved=false;}
      await settle();
      const now=await peek();
      assert.equal(now.play,'运行');
      assert.deepEqual(now.state,first.state,'native pre-Play reset modified the zero pose');
      assert.deepEqual(now.view,first.view,'native pre-Play reset moved the fixed camera');
      await page.evaluate(()=>window.__pfAtwoodCompact.flush());
      try{
        await page.waitForFunction(n=>{
          const r=window.__pfAtwoodCompact.armState();return r?.start?.t===0&&r.start.play==='运行'&&r.bytes>n;
        },lastTried,{timeout:620});
      }catch{/* The result is logged below; next genuine repaint may flush the muxer. */}
      const sampled=await page.evaluate(()=>window.__pfAtwoodCompact.prefix());
      const timing=await page.evaluate(()=>window.__pfAtwoodCompact.armState());
      const record={attempt,paintObserved,coverPaints:timing.coverPaints,pausedPaints:timing.pausedPaints,
        mediaStart:timing.start,bytes:timing.bytes,captureMode:timing.captureMode};
      report.primerAttempts.push(record);
      if(!paintObserved||!sampled?.data||sampled.bytes<=lastTried)continue;
      const candidate=Buffer.from(sampled.data,'base64');
      lastTried=sampled.bytes;
      lastCandidate=candidate;
      assert.equal(candidate.length,sampled.bytes,'actual MediaRecorder chunk byte count');
      let confirmed;
      try{confirmed=inspectPrelude(candidate,first,geometry);}
      catch(err){record.decodeError=String(err.code==='ENOENT'?'pinned ffprobe or ffmpeg unavailable':err.message||err).slice(0,500);continue;}
      // After the Node decode but still before the real Play click, bind these
      // very bytes to the same recorder and re-check the paused physical state.
      const gate=await page.evaluate(m=>window.__pfAtwoodCompact.confirm(m),confirmed);
      preludeBytes=candidate;
      report.preplay={...savePrefix(candidate),...gate,paintObserved,pausedPhysicalTimeS:sampled.pngState.t,
        pausedControlLabel:sampled.pausedPlayLabel,chunks:sampled.chunks};
    }
    if(!preludeBytes){
      report.recorderAfterPrime=await page.evaluate(()=>window.__pfAtwoodCompact.armState());
      report.clip={status:'PREPLAY_NATIVE_PREFIX_UNPROVEN',recorderError:armedState.error??report.recorderAfterPrime.error};
      if(lastCandidate){
        const file='pre-play-unverified-muxer-bytes.webm';
        fs.writeFileSync(path.join(OUT,file),lastCandidate);
        report.clip.diagnosticPrefix={file,bytes:lastCandidate.length,sha256:hash(lastCandidate),eligibleForProof:false};
      }
      throw new VideoGateOpen('No decodable zero-pose VP8 prefix while genuinely still paused; Play was not pressed.');
    }
    const beforePlay=await peek();
    assert.equal(beforePlay.play,'运行');
    assert.deepEqual(beforePlay.state,first.state);
    assert.deepEqual(beforePlay.view,first.view);
    await play.click();
    let waitError=null;
    try{await awaitPaint(()=>window.__pfAtwoodCompact.ready());}catch(e){waitError=e;}
    const capture=await page.evaluate(()=>window.__pfAtwoodCompact.finish());
    armed=false;
    assert.ok(capture);
    report.trace=capture.trace;
    report.recorderEnd={captureMode:capture.captureMode,coverPaints:capture.coverPaints,chunks:capture.chunks};
    for(const {phase,png,view} of capture.images)report.keyFrames.push({
      ...writePng(Buffer.from(png,'base64'),'live-'+phase+'.png',view.backing),phase,view
    });
    const traced=capture.trace;
    if(capture.video){
      const bytes=Buffer.from(capture.video,'base64');
      const file='live-atwood-compact-vp8.webm';fs.writeFileSync(path.join(OUT,file),bytes);
      report.clip={file,bytes:bytes.length,sha256:hash(bytes),recorderError:capture.videoError,
        ...inspectVideo(bytes,capture,traced[0],traced.at(-1),geometry,preludeBytes)};
    }else report.clip={status:'NO_CLIP',recorderError:capture.videoError};
    if(waitError)throw waitError;
    assert.ok(capture.complete&&!capture.error,capture.error||'incomplete Atwood sequence');
    assert.deepEqual(report.keyFrames.map(c=>c.phase),['initial','mid-motion','last-before-first-pulley-contact','first-pulley-contact']);
    assert.ok(traced.length>=25,'not enough unique actual paint observations');
    const dt=traced.slice(1).map((v,i)=>v.state.t-traced[i].state.t);
    const maxGap=Math.max(...dt);
    assert.ok(dt.every(d=>d>0)&&maxGap<=.075,'the rendered physical timeline is not sufficiently resolved');
    for(const q of traced){assert.deepEqual(q.view,first.view,'compact camera changed during play');verifyFrame(q,params);}
    const terminal=traced.at(-1), before=report.keyFrames.at(-2).view;
    assert.equal(terminal.state.atwoodAtLimit,1);assert.equal(before.state.atwoodAtLimit,0);
    near(terminal.state.t,endTime,2e-9,'exact first circle/rectangle contact time');
    near(terminal.state.primaryY,CEILING,2e-9,'first physical pulley contact pose');
    assert.ok(before.state.t<endTime&&endTime-before.state.t<=maxGap+1e-8);
    await awaitPaint(()=>window.__pfAtwoodCompact.peek()?.play==='运行');
    const frozen=VIDEO_ONLY?await peek():await still('fullscreen-real-pulley-terminal');
    assert.deepEqual(frozen.state,terminal.state);
    await page.waitForTimeout(160);
    assert.deepEqual((await peek()).state,frozen.state,'the model auto-stop allowed time/state to change');
    const moving=traced.find(f=>f.state.t>0), activeWallSec=(terminal.wallMs-moving.wallMs)/1000;
    report.proof={samples:traced.length,physicalStartS:traced[0].state.t,physicalEndS:terminal.state.t,
      activeWallSec, observedModelToWallRatio:(terminal.state.t-moving.state.t)/activeWallSec,
      eventBracketS:[before.state.t,terminal.state.t],maxPaintGapS:maxGap,exactAutoHalt:true,fixedCamera:first.view,
      massSizesCss:{left:span(b4Geometry(first,params).left)[0],
        right:span(b4Geometry(first,params).right)[0]}};
    if(!VIDEO_ONLY){
      const stageFormula=page.getByTestId('fullscreen-formula');
      assert.ok(await stageFormula.locator('.katex-html').count()>0,'docked real formula not rendered');
      const toggleFormula=stageFormula.getByTestId('btn-stage-readouts');
      if(await toggleFormula.isVisible()){
        if(await toggleFormula.getAttribute('aria-expanded')!=='true')await toggleFormula.click();
        const readout=stageFormula.getByTestId('stage-formula-values');
        await readout.waitFor({state:'visible'});
        assert.match(await readout.textContent(),new RegExp(frozen.state.constraintTensionN.toFixed(3).replace('.','\\.')));
        const live=await still('fullscreen-terminal-docked-formula-values');
        assert.deepEqual(live.state,frozen.state);
        await toggleFormula.click();
      }else report.warnings.push('Optional numeric formula expansion is unavailable in the scoped terminal UI.');
      await mode('studio',frozen.state);
      const after=await still('studio-after-fullscreen-unchanged-terminal');
      assert.deepEqual(after.view,studio.view);
      await setTheme('projector');
      await mode('fullscreen',frozen.state);
      await still('fullscreen-projector-actual-terminal');
      report.controls.fullscreenProjectorHover=await hover('fullscreen-projector-actual-hover',frozen.state);
      await mode('studio',frozen.state);
    }
    await exactHost();
    assert.deepEqual(report.externalRequests,[]);assert.deepEqual(report.pageErrors,[]);
    const mediaPass=report.clip.status==='DECODED_BOUNDED_ENDPOINTS_NOT_FPS_SIGNOFF'&&!capture.videoError;
    if(!mediaPass)throw new VideoGateOpen('The native VP8 did not meet the independently decoded moving/endpoint witness.');
    report.status=VIDEO_ONLY?'COMPACT_ATWOOD_VIDEO_WITNESS_COMPLETE_NOT_STRICT':'COMPACT_ATWOOD_SCOPED_EVIDENCE_COMPLETE_NOT_STRICT';
  }catch(e){
    if(e instanceof VideoGateOpen){
      report.status='COMPACT_ATWOOD_VIDEO_GATE_OPEN_PRIOR_EVIDENCE_UNCHANGED';
      report.warnings.push(e.message);
      if(VIDEO_REQUIRED)process.exitCode=1;
    }else{
      report.status='FAILED_OR_INCOMPLETE_NOT_COUNTABLE';
      report.errors.push(String(e.stack||e));
      process.exitCode=1;
    }
  }finally{
    if(armed&&page)await page.evaluate(()=>window.__pfAtwoodCompact?.finish()).catch(()=>{});
    try{if(browser)await browser.close();}
    finally{
      if(host)await new Promise(resolve=>host.server.close(resolve));
      fs.writeFileSync(path.join(OUT,'report.json'),JSON.stringify(report,null,2)+'\n');
    }
  }
  console.log(JSON.stringify({status:report.status,source:report.source,product:report.product?.source,
    originals:report.stills.length+report.keyFrames.length,clip:report.clip?.status,proof:report.proof,warnings:report.warnings,errors:report.errors}));
}

if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url))await main();
