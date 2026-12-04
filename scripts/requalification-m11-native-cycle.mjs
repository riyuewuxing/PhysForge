import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {launchBrowser,startDistServer} from './visual-audit.mjs';
import {decodeM11Native,proveCycle,proveZero} from './requalification-m11-native-media.mjs';

const model='mech-shm-resonance', source='0b99acd6282d0745375df7cdf2f63b7459c6c9af';
const inputs=[
  {id:'small-angle-pendulum-reference',angle:2,L:1,period:2.007242782463844},
  {id:'large-angle-nonisochronous',angle:60,L:1.2,period:2.3595589731466053}
];
const only=process.env.PHYSFORGE_M11_NATIVE_PRESET,selected=only?inputs.filter(p=>p.id===only):inputs;
const dist='apps/web/dist',out='artifacts/requalification-m11-native-cycle',stamp='t02-build-provenance.json';
const hash=b=>createHash('sha256').update(b).digest('hex');
const git=(...a)=>execFileSync('git',a,{encoding:'utf8'}).trim();
const env=(k,re)=>{const v=process.env[k];assert.ok(v&&re.test(v),'Fail-closed missing/invalid '+k);return v;};
const near=(a,b,tol,why)=>assert.ok(Number.isFinite(a)&&Number.isFinite(b)&&Math.abs(a-b)<=tol,why+': '+a+' vs '+b);
function proveBuild(){
  const product={source:env('PF_M11_PRODUCT_SHA',/^[0-9a-f]{40}$/),run:env('PF_M11_BUILD_RUN_ID',/^[1-9]\d{5,}$/),
    artifact:env('PF_M11_DIST_ARTIFACT_ID',/^[1-9]\d{5,}$/),zipSha256:env('PF_M11_DIST_ZIP_SHA256',/^[0-9a-f]{64}$/),
    distSha256:env('PF_M11_DIST_TREE_SHA256',/^[0-9a-f]{64}$/),indexSha256:env('PF_M11_INDEX_SHA256',/^[0-9a-f]{64}$/),
    stampSha256:env('PF_M11_STAMP_SHA256',/^[0-9a-f]{64}$/)};
  const head=git('rev-parse','HEAD');assert.equal(product.source,source,'Not the requested exact M11 product');
  assert.equal(git('merge-base',source,head),source,'The product is not a harness ancestor');
  assert.ok(git('diff','--name-only',source,head).split('\n').filter(Boolean).every(n=>/^(scripts\/|docs\/|\.github\/workflows\/)/.test(n)),
    'Product drifted after the exact build');
  for(const f of ['requalification-m11-native-cycle.mjs','requalification-m11-native-media.mjs','visual-audit.mjs']){
    const n='scripts/'+f;
    assert.deepEqual(fs.readFileSync(n),execFileSync('git',['show',head+':'+n]),'Changed harness/dependency bytes: '+n);
  }
  assert.equal(hash(fs.readFileSync(process.env.PF_M11_DIST_ZIP_PATH)),product.zipSha256,'Original build ZIP differs');
  const proof=fs.readFileSync(path.join(dist,stamp));assert.equal(hash(proof),product.stampSha256);
  const values=JSON.parse(proof);
  for(const k of ['source','run','distSha256','indexSha256'])assert.equal(String(values[k]),product[k],k);
  const walk=d=>fs.readdirSync(d,{withFileTypes:true}).sort((a,b)=>a.name<b.name?-1:a.name>b.name?1:0).flatMap(e=>{
    const file=path.join(d,e.name);assert.ok(e.isDirectory()||e.isFile());
    return e.isDirectory()?walk(file):e.name===stamp?[]:[[path.relative(dist,file),hash(fs.readFileSync(file))]];
  });
  assert.equal(hash(JSON.stringify(walk(dist))),product.distSha256);
  assert.equal(hash(fs.readFileSync(path.join(dist,'index.html'))),product.indexSha256);
  return {head,product,pins:JSON.parse(fs.readFileSync('scripts/requalification-m11-native-cycle-build-pin.json','utf8'))};
}

// All drawing hooks call through immediately. The only other Canvas copies
// are original stills of the production bitmap, never the VP8 source.
function install(){
  const test=id=>document.querySelector('[data-testid="'+id+'"]'),canvas=()=>test('simulation-canvas');
  const transport=()=>(test('fullscreen-controls')||test('topbar'))?.querySelector('[data-testid="btn-play-pause"]');
  const play=()=>transport()?.getAttribute('aria-label');
  const rect=e=>e?.getBoundingClientRect().toJSON()??null,frames=new WeakMap(),events=[];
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
      if(c?.dataset?.testid==='simulation-canvas'){
        const m=this.getTransform();
        if(name==='fillRect'&&x===0&&y===0&&Math.abs(m.a*a-c.width)<2&&Math.abs(m.d*b-c.height)<2){
          frames.set(c,{serial:++serial,pts:[],texts:{},mark:1+Math.max(0,Math.min(.56,(Math.min(c.clientWidth/1600,c.clientHeight/850)-1)*.4))});
          if(record?.c===c&&record.rec.state==='recording'){
            record.track.requestFrame();record.paints++;
            if(play()==='运行')record.zeroPaints++;
          }
        }
        const f=frames.get(c);
        if(f){
          if(name==='beginPath'){f.pts=[];f.lastArc=null;}
          if((name==='moveTo'||name==='lineTo')&&f.pts.length<=2)f.pts.push(point(m,x,y));
          if(name==='arc'&&b===0&&wire(e,2*Math.PI,.00001))f.lastArc={...arc(m,x,y,a),radius:a};
          if(name==='roundRect'&&a===238&&b===184)f.card=box(m,x,y,a,b);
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
              text.startsWith('A = ')?'amplitude':text.startsWith('X = Lθlin')?'projection':null;
            if(key){
              const dim=this.measureText(text);
              f.texts[key]={text,font:this.font,ink:box(m,y-dim.actualBoundingBoxLeft,a-dim.actualBoundingBoxAscent,
                dim.actualBoundingBoxLeft+dim.actualBoundingBoxRight,dim.actualBoundingBoxAscent+dim.actualBoundingBoxDescent)};
            }
          }
        }
      }
      return native.apply(this,args);
    };
  }
  for(const type of ['pointerdown','pointermove','pointerup','pointercancel'])document.addEventListener(type,e=>{
    if(e.target?.dataset?.testid==='simulation-canvas'&&(type!=='pointermove'||(e.buttons&1)))events.push({
      type,button:e.button,buttons:e.buttons,id:e.pointerId,trusted:e.isTrusted,captured:e.target.hasPointerCapture(e.pointerId),x:e.clientX,y:e.clientY
    });
  },true);
  function peek(){
    const c=canvas(),p=c&&frames.get(c),s=c?.dataset.shmRendered;
    if(!p||!s||!p.rod||!p.pivot||!p.bob||!p.ghost||!p.card||!p.reference||!p.referencePoint||!p.projection)return null;
    return {serial:p.serial,at:performance.now(),size:[c.width,c.height],canvas:rect(c),
      viewport:[innerWidth,innerHeight,devicePixelRatio],theme:document.documentElement.dataset.theme,play:play(),
      state:JSON.parse(s),bob:p.bob,pivot:p.pivot,rod:p.rod,ghost:p.ghost,card:p.card,
      reference:p.reference,referencePoint:p.referencePoint,projection:p.projection,texts:p.texts,
      chrome:Object.fromEntries(['fullscreen-title','fullscreen-formula','fullscreen-controls','story-hud','right-control-panel','floating-scope-dock']
        .map(id=>[id,rect(test(id))]).filter(([,b])=>b&&b.width>0&&b.height>0))};
  }
  const copy=c=>{const out=document.createElement('canvas');out.width=c.width;out.height=c.height;const k=out.getContext('2d');
    k.globalCompositeOperation='copy';k.drawImage(c,0,0);return out;};
  const data=blob=>new Promise((ok,fail)=>{const f=new FileReader();f.onerror=fail;f.onload=()=>ok(String(f.result));f.readAsDataURL(blob);});
  function arm(T){
    const c=canvas(),initial=peek(),kind='video/webm;codecs=vp8';
    if(record||!initial||initial.state.t!==0||initial.play!=='运行'||initial.theme!=='chalkboard'||!test('fullscreen-controls'))
      throw Error('Actual fully visible zero pose before Play missing');
    if(!c.captureStream||!MediaRecorder.isTypeSupported(kind))throw Error('Native Canvas VP8 unavailable');
    const stream=c.captureStream(0),track=stream.getVideoTracks()[0];
    if(typeof track?.requestFrame!=='function')throw Error('On-paint capture unavailable');
    const r={c,initial,stream,track,kind,trace:[],images:[],parts:[],clock:[],bytes:0,paints:0,zeroPaints:0,confirmed:false};
    record=r;
    const save=(name,frame)=>{if(!r.images.some(x=>x.name===name))r.images.push({name,frame,copy:copy(c)});};
    save('native-initial',initial);
    const targets=[['first-downward',T/4],['first-left-apex',T/2],['first-upward',3*T/4],['first-right-return',T]];
    const observer=new MutationObserver(()=>{
      if(r.error)return;
      try{
        const f=peek();if(!f||f.size.join('x')!==initial.size.join('x')||f.theme!==initial.theme)throw Error('Lost native same-paint Canvas geometry');
        const last=r.trace.at(-1)??initial;if(f.state.t===last.state.t)return;
        if(!r.confirmed||f.state.t<=last.state.t||f.state.t>T+.65||r.trace.length>=460)throw Error('Native motion window/time invalid');
        r.trace.push(f);
        for(const [n,t] of targets)if(last.state.t<t&&f.state.t>=t)save(n,f);
        if(f.state.t>=T+.12){save('native-after-complete-cycle',f);r.ready=true;}
      }catch(e){r.error=String(e);}
    });
    observer.observe(c,{attributeFilter:['data-shm-rendered'],attributes:true});r.observer=observer;
    r.rec=new MediaRecorder(stream,{mimeType:kind});
    r.rec.onstart=()=>{const f=peek();r.started={t:f?.state.t,play:f?.play,at:performance.now()};};
    r.done=new Promise(ok=>{
      r.rec.ondataavailable=e=>{if(e.data.size){r.parts.push(e.data);r.bytes+=e.data.size;
        r.clock.push({bytes:e.data.size,t:peek()?.state.t,at:performance.now()});}};
      r.rec.onstop=()=>ok(true);r.rec.onerror=e=>{r.error=String(e.error??'native recorder failure');ok(false);};
    });
    r.rec.start(125);
  }
  const held=()=>Boolean(record&&!record.error&&!record.confirmed&&record.started?.t===0&&record.started.play==='运行'&&peek()?.state.t===0&&play()==='运行');
  async function prefix(){
    if(!held()||!record.bytes)return null;
    const parts=record.parts.slice();return {bytes:parts.reduce((n,p)=>n+p.size,0),data:await data(new Blob(parts,{type:record.kind}))};
  }
  const confirm=n=>{if(!held()||n<=0||n>record.bytes)throw Error('Same pre-Play recorder not held');record.confirmed=true;};
  const status=()=>record&&Object.fromEntries(['bytes','ready','error','started','zeroPaints','paints'].map(k=>[k,record[k]]));
  const finish=async()=>{
    const r=record;if(!r)return null;
    r.observer.disconnect();if(r.rec.state!=='inactive')r.rec.stop();
    const stopped=await Promise.race([r.done,new Promise(ok=>setTimeout(()=>ok(false),5000))]);
    r.stream.getTracks().forEach(t=>t.stop());record=null;
    return {stopped,...Object.fromEntries(['initial','trace','clock','error','ready','confirmed','started','paints','zeroPaints'].map(k=>[k,r[k]])),
      final:peek(),video:r.parts.length?await data(new Blob(r.parts,{type:r.kind})):null,
      images:r.images.map(({name,frame,copy})=>({name,frame,png:copy.toDataURL('image/png')}))};
  };
  window.__pfM11Native={peek,events,arm,status,prefix,confirm,finish,flush:()=>{if(record?.rec.state==='recording')record.rec.requestData();}};
}

const length=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
const overlap=(a,b)=>a.left<b.right&&a.right>b.left&&a.top<b.bottom&&a.bottom>b.top;
function measured(f,spec,opts={}){
  assert.ok(f?.state.mode==='pendulum-compare'&&f.theme==='chalkboard','Actual M11 2D compare frame missing');
  const {state:s,bob,pivot,rod,ghost,reference,referencePoint:k,projection,texts,card}=f;
  assert.equal(s.lengthL,spec.L);assert.equal(s.initialAngleDeg,spec.angle);assert.equal(s.gravityG,9.8);
  assert.ok(s.dampingGamma===0&&s.driveAccelAmp===0&&s.t>=0);
  const q=spec.angle*Math.PI/180,w=Math.sqrt(9.8/spec.L),len=length(rod[0],rod[1]);
  assert.ok(len>=35,'Actual visual rod missing or too small for this witness');
  near(length(pivot,rod[0]),0,.12,'Physical rod start is not the native pivot');
  near(length(bob,rod[1]),0,.12,'Native rod endpoint misses its true bob');
  near(length(ghost[0],pivot),0,.12,'Ghost rod start moved away from the native pivot');
  near(length(ghost[0],ghost[1]),len,.18,'Ghost and physical rods disagree on visual rod length');
  near(Math.atan2(bob.x-pivot.x,bob.y-pivot.y),s.thetaRad,3e-4,'Recorded physical bob does not follow actual painted angle');
  near(Math.atan2(ghost[1].x-pivot.x,ghost[1].y-pivot.y),s.thetaLinearRad,3e-4,'Actual reference ghost does not match displayed state');
  near(s.thetaLinearRad,q*Math.cos(w*s.t),3e-5,'Independent linear comparator phase');
  near((k.x-reference.x)/reference.r,Math.cos(w*s.t),4e-5,'Actual green reference-circle x phase');
  near((reference.y-k.y)/reference.r,Math.sin(w*s.t),4e-5,'Actual green reference-circle y phase');
  near(projection.x,k.x,.07,'Actual green projection x');
  near(projection.y,reference.y,.07,'Actual green projection axis');
  assert.equal(texts.card?.text,'线性参考圆（归一化）');
  assert.equal(texts.rod?.text,'理想刚性杆 · 无阻尼自由摆');
  assert.equal(texts.amplitude?.text,'A = '+(spec.L*q).toFixed(3)+' m');
  assert.equal(texts.projection?.text,'X = Lθlin = '+(spec.L*s.thetaLinearRad).toFixed(3)+' m');
  const dx=f.canvas.width/f.size[0],dy=f.canvas.height/f.size[1];
  const toCSS=b=>({left:f.canvas.left+b.left*dx,right:f.canvas.left+b.right*dx,
    top:f.canvas.top+b.top*dy,bottom:f.canvas.top+b.bottom*dy});
  const disc=b=>({left:b.x-b.r,right:b.x+b.r,top:b.y-b.r,bottom:b.y+b.r});
  const check=(name,b)=>{
    assert.ok(b.left>=0&&b.top>=0&&b.right<=f.size[0]&&b.bottom<=f.size[1],name+' leaves the actual Canvas bounds');
    if(opts.layout)for(const [id,o] of Object.entries(f.chrome))assert.ok(!overlap(toCSS(b),o),name+' overlaps '+id);
  };
  check('true bob',disc(bob));check('physical pivot',disc(pivot));check('normalized card',card);check('rod label',texts.rod.ink);
  const ghostR=.08*len/spec.L;
  check('hollow comparator bob',disc({...ghost[1],r:ghostR}));
  if(opts.layout) {
    for(const [name,line] of [['true rod',rod],['ghost rod',ghost]])for(let i=0;i<=24;i++){
      const a=line[0],b=line[1],u=i/24;
      const point={x:a.x+(b.x-a.x)*u,y:a.y+(b.y-a.y)*u,r:.6};
      check(name,disc(point));
      assert.ok(!overlap(disc(point),card),name+' enters the normalized-card panel');
    }
    assert.ok(!overlap(disc(bob),card)&&!overlap(disc({...ghost[1],r:ghostR}),card),'A pendulum marker enters the normalized-card panel');
  }
  return {rodCss:len*dx,bobDiameterCss:2*bob.r*dx,ghostDiameterCss:2*ghostR*dx,
    pivotCss:[f.canvas.left+pivot.x*dx,f.canvas.top+pivot.y*dy],rodLabel:toCSS(texts.rod.ink),referencePanel:toCSS(card)};
}
function geometry(initial){
  assert.deepEqual(initial.viewport,[1280,720,1]);
  const {pivot,bob,size}=initial,len=length(pivot,bob),amplitude=Math.abs(bob.x-pivot.x),padding=bob.r+12;
  const lo=n=>2*Math.floor(n/2),hi=n=>2*Math.ceil(n/2);
  const x=lo(pivot.x-amplitude-padding),y=lo(bob.y-padding),right=hi(pivot.x+amplitude+padding),bottom=hi(pivot.y+len+padding);
  const pin={x:lo(pivot.x-5),y:lo(pivot.y-5),w:12,h:12},lane={x,y,w:right-x,h:bottom-y};
  assert.ok(x>=0&&y>=0&&right<=size[0]&&bottom<=size[1]&&pin.x>=0&&pin.y>=0&&lane.w>30&&lane.h>24);
  return {size,lane,pin};
}
function analyse(c,spec,prefix){
  assert.ok(c?.stopped&&!c.error&&c.ready&&c.confirmed&&c.started?.t===0&&c.started.play==='运行');
  assert.ok(c.trace.length>=90&&c.trace.length<460);
  const first=c.trace[0],last=c.trace.at(-1),all=[c.initial,...c.trace],T=spec.period;
  assert.ok(last.state.t>=T+.12&&last.state.t<=T+.50,'Not a single uninterrupted full physical cycle');
  near(c.initial.state.thetaDeg,spec.angle,.000001,'Real run starts from its preset release angle');
  near(c.initial.state.omega,0,.000001,'Real run starts from rest');
  assert.deepEqual(c.final.state,last.state,'The final real Pause does not match the last native observed paint');
  const rise=all.slice(1).map((f,i)=>f.state.t-all[i].state.t);
  const largestGap=Math.max(...rise);
  assert.ok(rise.every(d=>d>0&&d<=.065),'Noncontinuous or reversed actual physical frames');
  const len=length(c.initial.pivot,c.initial.bob),E=c.initial.state.mechanicalEnergy;
  for(const f of all){
    measured(f,spec,{layout:true});
    near(length(f.pivot,c.initial.pivot),0,.3,'Smooth full cycle retained the actual fixed pivot');
    near(length(f.pivot,f.bob),len,.32,'Full viewport camera length unexpectedly changed');
    near(f.state.mechanicalEnergy,E,Math.max(E,.05)*2e-6,'Conservative motion invariance');
  }
  const choose=(name,t,p)=>{
    const i=all.findIndex((b,i)=>i&&p(all[i-1].state,b.state));
    assert.ok(i>0,name+' event missing from one real run');
    const [a,b]=[all[i-1],all[i]];
    assert.ok(a.state.t<=t+1e-7&&b.state.t>=t-1e-7,name+' event failed archived analytic bracket');
    return {beforeT:a.state.t,afterT:b.state.t,expectedT:t,at:b.at};
  };
  const down=choose('downward zero',T/4,(a,b)=>a.thetaRad>0&&b.thetaRad<=0&&b.omega<0);
  const left=choose('left turning point',T/2,(a,b)=>a.omega<0&&b.omega>=0&&b.thetaRad<0);
  const up=choose('upward zero',3*T/4,(a,b)=>a.thetaRad<0&&b.thetaRad>=0&&b.omega>0);
  const right=choose('right return',T,(a,b)=>a.omega>0&&b.omega<=0&&b.thetaRad>0);
  const observedSpeed=(last.state.t-first.state.t)*1000/(last.at-first.at);
  assert.ok(observedSpeed>=.35&&observedSpeed<=.65,'Natural half-speed wall rate not observed');
  assert.ok(Math.abs(last.state.thetaRad)<spec.angle*Math.PI/180+.0001);
  const labels=measured(c.initial,spec);
  return {frames:all.length,smallOrLarge:spec.angle+'°',expectedPeriod:T,firstLiveT:first.state.t,lastLiveT:last.state.t,
    maxPhysicalFrameGapS:largestGap,livePhysicalSecondsPerWallSecond:observedSpeed,paths:{down,left,up,right},
    measures:labels,proof:{prefixCount:prefix.frames,initial:c.initial.bob,pivot:c.initial.pivot,length:len,period:T,
      amplitude:Math.abs(c.initial.bob.x-c.initial.pivot.x),wallBetweenZerosS:(up.at-down.at)/1000}};
}

const decode=s=>Buffer.from(String(s).split(',')[1]??'','base64');
const get=(p,id)=>p.getByTestId(id);
const peek=p=>p.evaluate(()=>window.__pfM11Native.peek());
const status=p=>p.evaluate(()=>window.__pfM11Native.status());
const settle=p=>p.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);});
const latest=(p,fn,arg)=>p.waitForFunction(fn,arg,{timeout:12000});
function save(row,name,b,wh){
  const file=path.join(out,row.preset+'--'+name);
  if(wh){
    assert.equal(b.subarray(0,8).toString('hex'),'89504e470d0a1a0a');
    assert.deepEqual([b.readUInt32BE(16),b.readUInt32BE(20)],wh);
  }
  fs.writeFileSync(file,b);
  const proof={file:path.basename(file),bytes:b.length,sha256:hash(b),...(wh?{size:wh}:{})};row.files.push(proof);
  return {...proof,path:file};
}
function archive(row,c){
  if(!c||row.trace)return;
  row.trace=save(row,'native-paint-trace.json',Buffer.from(JSON.stringify({...c,video:undefined,
    images:c.images.map(({name,frame})=>({name,frame}))},null,2)+'\n'));
  if(c.video)row.video=save(row,'original-native-cycle.webm',decode(c.video));
  for(const {name,frame,png} of c.images)save(row,name+'.png',decode(png),frame.size);
}
async function exactPage(p,host,row,spec){
  p.setDefaultTimeout(12000);p.on('pageerror',e=>row.pageErrors.push(String(e)));
  await p.route('**/*',r=>{
    const u=new URL(r.request().url());
    if(u.origin===host.origin||u.protocol==='blob:'||u.protocol==='data:')return r.continue();
    row.external.push(u.origin+u.pathname);return r.abort();
  });
  await p.addInitScript(install);await p.goto(host.origin+'/PhysForge/?model='+model,{waitUntil:'domcontentloaded'});
  await latest(p,m=>document.querySelector('[data-testid="app-shell"]')?.dataset.modelId===m,model);
  const pick=get(p,'preset-select');await pick.selectOption(spec.id);
  assert.equal(await pick.inputValue(),spec.id);
  await latest(p,a=>{const f=window.__pfM11Native.peek();return f?.state.t===0&&f.state.initialAngleDeg===a;},spec.angle);
  if(await p.locator('html').getAttribute('data-theme')!=='chalkboard'){
    const menu=get(p,'tools-menu');
    if(!await menu.isVisible())await get(p,'btn-tools-menu').click();
    await get(p,'btn-theme').click();await latest(p,()=>document.documentElement.dataset.theme==='chalkboard');
    if(await menu.isVisible())await get(p,'btn-tools-menu').click();
  }
  await settle(p);
}
async function fullscreen(p){
  const n=(await peek(p)).serial;
  await get(p,'btn-fullscreen-speech').click();
  const f=get(p,'fullscreen-controls');await f.waitFor({state:'visible'});
  await latest(p,n=>window.__pfM11Native.peek()?.serial>n,n);await settle(p);return f;
}
async function shot(p,row,name){
  const f=await peek(p),[w,h,dpr]=f.viewport;
  return save(row,name+'.png',await p.screenshot(),[w*dpr,h*dpr]);
}
async function controls(p,row,spec){
  const exit=get(p,'btn-exit-fullscreen-speech');await exit.click();await exit.waitFor({state:'hidden'});
  const reset=get(p,'topbar').getByTestId('btn-reset');
  await reset.click();await latest(p,()=>window.__pfM11Native.peek()?.state.t===0);await settle(p);
  const original=await peek(p),ref=get(p,'select-reference-frame');
  assert.equal(await ref.inputValue(),'ground');
  await ref.selectOption('shm-bob');await latest(p,n=>window.__pfM11Native.peek()?.serial>n,original.serial);await settle(p);
  const follow=await peek(p);
  assert.equal(await ref.inputValue(),'shm-bob');assert.deepEqual(follow.state,original.state);
  assert.ok(length(follow.bob,original.bob)>20,'Real moving-reference selection did not change the visual camera');
  await ref.selectOption('ground');await latest(p,n=>window.__pfM11Native.peek()?.serial>n,follow.serial);await settle(p);
  const ground=await peek(p);assert.deepEqual(ground.state,original.state);near(length(ground.bob,original.bob),0,2.2,'Ground camera restored');
  row.reference={before:original,follow,restored:ground};
  row.reference.photo=await shot(p,row,'actual-ground-reference-restored');

  // Only the real t=0 initial-angle handle, not a slider setter or staged move.
  const start=await p.evaluate(()=>window.__pfM11Native.events.length);
  const mark=47,theta=mark*Math.PI/180,l=length(ground.pivot,ground.bob);
  const css=(x,y)=>[ground.canvas.left+x*ground.canvas.width/ground.size[0],ground.canvas.top+y*ground.canvas.height/ground.size[1]];
  const pos=css(ground.bob.x,ground.bob.y),to=css(ground.pivot.x+l*Math.sin(theta),ground.pivot.y+l*Math.cos(theta));
  assert.ok(Math.hypot(pos[0]-to[0],pos[1]-to[1])>24);
  await p.mouse.move(...pos);await p.mouse.down();
  await p.mouse.move(...to,{steps:6});await p.mouse.up();
  await latest(p,mark=>{const f=window.__pfM11Native.peek();return f?.state.t===0&&f.state.initialAngleDeg===mark;},mark);
  await settle(p);
  const after=await peek(p),pointer=await p.evaluate(i=>window.__pfM11Native.events.slice(i),start);
  assert.ok(pointer.some(e=>e.type==='pointerdown'&&e.trusted));
  assert.ok(pointer.some(e=>e.type==='pointermove'&&e.trusted&&e.captured&&(e.buttons&1)));
  assert.ok(pointer.some(e=>e.type==='pointerup'&&e.trusted));
  near(after.state.thetaDeg,mark,1e-7,'Dragged true initial angle at paused zero');
  measured(after,{...spec,angle:mark});
  row.angleHandle={target:mark,original:ground,after,pointer,photo:await shot(p,row,'actual-angle-handle-47deg')};
  await get(p,'preset-select').selectOption(spec.id);
  await latest(p,a=>window.__pfM11Native.peek()?.state.initialAngleDeg===a,spec.angle);
  await settle(p);
  assert.deepEqual((await peek(p)).state,original.state);
}
async function story(p,host,row,spec){
  await exactPage(p,host,row,spec);await fullscreen(p);
  const toggle=get(p,'btn-toggle-story');assert.ok(await toggle.isEnabled(),'Actual preset fallback story control unavailable');
  await toggle.click();
  const hud=get(p,'story-hud');await hud.waitFor({state:'visible'});
  const named=hud.getByRole('button',{name:/^第 2 镜：大角度非线性摆/});
  await named.click();
  await latest(p,a=>{const f=window.__pfM11Native.peek();return f?.state.t===0&&f.state.initialAngleDeg===a;},spec.angle);
  await settle(p);
  const f=await peek(p);
  const caption=get(p,'story-caption');
  assert.deepEqual(f.viewport,[1024,576,2]);
  assert.match(await caption.innerText(),/大角度非线性摆.*60°/);
  assert.equal(await named.getAttribute('aria-current'),'step');
  row.story={pose:f,caption:await caption.innerText(),photo:await shot(p,row,'actual-compact-fallback-story')};
  row.story.geometry=measured(f,spec,{layout:true});
  await toggle.click();await hud.waitFor({state:'hidden'});
}

const report={source,verdict:'NOT_RUN',physicsReuse:{run:47119412706,artifact:15727461890,
  staticLayoutRun:47216474309,staticLayoutArtifact:15777919385},
  scope:{model,presets:selected.map(p=>p.id),native:'1280×720 DPR1 2D real half-speed one uninterrupted physical cycle each',
    representativeControls:'60° only: true initial-angle pointer input + real reference switch, compact 1024×576 DPR2 actual preset story',
    limits:['No 3D mode is exposed for M11','Real and ghost rods plus normalized reference card; no separate path-trail layer in this mode',
      'No cross-device, all-combinations or strict approval']},rows:[],errors:[]};
fs.mkdirSync(out,{recursive:true});let browser,server;
try{
  assert.ok(selected.length,'Only the two named conservative single-pendulum cases are allowed');
  Object.assign(report,proveBuild());
  const host=await startDistServer();server=host.server;
  browser=await launchBrowser();report.browser=browser.version();
  for(const spec of selected){
    const row={preset:spec.id,files:[],primes:[],pageErrors:[],external:[],phase:'actual-start'};report.rows.push(row);
    let page,compact,armed=false;
    try{
      page=await browser.newPage({viewport:{width:1280,height:720},deviceScaleFactor:1,locale:'zh-CN',serviceWorkers:'block'});
      await exactPage(page,host,row,spec);
      const rate=get(page,'topbar').getByLabel('播放倍速',{exact:true});await rate.selectOption('0.5');
      assert.equal(await rate.inputValue(),'0.5');
      const view=await fullscreen(page),reset=view.getByTestId('btn-reset'),play=view.getByTestId('btn-play-pause');
      const initial=await peek(page);
      measured(initial,spec,{layout:true});assert.equal(initial.state.t,0);
      const geo=geometry(initial),anchor={initial:initial.bob,pivot:initial.pivot};
      row.phase='actual-same-recorder-preplay';
      await page.evaluate(T=>window.__pfM11Native.arm(T),spec.period);armed=true;
      let prefix=null,lastBytes=0;
      for(let i=1;i<=7&&!prefix;i++){
        const b=await status(page);await reset.click();
        try{await page.waitForFunction(n=>window.__pfM11Native.status()?.zeroPaints>n,b.zeroPaints,{timeout:1500});}
        catch(e){row.primes.push({i,error:String(e).slice(0,260)});continue;}
        await settle(page);assert.deepEqual((await peek(page)).state,initial.state);
        await page.evaluate(()=>window.__pfM11Native.flush());
        try{await page.waitForFunction(n=>window.__pfM11Native.status()?.bytes>n,lastBytes,{timeout:900});}catch{}
        const e=await page.evaluate(()=>window.__pfM11Native.prefix());
        if(!e||e.bytes<=lastBytes)continue;
        lastBytes=e.bytes;const bytes=decode(e.data),candidate=path.join(out,spec.id+'--preplay-candidate.webm');
        assert.equal(bytes.length,e.bytes);fs.writeFileSync(candidate,bytes);
        try{
          const valid=proveZero(decodeM11Native(candidate,geo),anchor);
          await page.evaluate(n=>window.__pfM11Native.confirm(n),e.bytes);
          prefix={...valid,...save(row,'actual-same-recorder-zero.webm',bytes)};row.prefix=prefix;
        }catch(e){row.primes.push({i,bytes:lastBytes,error:String(e).slice(0,400)});}
        finally{fs.rmSync(candidate,{force:true});}
      }
      assert.ok(prefix,'No authentic pre-Play same-recorder VP8 prefix; Play not pressed');
      row.phase='one-live-play-no-intermediate-pauses';
      await play.click();
      await page.waitForFunction(()=>window.__pfM11Native.status()?.ready||window.__pfM11Native.status()?.error,undefined,{timeout:22000});
      if(await play.getAttribute('aria-label')==='暂停')await play.click();
      await latest(page,()=>window.__pfM11Native.peek()?.play==='运行');await settle(page);
      const held=await peek(page);await page.waitForTimeout(125);assert.deepEqual((await peek(page)).state,held.state);
      const captured=await page.evaluate(()=>window.__pfM11Native.finish());armed=false;archive(row,captured);
      row.phase='original-video-and-fixed-pivot-motion';
      assert.ok(row.video&&fs.readFileSync(row.video.path).subarray(0,prefix.bytes).equals(fs.readFileSync(prefix.path)),'Same recorder bytes do not join');
      row.motion=analyse(captured,spec,prefix);
      row.decode=proveCycle(decodeM11Native(row.video.path,geo),row.motion.proof);
      row.motionStatus='PASS_NATIVE_M11_2D_SINGLE_CYCLE_ONLY';
      if(spec.angle===60){
        row.phase='large-angle-actual-reference-and-drag';await controls(page,row,spec);
        row.phase='large-angle-actual-compact-preset-story';
        compact=await browser.newPage({viewport:{width:1024,height:576},deviceScaleFactor:2,locale:'zh-CN',serviceWorkers:'block'});
        await story(compact,host,row,spec);row.controlsStatus='PASS_SCOPED_REAL_CONTROLS_AND_STORY';
      }else row.controlsStatus='NOT_REPEATED_REPRESENTATIVE_WITNESS_IN_60_DEG_CASE';
      assert.deepEqual(row.pageErrors,[]);assert.deepEqual(row.external,[]);
      row.phase='complete';
    }catch(e){
      row.error=String(e.stack??e);
      if(armed&&page)try{archive(row,await page.evaluate(()=>window.__pfM11Native.finish()));}catch(e){row.readbackError=String(e);}
      if(page)try{save(row,'actual-hold.png',await (compact??page).screenshot());row.hold=await peek(compact??page);}catch{}
    }finally{if(compact)await compact.close();if(page)await page.close();}
  }
  assert.ok(report.rows.every(r=>r.phase==='complete'),'One or more M11 scoped proof rows held');
  report.verdict='PASS_SCOPED_M11_NATIVE_MOTION_NOT_STRICT';
}catch(e){report.errors.push(String(e.stack??e));report.verdict='HOLD_OR_NOT_RUN';process.exitCode=1;}
finally{
  if(browser)await browser.close();
  if(server)await new Promise(ok=>server.close(ok));
  fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(report,null,2)+'\n');
  console.log(JSON.stringify({verdict:report.verdict,rows:report.rows.map(r=>[r.preset,r.phase,r.motionStatus,r.error??null]),errors:report.errors}));
}
