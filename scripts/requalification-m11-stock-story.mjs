import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';


const model='mech-shm-resonance',source='65148ef5a044209cc66c7b5c9f153c6cbb6ea059';
const specs=[
  {id:'small-angle-pendulum-reference',angle:2,L:1,caption:'小角单摆等时性与参考圆对照 (2°)'},
  {id:'large-angle-nonisochronous',angle:60,L:1.2,caption:'大角度非线性摆 vs 谐振幽灵摆 (60°)'}
];
const scope=process.env.PF_M11_STOCK_SCOPE,scopes=['compact-story','standard-control'];
const out='artifacts/requalification-m11-stock-story',dist='apps/web/dist',stamp='t02-build-provenance.json';
const pinFile='scripts/requalification-m11-stock-story-build-pin.json';
const expectedPins=Object.freeze({
  "source": "65148ef5a044209cc66c7b5c9f153c6cbb6ea059",
  "run": 47255868071,
  "distArtifact": 15802534949,
  "distZipSha256": "86244aab11a261e5a491519fc4c873434dd7fd7aab261c51fcec42711b17d1cd",
  "distTreeSha256": "ae4360ed8afc71d73aa7dc5b8fd9a1d23de6e5b117fd50a0442695587e83d011",
  "indexSha256": "000945934be459c51dc5c5ac221022a27d585a4d85e351d86427376f889d5c52",
  "stampSha256": "44e1b41e25d5727fe2d2c8aeed821b230a5c86d7726bf64f0abdec711d2b141f",
  "fontsRun": 47230312704,
  "fontsArtifact": 15785562503,
  "fontsZipSha256": "733c9bfd5a33f2de819501d80cfa597baf5ca3d2e46ec0a31cfb6bc34c245254",
  "fontsTtcSha256": "b76b0433203017ca80401b2ee0dd69350349871c4b19d504c34dbdd80541690a"
});
const reuse={
  priorMotion:{run:47250543868,small:15800365967,large:15801660028},
  priorCamera:{run:47216474309,artifact:15777919385},
  priorControls:{run:47252645242,referenceAndAngle:15801926950,compactVisualHold:15801711756},
  candidateProduct:source
};
const hash=b=>createHash('sha256').update(b).digest('hex');
const git=(...a)=>execFileSync('git',a,{encoding:'utf8'}).trim();
const env=(k,re)=>{const v=process.env[k];assert.ok(v&&re.test(v),'Fail-closed missing/invalid '+k);return v;};
const near=(a,b,tol,why)=>assert.ok(Number.isFinite(a)&&Number.isFinite(b)&&Math.abs(a-b)<=tol,why+': '+a+' vs '+b);
function proveBuild(){
  const verifiedPin=JSON.parse(fs.readFileSync(pinFile,'utf8'));
  assert.deepEqual(verifiedPin,expectedPins,'Unexpected exact returned build or fonts');
  const product={source:env('PF_M11_PRODUCT_SHA',/^[0-9a-f]{40}$/),run:env('PF_M11_BUILD_RUN_ID',/^[1-9]\d{5,}$/),
    artifact:env('PF_M11_DIST_ARTIFACT_ID',/^[1-9]\d{5,}$/),zipSha256:env('PF_M11_DIST_ZIP_SHA256',/^[0-9a-f]{64}$/),
    distSha256:env('PF_M11_DIST_TREE_SHA256',/^[0-9a-f]{64}$/),indexSha256:env('PF_M11_INDEX_SHA256',/^[0-9a-f]{64}$/),
    stampSha256:env('PF_M11_STAMP_SHA256',/^[0-9a-f]{64}$/)};
  const head=git('rev-parse','HEAD');assert.equal(product.source,source,'Not the requested exact M11 product');
  assert.equal(git('merge-base',source,head),source,'The product is not a harness ancestor');
  assert.ok(git('diff','--name-only',source,head).split('\n').filter(Boolean).every(n=>/^(scripts\/|docs\/|\.github\/workflows\/)/.test(n)),
    'Product drifted after the exact build');
  for(const f of ['requalification-m11-stock-story.mjs','visual-audit.mjs','presentation-renderer-audit.mjs']){
    const n='scripts/'+f;
    assert.deepEqual(fs.readFileSync(n),execFileSync('git',['show',head+':'+n]),'Changed harness/dependency bytes: '+n);
  }
  for(const [k,v] of Object.entries({source:product.source,run:product.run,distArtifact:product.artifact,
    distZipSha256:product.zipSha256,distTreeSha256:product.distSha256,indexSha256:product.indexSha256,stampSha256:product.stampSha256}))
    assert.equal(String(verifiedPin[k]),v,'Pin/env disagreement: '+k);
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
  return {head,product,pins:verifiedPin};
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
              text.startsWith('A = ')?'amplitude':text.startsWith('X = Lθlin')?'projection':/^θ₀=\d+°$/.test(text)?'handle':null;
            if(key){
              const dim=this.measureText(text);
              f.texts[key]={text,font:this.font,backingFontPx:Number(this.font.match(/([\d.]+)px/)?.[1])*Math.hypot(m.a,m.b),ink:box(m,y-dim.actualBoundingBoxLeft,a-dim.actualBoundingBoxAscent,
                dim.actualBoundingBoxLeft+dim.actualBoundingBoxRight,dim.actualBoundingBoxAscent+dim.actualBoundingBoxDescent)};
            }
          }
        }
      }
      return native.apply(this,args);
    };
  }
  const acceptedButtons=new Set(['btn-fullscreen-speech','btn-toggle-story','btn-exit-fullscreen-speech','btn-play-pause','btn-step']);
  for(const type of ['click','keydown'])document.addEventListener(type,e=>{
    const id=e.target?.closest?.('button')?.dataset.testid??null;
    if(type!=='keydown'&&!acceptedButtons.has(id))return;
    inputs.push({type,id,key:e.key??null,trusted:e.isTrusted,at:performance.now()});
  },true);
  function peek(){
    const c=canvas(),p=c&&frames.get(c),s=c?.dataset.shmRendered;
    if(!p||!s||!p.rod||!p.pivot||!p.bob||!p.ghost||!p.card||!p.reference||!p.referencePoint||!p.projection)return null;
    return {serial:p.serial,at:performance.now(),size:[c.width,c.height],canvas:rect(c),
      viewport:[innerWidth,innerHeight,devicePixelRatio],theme:document.documentElement.dataset.theme,play:play(),
      state:JSON.parse(s),bob:p.bob,pivot:p.pivot,rod:p.rod,ghost:p.ghost,card:p.card,
      reference:p.reference,referencePoint:p.referencePoint,projection:p.projection,texts:p.texts,
      chrome:Object.fromEntries(['fullscreen-title','fullscreen-formula','fullscreen-controls','story-hud','story-caption','right-control-panel','floating-scope-dock']
        .map(id=>[id,rect(test(id))]).filter(([,b])=>b&&b.width>0&&b.height>0))};
  }
  window.__pfM11Stock={peek,inputs};
}



const get=(p,id)=>p.getByTestId(id),peek=p=>p.evaluate(()=>window.__pfM11Stock.peek());
const until=(p,fn,arg)=>p.waitForFunction(fn,arg,{timeout:10000});
const settle=p=>p.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);});
const journal=p=>p.evaluate(()=>window.__pfM11Stock.inputs.slice());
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
async function open(p,host,row){
  p.on('pageerror',e=>row.errors.push(String(e)));
  await p.route('**/*',r=>{
    const u=new URL(r.request().url());
    if(u.origin===host.origin||u.protocol==='blob:'||u.protocol==='data:')return r.continue();
    row.external.push(u.origin+u.pathname);return r.abort();
  });
  await p.addInitScript(install);
  await p.goto(host.origin+'/PhysForge/?model='+model,{waitUntil:'domcontentloaded'});
  await until(p,()=>window.__pfM11Stock.peek()?.state.mode==='pendulum-compare');
  if(await p.locator('html').getAttribute('data-theme')!=='chalkboard'){
    const tools=get(p,'btn-tools-menu');await tools.click();await get(p,'btn-theme').click();
    await until(p,()=>document.documentElement.dataset.theme==='chalkboard');
    if(await tools.getAttribute('aria-expanded')==='true')await tools.click();
  }
  await settle(p);
}
async function enter(p){
  await get(p,'btn-fullscreen-speech').click();
  await get(p,'fullscreen-controls').waitFor({state:'visible'});
  await get(p,'fullscreen-formula').waitFor({state:'visible'});
  await settle(p);
}
async function beat(p,n){
  const s=specs[n-1],named='第 '+n+' 镜：'+s.caption;
  const hud=get(p,'story-hud'),button=hud.getByRole('button',{name:named,exact:true});
  await button.waitFor({state:'visible'});
  await until(p,({named,angle,L})=>{
    const f=window.__pfM11Stock.peek();
    const label=document.querySelector('[data-testid="story-hud"] button[aria-current="step"]')?.getAttribute('aria-label');
    return label===named&&f?.state.t===0&&f.state.initialAngleDeg===angle&&f.state.lengthL===L&&
      !!f.chrome['story-caption']&&!!f.chrome['fullscreen-formula'];
  },{named,angle:s.angle,L:s.L});
  await settle(p);
  assert.equal(await button.getAttribute('aria-current'),'step');
  const caption=get(p,'story-caption'),t=await caption.innerText();
  assert.equal(t,s.caption);
  assert.ok(!(await caption.evaluate(e=>e.scrollWidth>e.clientWidth+1||e.scrollHeight>e.clientHeight+1)),'Native Story caption clipped');
  return {frame:await peek(p),caption:t};
}
async function record(p,row,name,f,s,isStory){
  const {bytes,proof}=await nativeImage(p,row,name),e={frame:f,original:proof};
  row.stills[name]=e;
  e.geometry=analyze(f,s,isStory);
  e.raster=await nativePixels(p,{bytes,proof},e.geometry);
  verifyPixels(e.raster);
  const held=await peek(p);
  assert.deepEqual(held.state,f.state,'Scene changed during raw screenshot readback');
  near(mag(held.pivot,f.pivot),0,.15,'Readback native stationary pivot');
  return e;
}
function trust(log,seq){
  let after=-1;
  for(const key of seq){
    after=log.findIndex((e,i)=>i>after&&e.type==='keydown'&&e.key===key&&e.trusted);
    assert.notEqual(after,-1,'Missing trusted ordered key '+key);
  }
  assert.ok(!log.some(e=>['btn-play-pause','btn-step'].includes(e.id)),
    'Paused stock camera check may not replay physics');
}
async function compact(p,row){
  await enter(p);
  await get(p,'btn-toggle-story').click();
  row.phase='compact-stock-first';
  const a=await beat(p,1);
  await record(p,row,'compact-story-2deg',a.frame,specs[0],true);
  await p.keyboard.press('ArrowRight');
  row.phase='compact-stock-second';
  const b=await beat(p,2);
  assert.deepEqual(b.frame.viewport,[1024,576,2]);
  const shown=await record(p,row,'compact-story-60deg',b.frame,specs[1],true);
  // Protect the actual previously undersized target, not only a geometric
  // no-collision predicate. This compares the same 1024 CSS / DPR2 pose.
  const old={rodCss:124.704,bobDiameterCss:12.4704,cardTopCss:48.28359985};
  assert.ok(shown.geometry.rodCss>=old.rodCss*1.30,'Compact physical subject did not grow in its existing stage');
  assert.ok(shown.geometry.clearance.card['fullscreen-title']>=12,'Reference card still crowds the real title');
  row.compactImprovement={historical:old,current:{rodCss:shown.geometry.rodCss,bobDiameterCss:2*shown.geometry.bobRadiusCss,
    cardTopCss:shown.geometry.card.top,cardTitleClearanceCss:shown.geometry.clearance.card['fullscreen-title']}};
  await p.keyboard.press('ArrowLeft');
  row.phase='compact-stock-return';
  const a2=await beat(p,1);zero(a2.frame,specs[0]);assert.deepEqual(a2.frame.state,a.frame.state);
  for(const k of ['pivot','bob'])near(mag(a2.frame[k],a.frame[k]),0,2,'Returned Stock Story '+k);
  row.returned=a2;
  await p.keyboard.press('Escape');
  await get(p,'fullscreen-controls').waitFor({state:'hidden'});
  await settle(p);
  row.exit={frame:await peek(p)};
  zero(row.exit.frame,specs[0]);
  trust(await journal(p),['ArrowRight','ArrowLeft','Escape']);
}
async function standard(p,row){
  await enter(p);
  await get(p,'btn-toggle-story').click();
  row.phase='standard-story-for-one-legacy-fallback-control';
  await beat(p,1);await p.keyboard.press('ArrowRight');
  const b=await beat(p,2),s=specs[1];
  assert.deepEqual(b.frame.viewport,[2560,1440,1]);
  const shown=await record(p,row,'standard-stock-story-60deg',b.frame,s,true);
  const {x,y}=shown.geometry.pivot,v=b.frame.canvas;
  // Legacy default origin is (0.45 W,0.5 H), with plugin offsets
  // (-0.01 W,-0.29 H). The legacy first 2° beat uses scale=1, and the
  // Stock Story L-changing second beat never reinitialized that camera.
  near(x,v.left+.44*v.width,2,'Uncrowded standard Stock Story x anchor');
  near(y,v.top+.21*v.height,2,'Uncrowded standard Stock Story y anchor');
  near(shown.geometry.rodCss,.24*Math.min(v.width,v.height)*s.L,2,'Uncrowded standard Stock Story rod size');
  row.phase='same-standard-size-direct-fullscreen-control';
  await get(p,'btn-toggle-story').click();await get(p,'story-hud').waitFor({state:'hidden'});
  await until(p,()=>{const f=window.__pfM11Stock.peek();return f?.state.t===0&&f.state.initialAngleDeg===60&&!f.chrome['story-hud'];});
  await settle(p);
  const direct=await record(p,row,'standard-direct-60deg',await peek(p),s,false);
  near(direct.geometry.rodCss,552.8747,2,'Previously accepted 2560 CSS direct rod from run 47216474309');
  assert.deepEqual(direct.frame.state,b.frame.state);
  await p.keyboard.press('Escape');await get(p,'fullscreen-controls').waitFor({state:'hidden'});
  trust(await journal(p),['ArrowRight','Escape']);
}
function fixtures(){
  const f=physicalEnvelope({x:300,y:110},153.1553398058247,specs[1]);
  for(const dir of [-1,1])for(let i=0;i<=60;i++){
    const a=dir*i*Math.PI/180,p=153.1553398058247,s=specs[1];
    const x=300+s.L*p*Math.sin(a),y=110+s.L*p*Math.cos(a);
    assert.ok(inside(disc({x,y},.08*p),f.ghostSweep),'Independent swing envelope misses '+i);
  }
  const basic={left:22,top:56,right:71,bottom:90},rt={left:90,top:50,right:120,bottom:100};
  assert.equal(clearance({card:basic},{title:rt},{left:0,top:0,right:200,bottom:200}).card.title,19);
  assert.throws(()=>clearance({card:basic},{title:{...rt,left:70}},{left:0,top:0,right:200,bottom:200}));
  assert.throws(()=>clearance({card:basic},{},{left:25,top:0,right:200,bottom:200}));
  trust([{type:'keydown',key:'ArrowRight',trusted:true},{type:'keydown',key:'Escape',trusted:true}],['ArrowRight','Escape']);
  assert.throws(()=>trust([{type:'keydown',key:'ArrowRight',trusted:false}],['ArrowRight']));
  assert.throws(()=>trust([{type:'click',id:'btn-play-pause'},{type:'keydown',key:'Escape',trusted:true}],['Escape']));
  verifyPixels(Array.from({length:7},()=>({pixelCount:4,min:3})));
  assert.throws(()=>verifyPixels(Array.from({length:7},()=>({pixelCount:2,min:3}))));
  assert.throws(()=>pngDimensions(Buffer.alloc(33)));
  console.log('Stock Story pure fixtures: 122 swing samples and native layout/trust/provenance assertions; no browser run.');
}

async function main(){
  const report={source,scope,reuse,verdict:'NOT_RUN',rows:[],
    limits:['Paused actual frames and one analytic full free-swing occupancy bound, not replayed video or motion.',
      'No follow/reference retest, angle drag, projector, hardware, or final strict signoff.',
      'Raster ink counts and effective CSS font sizes are factual; no validation of readability on user hardware.']};
  fs.mkdirSync(out,{recursive:true});
  const row={files:[],stills:{},errors:[],external:[],phase:'prove-exact-build'};report.rows.push(row);
  let browser,server,p;
  try{
    assert.ok(scopes.includes(scope),'Exactly one paused Story scope is required');
    Object.assign(report,proveBuild());
    const {launchBrowser,startDistServer}=await import('./visual-audit.mjs');
    const host=await startDistServer();server=host.server;
    browser=await launchBrowser();report.browser=browser.version();
    const size=scope==='compact-story'?{width:1024,height:576}:{width:2560,height:1440};
    p=await browser.newPage({viewport:size,deviceScaleFactor:scope==='compact-story'?2:1,locale:'zh-CN',serviceWorkers:'block'});
    p.setDefaultTimeout(10000);
    await open(p,host,row);
    if(scope==='compact-story')await compact(p,row);
    else await standard(p,row);
    assert.deepEqual(row.errors,[]);assert.deepEqual(row.external,[]);
    row.phase='complete';
    report.verdict='PASS_SCOPED_M11_STOCK_STORY_PAUSED_ONLY';
  }catch(e){
    report.failure=String(e.stack??e);report.verdict='HOLD_OR_NOT_RUN';process.exitCode=1;
    if(p&&!p.isClosed())await nativeImage(p,row,'native-hold').catch(()=>{});
  }finally{
    if(p&&!p.isClosed())row.inputs=await journal(p).catch(()=>[]);
    fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(report,null,2)+'\n');
    console.log(JSON.stringify({scope,verdict:report.verdict,phase:row.phase,error:report.failure}));
    if(browser)await browser.close();
    if(server)await new Promise(resolve=>server.close(resolve));
  }
}
if(process.argv.includes('--self-test'))fixtures();
else await main();
