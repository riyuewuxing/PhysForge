import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';

const model='mech-shm-resonance',source='0b99acd6282d0745375df7cdf2f63b7459c6c9af';
const spec={id:'large-angle-nonisochronous',angle:60,L:1.2};
const first='small-angle-pendulum-reference';
const oldRun={id:47250543868,commit:'8866bc8b6ebe7456d011d038d63016704b53a3e1',
  source,scope:'previous actual 2°/60° native single-cycle motion; reference/drag/Story not closed',
  artifacts:[
    {preset:first,id:15800365967,sha256:'22e0037127cc80fbe84db26953ffdbe1c73ab074c27b93ce990d18116498787c'},
    {preset:spec.id,id:15801660028,sha256:'3718125e104c9f5525e2a8183b32cea7ca7626f10f0a189e0b0438df8143e08d'}
  ]};
const scope=process.env.PF_M11_F_SCOPE,scopes=['reference-and-angle','compact-story'];
const out='artifacts/requalification-m11-f-controls',dist='apps/web/dist',stamp='t02-build-provenance.json';
const pinFile='scripts/requalification-m11-f-build-pin.json',exactPinSha='161faea1beda447ae4fe8029b188ecce940fb1c9f53665171ba1cbee49d60390';

const hash=b=>createHash('sha256').update(b).digest('hex');
const git=(...a)=>execFileSync('git',a,{encoding:'utf8'}).trim();
const env=(k,re)=>{const v=process.env[k];assert.ok(v&&re.test(v),'Fail-closed missing/invalid '+k);return v;};
const near=(a,b,tol,why)=>assert.ok(Number.isFinite(a)&&Number.isFinite(b)&&Math.abs(a-b)<=tol,why+': '+a+' vs '+b);
function proveBuild(){
  const verifiedPin=JSON.parse(fs.readFileSync(pinFile,'utf8'));
  assert.equal(hash(fs.readFileSync(pinFile)),exactPinSha,'Expected byte-identical M11 motion build and font pins');
  const product={source:env('PF_M11_PRODUCT_SHA',/^[0-9a-f]{40}$/),run:env('PF_M11_BUILD_RUN_ID',/^[1-9]\d{5,}$/),
    artifact:env('PF_M11_DIST_ARTIFACT_ID',/^[1-9]\d{5,}$/),zipSha256:env('PF_M11_DIST_ZIP_SHA256',/^[0-9a-f]{64}$/),
    distSha256:env('PF_M11_DIST_TREE_SHA256',/^[0-9a-f]{64}$/),indexSha256:env('PF_M11_INDEX_SHA256',/^[0-9a-f]{64}$/),
    stampSha256:env('PF_M11_STAMP_SHA256',/^[0-9a-f]{64}$/)};
  const head=git('rev-parse','HEAD');assert.equal(product.source,source,'Not the requested exact M11 product');
  assert.equal(git('merge-base',source,head),source,'The product is not a harness ancestor');
  assert.ok(git('diff','--name-only',source,head).split('\n').filter(Boolean).every(n=>/^(scripts\/|docs\/|\.github\/workflows\/)/.test(n)),
    'Product drifted after the exact build');
  for(const f of ['requalification-m11-f-controls.mjs','visual-audit.mjs','presentation-renderer-audit.mjs']){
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
  return {head,product,pins:verifiedPin};
}

function install(){
  const test=id=>document.querySelector('[data-testid="'+id+'"]'),canvas=()=>test('simulation-canvas');
  const transport=()=>(test('fullscreen-controls')||test('topbar'))?.querySelector('[data-testid="btn-play-pause"]');
  const play=()=>transport()?.getAttribute('aria-label');
  const rect=e=>e?.getBoundingClientRect().toJSON()??null,frames=new WeakMap(),events=[],inputs=[];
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
      reference:p.reference,referencePoint:p.referencePoint,projection:p.projection,texts:p.texts,
      chrome:Object.fromEntries(['fullscreen-title','fullscreen-formula','fullscreen-controls','story-hud','story-caption','right-control-panel','floating-scope-dock']
        .map(id=>[id,rect(test(id))]).filter(([,b])=>b&&b.width>0&&b.height>0))};
  }
  window.__pfM11F={peek,events,inputs};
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


const get=(p,id)=>p.getByTestId(id);
const peek=p=>p.evaluate(()=>window.__pfM11F.peek());
const journal=p=>p.evaluate(()=>window.__pfM11F.inputs.slice());
const settle=p=>p.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);});
const latest=(p,fn,arg)=>p.waitForFunction(fn,arg,{timeout:8000});
async function repaint(p,f){
  await latest(p,n=>window.__pfM11F.peek()?.serial>n,f.serial);await settle(p);
  return peek(p);
}
function zero(f,a=spec.angle) {
  assert.ok(f&&f.play==='运行'&&f.state.mode==='pendulum-compare','Expected actual paused pendulum');
  assert.equal(f.state.t,0);
  assert.equal(f.state.initialAngleDeg,a);
  near(f.state.thetaDeg,a,1e-7,'Paused physical angle');
  near(f.state.omega,0,1e-8,'Paused release angular velocity');
}
function trustedClick(log,id,label){
  assert.ok(log.some(e=>e.type==='click'&&e.trusted&&(id?e.id===id:e.label===label)),'No trusted click: '+(id??label));
}
function trustedChoice(log,id,key,value){
  assert.ok(log.some(e=>e.type==='keydown'&&e.trusted&&e.id===id&&e.key===key),'No trusted navigation: '+id+' '+key);
  assert.ok(log.some(e=>(e.type==='change'||e.type==='input')&&e.trusted&&e.id===id&&e.value===value),
    'No browser-native select value receipt: '+id+' '+value);
}
function verifyReference(home,follow,restored){
  for(const f of [home,follow,restored])zero(f);
  assert.deepEqual(follow.state,home.state);
  assert.deepEqual(restored.state,home.state);
  assert.deepEqual(follow.size,home.size);
  assert.deepEqual(restored.size,home.size);
  const dx=home.pivot.x-home.bob.x,dy=home.pivot.y-home.bob.y;
  assert.ok(Math.hypot(dx,dy)>20,'Reference shift must differ measurably');
  for(const key of ['bob','pivot']){
    near(follow[key].x-home[key].x,dx,2.2,key+' world-origin x translation');
    near(follow[key].y-home[key].y,dy,2.2,key+' world-origin y translation');
    near(length(restored[key],home[key]),0,2.2,key+' restore without changing the camera');
  }
  near(length(follow.bob,follow.pivot),length(home.bob,home.pivot),1,'Reference-only rod length');
  near(follow.card.left-home.card.left,dx,2.2,'Reference-circle card translation x');
  near(follow.card.top-home.card.top,dy,2.2,'Reference-circle card translation y');
  return {observedBobShift:[follow.bob.x-home.bob.x,follow.bob.y-home.bob.y],expectedBobShift:[dx,dy]};
}
function verifyDrag(events,pos,to){
  assert.ok(events.length>=3&&events.every(e=>e.trusted),'Trusted pointer sequence missing');
  const [down,...sequence]=events,up=sequence.at(-1);
  assert.equal(down.type,'pointerdown');assert.equal(down.button,0);assert.equal(up.type,'pointerup');
  assert.ok(events.every(e=>e.id===down.id)&&!events.some(e=>e.type==='pointercancel'));
  near(Math.hypot(down.x-pos[0],down.y-pos[1]),0,2,'Pressed real painted handle position');
  assert.ok(sequence.some(e=>e.type==='pointermove'&&e.captured&&(e.buttons&1)&&Math.hypot(e.x-to[0],e.y-to[1])<=2),
    'Pressed, captured native move must reach the actual target');
  near(Math.hypot(up.x-to[0],up.y-to[1]),0,2,'Pointer released at target');
}
async function shot(p,row,name){
  const {width:w,height:h}=p.viewportSize(),dpr=await p.evaluate(()=>devicePixelRatio);
  const bytes=await p.screenshot({scale:'device'});
  assert.equal(bytes.subarray(0,8).toString('hex'),'89504e470d0a1a0a');
  assert.deepEqual([bytes.readUInt32BE(16),bytes.readUInt32BE(20)],[w*dpr,h*dpr]);
  const file=scope+'--'+name+'.png';
  fs.writeFileSync(path.join(out,file),bytes);
  const f={file,sha256:hash(bytes),bytes:bytes.length,viewport:[w,h,dpr]};row.files.push(f);return f;
}
async function open(p,host,row){
  p.on('pageerror',e=>row.pageErrors.push(String(e)));
  await p.route('**/*',r=>{
    const u=new URL(r.request().url());
    if(u.origin===host.origin||u.protocol==='blob:'||u.protocol==='data:')return r.continue();
    row.external.push(u.origin+u.pathname);return r.abort();
  });
  await p.addInitScript(install);
  await p.goto(host.origin+'/PhysForge/?model='+model,{waitUntil:'domcontentloaded'});
  await latest(p,()=>window.__pfM11F.peek()?.state.mode==='pendulum-compare');
  if(await p.locator('html').getAttribute('data-theme')!=='chalkboard'){
    const menu=get(p,'btn-tools-menu');await menu.click();await get(p,'btn-theme').click();
    await latest(p,()=>document.documentElement.dataset.theme==='chalkboard');
    if(await menu.getAttribute('aria-expanded')==='true')await menu.click();
  }
  await settle(p);
}
async function chooseSixty(p){
  const pick=get(p,'preset-select');
  await pick.waitFor({state:'visible'});
  assert.deepEqual(await pick.locator('option').evaluateAll(o=>o.filter(v=>v.value).slice(0,2).map(v=>v.value)),[first,spec.id]);
  const selected=await pick.inputValue();
  if(selected!==first){
    // Direct drag clears activePresetId and inserts a leading custom entry.
    // Navigate away from that entry, never pretend a reset reloads the preset.
    await pick.press(selected===''?'ArrowDown':'Home');
    await latest(p,id=>document.querySelector('[data-testid="preset-select"]')?.value===id,first);
  }
  const start=(await journal(p)).length;
  await pick.press('ArrowDown');
  await latest(p,id=>document.querySelector('[data-testid="preset-select"]')?.value===id&&
    window.__pfM11F.peek()?.state.initialAngleDeg===60&&window.__pfM11F.peek()?.state.t===0,spec.id);
  await settle(p);
  trustedChoice((await journal(p)).slice(start),'preset-select','ArrowDown',spec.id);
  const f=await peek(p);zero(f);return f;
}
async function full(p){
  const before=await peek(p),btn=get(p,'btn-fullscreen-speech');
  await btn.click();await get(p,'fullscreen-controls').waitFor({state:'visible'});
  return repaint(p,before);
}
async function exitFull(p){
  const before=await peek(p);
  await get(p,'btn-exit-fullscreen-speech').click();await get(p,'fullscreen-controls').waitFor({state:'hidden'});
  return repaint(p,before);
}
async function referenceWitness(p,row){
  row.phase='open-real-tools-menu';
  const menu=get(p,'tools-menu'),btn=get(p,'btn-tools-menu'),ref=menu.getByTestId('select-reference-frame');
  assert.equal(await btn.getAttribute('aria-expanded'),'false');
  await btn.click();await menu.waitFor({state:'visible'});await ref.waitFor({state:'visible'});
  assert.equal(await btn.getAttribute('aria-expanded'),'true');
  assert.deepEqual(await ref.locator('option').evaluateAll(o=>o.map(v=>[v.value,v.textContent])),[
    ['ground','地面参考系'],['shm-bob','摆球随动参考系']
  ]);
  assert.equal(await ref.inputValue(),'ground');
  const home=await peek(p);zero(home);
  row.reference={home,menu:await shot(p,row,'tools-ground')};
  const start=(await journal(p)).length;
  row.phase='actual-ground-to-bob-reference';
  await ref.press('ArrowDown');
  await latest(p,()=>document.querySelector('[data-testid="select-reference-frame"]')?.value==='shm-bob');
  const follow=await repaint(p,home);
  Object.assign(row.reference,{follow,bobReference:await shot(p,row,'tools-bob-reference')});
  row.phase='actual-bob-to-ground-reference';
  await ref.press('Home');
  await latest(p,()=>document.querySelector('[data-testid="select-reference-frame"]')?.value==='ground');
  const restored=await repaint(p,follow);
  row.reference.restored=restored;
  await btn.click();await menu.waitFor({state:'hidden'});
  assert.equal(await btn.getAttribute('aria-expanded'),'false');
  row.reference.restoredImage=await shot(p,row,'tools-closed-ground-restored');
  const log=await journal(p);
  trustedClick(log,'btn-tools-menu');
  trustedChoice(log.slice(start),'select-reference-frame','ArrowDown','shm-bob');
  trustedChoice(log.slice(start),'select-reference-frame','Home','ground');
  row.reference.translation=verifyReference(home,follow,restored);
  row.reference.status='PASS_REFERENCE_TRANSLATION_AND_RESTORE_ONLY';
}
async function angleWitness(p,row){
  row.phase='actual-angle-handle-hover';
  const initial=await full(p);zero(initial);
  assert.deepEqual(initial.viewport,[1280,720,1]);
  const target=47,rad=target*Math.PI/180,l=length(initial.pivot,initial.bob);
  const css=(x,y)=>[initial.canvas.left+x*initial.canvas.width/initial.size[0],
    initial.canvas.top+y*initial.canvas.height/initial.size[1]];
  const pos=css(initial.bob.x,initial.bob.y),to=css(initial.pivot.x+l*Math.sin(rad),initial.pivot.y+l*Math.cos(rad));
  assert.ok(Math.hypot(pos[0]-to[0],pos[1]-to[1])>24);
  assert.equal(await p.evaluate(([x,y])=>document.elementFromPoint(x,y)?.dataset?.testid,pos),'simulation-canvas');
  await p.mouse.move(...pos);
  await latest(p,()=>getComputedStyle(document.querySelector('[data-testid="simulation-canvas"]')).cursor==='pointer');
  const hover=await repaint(p,initial);zero(hover);
  assert.equal(hover.texts.handle?.text,'θ₀=60°');
  assert.deepEqual(hover.state,initial.state);
  row.angle={target,pos,to,initial,hover,hoverImage:await shot(p,row,'actual-angle-handle-60deg-hover')};
  const offset=await p.evaluate(()=>window.__pfM11F.events.length);
  row.phase='trusted-native-angle-pointer-drag';
  await p.mouse.down();await p.mouse.move(...to);await p.mouse.up();
  await latest(p,n=>{const f=window.__pfM11F.peek();return f?.state.t===0&&f.state.initialAngleDeg===n;},target);
  await settle(p);
  const after=await peek(p),events=await p.evaluate(n=>window.__pfM11F.events.slice(n),offset);
  Object.assign(row.angle,{after,events,afterImage:await shot(p,row,'actual-handle-paused-47deg')});
  zero(after,target);verifyDrag(events,pos,to);
  assert.equal(after.texts.handle?.text,'θ₀=47°');
  try {row.angle.geometry=measured(after,{...spec,angle:target},{layout:true});}
  catch(e){row.angle.geometryHold=String(e);}
  row.phase='actual-named-preset-restore';
  await exitFull(p);
  const restored=await chooseSixty(p);
  const named=await full(p);
  zero(named);assert.deepEqual(named.state,initial.state);
  near(length(named.bob,initial.bob),0,2.2,'Named preset returns to the same physical screen pose');
  Object.assign(row.angle,{restored,named,restoredImage:await shot(p,row,'named-preset-restored-60deg')});
  row.angle.status='PASS_TRUE_INITIAL_ANGLE_DRAG_AND_NAMED_PRESET_RESTORE_ONLY';
  assert.equal(row.angle.geometryHold,undefined,row.angle.geometryHold);
}
async function storyWitness(p,row){
  row.phase='actual-native-story-entry';
  await full(p);
  const toggle=get(p,'btn-toggle-story'),hud=get(p,'story-hud'),caption=get(p,'story-caption');
  assert.ok(await toggle.isEnabled());
  await toggle.click();await hud.waitFor({state:'visible'});
  await latest(p,()=>document.querySelector('[data-testid="story-hud"] button[aria-current="step"]')?.getAttribute('aria-label')?.startsWith('第 1 镜：'));
  const named=hud.getByRole('button',{name:'第 2 镜：大角度非线性摆 vs 谐振幽灵摆 (60°)',exact:true});
  row.phase='actual-named-compact-60deg-story';
  assert.notEqual(await named.getAttribute('aria-current'),'step');
  await named.click();
  await latest(p,()=>{const f=window.__pfM11F.peek();const step=document.querySelector('[data-testid="story-hud"] button[aria-current="step"]');
    return f?.state.t===0&&f.state.initialAngleDeg===60&&step?.getAttribute('aria-label')?.startsWith('第 2 镜：');
  });
  await settle(p);
  const f=await peek(p),captionText=await caption.innerText();
  row.story={before:f,caption:captionText,beforeImage:await shot(p,row,'actual-story-beat-60deg')};
  zero(f);assert.deepEqual(f.viewport,[1024,576,2]);
  assert.equal(captionText,'大角度非线性摆 vs 谐振幽灵摆 (60°)');
  assert.equal(await named.getAttribute('aria-current'),'step');
  assert.match(await get(p,'story-progress').innerText(),/^2\/\d+$/);
  try{
    assert.ok(f.chrome['fullscreen-formula']&&f.chrome['story-hud']&&f.chrome['story-caption']&&f.chrome['fullscreen-controls'],
      'Expected compact docked formula, caption and transport');
    row.story.layout=measured(f,spec,{layout:true});
    for(const label of ['card','amplitude','projection'])assert.ok(f.texts[label]?.ink,'Actual rendered reference label '+label);
    assert.ok(!(await caption.evaluate(e=>e.scrollWidth>e.clientWidth+1||e.scrollHeight>e.clientHeight+1)),
      'The native compact Story caption is clipped');
    row.story.layoutStatus='PASS_THIS_PAUSED_NATIVE_COMPACT_GEOMETRY_ONLY';
  }catch(e){row.story.layoutError=String(e);row.story.layoutStatus='HOLD_REVIEW_NATIVE_ORIGINAL';}
  row.phase='actual-story-blackout-reveal';
  await get(p,'btn-stage-blackout').click();
  const overlay=get(p,'story-blackout');await overlay.waitFor({state:'visible'});
  assert.equal(await hud.evaluate(e=>e.inert),true);
  assert.equal(await get(p,'fullscreen-controls').evaluate(e=>e.inert),true);
  row.story.blackoutImage=await shot(p,row,'actual-story-blackout');
  assert.deepEqual((await peek(p)).state,f.state);
  await overlay.getByRole('button',{name:'解除黑屏',exact:true}).click();await overlay.waitFor({state:'hidden'});
  await settle(p);
  assert.equal(await hud.evaluate(e=>e.inert),false);
  assert.equal(await named.getAttribute('aria-current'),'step');
  const revealed=await peek(p);zero(revealed);assert.deepEqual(revealed.state,f.state);
  row.story.revealed=revealed;row.story.revealImage=await shot(p,row,'actual-story-revealed');
  row.phase='actual-story-to-fullscreen-to-workbench';
  await toggle.click();await hud.waitFor({state:'hidden'});
  const exited=await exitFull(p);zero(exited);assert.deepEqual(exited.state,f.state);
  row.story.exit=exited;row.story.exitImage=await shot(p,row,'actual-exit-to-workbench');
  const log=await journal(p);
  for(const id of ['btn-fullscreen-speech','btn-toggle-story','btn-stage-blackout','btn-exit-fullscreen-speech'])trustedClick(log,id);
  trustedClick(log,null,'第 2 镜：大角度非线性摆 vs 谐振幽灵摆 (60°)');
  trustedClick(log,null,'解除黑屏');
  row.story.transitionStatus='PASS_NATIVE_COMPACT_STORY_CONTROLS_AND_PAUSED_RESTORE_ONLY';
  assert.equal(row.story.layoutError,undefined,row.story.layoutError);
}

function selfTest(){
  const f={play:'运行',size:[1280,720],state:{t:0,mode:'pendulum-compare',initialAngleDeg:60,thetaDeg:60,omega:0},
    pivot:{x:400,y:100},bob:{x:500,y:200},card:{left:600,top:100}};
  const g={...f,pivot:{x:300,y:0},bob:{x:400,y:100},card:{left:500,top:0}};
  assert.deepEqual(verifyReference(f,g,f).observedBobShift,[-100,-100]);
  assert.throws(()=>verifyReference(f,f,f));
  assert.throws(()=>verifyReference(f,{...g,state:{...g.state,t:.0167}},f));
  assert.throws(()=>verifyReference(f,{...g,bob:{x:402,y:109}},f));
  assert.throws(()=>verifyReference(f,g,{...f,pivot:{x:410,y:101}}));
  const pos=[12,22],to=[30,47],events=[
    {type:'pointerdown',button:0,buttons:1,id:2,trusted:true,x:12,y:22},
    {type:'pointermove',buttons:1,id:2,trusted:true,captured:true,x:30,y:47},
    {type:'pointerup',buttons:0,id:2,trusted:true,x:30,y:47}
  ];
  verifyDrag(events,pos,to);
  assert.throws(()=>verifyDrag(events.map(e=>({...e,trusted:false})),pos,to));
  assert.throws(()=>verifyDrag(events.map(e=>({...e,captured:false})),pos,to));
  assert.throws(()=>verifyDrag(events,pos,[41,47]));
  const key={type:'keydown',id:'select-reference-frame',key:'ArrowDown',trusted:true};
  const change={type:'change',id:'select-reference-frame',value:'shm-bob',trusted:true};
  trustedChoice([key,change],'select-reference-frame','ArrowDown','shm-bob');
  assert.throws(()=>trustedChoice([key,{...change,trusted:false}],'select-reference-frame','ArrowDown','shm-bob'));
  assert.throws(()=>trustedChoice([key,change],'select-reference-frame','Home','ground'));
  console.log('M11 paused F witness pure fixtures: 12 verified; browser not run.');
}

async function main(){
  const report={source,scope,preset:spec.id,oldRun,verdict:'NOT_RUN',rows:[],errors:[],
    limits:['No Play, physics stepping, timing replay, recorder, or capture of a native continuous cycle.',
      'Reuses actual M11 run 47250543868 for both prior full-cycle witnesses; no strict, all-combinations, projector, or hardware claim.',
      'Separate compact Story and reference/angle jobs; native browser Chrome screenshots and reported CSS geometry are scoped.']};
  fs.mkdirSync(out,{recursive:true});
  let browser,server;
  try {
    assert.ok(scopes.includes(scope),'Set exactly one allowed paused M11 witness');
    Object.assign(report,proveBuild());
    const {launchBrowser,startDistServer}=await import('./visual-audit.mjs');
    const host=await startDistServer();server=host.server;
    browser=await launchBrowser();report.browser=browser.version();
    const row={phase:'load-pinned-product',files:[],external:[],pageErrors:[],sessions:[],holds:[]};report.rows.push(row);
    const newPage=async s=>{
      const compact=s==='compact-story',p=await browser.newPage({viewport:compact?{width:1024,height:576}:{width:1280,height:720},
        deviceScaleFactor:compact?2:1,locale:'zh-CN',serviceWorkers:'block'});
      p.setDefaultTimeout(8000);return p;
    };
    async function witness(key,p,exercise){
      try {await exercise();}
      catch(e){
        row.holds.push({case:key,phase:row.phase,error:String(e.stack??e)});
        if(await get(p,'simulation-canvas').isVisible())await shot(p,row,'native-hold-'+key).catch(()=>{});
      }finally {
        const log=await journal(p).catch(()=>[]);
        row.sessions.push({case:key,inputs:log,last:await peek(p).catch(()=>null)});
        await p.close();
      }
    }
    if(scope==='compact-story'){
      const p=await newPage(scope); await witness('compact-story',p,async()=>{await open(p,host,row);await storyWitness(p,row);});
    }else {
      // Independent fresh angle setup: never hides a measured reference hold,
      // and avoids a failed follow-frame perturbing the drag anchor.
      const p=await newPage(scope);await witness('reference',p,async()=>{await open(p,host,row);await chooseSixty(p);await referenceWitness(p,row);});
      const d=await newPage(scope);await witness('angle',d,async()=>{await open(d,host,row);await chooseSixty(d);await angleWitness(d,row);});
    }
    for(const s of row.sessions)assert.ok(!s.inputs.some(e=>e.id==='btn-play-pause'||e.id==='btn-step'),
      'Paused F witness attempted running or stepping');
    assert.deepEqual(row.pageErrors,[]);assert.deepEqual(row.external,[]);
    assert.deepEqual(row.holds,[],'One or more scoped paused M11 F holds');
    row.phase='complete';
    report.verdict='PASS_THIS_PAUSED_M11_F_WITNESS_ONLY';
  }catch(e){report.errors.push(String(e.stack??e));report.verdict='HOLD_OR_NOT_RUN';process.exitCode=1;}
  finally {
    fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(report,null,2)+'\n');
    console.log(JSON.stringify({scope,verdict:report.verdict,rows:report.rows.map(r=>({phase:r.phase,holds:r.holds})),errors:report.errors}));
    if(browser)await browser.close();
    if(server)await new Promise(resolve=>server.close(resolve));
  }
}
if(process.argv.includes('--self-test'))selfTest();
else await main();
