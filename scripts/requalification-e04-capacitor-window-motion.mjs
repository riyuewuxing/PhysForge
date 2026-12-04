import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {launchBrowser,startDistServer} from './visual-audit.mjs';
import {decodeE04Native,proveE04Clip,proveE04Prefix} from './requalification-e04-capacitor-window-media.mjs';

const model='em-induction-double-rod';
const presets=[
  {id:'single-rod-capacitor',ideal:false,initialV:4,initialI:8},
  {id:'single-rod-ideal-cap-constant-force',ideal:true,initialV:0,initialI:1}
];
const requested=process.env.PHYSFORGE_E04_WINDOW_PRESET;
const selected=requested?presets.filter(p=>p.id===requested):presets;
const dist='apps/web/dist',out='artifacts/requalification-e04-capacitor-window';
const stamp='t02-build-provenance.json',productRoot='simulations/em-induction-double-rod/';
const anchored={'engine.ts':'b2996c6de0c09d216932c87e8a1ba4fbd12cc2d9','diagramGeometry.ts':'976c1fe927776da0969b0352616ca3c022519852',
  'viewport.ts':'834efd97a8bb8cd20120c6b10789e6648e0aa4b9','plugin.ts':'70587f8251220db35e2bdeea1fedf9b18f50a2b3',
  'visualStyle.ts':'88594486b5299990b3ad23c644c285754983b597','labelLayout.ts':'048fc86dd34ceeaa5745087b4d20ff217f300d99'};
const paintScope='NATIVE_E04_TWO_CAPACITOR_2D_WINDOW_SCOPE_ONLY_NOT_STRICT';
const hash=b=>createHash('sha256').update(b).digest('hex');
const git=(...a)=>execFileSync('git',a,{encoding:'utf8'}).trim();
const near=(a,b,tol,what)=>assert.ok(Number.isFinite(a)&&Number.isFinite(b)&&Math.abs(a-b)<=tol,what+': '+a+' vs '+b+' (tol '+tol+')');
const speed=.5, stopT=1.65;
const env=(key,re)=>{const value=process.env[key];assert.ok(value&&re.test(value),'Fail-closed missing/invalid '+key);return value;};

function proveBuild() {
  const product={
    source:env('PF_E04_PRODUCT_SHA',/^[0-9a-f]{40}$/),
    run:env('PF_E04_BUILD_RUN_ID',/^[1-9]\d{5,}$/),
    artifact:env('PF_E04_DIST_ARTIFACT_ID',/^[1-9]\d{5,}$/),
    zipSha256:env('PF_E04_DIST_ZIP_SHA256',/^[0-9a-f]{64}$/),
    distSha256:env('PF_E04_DIST_TREE_SHA256',/^[0-9a-f]{64}$/),
    indexSha256:env('PF_E04_INDEX_SHA256',/^[0-9a-f]{64}$/),
    stampSha256:env('PF_E04_STAMP_SHA256',/^[0-9a-f]{64}$/)
  };
  const head=git('rev-parse','HEAD');
  assert.equal(git('merge-base',product.source,head),product.source,'Exact product is not a harness ancestor');
  assert.ok(git('diff','--name-only',product.source,head).split('\n').filter(Boolean)
    .every(f=>/^(scripts\/|docs\/|\.github\/workflows\/)/.test(f)),'Product files drifted after the selected build');
  for(const [f,blob] of Object.entries(anchored))assert.equal(git('rev-parse',product.source+':'+productRoot+f),blob,
    'Build source did not retain the exact reviewed E04 dependency: '+f);
  for(const f of ['requalification-e04-capacitor-window-motion.mjs','requalification-e04-capacitor-window-media.mjs','visual-audit.mjs']){
    const rel='scripts/'+f;
    assert.deepEqual(fs.readFileSync(rel),execFileSync('git',['show',head+':'+rel]),'Uncommitted harness/dependency '+f);
  }
  const archive=process.env.PF_E04_DIST_ZIP_PATH;
  assert.ok(archive&&fs.statSync(archive).isFile(),'Original artifact ZIP is required alongside the extracted build');
  assert.equal(hash(fs.readFileSync(archive)),product.zipSha256,'Actual artifact ZIP differed');
  const proof=fs.readFileSync(path.join(dist,stamp));
  assert.equal(hash(proof),product.stampSha256,'Exact T02 provenance sidecar differed');
  const provenance=JSON.parse(proof);
  for(const k of ['source','run','distSha256','indexSha256'])assert.equal(String(provenance[k]),product[k],k);
  const walk=d=>fs.readdirSync(d,{withFileTypes:true}).sort((a,b)=>a.name<b.name?-1:a.name>b.name?1:0).flatMap(e=>{
    const f=path.join(d,e.name);assert.ok(e.isDirectory()||e.isFile(),'Unexpected non-file in dist');
    return e.isDirectory()?walk(f):e.name===stamp?[]:[[path.relative(dist,f),hash(fs.readFileSync(f))]];
  });
  assert.equal(hash(JSON.stringify(walk(dist))),product.distSha256,'Extracted dist differs from pinned full tree');
  assert.equal(hash(fs.readFileSync(path.join(dist,'index.html'))),product.indexSha256,'Built entry differs');
  return {harness:head,product,reviewedPresentationSource:'457186e3205bceda6a8436a248793e87f78be929'};
}

// Passive native calls only: no clock injection, replacement renderer,
// simulated controls, state setters, or postprocessed video. The offscreen
// copies in snapshot() are only raw original images of the production Canvas.
function install() {
  const test=id=>document.querySelector('[data-testid="'+id+'"]'), canvas=()=>test('simulation-canvas');
  const transport=()=>(test('fullscreen-controls')||test('topbar'))?.querySelector('[data-testid="btn-play-pause"]');
  const playState=()=>transport()?.getAttribute('aria-label');
  const read=el=>{const b=el?.getBoundingClientRect();return b?{left:b.left,top:b.top,right:b.right,bottom:b.bottom,width:b.width,height:b.height}:null;};
  const inkTag=value=>{
    if(value.startsWith('移动示意窗'))return 'note';
    if(value.startsWith('地面系沿轨 x₁'))return 'position';
    if(/^B =/.test(value))return 'B';
    if(value==='电容 C')return 'C';
    if(/^I =/.test(value))return 'I';
    if(/^F安 =/.test(value))return 'magneticForce';
    if(/^F外=\d/.test(value))return 'appliedForce';
    return null;
  };
  const close=(a,b)=>Math.abs(a-b)<.0001;
  const rodInk=ink=>['#4acbe9','#0369a1','rgb(74,203,233)','rgb(3,105,161)','rgba(74,203,233,1)','rgba(3,105,161,1)']
    .includes(String(ink).toLowerCase().replace(/\s+/g,''));
  const frames=new WeakMap(),proto=CanvasRenderingContext2D.prototype;
  let serial=0,recorder=null;
  const point=(m,x,y)=>({x:m.a*x+m.c*y+m.e,y:m.b*x+m.d*y+m.f});
  const box=(m,x,y,w,h)=>{
    const q=[point(m,x,y),point(m,x+w,y),point(m,x,y+h),point(m,x+w,y+h)];
    return {left:Math.min(...q.map(p=>p.x)),right:Math.max(...q.map(p=>p.x)),
      top:Math.min(...q.map(p=>p.y)),bottom:Math.max(...q.map(p=>p.y))};
  };
  const isField=ctx=>ctx.lineCap==='round'&&close(ctx.lineWidth,1.4)&&
    ((ctx.strokeStyle==='#94a3b8'&&close(ctx.globalAlpha,.46))||(ctx.strokeStyle==='#64748b'&&close(ctx.globalAlpha,.86)));
  for(const method of ['fillRect','fillText','roundRect','beginPath','fill','moveTo','lineTo','stroke']){
    const native=proto[method];assertNative(native,method);
    proto[method]=function(...args){
      const c=this.canvas,[x,y,w,h]=args;
      if(c?.dataset?.testid==='simulation-canvas'){
        if(method==='fillRect'&&x===0&&y===0){
          const m=this.getTransform();
          if(Math.abs(m.a*w-c.width)<2&&Math.abs(m.d*h-c.height)<2){
            frames.set(c,{serial:++serial,labels:[],rod:[],crosses:[],currentShafts:0,magneticShafts:0,shape:null,fieldPath:null});
            if(recorder?.c===c&&recorder.rec.state==='recording'){
              recorder.track.requestFrame();recorder.requests++;
              if(playState()==='运行')recorder.pausedPaints++;
            }
          }
        }
        const p=frames.get(c);
        if(p){
          if(method==='fillText'){
            const value=String(x),kind=inkTag(value);
            if(kind){
              const m=this.getTransform(),metrics=this.measureText(value),[,px]=this.font.match(/(\d+(?:\.\d+)?)px/)||[];
              p.labels.push({kind,text:value,font:this.font,fontPx:Number(px),transformScale:Math.hypot(m.a,m.b),style:this.fillStyle,
                ink:box(m,y-metrics.actualBoundingBoxLeft,w-metrics.actualBoundingBoxAscent,
                  metrics.actualBoundingBoxLeft+metrics.actualBoundingBoxRight,
                  metrics.actualBoundingBoxAscent+metrics.actualBoundingBoxDescent)});
            }
          }else if(method==='beginPath'){
            p.shape=null;p.fieldPath=isField(this)?[]:null;
          }else if(method==='roundRect'&&Number.isFinite(w)&&Number.isFinite(h)&&w>=9&&w<=14.01&&h>w*4){
            p.shape=box(this.getTransform(),x,y,w,h);
          }else if(method==='fill'&&args.length===0&&p.shape&&typeof this.fillStyle==='object'&&
              rodInk(this.shadowColor)){
            p.rod.push(p.shape);p.shape=null;
          }else if((method==='moveTo'||method==='lineTo')&&p.fieldPath?.length<5){
            p.fieldPath.push({op:method,x,y});
          }else if(method==='stroke'&&!args.length){
            const points=p.fieldPath;
            if(isField(this)&&points?.length===4){
              const [a,b,c,d]=points;
              if(a.op==='moveTo'&&b.op==='lineTo'&&c.op==='moveTo'&&d.op==='lineTo'&&
                  close(b.x-a.x,8)&&close(b.y-a.y,8)&&close(c.x,b.x)&&close(c.y,a.y)&&close(d.x,a.x)&&close(d.y,b.y)){
                p.crosses.push(box(this.getTransform(),a.x-.7,a.y-.7,9.4,9.4));
              }
            }
            if(close(this.lineWidth,3.6)&&['#f59e0b','#92400e'].includes(this.strokeStyle))p.currentShafts++;
            if(close(this.lineWidth,5)&&['#ff8177','#9f1239'].includes(this.strokeStyle))p.magneticShafts++;
            p.fieldPath=null;
          }
        }
      }
      return native.apply(this,args);
    };
  }
  function assertNative(fn,m){if(typeof fn!=='function')throw Error('Canvas primitive unavailable: '+m);}
  function peek(){
    const c=canvas(),p=c&&frames.get(c),s=c?.dataset.inductionRendered;
    if(!p||!s||!c.dataset.inductionView||!p.labels.some(x=>x.kind==='position')||p.rod.length!==1)return null;
    return {serial:p.serial,at:performance.now(),size:[c.width,c.height],canvas:read(c),viewport:[innerWidth,innerHeight,devicePixelRatio],
      theme:document.documentElement.dataset.theme,play:playState(),state:JSON.parse(s),
      view:JSON.parse(c.dataset.inductionView),autoFit:c.dataset.inductionAutoFit==='true',
      labels:p.labels,rod:p.rod[0],crosses:p.crosses,currentShafts:p.currentShafts,magneticShafts:p.magneticShafts,
      overlays:Object.fromEntries(['fullscreen-title','fullscreen-formula','fullscreen-controls','right-control-panel','floating-scope-dock']
        .map(id=>[id,read(test(id))]).filter(([,v])=>v&&v.width>0&&v.height>0))};
  }
  const snapshot=c=>{
    const out=document.createElement('canvas');out.width=c.width;out.height=c.height;
    const ctx=out.getContext('2d');ctx.globalCompositeOperation='copy';ctx.drawImage(c,0,0);return out;
  };
  const b64=blob=>new Promise((ok,fail)=>{const f=new FileReader();f.onerror=fail;f.onload=()=>ok(String(f.result));f.readAsDataURL(blob);});
  function arm(limit){
    const c=canvas(),initial=peek(),type='video/webm;codecs=vp8';
    if(recorder||!initial||initial.state.t!==0||initial.play!=='运行'||initial.theme!=='chalkboard'||!initial.autoFit)
      throw Error('Exact paused chalkboard Canvas start not identified');
    if(!c.captureStream||!MediaRecorder.isTypeSupported(type))throw Error('Native Canvas VP8 recording not supported');
    const stream=c.captureStream(0),track=stream.getVideoTracks()[0];
    if(typeof track?.requestFrame!=='function')throw Error('Request-frame-only capture unavailable');
    const r={c,initial,stream,track,type,parts:[],chunks:[],bytes:0,requests:0,pausedPaints:0,confirmed:false,trace:[],images:[],labelFades:{}};
    recorder=r;
    const store=(name,frame,img)=>{if(!r.images.some(x=>x.name===name))r.images.push({name,frame,image:img??snapshot(c)});};
    store('native-t0',initial);
    const sample=()=>{
      if(r.error)return;
      try{
        const f=peek();
        if(!f||f.size.join('x')!==initial.size.join('x')||f.theme!==initial.theme||!f.autoFit)
          throw Error('A real compact painted frame or stable canvas context was lost');
        if(f.state.t===0&&!r.trace.length)return;
        const last=r.trace.at(-1);
        if(last&&f.state.t===last.state.t)return;
        if(!r.confirmed||last&&f.state.t<last.state.t||f.state.t>2.4||r.trace.length>=480)
          throw Error('Live capture clock/entry bound failed');
        r.trace.push(f);
        if(f.state.t>=.09)store('native-early',f);
        if(f.state.x1>=1.6&&!r.crossed){
          if(!last||last.state.x1>=1.6||!r.leading)throw Error('No real frame immediately before the follow boundary');
          r.crossed={before:last,after:f};store('native-before-follow',last,r.leading);store('native-after-follow',f);
          r.leading=null;
        }
        if(f.state.x1<1.6&&f.state.x1>1.47)r.leading=snapshot(c);
        if(last&&initial.state.current>7.9){
          for(const kind of ['magneticForce','I']){
            if(!r.labelFades[kind]&&last.labels.some(x=>x.kind===kind)&&!f.labels.some(x=>x.kind===kind)){
              r.labelFades[kind]={before:last,after:f};store('native-'+kind+'-label-faded',f);
            }
          }
        }
        if(f.state.t>=.8)store('native-later',f);
        if(f.state.t>=limit){r.ready=true;store('native-after',f);}
      }catch(e){r.error=String(e);}
    };
    const observer=new MutationObserver(sample);
    observer.observe(c,{attributes:true,attributeFilter:['data-induction-rendered']});r.observer=observer;
    r.rec=new MediaRecorder(stream,{mimeType:type});
    r.rec.onstart=()=>{const f=peek();r.started={t:f?.state.t,play:f?.play,at:performance.now()};};
    r.done=new Promise(ok=>{
      r.rec.ondataavailable=e=>{
        if(e.data.size){const f=peek();r.parts.push(e.data);r.bytes+=e.data.size;
          r.chunks.push({bytes:e.data.size,t:f?.state.t,play:f?.play,at:performance.now()});}
      };
      r.rec.onstop=()=>ok(true);
      r.rec.onerror=e=>{r.error=String(e.error??'Native encoder error');ok(false);};
    });
    r.rec.start(125);
  }
  const status=()=>recorder&&Object.fromEntries(['error','ready','bytes','started','requests','pausedPaints'].map(k=>[k,recorder[k]]));
  const still=()=>{
    const r=recorder,v=peek();return Boolean(r&&!r.error&&!r.confirmed&&r.started?.t===0&&r.started?.play==='运行'&&v?.state.t===0&&v.play==='运行');
  };
  async function prefix(){
    if(!still()||!recorder.bytes)return null;
    const parts=[...recorder.parts],bytes=parts.reduce((n,p)=>n+p.size,0);
    return {bytes,data:await b64(new Blob(parts,{type:recorder.type}))};
  }
  function confirm(n){
    if(!still()||n<=0||n>recorder.bytes)throw Error('Same zero-time recorder is not held');
    recorder.confirmed=true;
  }
  async function finish(){
    const r=recorder;if(!r)return null;r.observer.disconnect();
    if(r.rec.state!=='inactive')r.rec.stop();
    const stopped=await Promise.race([r.done,new Promise(ok=>setTimeout(()=>ok(false),5000))]);
    r.stream.getTracks().forEach(t=>t.stop());recorder=null;
    return {stopped,...Object.fromEntries(['initial','error','ready','confirmed','started','chunks','crossed','labelFades','trace','requests','pausedPaints'].map(k=>[k,r[k]])),
      final:peek(),images:r.images.map(({name,frame,image})=>({name,frame,png:image.toDataURL('image/png')})),
      native:r.parts.length?await b64(new Blob(r.parts,{type:r.type})):null};
  }
  window.__pfE04Window={peek,arm,status,prefix,confirm,finish,flush:()=>{if(recorder?.rec.state==='recording')recorder.rec.requestData();}};
}

const count=(f,key)=>f.labels.filter(x=>x.kind===key).length;
const label=(f,key)=>{
  const found=f.labels.filter(x=>x.kind===key);assert.equal(found.length,1,'Missing/duplicate same-paint '+key);return found[0];
};
const midpoint=b=>[(b.left+b.right)/2,(b.top+b.bottom)/2];
const contains=(q,b,pad=.5)=>b.left>=q.left-pad&&b.right<=q.right+pad&&b.top>=q.top-pad&&b.bottom<=q.bottom+pad;
const disjoint=(a,b)=>a.right<=b.left||b.right<=a.left||a.bottom<=b.top||b.bottom<=a.top;
const distance=(a,b)=>Math.hypot(Math.max(0,a.left-b.right,b.left-a.right),Math.max(0,a.top-b.bottom,b.top-a.bottom));
function comparePaint(f,p,opts={}){
  assert.ok(f?.autoFit&&f.view?.safe,'Actual fitted E04 Canvas frame/safe area missing');
  const s=f.state,{width,height,scale,offsetX,offsetY}=f.view;
  assert.equal(s.rodMode,'single');assert.equal(s.magneticB,2);assert.equal(s.railWidth,1);
  const t=s.t,x=p.ideal?1+t*t:1+2*t+.25*(1-Math.exp(-8*t));
  const v=p.ideal?2*t:2+2*Math.exp(-8*t),I=p.ideal?1:8*Math.exp(-8*t);
  assert.ok(Number.isFinite(t)&&t>=0);
  near(s.x1,x,2e-6,'Independent longitudinal position');
  near(s.v1,v,2e-6,'Independent longitudinal speed');
  near(s.current,I,2e-6,'Independent current');
  const ground=label(f,'position'),warning=label(f,'note'),b=label(f,'B'),load=label(f,'C');
  assert.equal(ground.text,'地面系沿轨 x₁ = '+s.x1.toFixed(2)+' m','Painted ground digits do not come from the same actual draw');
  assert.equal(warning.text,'移动示意窗 · 图上定点不等于停杆');
  assert.equal(b.text,'B = 2 T · 垂直纸面向里');
  if(I>.020001){assert.equal(label(f,'I').text,'I = '+s.current.toFixed(2)+' A');assert.ok(f.currentShafts>=1);}
  else if(I<.019999){assert.equal(count(f,'I'),0);assert.equal(f.currentShafts,0);}
  if(2*I>.050001)assert.equal(label(f,'magneticForce').text,'F安 = '+(2*s.current).toFixed(2)+' N');
  if(2*I<.049999){assert.equal(count(f,'magneticForce'),0);assert.equal(f.magneticShafts,0);}
  if(I>.3)assert.ok(f.magneticShafts>=1,'No real magnetic-force shaft in the high-current interval');
  const dx=f.size[0]/f.canvas.width,dy=f.size[1]/f.canvas.height,px=Math.min(width,height)*.24*scale;
  assert.ok(px>0);
  const [rodX,rodY]=midpoint(f.rod);
  const displayX=Math.min(x,1.6)-1.2;  // picture origin starts following at x1=1.6; lab x retains its own origin
  near(rodX/dx,width*.45+offsetX+displayX*px,1.2,'Actual gradient-painted rod did not match drawing coordinate');
  near(rodY/dy,height*.5+offsetY,1.2,'Actual drawn vertical rod center');
  near((f.rod.bottom-f.rod.top)/dy,px+24,1.1,'Rail gap plus decorative end caps in actual paint');
  const toCss=ink=>({left:ink.left/dx,top:ink.top/dy,right:ink.right/dx,bottom:ink.bottom/dy});
  const toPage=ink=>({left:f.canvas.left+ink.left/dx,top:f.canvas.top+ink.top/dy,
    right:f.canvas.left+ink.right/dx,bottom:f.canvas.top+ink.bottom/dy});
  const focus=[warning,b,ground,load], safe=f.view.safe, body=toCss(f.rod);
  assert.ok(contains(safe,body),'Actual metallic rod leaves the visible lane');
  for(const x of focus){
    const ink=toCss(x.ink);
    assert.ok(ink.right-ink.left>4&&ink.bottom-ink.top>4,'Missing or empty native glyph ink: '+x.kind);
    assert.ok(contains(safe,ink),'Actual '+x.kind+' ink leaves the visible lane');
    for(const [name,rect] of Object.entries(f.overlays)){
      assert.ok(disjoint(toPage(x.ink),rect),'Actual '+x.kind+' glyph ink covered by '+name);
    }
  }
  assert.ok(warning.ink.bottom<b.ink.top&&b.ink.bottom<ground.ink.top,'Warning/B/ground caption collision');
  assert.ok(ground.ink.bottom<f.rod.top,'Caption touches the extended rod tip');
  const focusGap=Math.min(...f.crosses.flatMap(c=>[ground.ink,b.ink,warning.ink].map(ink=>distance(c,ink))))/dx;
  assert.equal(f.crosses.length,21,'Actual E04 inward-B marks did not show all 21 strokes');
  assert.ok(focusGap>=4,'New caption group crosses an original field glyph');
  const fontCss=Object.fromEntries(focus.map(l=>[l.kind,l.fontPx*l.transformScale/dx]));
  if(opts.font){
    for(const name of ['note','position','B'])near(fontCss[name],opts.font,.18,'Classroom font '+name);
    assert.ok(fontCss.C>=(opts.font===22?19.8:12.8));
  }
  let appliedGapCss=null;
  if(opts.uhd&&p.ideal){
    const F=label(f,'appliedForce');
    assert.equal(F.text,'F外=4.0N');
    near(F.fontPx*F.transformScale/dx,22,.18,'Existing scaled force label');
    appliedGapCss=Math.min(...f.crosses.map(c=>distance(c,F.ink)))/dx;
    assert.ok(appliedGapCss>=3.2,'Existing 4K numeric/field clearance regressed');
  }
  return {state:s,displayX,rodX,rodY,ppm:px,focusGapCss:focusGap,fontCss,appliedGapCss};
}

function geometry(initial){
  assert.deepEqual(initial.viewport,[1280,720,1]);
  const [x,ry]=midpoint(initial.rod);
  const px=Math.min(initial.view.width,initial.view.height)*.24*initial.view.scale,expected=x+.6*px;
  // Read a thin strip on the BLUE rod above all colored motion and force arrows.
  const bx=Math.max(0,2*Math.floor((x-28)/2));
  const y=2*Math.floor((initial.rod.top+(initial.rod.bottom-initial.rod.top)*.24)/2);
  const right=Math.min(initial.size[0],2*Math.ceil((expected+28)/2)),h=12,w=right-bx;
  assert.ok(w>55&&h>0&&y>initial.rod.top+10&&y+h<ry-20,'Native rod-only decode strip not available');
  return {size:initial.size,roi:{x:bx,y,w,h},initialX:x};
}

function proveTrace(c,spec,prefix) {
  assert.ok(c?.stopped&&!c.error&&c.ready&&c.confirmed&&c.started?.t===0&&c.started.play==='运行');
  assert.ok(c.crossed&&c.trace.length>=70&&c.trace.length<480,'Insufficient actual live paint support');
  const seq=[c.initial,...c.trace],g=geometry(c.initial);
  const tGap=Math.max(...seq.slice(1).map((f,i)=>f.state.t-seq[i].state.t));
  assert.ok(tGap<=.065&&seq.slice(1).every((f,i)=>f.state.t>seq[i].state.t),
    'Actual contiguous increasing native paint physical time is absent');
  const obs=seq.map(f=>comparePaint(f,spec,{font:14}));
  const last=seq.at(-1),end=obs.at(-1);
  assert.ok(last.state.t>=stopT&&last.state.t<=stopT+.30,'True native run did not reach the bounded target');
  assert.ok(c.crossed.before.state.x1<1.6&&c.crossed.after.state.x1>=1.6);
  assert.ok(c.crossed.after.state.t-c.crossed.before.state.t<=.065);
  const followT=spec.ideal?Math.sqrt(.6):.20019725;
  assert.ok(c.crossed.before.state.t<=followT&&followT<=c.crossed.after.state.t,'Observed draw does not bracket independent follow threshold');
  assert.ok(end.state.x1-c.crossed.after.state.x1>=1.0&&end.state.v1>1.9,'Physical rod not still traveling after the schematic becomes stationary');
  assert.equal(count(last,'I'),spec.ideal?1:0);
  assert.equal(count(last,'magneticForce'),spec.ideal?1:0);
  assert.ok(spec.ideal?end.state.current===1:end.state.current<.005);
  const labelFades={};
  if(spec.ideal)assert.deepEqual(c.labelFades,{});
  else for(const [name,threshold] of Object.entries({magneticForce:.025,I:.02})){
    const f=c.labelFades[name],expected=Math.log(8/threshold)/8;
    assert.ok(f&&f.before.state.t<=expected&&expected<=f.after.state.t,'No observed annotated fade bracket: '+name);
    assert.ok(f.before.state.current>threshold&&f.after.state.current<=threshold,'Native ink fade physical threshold: '+name);
    labelFades[name]={beforeT:f.before.state.t,afterT:f.after.state.t,expectedT:expected,
      beforeI:f.before.state.current,afterI:f.after.state.current};
  }
  const moving=seq.find(f=>midpoint(f.rod)[0]-g.initialX>4.5);
  const late=seq.find(f=>moving&&f.at>moving.at&&midpoint(f.rod)[0]>=end.rodX-4);
  assert.ok(moving&&late&&late.state.t<1.0,'Painted early motion or stable schematic transition missing');
  const first=seq[1],elapsedWallS=(last.at-first.at)/1000;
  const observedSpeed=(last.state.t-first.state.t)/elapsedWallS;
  assert.ok(observedSpeed>=.35&&observedSpeed<=.65,'Elapsed live half-speed does not agree with actual playback');
  return {geometry:g,firstPaintT:first.state.t,lastPaintT:last.state.t,paintFrames:seq.length,
    maxPhysicalPaintGapS:tGap,elapsedWallS,observedPhysicalSecondsPerWallSecond:observedSpeed,
    first:{t:first.state.t,position:obs[1].state.x1},
    labelFades,threshold:{from:{t:c.crossed.before.state.t,x:c.crossed.before.state.x1},
      to:{t:c.crossed.after.state.t,x:c.crossed.after.state.x1},independentT:followT},
    later:{t:last.state.t,position:end.state.x1,current:end.state.current,velocity:end.state.v1,displayX:end.displayX},
    witness:{prefixCount:prefix.frames,initialX:g.initialX,lateX:end.rodX,
      nativeMotionSpanS:(late.at-moving.at)/1000,nativePlateauSpanS:(last.at-late.at)/1000}};
}

const report={verdict:'NOT_RUN',scope:{
  model,presets:selected.map(p=>p.id),live:'1280×720 CSS DPR1: actual half-speed native Canvas VP8, same recorder zero prefix, initial travel and post-threshold interval',
  layout:'1024×576 CSS DPR2 workbench/fullscreen, one paused 4K projector fullscreen checkpoint per preset',
  exclusions:['3D: not tested and these native 2D labels are not present there','unrelated E04 presets','real iPad/projector','strict acceptance']
},rows:[],errors:[]};

const b64data=s=>Buffer.from(String(s).split(',')[1]??'','base64');
function write(row,name,data,shape){
  const f=path.join(out,row.preset+'--'+name);
  if(shape){
    assert.equal(data.subarray(0,8).toString('hex'),'89504e470d0a1a0a','Not an actual PNG');
    assert.deepEqual([data.readUInt32BE(16),data.readUInt32BE(20)],shape,'Actual screenshot size differs');
  }
  fs.writeFileSync(f,data);
  const evidence={file:path.basename(f),bytes:data.length,sha256:hash(data),...(shape?{dimensions:shape}:{})};
  row.files.push(evidence);return {...evidence,path:f};
}
const get=(p,id)=>p.getByTestId(id);
const settle=p=>p.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);});
const peek=p=>p.evaluate(()=>window.__pfE04Window.peek());
const status=p=>p.evaluate(()=>window.__pfE04Window.status());

async function exactPage(browser,host,spec,row,size,dpr){
  const p=await browser.newPage({viewport:size,deviceScaleFactor:dpr,locale:'zh-CN',serviceWorkers:'block'});
  p.setDefaultTimeout(12_000);
  p.on('pageerror',e=>row.errors.push(String(e)));
  await p.route('**/*',r=>{
    const u=new URL(r.request().url());
    if(u.origin===host.origin||u.protocol==='data:'||u.protocol==='blob:')return r.continue();
    row.external.push(u.origin+u.pathname);return r.abort();
  });
  await p.addInitScript(install);
  await p.goto(host.origin+'/PhysForge/?model='+model,{waitUntil:'domcontentloaded'});
  await p.waitForFunction(m=>document.querySelector('[data-testid="app-shell"]')?.dataset.modelId===m,model);
  const preset=get(p,'preset-select');await preset.selectOption(spec.id);
  assert.equal(await preset.inputValue(),spec.id,'Named case not selected by the actual picker');
  await p.waitForFunction(([v,i])=>{
    const f=window.__pfE04Window.peek();return f?.state.t===0&&f.state.v1===v&&f.state.current===i;
  },[spec.initialV,spec.initialI]);
  await settle(p);return p;
}

async function theme(p,want){
  if(await p.locator('html').getAttribute('data-theme')===want)return;
  const menu=get(p,'tools-menu'),toggle=get(p,'btn-tools-menu');
  if(!await menu.isVisible())await toggle.click();
  await get(p,'btn-theme').click();
  await p.waitForFunction(t=>document.documentElement.dataset.theme===t,want);
  if(await menu.isVisible())await toggle.click();
  await settle(p);
}
async function full(p){
  const serial=(await peek(p)).serial;
  await get(p,'btn-fullscreen-speech').click();
  const controls=get(p,'fullscreen-controls');await controls.waitFor({state:'visible'});
  await p.waitForFunction(s=>window.__pfE04Window.peek()?.serial>s,serial);
  await settle(p);return controls;
}
async function exitFull(p){
  const b=get(p,'btn-exit-fullscreen-speech'),serial=(await peek(p)).serial;
  await b.click();await b.waitFor({state:'hidden'});
  await p.waitForFunction(s=>window.__pfE04Window.peek()?.serial>s,serial);
  await settle(p);
}
async function screenshotFrame(p,row,name,spec,opts){
  const before=await peek(p),measurement=comparePaint(before,spec,opts);
  const [w,h,dpr]=before.viewport,b=await p.screenshot();
  const evidence=write(row,name+'.png',b,[w*dpr,h*dpr]);
  const after=await peek(p);assert.deepEqual(after.state,before.state,'Screenshot was not held on its real physical frame');
  return {evidence,viewport:before.viewport,theme:before.theme,canvas:before.canvas,rod:before.rod,overlays:before.overlays,
    measure:measurement,labels:before.labels,frameState:before.state};
}

function archive(row,c){
  if(!c||row.nativeTrace)return;
  row.nativeTrace=write(row,'observed-trace.json',Buffer.from(JSON.stringify({...c,native:undefined,
    images:c.images.map(({name,frame})=>({name,frame}))},null,2)+'\n'));
  if(c.native)row.originalVideo=write(row,'native-continuous.webm',b64data(c.native));
  for(const shot of c.images)write(row,shot.name+'.png',b64data(shot.png),shot.frame.size);
}

fs.mkdirSync(out,{recursive:true});
let browser,server;
try{
  assert.ok(selected.length,'Only the two safely scoped E04 capacitor heads may run');
  Object.assign(report,proveBuild());
  const host=await startDistServer();server=host.server;
  browser=await launchBrowser();report.browser=browser.version();
  for(const spec of selected){
    const row={preset:spec.id,phase:'startup',files:[],primes:[],errors:[],external:[],layouts:[]};report.rows.push(row);
    let page,narrow,armed=false;
    try{
      page=await exactPage(browser,host,spec,row,{width:1280,height:720},1);
      await theme(page,'chalkboard');
      const rate=get(page,'topbar').getByLabel('播放倍速',{exact:true});
      await rate.selectOption('0.5');assert.equal(await rate.inputValue(),'0.5');
      row.playbackRate=await rate.inputValue();
      const transport=await full(page),reset=transport.getByTestId('btn-reset'),play=transport.getByTestId('btn-play-pause');
      const initial=await peek(page);
      comparePaint(initial,spec,{font:14});
      assert.deepEqual([initial.state.t,initial.play],[0,'运行']);
      row.phase='paused-same-recorder-prefix';
      await page.evaluate(t=>window.__pfE04Window.arm(t),stopT);armed=true;
      const geo=geometry(initial);
      let prefix=null,lastBytes=0;
      for(let i=1;i<=7&&!prefix;i++){
        const before=await status(page);
        await reset.click(); // this is the real zero-time control and actual app repaint
        try{await page.waitForFunction(n=>window.__pfE04Window.status()?.pausedPaints>n,before.pausedPaints,{timeout:1500});}
        catch(e){row.primes.push({i,reason:'No actual paused repaint: '+String(e).slice(0,250)});continue;}
        await settle(page);
        const zero=await peek(page);assert.deepEqual(zero.state,initial.state);
        await page.evaluate(()=>window.__pfE04Window.flush());
        try{await page.waitForFunction(n=>window.__pfE04Window.status()?.bytes>n,lastBytes,{timeout:900});}catch{}
        const encoded=await page.evaluate(()=>window.__pfE04Window.prefix());
        if(!encoded||encoded.bytes<=lastBytes)continue;
        lastBytes=encoded.bytes;const bytes=b64data(encoded.data),tmp=path.join(out,spec.id+'--preplay-candidate.webm');
        assert.equal(bytes.length,lastBytes);fs.writeFileSync(tmp,bytes);
        try{
          const meta=proveE04Prefix(decodeE04Native(tmp,geo),geo.initialX);
          await page.evaluate(n=>window.__pfE04Window.confirm(n),bytes.length);
          prefix={...meta,...write(row,'same-recorder-zero-prefix.webm',bytes)};
          row.prefix={...prefix,pausedPhysicalT:zero.state.t};
        }catch(e){row.primes.push({i,bytes:lastBytes,reason:String(e).slice(0,400)});}
        finally{fs.rmSync(tmp,{force:true});}
      }
      assert.ok(prefix,'Pre-Play VP8 prefix could not be decoded on the recorder; Play not pressed');
      row.phase='real-native-2d-play';
      await play.click();
      await page.waitForFunction(()=>window.__pfE04Window.status()?.ready||window.__pfE04Window.status()?.error,
        undefined,{timeout:22000});
      if(await play.getAttribute('aria-label')==='暂停')await play.click();
      await page.waitForFunction(()=>window.__pfE04Window.peek()?.play==='运行');
      await settle(page);
      const held=await peek(page);
      await page.waitForTimeout(125);
      assert.deepEqual((await peek(page)).state,held.state,'Ordinary Pause did not leave actual physics fixed');
      const c=await page.evaluate(()=>window.__pfE04Window.finish());armed=false;archive(row,c);
      row.phase='actual-live-trace-and-independent-decoder';
      assert.ok(row.originalVideo,'Native VP8 evidence missing');
      const original=fs.readFileSync(row.originalVideo.path),zeroBytes=fs.readFileSync(prefix.path);
      assert.ok(original.subarray(0,zeroBytes.length).equals(zeroBytes),'Confirmed prefix was not this original recorder');
      row.live=proveTrace(c,spec,prefix);
      row.decode=proveE04Clip(decodeE04Native(row.originalVideo.path,row.live.geometry),row.live.witness);
      row.phase='selected-4k-projector-clearance';
      await exitFull(page);
      await page.setViewportSize({width:3840,height:2160});
      await theme(page,'projector');
      await full(page);
      await page.waitForFunction(()=>{const f=window.__pfE04Window.peek();return f?.viewport.join(',')==='3840,2160,1'&&f.theme==='projector';});
      await settle(page);
      assert.deepEqual((await peek(page)).state,held.state,'Resize/theme/fullscreen changed real held physics');
      row.layouts.push(await screenshotFrame(page,row,'uhd-projector-fullscreen',spec,{font:22,uhd:true}));
      row.phase='actual-1024-dpr2-compact-layout';
      narrow=await exactPage(browser,host,spec,row,{width:1024,height:576},2);
      await theme(narrow,'chalkboard');
      const compact=await peek(narrow);assert.deepEqual(compact.viewport,[1024,576,2]);
      row.layouts.push(await screenshotFrame(narrow,row,'compact-dpr2-workbench',spec,{font:14}));
      await full(narrow);assert.deepEqual((await peek(narrow)).state,compact.state);
      row.layouts.push(await screenshotFrame(narrow,row,'compact-dpr2-fullscreen',spec,{font:14}));
      await exitFull(narrow);assert.deepEqual((await peek(narrow)).state,compact.state);
      assert.deepEqual(row.external,[]);assert.deepEqual(row.errors,[]);
      row.phase='complete';row.verdict=paintScope;
    }catch(e){
      row.error=String(e.stack??e);
      if(armed&&page){try{archive(row,await page.evaluate(()=>window.__pfE04Window.finish()));}catch(x){row.salvageError=String(x);}}
      if(page){
        try{write(row,'hold-workstation.png',await (narrow??page).screenshot());}catch{}
        try{row.holdPaint=await peek(narrow??page);}catch{}
      }
    }finally{if(narrow)await narrow.close();if(page)await page.close();}
  }
  assert.ok(report.rows.every(r=>r.verdict===paintScope),'One or more scoped rows did not complete all actual proof gates');
  report.verdict=paintScope;
}catch(e){
  report.verdict='HOLD_OR_NOT_RUN';report.errors.push(String(e.stack??e));process.exitCode=1;
}finally{
  if(browser)await browser.close();
  if(server)await new Promise(ok=>server.close(ok));
  fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(report,null,2)+'\n');
  console.log(JSON.stringify({verdict:report.verdict,rows:report.rows.map(x=>[x.preset,x.phase,x.verdict??null,x.error??null]),errors:report.errors}));
}
