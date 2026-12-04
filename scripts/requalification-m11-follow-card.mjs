import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';


const model='mech-shm-resonance',source='4740da5412d1b0b1110cb254ab327ba2b2e46ec6';
const first='small-angle-pendulum-reference',id='large-angle-nonisochronous',angle=60,L=1.2,rad=angle*Math.PI/180;
const scope='workbench-bob-follow-card-t0',out='artifacts/requalification-m11-follow-card',dist='apps/web/dist',stamp='t02-build-provenance.json';
const pinFile='scripts/requalification-m11-follow-card-build-pin.json';
const pinnedFonts={fontsRun:47230312704,fontsArtifact:15785562503,
  fontsZipSha256:'733c9bfd5a33f2de819501d80cfa597baf5ca3d2e46ec0a31cfb6bc34c245254',
  fontsTtcSha256:'b76b0433203017ca80401b2ee0dd69350349871c4b19d504c34dbdd80541690a'};
const reuse={
  earlierFollow:{run:47252645242,artifact:15801926950,sha256:'941e87e85b0144b675e8bb9bec27b2afddb9ea9ff0930ae683446b913815cca8',
    scope:'reference world signs and pointer interaction passed; original reference card clipped'},
  motion:{run:47250543868,small:15800365967,large:15801660028},
  stockAndDirect:{run:47256404081,compact:15804675643,standard:15803964550}
};
const hash=b=>createHash('sha256').update(b).digest('hex');
const git=(...a)=>execFileSync('git',a,{encoding:'utf8'}).trim();
const env=(k,re)=>{const v=process.env[k];assert.ok(v&&re.test(v),'Fail-closed missing/invalid '+k);return v;};
const near=(a,b,tol,why)=>assert.ok(Number.isFinite(a)&&Number.isFinite(b)&&Math.abs(a-b)<=tol,why+': '+a+' vs '+b);
function proveBuild(){
  const verifiedPin=JSON.parse(fs.readFileSync(pinFile,'utf8'));
  for(const [key,value] of Object.entries(pinnedFonts))assert.equal(verifiedPin[key],value,'Wrong exact runner font '+key);
  const product={source:env('PF_M11_PRODUCT_SHA',/^[0-9a-f]{40}$/),run:env('PF_M11_BUILD_RUN_ID',/^[1-9]\d{5,}$/),
    artifact:env('PF_M11_DIST_ARTIFACT_ID',/^[1-9]\d{5,}$/),zipSha256:env('PF_M11_DIST_ZIP_SHA256',/^[0-9a-f]{64}$/),
    distSha256:env('PF_M11_DIST_TREE_SHA256',/^[0-9a-f]{64}$/),indexSha256:env('PF_M11_INDEX_SHA256',/^[0-9a-f]{64}$/),
    stampSha256:env('PF_M11_STAMP_SHA256',/^[0-9a-f]{64}$/)};
  const head=git('rev-parse','HEAD');assert.equal(product.source,source,'Not the requested exact M11 product');
  assert.equal(git('merge-base',source,head),source,'The product is not a harness ancestor');
  assert.ok(git('diff','--name-only',source,head).split('\n').filter(Boolean).every(n=>/^(scripts\/|docs\/|\.github\/workflows\/)/.test(n)),
    'Product drifted after the exact build');
  for(const f of ['requalification-m11-follow-card.mjs','visual-audit.mjs','presentation-renderer-audit.mjs']){
    const n='scripts/'+f;
    assert.deepEqual(fs.readFileSync(n),execFileSync('git',['show',head+':'+n]),'Changed harness/dependency bytes: '+n);
  }
  for(const [key,value] of Object.entries({source:product.source,run:product.run,distArtifact:product.artifact,
    distZipSha256:product.zipSha256,distTreeSha256:product.distSha256,indexSha256:product.indexSha256,stampSha256:product.stampSha256}))
    assert.equal(String(verifiedPin[key]),value,'Build pin/environment mismatch for '+key);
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
              text.startsWith('A = ')?'amplitude':text.startsWith('X = Lθlin')?'projection':text.startsWith('随动参考系锁定: ')?'lock':null;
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
    'btn-exit-fullscreen-speech','btn-stage-blackout','preset-select','btn-play-pause','btn-step']);
  for(const type of ['click','keydown','input','change'])document.addEventListener(type,e=>{
    const item=e.target?.closest?.('button,select'),id=item?.dataset.testid??null;
    if(!item||(!acceptInput.has(id)&&!item.closest('[data-testid="story-hud"],[data-testid="story-blackout"]')))return;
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
      chrome:Object.fromEntries(['topbar','tools-menu','stage-tool-dock','right-control-panel','floating-scope-dock','btn-expand-oscilloscope','left-catalog-sidebar']
        .map(id=>[id,rect(test(id))]).filter(([,b])=>b&&b.width>0&&b.height>0))};
  }
  window.__pfM11Follow={peek,inputs};
}


const get=(p,id)=>p.getByTestId(id),peek=p=>p.evaluate(()=>window.__pfM11Follow.peek());
const journal=p=>p.evaluate(()=>window.__pfM11Follow.inputs.slice());
const latest=(p,fn,arg)=>p.waitForFunction(fn,arg,{timeout:10000});
const settle=p=>p.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);});
const dist2=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
const gap=(a,b)=>Math.max(b.left-a.right,a.left-b.right,b.top-a.bottom,a.top-b.bottom);
const contains=(outer,inner)=>inner.left>=outer.left&&inner.top>=outer.top&&inner.right<=outer.right&&inner.bottom<=outer.bottom;
const padded=(r,m)=>({left:r.left-m,right:r.right+m,top:r.top-m,bottom:r.bottom+m});
const dot=(p,r)=>padded({left:p.x,right:p.x,top:p.y,bottom:p.y},r);

function zero(f){
  assert.ok(f&&f.play==='运行'&&f.state.mode==='pendulum-compare'&&f.theme==='chalkboard','True paused native M11 frame missing');
  assert.deepEqual(f.viewport,[1280,720,1]);
  assert.equal(f.state.t,0);assert.equal(f.state.initialAngleDeg,angle);assert.equal(f.state.lengthL,L);
  assert.equal(f.state.dampingGamma,0);assert.equal(f.state.driveAccelAmp,0);
  near(f.state.thetaRad,rad,1e-8,'Physical release angle');
  near(f.state.thetaLinearRad,rad,1e-8,'Reference release angle');
  near(f.state.omega,0,1e-8,'No change in physical velocity');
}
function cssGeometry(f){
  zero(f);
  const c=f.canvas,a=c.width/f.size[0],b=c.height/f.size[1];
  near(a,1,1e-5,'Tracked CSS x/backing scale');near(b,1,1e-5,'Tracked CSS y/backing scale');
  const point=q=>({x:c.left+a*q.x,y:c.top+b*q.y});
  const rect=q=>({left:c.left+a*q.left,right:c.left+a*q.right,top:c.top+b*q.top,bottom:c.top+b*q.bottom});
  const pivot=point(f.pivot),bob=point(f.bob),center=point(f.reference),green=point(f.referencePoint);
  const rodCss=dist2(pivot,bob),ppm=rodCss/L;
  near(dist2(point(f.rod[0]),pivot),0,.15,'Physical arc pivot and rod');
  near(dist2(point(f.rod[1]),bob),0,.15,'Physical rod drawn to bob');
  near(dist2(point(f.ghost[0]),pivot),0,.15,'Ghost rotated about same pivot');
  near(dist2(point(f.ghost[1]),bob),0,.15,'Same release phase');
  near(bob.x-pivot.x,L*ppm*Math.sin(rad),.05,'Physical rightward release offset');
  near(bob.y-pivot.y,L*ppm*Math.cos(rad),.05,'Physical downwards release offset');
  near(f.bob.r*a,.06*ppm,.24,'Actual physical bob radius');
  near(green.x-center.x,f.reference.r*a,.1,'Reference circle true normalized initial phase');
  near(green.y,center.y,.1,'Reference circle initial ordinate');
  near(dist2(point(f.projection),green),0,.1,'Reference circle projection at true release');
  const texts=Object.fromEntries(Object.entries(f.texts).map(([k,v])=>[k,{text:v.text,ink:rect(v.ink),fontCSS:v.backingFontPx*a}]));
  const card=rect(f.card),lock=f.lock?rect(f.lock):null;
  assert.equal(texts.card?.text,'线性参考圆（归一化）');
  assert.equal(texts.amplitude?.text,'A = 1.257 m');assert.equal(texts.projection?.text,'X = Lθlin = 1.257 m');
  return {card,lock,pivot,bob,center,green,rodCss,ppm,texts,canvas:c,bobRadius:f.bob.r*a,chrome:f.chrome,
    visibleCanvas:{left:c.left,top:c.top,right:Math.min(c.right,1280),bottom:Math.min(c.bottom,720)}};
}
function verifyWorld(a,b,c){
  for(const e of [a,b,c])zero(e.frame);
  assert.deepEqual(b.frame.state,a.frame.state);assert.deepEqual(c.frame.state,a.frame.state);
  const A=a.draw,B=b.draw,C=c.draw;
  const dx=-L*A.ppm*Math.sin(rad),dy=-L*A.ppm*Math.cos(rad); // positive downward Canvas y
  for(const type of ['bob','pivot']){
    near(B[type].x-A[type].x,dx,.6,'True signed '+type+' translation x');
    near(B[type].y-A[type].y,dy,.6,'True signed '+type+' translation y');
    near(dist2(C[type],A[type]),0,.4,'Restored '+type+' without physical change');
  }
  near(dist2(B.bob,A.pivot),0,.6,'Followed true bob locked in the appropriate screen reference');
  near(A.rodCss,B.rodCss,.25,'Reference settings must not alter actual physical rod scale');
  near(A.rodCss,C.rodCss,.25,'Ground calibration must restore');
  for(const k of ['left','top','right','bottom'])near(C.card[k],A.card[k],.4,'Ground reference card '+k+' restore');
  for(const e of [a,c]){
    assert.equal(e.frame.receipt,null,'Ground must not carry a stale Bob-follow layout acknowledgement');
    assert.equal(e.draw.lock,null,'Ground must not carry Bob-follow lock badge');
  }
  return {observed:[B.bob.x-A.bob.x,B.bob.y-A.bob.y],expected:[dx,dy],rodCss:A.rodCss,
    previousExactWorldDelta:[-153.6398348345897,-88.704]};
}
function verifyCard(a,b){
  const f=b.frame,k=b.draw;
  const receipt=f.receipt;
  assert.ok(receipt,'No real M11 painter layout receipt');
  assert.equal(receipt.status,'PLACED_FIXED_LEFT','Exact native follow layout status: '+JSON.stringify(receipt));
  assert.equal(receipt.painted,true);
  for(const [dim,origin] of [['left','left'],['right','left'],['top','top'],['bottom','top']])
    near(k.card[dim]-k.canvas[origin],receipt.rect[dim],.18,'Painted card rather than receipt-only '+dim);
  near(k.card.right-k.card.left,a.draw.card.right-a.draw.card.left,.18,'Native card width preserved');
  near(k.card.bottom-k.card.top,a.draw.card.bottom-a.draw.card.top,.18,'Native card height preserved');
  near(k.card.left-k.canvas.left,12,.18,'Real fixed left HUD lane');
  near(k.card.top-k.canvas.top,72,.18,'Real HUD top below lock badge');
  assert.ok(contains(k.visibleCanvas,padded(k.card,1)),'Native card not all within actual visible Canvas');
  assert.ok(k.lock&&contains(k.lock,k.texts.lock?.ink??{}),'Actual lock badge or its ink missing');
  assert.equal(k.texts.lock.text,'随动参考系锁定: (1.04, -0.60) m');
  assert.ok(gap(k.card,k.lock)>=10,'Card intersects the actual separate lock badge');
  for(const [name,box] of Object.entries(k.chrome))assert.ok(gap(k.card,box)>=.5,'Card under '+name);
  for(const name of ['card','amplitude','projection']){
    const e=k.texts[name];
    assert.ok(e&&e.fontCSS>0&&contains(k.card,e.ink),name+' ink leaves native card');
  }
  // Both undamped free oscillators start with magnitude q; the ghost can
  // be opposite-phase long after release. Its relative x excursion is
  // L(sin(thetaLin)-sin(theta)), not the single world radius.
  const R=k.ppm*L*Math.sin(rad),ghostPad=Math.max(4,.08*k.ppm)+2,rodInkLeft=k.pivot.x-k.texts.rod.ink.left;
  const bounds={
    ghostLeft:k.bob.x-2*R-ghostPad,rodSupportLeft:k.bob.x-R-.324*k.ppm-2,
    rodLabelLeft:k.bob.x-R-rodInkLeft-2,realBobHaloLeft:k.bob.x-k.bobRadius-14
  };
  const min=Math.min(...Object.values(bounds));
  const clearance=min-(k.card.right+2);
  near(receipt.worldLeft+k.canvas.left,min,.5,'Independent whole-swing lateral bound vs product receipt');
  near(receipt.clearance,clearance,.5,'Whole-swing clearance computed from actual native geometry');
  assert.ok(clearance>=12,'Native left HUD can cover the physical follow projection');
  return {card:k.card,lock:k.lock,cardLabelFontCSS:[k.texts.card.fontCSS,k.texts.amplitude.fontCSS,k.texts.projection.fontCSS],
    clearance,bounds,analyticMovingPivotMinY:k.bob.y-L*k.ppm,canvasTop:k.canvas.top,
    interpretation:'Left-side non-occlusion only. The whole moving scene may inherently meet a viewport edge in Bob-follow; no continuous playback re-run.'};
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
async function nativePixels(p,original,g){
  const checks=[
    ['pivot','neutral',dot(g.pivot,2.5),4],
    ['bob','sky',dot(g.bob,g.bobRadius*.4),4],
    ['normalizedTitle','neutral',g.texts.card.ink,4],
    ['normalizedAmplitude','neutral',g.texts.amplitude.ink,4],
    ['normalizedProjection','neutral',g.texts.projection.ink,4],
    ['referenceDot','green',dot(g.green,2.5),2],
    ['actualSeparateLockLabel','sky',g.texts.lock.ink,4]
  ],dpr=1;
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
async function open(p,host,row){
  p.on('pageerror',e=>row.errors.push(String(e)));
  await p.route('**/*',r=>{
    const u=new URL(r.request().url());
    if(u.origin===host.origin||u.protocol==='blob:'||u.protocol==='data:')return r.continue();
    row.external.push(u.origin+u.pathname);return r.abort();
  });
  await p.addInitScript(install);
  await p.goto(host.origin+'/PhysForge/?model='+model,{waitUntil:'domcontentloaded'});
  await latest(p,()=>window.__pfM11Follow.peek()?.state.mode==='pendulum-compare');
  if(await p.locator('html').getAttribute('data-theme')!=='chalkboard'){
    const tools=get(p,'btn-tools-menu');await tools.click();await get(p,'btn-theme').click();
    await latest(p,()=>document.documentElement.dataset.theme==='chalkboard');
    if(await tools.getAttribute('aria-expanded')==='true')await tools.click();
  }
  await settle(p);
}

async function capture(p,row,name){
  await settle(p);
  const f=await peek(p);zero(f);
  const orig=await nativeImage(p,row,name),after=await peek(p);
  assert.deepEqual(after.state,f.state,'Native still must preserve the paused state');
  near(dist2(after.pivot,f.pivot),0,.15,'Same physical pose during native PNG capture');
  return {frame:f,draw:cssGeometry(f),original:orig.proof,bytes:orig.bytes};
}
function trustedInputs(log){
  const active=log.filter(e=>e.id==='select-reference-frame');
  assert.deepEqual(active.filter(e=>e.type==='change').map(e=>[e.value,e.trusted]),[['shm-bob',true],['ground',true]]);
  const keys=active.filter(e=>e.type==='keydown').map(e=>[e.key,e.trusted]);
  assert.deepEqual(keys,[['ArrowDown',true],['Home',true]]);
  assert.equal(log.filter(e=>e.type==='click'&&e.id==='btn-tools-menu'&&e.trusted).length,4);
  assert.ok(!log.some(e=>['btn-play-pause','btn-step'].includes(e.id)),'Do not play or step during this reference-only witness');
}
async function oneCase(p,row){
  const pick=get(p,'preset-select');
  assert.deepEqual(await pick.locator('option').evaluateAll(o=>o.filter(x=>x.value).slice(0,2).map(x=>x.value)),[first,id]);
  if(await pick.inputValue()!==first)await pick.press('Home');
  assert.equal(await pick.inputValue(),first);
  await pick.press('ArrowDown');
  await latest(p,id=>document.querySelector('[data-testid="preset-select"]')?.value===id&&
    window.__pfM11Follow.peek()?.state.t===0&&window.__pfM11Follow.peek()?.state.initialAngleDeg===60,id);
  assert.ok((await journal(p)).some(e=>e.id==='preset-select'&&e.type==='change'&&e.trusted&&e.value===id));
  const tools=get(p,'btn-tools-menu'),menu=get(p,'tools-menu'),ref=menu.getByTestId('select-reference-frame');
  const exposed=async (open)=>{
    await tools.click();await menu.waitFor({state:open?'visible':'hidden'});
    assert.equal(await tools.getAttribute('aria-expanded'),String(open));
  };
  row.phase='actual-ground-original';
  assert.equal(await tools.getAttribute('aria-expanded'),'false');
  const inputsStart=(await journal(p)).length;
  const ground=await capture(p,row,'ground-before');row.ground=ground;
  row.phase='trusted-real-bob-reference-selection';
  await exposed(true);await ref.waitFor({state:'visible'});
  assert.deepEqual(await ref.locator('option').evaluateAll(o=>o.map(x=>[x.value,x.textContent])),[
    ['ground','地面参考系'],['shm-bob','摆球随动参考系']
  ]);
  assert.equal(await ref.inputValue(),'ground');
  await ref.press('ArrowDown');
  await latest(p,()=>document.querySelector('[data-testid="select-reference-frame"]')?.value==='shm-bob'&&!!window.__pfM11Follow.peek()?.lock);
  await exposed(false);
  row.phase='actual-bob-follow-original';
  const follow=await capture(p,row,'bob-follow-paused');row.follow=follow;
  try {
    row.cardGeometry=verifyCard(ground,follow);
    row.pixels=await nativePixels(p,follow,follow.draw);
    for(const witness of row.pixels)assert.ok(witness.pixelCount>=witness.min,'Missing real original '+witness.id+' pixels');
    row.cardStatus='PASS_FIXED_NATIVE_NORMALIZED_CARD_ONLY';
  }catch(e) {
    row.cardStatus='HOLD_NATIVE_CARD_LAYOUT_OR_RASTER';
    row.cardHold=String(e.stack??e);
  }
  row.phase='trusted-real-ground-restoration';
  await exposed(true);
  assert.equal(await ref.inputValue(),'shm-bob');
  await ref.press('Home');
  await latest(p,()=>document.querySelector('[data-testid="select-reference-frame"]')?.value==='ground'&&
    !!window.__pfM11Follow.peek()&&!window.__pfM11Follow.peek()?.lock);
  await exposed(false);
  row.restored=await capture(p,row,'ground-restored');
  row.world=verifyWorld(ground,follow,row.restored);
  row.interactions=(await journal(p)).slice(inputsStart);
  trustedInputs(row.interactions);
  row.worldStatus='PASS_SIGNED_ACTUAL_REFERENCE_AND_PAUSED_GROUND_RESTORE';
  assert.equal(row.cardHold,undefined,row.cardHold);
  row.phase='complete';
}

function fixtures(){
  const log=[
    {type:'click',id:'btn-tools-menu',trusted:true},
    {type:'keydown',id:'select-reference-frame',key:'ArrowDown',trusted:true},
    {type:'change',id:'select-reference-frame',value:'shm-bob',trusted:true},
    {type:'click',id:'btn-tools-menu',trusted:true},{type:'click',id:'btn-tools-menu',trusted:true},
    {type:'keydown',id:'select-reference-frame',key:'Home',trusted:true},
    {type:'change',id:'select-reference-frame',value:'ground',trusted:true},
    {type:'click',id:'btn-tools-menu',trusted:true}
  ];
  trustedInputs(log);
  assert.throws(()=>trustedInputs(log.filter(e=>e.key!=='Home')));
  assert.throws(()=>trustedInputs(log.map(e=>e.key==='Home'?{...e,trusted:false}:e)));
  assert.throws(()=>trustedInputs([...log,{id:'btn-play-pause'}]));
  const P=147.84,bobX=542.08;
  const allowed=bobX-2*P*L*Math.sin(rad)-.08*P-2;
  assert.ok(allowed-198.2784-2>20);
  for(let th=-60;th<=60;th++)for(let ph=-60;ph<=60;ph++){
    const ghostX=bobX+P*L*(Math.sin(ph*Math.PI/180)-Math.sin(th*Math.PI/180));
    assert.ok(ghostX-.08*P-2>=allowed-1e-9);
  }
  assert.equal(gap({left:12,right:198,top:72,bottom:216},{left:12,right:260,top:10,bottom:32}),40);
  assert.throws(()=>pngDimensions(Buffer.alloc(33)));
  console.log('M11 Bob-follow pure fixtures: 14641 full-sweep angle pairs + trust/layout/PNG checks; no browser executed.');
}
async function main(){
  const report={source,scope,reuse,verdict:'NOT_RUN',rows:[],
    limits:['One chalkboard 1280×720 DPR1 workbench at t=0. No Play, step, refitted scene, simulated clock, or native motion replay.',
      'Only this normalized card/lock badge lane. Left separation uses the conservative complete motion envelope, not a claim that the full follow apparatus fits every phase.',
      'No all-device, projector, other scenes, all-size, ground Story/direct rerun, or strict qualification claim.']};
  fs.mkdirSync(out,{recursive:true});
  const row={files:[],errors:[],external:[],phase:'prove-exact-build'};
  report.rows.push(row);
  let browser,server,p;
  try {
    Object.assign(report,proveBuild());
    const {startDistServer,launchBrowser}=await import('./visual-audit.mjs');
    const host=await startDistServer();server=host.server;
    browser=await launchBrowser();report.browser=browser.version();
    p=await browser.newPage({viewport:{width:1280,height:720},deviceScaleFactor:1,locale:'zh-CN',serviceWorkers:'block'});
    p.setDefaultTimeout(10000);
    await open(p,host,row);
    await oneCase(p,row);
    assert.deepEqual(row.errors,[]);assert.deepEqual(row.external,[]);
    report.verdict='PASS_SCOPED_M11_BOB_FOLLOW_CARD_PAUSED_ONLY';
  }catch(e){
    report.failure=String(e.stack??e);report.verdict='HOLD_OR_NOT_RUN';process.exitCode=1;
    if(p&&!p.isClosed()) {
      row.diagnostic=await peek(p).catch(()=>null);
      if(!row.follow)await nativeImage(p,row,'actual-native-hold').catch(()=>{});
    }
  }finally{
    for(const key of ['ground','follow','restored'])if(row[key])delete row[key].bytes;
    if(p&&!p.isClosed())row.inputs=await journal(p).catch(()=>[]);
    fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(report,null,2)+'\n');
    console.log(JSON.stringify({scope,verdict:report.verdict,phase:row.phase,card:row.cardStatus,world:row.worldStatus,failure:report.failure}));
    if(browser)await browser.close();
    if(server)await new Promise(resolve=>server.close(resolve));
  }
}
if(process.argv.includes('--self-test'))fixtures();
else await main();
