import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {launchBrowser,startDistServer} from './visual-audit.mjs';

// Two B4 tabletop sphere presets only. Sampled wall brackets are not exact
// solver contact times; e=0 does not impose a permanent sticking constraint.
const model='builder-mechanics-lab',scenario='elastic-collision';
const presets=[{id:'elastic-equal-mass',mass2:1,restitution:1},{id:'inelastic-collision',mass2:2,restitution:0}];
const compact={width:1280,height:720},wide={width:3840,height:2160};
const script='scripts/requalification-b4-collision-compact-exact.mjs',helper='scripts/visual-audit.mjs';
const scope=process.env.V4_B4_COLLISION_SCOPE??'compact-exact';
assert.ok(['compact-exact','wall-labels'].includes(scope),'Unknown B4 collision proof scope: '+scope);
const wallLabels=scope==='wall-labels';
const out='artifacts/requalification-b4-collision-'+scope,dist='apps/web/dist';
const hash=b=>createHash('sha256').update(b).digest('hex');
const git=args=>execFileSync('git',args,{encoding:'utf8'}).trim();
const near=(actual,expected,tolerance,label)=>assert.ok(
  Number.isFinite(actual)&&Math.abs(actual-expected)<=tolerance,
  label+': actual '+actual+', expected '+expected+' ± '+tolerance
);

function checkedBuild(){
  const source=git(['rev-parse','HEAD']),product=process.env.PHYSFORGE_PRODUCT_SHA??'';
  const run=process.env.PHYSFORGE_PRODUCT_BUILD_RUN??'';
  const declared=process.env.PHYSFORGE_PRODUCT_DIST_SHA256,alias=process.env.PHYSFORGE_DIST_SHA256;
  const expected=declared??alias??'';
  assert.match(product,/^[0-9a-f]{40}$/,'Pin the exact product revision');
  assert.match(run,/^\d+$/,'Pin the exact product build run');
  assert.match(expected,/^[0-9a-f]{64}$/,'Pin the extracted product tree SHA-256');
  if(declared&&alias)assert.equal(declared,alias,'Conflicting dist digest variables');
  for(const file of [script,helper])assert.deepEqual(fs.readFileSync(file),
    execFileSync('git',['show',source+':'+file]),file+' must match the committed bytes');
  assert.equal(git(['merge-base',product,source]),product,'Product must be an ancestor of this harness');
  assert.ok(git(['diff','--name-only',product,source]).split('\n').filter(Boolean)
    .every(file=>/^(scripts\/|docs\/|\.github\/workflows\/)/.test(file)),'Product changed after the pinned dist');
  const build=JSON.parse(fs.readFileSync(path.join(dist,'t02-build-provenance.json'),'utf8'));
  const files=p=>fs.readdirSync(p,{withFileTypes:true}).sort((a,b)=>a.name<b.name?-1:a.name>b.name?1:0).flatMap(entry=>{
    const file=path.join(p,entry.name);
    return entry.isDirectory()?files(file):entry.name==='t02-build-provenance.json'?[]:[[path.relative(dist,file),hash(fs.readFileSync(file))]];
  });
  assert.equal(build.source,product);assert.equal(build.run,run);assert.equal(build.distSha256,expected);
  assert.equal(hash(JSON.stringify(files(dist))),expected,'Dist tree mismatch');
  assert.equal(hash(fs.readFileSync(path.join(dist,'index.html'))),build.indexSha256,'Index HTML mismatch');
  return {source,product,build,scriptSha256:hash(fs.readFileSync(script))};
}

// Shared in Node analysis and the passive browser capture. Derive horizontal
// world positions from actual full wall strokes and both filled spheres.
function geometry(v){
  const walls=v.paint.bodies.filter(b=>b.kind==='rect'&&b.color==='metal'&&(b.b-b.u)>3*(b.r-b.l))
    .sort((a,b)=>a.l-b.l);
  const circles=['blue','pink'].map(color=>v.paint.bodies.filter(b=>b.kind==='disc'&&b.color===color&&b.rx>14));
  if(walls.length!==2||circles.some(c=>c.length!==1))throw Error('Expected two full barrier plates and two painted sphere fills');
  const [left,right]=walls,balls=circles.map(c=>c[0]);
  const a=(left.l+left.r)/2,b=(right.l+right.r)/2;
  const ppm=(b-a)/7.6,origin=(a+b)/2;
  if(!(ppm>0))throw Error('Could not calibrate the actual wall-to-wall geometry');
  return {left,right,balls,ppm,x:balls.map(q=>(q.cx-origin)/ppm),
    betweenM:(balls[1].l-balls[0].r)/ppm,rightGapM:(right.l-balls[1].r)/ppm};
}

function wallResponse(vx,incident,restitution){
  return restitution===1?vx<-.25*incident:Math.abs(vx)<.45*incident;
}

function installPaintProbe(g,wallChanged,labelsOnly){
  const get=id=>document.querySelector('[data-testid="'+id+'"]');
  const canvas=()=>get('simulation-canvas');
  const proto=CanvasRenderingContext2D.prototype,paints=new WeakMap();
  const native={};
  const allowed=['elastic-equal-mass','inelastic-collision'].includes(new URLSearchParams(location.search).get('preset'));
  const relevant=c=>allowed&&c?.dataset?.testid==='simulation-canvas'&&get('app-shell')?.dataset.modelId==='builder-mechanics-lab';
  const colors=new Map([['#38bdf8','blue'],['#f472b6','pink'],['#475569','metal']]);
  let hookError=null,pointer=null;
  if(labelsOnly)window.addEventListener('pointermove',e=>{
    if(e.target===canvas())pointer={x:e.clientX,y:e.clientY,type:e.pointerType,trusted:e.isTrusted,buttons:e.buttons};
  },{capture:true});
  for(const name of ['beginPath','arc','fill','fillRect','fillText',...(labelsOnly?['roundRect']:[])]){
    native[name]=proto[name];
    proto[name]=function(...args){
      const result=native[name].apply(this,args);
      try{
        const c=this.canvas;
        if(!relevant(c))return result;
        const [x,y,w,h]=args,m=this.getTransform();
        const pt=(a,b)=>[m.a*a+m.c*b+m.e,m.b*a+m.d*b+m.f];
        const box=ps=>({l:Math.min(...ps.map(p=>p[0])),r:Math.max(...ps.map(p=>p[0])),
          u:Math.min(...ps.map(p=>p[1])),b:Math.max(...ps.map(p=>p[1]))});
        if(name==='fillRect'&&x===0&&y===0&&Math.abs(w*m.a-c.width)<2&&Math.abs(h*m.d-c.height)<2){
          paints.set(c,{bodies:[],labels:[],arc:null});return result;
        }
        const p=paints.get(c);
        if(!p)return result;
        const fill=typeof this.fillStyle==='string'?this.fillStyle.toLowerCase():null;
        const color=colors.get(fill);
        const adjacentCard=p.lastCard;
        if(labelsOnly)p.lastCard=null;
        if(name==='beginPath'){p.arc=null;if(labelsOnly)p.round=null;}
        if(labelsOnly&&name==='roundRect'){
          p.round=box([pt(x,y),pt(x+w,y),pt(x,y+h),pt(x+w,y+h)]);
        }
        if(labelsOnly&&name==='fill'&&p.round&&/^rgba\(11,\s*15,\s*23,\s*0\.90*\)$/.test(fill??'')){
          p.lastCard={...p.round,fill};
        }
        if(name==='arc'&&Math.abs(h)<1e-8&&Math.abs(args[4]-2*Math.PI)<1e-8){
          const [cx,cy]=pt(x,y),rx=w*Math.hypot(m.a,m.c),ry=w*Math.hypot(m.b,m.d);
          p.arc={kind:'disc',cx,cy,rx,ry,l:cx-rx,r:cx+rx,u:cy-ry,b:cy+ry};
        }
        if(name==='fill'&&color&&p.arc)p.bodies.push({color,...p.arc});
        if(name==='fillRect'&&color==='metal')p.bodies.push({kind:'rect',color,...box([pt(x,y),pt(x+w,y),pt(x,y+h),pt(x+w,y+h)])});
        if(name==='fillText'&&typeof x==='string'&&/^(球[12]\b|m₂=|引擎状态：)/u.test(x)){
          const info=this.measureText(x),velocity=/vₓ=([-−]?\d+(?:\.\d+)?)\s*m\/s/u.exec(x)?.[1];
          const left=y-info.actualBoundingBoxLeft,right=y+info.actualBoundingBoxRight;
          const top=w-info.actualBoundingBoxAscent,bottom=w+info.actualBoundingBoxDescent;
          p.labels.push({text:x,font:this.font,...(velocity===undefined?{}:{velocity:Number(velocity.replace('−','-'))}),
            ...box([pt(left,top),pt(right,top),pt(left,bottom),pt(right,bottom)]),
            ...(labelsOnly?{fill,card:x.startsWith('m₂=')?adjacentCard??null:null}:{})});
        }
      }catch(error){hookError=String(error);}
      return result;
    };
  }
  const rect=r=>({l:r.left,r:r.right,u:r.top,b:r.bottom});
  const play=()=>get('fullscreen-controls')?.querySelector('[data-testid="btn-play-pause"]');
  function peek(){
    if(hookError)throw Error('Native Canvas observation failed: '+hookError);
    const c=canvas(),p=c&&paints.get(c);
    if(!c||!p||!c.dataset.b4Rendered)return null;
    const state=JSON.parse(c.dataset.b4Rendered);
    if(state.scenario!=='elastic-collision')return null;
    return {state,view:JSON.parse(c.dataset.b4Viewport),auto:c.dataset.b4AutoFit,viewport:[innerWidth,innerHeight],
      dpr:devicePixelRatio,backing:[c.width,c.height],canvas:rect(c.getBoundingClientRect()),
      mode:get('btn-exit-fullscreen-speech')?'fullscreen':'studio',theme:document.documentElement.dataset.theme,
      formulaLayout:get('fullscreen-formula')?.dataset.layout,
      overlays:['fullscreen-title','fullscreen-formula','fullscreen-controls','right-control-panel','floating-scope-dock','topbar']
        .map(id=>[id,get(id)]).filter(([,element])=>element?.getClientRects().length)
        .map(([id,element])=>({id,...rect(element.getBoundingClientRect())})),
      paint:{bodies:p.bodies,labels:p.labels},
      ...(labelsOnly?{pointer,cursor:c.style.cursor}:{})
    };
  }
  // Confirm colored ink on the original page canvas, within the actual glyph bounds.
  // This does not claim to segment the whole scene into text and non-text pixels.
  function pose(){
    const c=canvas(),view=peek(),ctx=c.getContext('2d');
    const raster=view.paint.labels.filter(q=>q.text.startsWith('m₂=')||Number.isFinite(q.velocity)).map(q=>{
      if(!/^#[0-9a-f]{6}$/.test(q.fill??''))return {text:q.text,pixels:0};
      const rgb=[1,3,5].map(i=>Number.parseInt(q.fill.slice(i,i+2),16));
      const l=Math.max(0,Math.floor(q.l)),r=Math.min(c.width,Math.ceil(q.r));
      const u=Math.max(0,Math.floor(q.u)),b=Math.min(c.height,Math.ceil(q.b));
      if(!(r>l&&b>u))return {text:q.text,pixels:0};
      const data=ctx.getImageData(l,u,r-l,b-u).data;
      let n=0,minX=r,maxX=l,minY=b,maxY=u;
      for(let i=0;i<data.length;i+=4){
        if(data[i+3]<220||!rgb.every((ch,j)=>Math.abs(ch-data[i+j])<=14))continue;
        const x=l+i/4%(r-l),y=u+Math.floor(i/4/(r-l));
        n++;minX=Math.min(x,minX);maxX=Math.max(x,maxX);minY=Math.min(y,minY);maxY=Math.max(y,maxY);
      }
      return {text:q.text,pixels:n,bounds:n?{l:minX,r:maxX+1,u:minY,b:maxY+1}:null};
    });
    return {view,raster,png:c.toDataURL('image/png')};
  }
  function clonePixels(src,reuse){
    const bmp=reuse??document.createElement('canvas');
    if(bmp.width!==src.width)bmp.width=src.width;
    if(bmp.height!==src.height)bmp.height=src.height;
    const ctx=bmp.getContext('2d');
    ctx.globalCompositeOperation='copy';
    ctx.drawImage(src,0,0);
    return bmp;
  }
  let run=null;
  function arm(spec){
    if(run)throw Error('A collision capture is already armed');
    const c=canvas(),v=peek();
    if(!v||v.state.t!==0||v.state.rapierActive!==1||v.mode!=='fullscreen'||v.formulaLayout!=='docked'||
      v.viewport.join('x')!=='1280x720'||v.theme!=='chalkboard')throw Error('Unbound compact collision start');
    const r={rows:[],samples:0,images:new Map(),complete:false,error:null,first:null,settled:null,inbound:null,wall:null};
    run=r;
    const capture=(name,view,pixels)=>{
      if(r.images.has(name))throw Error('Named original frame was already saved: '+name);
      r.images.set(name,{name,view,bmp:clonePixels(pixels)});
    };
    function push(view,geom){
      r.samples++;
      if(!labelsOnly)r.rows.push({...view,geometry:geom,paintWallMs:performance.now()});
    }
    let previous={view:v,bmp:labelsOnly?null:clonePixels(c),geo:g(v)};
    push(v,previous.geo);
    if(!labelsOnly)capture('initial',v,c);
    function sample(){
      if(r.complete||r.error)return;
      try{
        const f=peek(),s=f?.state,prior=previous.view.state;
        if(!f||f.mode!=='fullscreen'||f.formulaLayout!=='docked'||f.theme!=='chalkboard'||
          f.viewport.join('x')!=='1280x720'||f.backing.join('x')!==v.backing.join('x'))throw Error('Route or stage changed during live capture');
        if(s.t<prior.t)throw Error('Live time regressed');
        if(s.t===prior.t)return;
        if(s.t>6.75||r.samples>=730)throw Error('Bounded live wait ended without both collision brackets');
        const q=g(f),vx=s.secondaryVx;
        push(f,q);
        if(r.first===null&&vx>.10&&prior.secondaryVx<=.10){
          if(!labelsOnly){
            capture('last-no-visible-transfer',previous.view,previous.bmp);
            capture('first-visible-transfer',f,c);
          }
          r.first={from:prior.t,to:s.t};
        }
        if(r.first&&r.settled===null&&s.t>=r.first.to+.14){
          if(!labelsOnly)capture('isolated-after-transfer',f,c);
          r.settled=s.t;
        }
        if(r.settled!==null&&r.wall===null&&s.t>r.first.to+.36){
          // Hold a scratch copy of the last still-positive near-wall sample.
          // This isn't a named phase until a separate response is observed.
          if(vx>.74*spec.targetVx&&q.rightGapM>=-.07&&q.rightGapM<=.30)
            r.inbound={view:f,geo:q,bmp:clonePixels(c,r.inbound?.bmp)};
          if(r.inbound&&q.rightGapM>=-.10&&q.rightGapM<=.21&&wallChanged(vx,spec.targetVx,spec.restitution)){
            capture('near-right-wall-inbound',r.inbound.view,r.inbound.bmp);
            capture('first-visible-right-wall-response',f,c);
            r.wall={from:r.inbound.view.state.t,to:s.t};
          }
        }
        if(r.wall&&(labelsOnly||s.t>=r.wall.to+.17)){
          if(!labelsOnly)capture('after-right-wall',f,c);
          const button=play();
          if(button?.getAttribute('aria-label')!=='暂停')throw Error('Actual fullscreen pause control was not available');
          button.click();
          r.complete=true;
        }
        previous={view:f,geo:q,bmp:(labelsOnly||r.first)?previous.bmp:clonePixels(c,previous.bmp)};
      }catch(error){r.error=String(error);}
    }
    r.observer=new MutationObserver(sample);
    r.observer.observe(c,{attributes:true,attributeFilter:['data-b4-rendered']});
  }
  function finish(){
    if(!run)return null;
    const r=run;run=null;r.observer.disconnect();
    return {rows:r.rows,samples:r.samples,complete:r.complete,error:r.error,first:r.first,wall:r.wall,
      frames:Array.from(r.images.values(),({name,view,bmp})=>({name,view,png:bmp.toDataURL('image/png')}))};
  }
  window.__pfB4CompactCollision={peek,arm,finish,finished:()=>run?.complete||run?.error,...(labelsOnly?{pose}:{})};
}

const intersects=(a,b)=>Math.min(a.r,b.r)-Math.max(a.l,b.l)>2&&Math.min(a.b,b.b)-Math.max(a.u,b.u)>2;
const translate=(q,canvas)=>({l:canvas.l+q.l,r:canvas.l+q.r,u:canvas.u+q.u,b:canvas.u+q.b});
const finiteBox=q=>[q.l,q.r,q.u,q.b].every(Number.isFinite);
function checkPainted(view,{fullArena=false}={}){
  assert.equal(view.dpr,1);assert.equal(view.theme,'chalkboard');
  near(view.canvas.r-view.canvas.l,view.backing[0],1,'Exact native/CSS canvas width');
  near(view.canvas.b-view.canvas.u,view.backing[1],1,'Exact native/CSS canvas height');
  assert.equal(view.state.rapierActive,1);assert.equal(view.state.engineUnavailable,0);
  const arena=geometry(view),{left,right,balls,ppm}=arena;
  const expectedPpm=.24*Math.min(view.view.width,view.view.height)*view.view.scale;
  near(ppm,expectedPpm,.06,'Calibrated wall separation agrees with the fixed camera');
  for(const plate of [left,right]){
    near(plate.r-plate.l,.30*ppm,.25,'Original wall plate width');
    near(plate.b-plate.u,4*ppm,.25,'Original wall plate height');
  }
  for(const ball of balls){
    near(ball.rx*2,.5*ppm,.25,'Actual sphere diameter');
    near(ball.ry,ball.rx,.1,'No nonuniform scaling');
  }
  near(arena.x[0],view.state.primaryX,.018,'Actual painted ball 1 agrees with fresh rendered telemetry');
  const {labels}=view.paint;
  const speed=[1,2].map(i=>labels.find(l=>l.text.startsWith('球'+i+' ')&&Number.isFinite(l.velocity)));
  const handle=labels.find(l=>l.text.startsWith('m₂='));
  assert.ok(speed[0]&&speed[1]&&handle,'Missing actual ball speed or moving target-mass caption');
  near(speed[0].velocity,view.state.primaryVx,.006,'Rendered signed ball 1 speed');
  near(speed[1].velocity,view.state.secondaryVx,.006,'Rendered signed ball 2 speed');
  const useful=[...balls,...speed,handle,...(fullArena?[left,right]:[])];
  for(const b of useful){
    assert.ok(finiteBox(b)&&b.l>=-1&&b.u>=-1&&b.r<=view.backing[0]+1&&b.b<=view.backing[1]+1,
      'Actual drawing outside the measured canvas: '+JSON.stringify(b));
    for(const ob of view.overlays)assert.ok(!intersects(translate(b,view.canvas),ob),'Actual drawing obscured by '+ob.id);
  }
  for(const [i,ink] of [...speed,handle].entries()){
    for(const ball of balls)assert.ok(!intersects(ink,ball),'Speed or handle ink overlaps a sphere');
    for(const prior of [...speed,handle].slice(0,i))assert.ok(!intersects(ink,prior),'Speed and target-mass ink overlap');
  }
  return arena;
}

function oracle(spec){
  const total=1+spec.mass2,e=spec.restitution;
  const vx1=2.6*(1-e*spec.mass2)/total,vx2=2.6*(1+e)/total;
  return {vx1,vx2,momentum:2.6,kinetic:.5*(vx1*vx1+spec.mass2*vx2*vx2)};
}

function checkTrace(row,spec,receipt,paused){
  assert.ok(receipt.complete&&!receipt.error,'Live capture incomplete: '+receipt.error);
  const events=Object.fromEntries(row.keyFrames.map(frame=>[frame.phase,frame.view]));
  const order=['initial','last-no-visible-transfer','first-visible-transfer','isolated-after-transfer',
    'near-right-wall-inbound','first-visible-right-wall-response','after-right-wall'];
  assert.deepEqual(Object.keys(events),order,'Each required original must be captured once, in order');
  const trace=receipt.rows;
  assert.ok(trace.length>=40,'Insufficient actual playback samples');
  const first=trace[0],sharp=oracle(spec),fixedWalls=geometry(first);
  assert.equal(first.state.t,0);near(first.state.primaryVx,2.6,1e-8,'Real initial launch speed');near(first.state.secondaryVx,0,1e-8,'Real initial target rest');
  let maxGap=0;
  for(let i=0;i<trace.length;i++){
    const t=trace[i];
    assert.equal(t.mode,'fullscreen');assert.equal(t.formulaLayout,'docked');assert.equal(t.auto,'true');
    assert.deepEqual(t.viewport,[compact.width,compact.height]);
    assert.deepEqual(t.view,first.view,'Compact camera scale/offset moved during playback t='+t.state.t);
    const a=checkPainted(t,{fullArena:true});
    for(const wall of ['left','right'])for(const edge of ['l','r','u','b'])
      near(a[wall][edge],fixedWalls[wall][edge],.30,'Actual stationary wall edge during playback');
    const minDiameter=.5*.58*.24*Math.min(t.view.width,t.view.height)*1.24;
    assert.ok(a.balls.every(q=>q.rx*2>=minDiameter),'Compact masses did not visibly grow relative to legacy interval');
    if(i>0){
      const gap=t.state.t-trace[i-1].state.t;
      assert.ok(gap>0,'Duplicate or backward sampled physical time');
      maxGap=Math.max(maxGap,gap);
    }
  }
  assert.ok(maxGap<=.18,'Too large a gap to represent the continuous evidence interval: '+maxGap);
  const t=v=>v.state.t;
  for(let i=1;i<order.length;i++)assert.ok(t(events[order[i]])>t(events[order[i-1]]),'Distinct event images must advance physical time');
  const pre=events['last-no-visible-transfer'],post=events['first-visible-transfer'],clean=events['isolated-after-transfer'];
  const inbound=events['near-right-wall-inbound'],response=events['first-visible-right-wall-response'];
  assert.ok(t(post)-t(pre)<=.18&&pre.state.secondaryVx<=.10&&post.state.secondaryVx>.10,'No measured initial transfer bracket');
  assert.ok(Math.abs(geometry(pre).betweenM)<=.24&&Math.abs(geometry(post).betweenM)<=.31,'First transfer not near painted ball contact');
  near(clean.state.primaryVx,sharp.vx1,.065,'Isolated first-impact ball 1 speed');
  near(clean.state.secondaryVx,sharp.vx2,.065,'Isolated first-impact ball 2 speed');
  near(clean.state.totalMomentumX,sharp.momentum,.055,'Momentum before any wall contact');
  near(clean.state.kineticEnergy,sharp.kinetic,.095,'Kinetic energy before any wall contact');
  assert.ok(geometry(clean).rightGapM>.5,'Do not conflate first transfer with the later wall');
  assert.ok(t(response)-t(inbound)<=.24,'Later wall bracket too wide for this scoped proof');
  const q=geometry(inbound),z=geometry(response);
  assert.ok(q.rightGapM>=-.07&&q.rightGapM<=.30&&z.rightGapM>=-.10&&z.rightGapM<=.21,'Later velocity change not bound to painted right-wall contact');
  assert.ok(inbound.state.secondaryVx>.74*sharp.vx2&&wallResponse(response.state.secondaryVx,sharp.vx2,spec.restitution),
    'Actual target velocity did not exhibit the measured later wall response');
  near(paused.t,trace.at(-1).state.t,.075,'Pause stayed by the final sampled painted state');
  row.summary={traceSamples:trace.length,maxObservedPhysicalTimeGapS:maxGap,camera:first.view,
    diameterPx:geometry(first).balls[0].rx*2,
    firstTransfer:{from:t(pre),to:t(post),incoming:pre.state.secondaryVx,outgoing:post.state.secondaryVx,independentAfter:sharp},
    firstLaterRightWall:{from:t(inbound),to:t(response),incoming:inbound.state.secondaryVx,outgoing:response.state.secondaryVx,
      rightGapM:[q.rightGapM,z.rightGapM]},
    limits:'Observed rendered brackets, not exact contact timestamps; the finite wall can exchange horizontal momentum. No persistent weld inferred.'};
}

// Conservative rectangle separation: true by at least one measured CSS direction.
const boxGap=(a,b)=>Math.max(a.l-b.r,b.l-a.r,a.u-b.b,b.u-a.b);
const contains=(outer,inner,pad=0)=>inner.l>=outer.l+pad&&inner.r<=outer.r-pad&&
  inner.u>=outer.u+pad&&inner.b<=outer.b-pad;
const compactMassInk=v=>v?.paint.labels.find(q=>q.text.startsWith('m₂='));

function checkWallLabelPaint(v,spec,hovered=false){
  assert.equal(v.mode,'fullscreen');assert.equal(v.formulaLayout,'docked');assert.equal(v.theme,'chalkboard');
  assert.equal(v.auto,'true');assert.equal(v.dpr,1);
  assert.deepEqual(v.viewport,[compact.width,compact.height]);
  near(v.canvas.r-v.canvas.l,v.backing[0],1,'Actual native/CSS stage width');
  near(v.canvas.b-v.canvas.u,v.backing[1],1,'Actual native/CSS stage height');
  assert.equal(v.state.rapierActive,1);
  const arena=geometry(v),{left,right,balls,ppm}=arena;
  const speed=[1,2].map(i=>v.paint.labels.filter(q=>q.text.startsWith('球'+i+' ')&&Number.isFinite(q.velocity)));
  const mass=v.paint.labels.filter(q=>q.text.startsWith('m₂='));
  assert.deepEqual([speed[0].length,speed[1].length,mass.length],[1,1,1],'Require both actual signed readouts and one mass caption');
  const [s1,s2]=speed.map(q=>q[0]),[m]=mass;
  assert.equal(m.text,'m₂='+spec.mass2.toFixed(1)+'kg');
  near(s1.velocity,v.state.primaryVx,.006,'Signed ball 1 ink versus same-frame value');
  near(s2.velocity,v.state.secondaryVx,.006,'Signed ball 2 ink versus same-frame value');
  const bounds={l:0,r:v.backing[0],u:0,b:v.backing[1]};
  const requireInside=(label,q)=>{
    assert.ok(finiteBox(q)&&q.r>q.l&&q.b>q.u&&contains(bounds,q),'Clipped native canvas bounds: '+label+' '+JSON.stringify(q));
    const clearance={leftPx:q.l-left.r,rightPx:right.l-q.r};
    assert.ok(clearance.leftPx>=5&&clearance.rightPx>=5,
      label+' crosses the inboard margin of actual painted steel: '+JSON.stringify(clearance));
    assert.ok(balls.every(ball=>boxGap(q,ball)>=1),label+' intersects an actual sphere bound');
    for(const ob of v.overlays)assert.ok(boxGap(translate(q,v.canvas),ob)>=0,label+' intersects '+ob.id);
    return clearance;
  };
  const inks=[s1,s2,m],clearance=inks.map(q=>({text:q.text,...requireInside(q.text,q)}));
  for(let i=0;i<inks.length;i++)for(let j=0;j<i;j++){
    assert.ok(boxGap(inks[i],inks[j])>=1,'Visible labels overlap: '+inks[i].text+' / '+inks[j].text);
  }
  const dots=v.paint.bodies.filter(q=>q.kind==='disc'&&q.color==='pink'&&q.rx>=6&&q.rx<=10);
  assert.equal(dots.length,1,'Expected one actual small m₂ control fill distinct from the pink sphere');
  const [dot]=dots;
  near(dot.rx,hovered?9:7,.12,'Rendered m₂ control radius distinguishes idle and hover');
  near(dot.cx,balls[1].cx,.12,'Actual control preserves horizontal ball anchor');
  near(dot.cy,balls[1].u-.5*ppm,.15,'Actual control preserves the half-meter gap above sphere top');
  assert.ok(inks.every(q=>boxGap(q,dot)>=1),'A label crosses the actual mass control dot');
  // The margin holds relative to both walls; this run deliberately puts the
  // target at the RIGHT wall only, so the selected caption side is visibly left.
  assert.ok(m.r<dot.l,'Near-right mass caption did not point inward');
  let tooltip=null;
  if(hovered){
    assert.ok(m.card&&contains(m.card,m,2),'Full real rounded tooltip must enclose its ink');
    tooltip={box:m.card,...requireInside('hover tooltip card',m.card)};
    assert.ok(boxGap(m.card,s1)>=1&&boxGap(m.card,s2)>=1&&boxGap(m.card,dot)>=1,
      'Actual hover card intersects speed ink or the control');
    assert.ok(m.card.r<dot.l,'Hover tooltip did not stay on the inboard side of its real anchor');
  }else assert.ok(!m.card,'An idle pose must not have a mass hover card');
  return {steel:{left,right},balls,ink:inks,dot,clearance,tooltip,rightGapM:arena.rightGapM};
}

function checkWallBracket(row,spec,receipt,paused){
  const [inbound,response]=row.keyFrames;
  assert.deepEqual(row.keyFrames.map(f=>f.phase),['near-right-wall-inbound','first-visible-right-wall-response']);
  const a=inbound.view.state,b=response.view.state;
  const gap=[geometry(inbound.view).rightGapM,geometry(response.view).rightGapM];
  const incident=oracle(spec).vx2;
  assert.ok(receipt.complete&&receipt.first&&receipt.wall&&receipt.samples>2,'Missing actual prior transfer and wall response');
  assert.deepEqual([a.t,b.t],[receipt.wall.from,receipt.wall.to],'Actual Canvas originals must bind the wall bracket');
  assert.ok(a.t>receipt.first.to+.36&&b.t>a.t&&b.t-a.t<=.24,'No observed post-transfer wall bracket');
  assert.ok(gap[0]>=-.07&&gap[0]<=.30&&gap[1]>=-.10&&gap[1]<=.21,'Event not at the painted right wall');
  assert.ok(a.secondaryVx>.74*incident&&wallResponse(b.secondaryVx,incident,spec.restitution),
    'Originals do not straddle the measured right-wall velocity change');
  near(paused.state.t,b.t,.075,'Real paused hover start remains at the observed response');
  assert.ok(Math.abs(geometry(paused).rightGapM)<=.30,'Actual paused state is no longer near the right wall');
  row.summary={observedSamples:receipt.samples,firstLaterRightWall:{from:a.t,to:b.t,
    incoming:a.secondaryVx,outgoing:b.secondaryVx,rightGapM:gap},pausedT:paused.state.t,
    limits:'Right-wall native canvas and trusted mouse hover only, not a first-transfer, left-wall or full visual sign-off.'};
  row.labelProof={inbound:checkWallLabelPaint(inbound.view,spec),response:checkWallLabelPaint(response.view,spec)};
}

function writePng(bytes,file,dimensions){
  assert.equal(bytes.subarray(0,8).toString('hex'),'89504e470d0a1a0a','Expected original PNG bytes');
  assert.deepEqual([bytes.readUInt32BE(16),bytes.readUInt32BE(20)],dimensions);
  fs.writeFileSync(path.join(out,file),bytes);
  return {file,sha256:hash(bytes),dimensions};
}

fs.mkdirSync(out,{recursive:true});
const report={...checkedBuild(),browser:null,scope:wallLabels
  ?'Only 1280×720 docked chalkboard right-wall steel/ball clearance, true m₂ pointer hover and frozen paused state for the two presets. Not strict sign-off.'
  :'Two 1280×720 chalkboard collision traces, actual post-transfer right-wall response, and one paused elastic legacy-view comparison. Not strict visual sign-off.',
  rows:[],externalRequests:[]};
const passStatus=wallLabels?'PASS_SCOPED_RIGHT_WALL_LABELS_NOT_STRICT_SIGNOFF':'PASS_SCOPED_COMPACT_COLLISION_NOT_STRICT_SIGNOFF';
const {server,origin}=await startDistServer();
let browser;
const settle=page=>page.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);});
const peek=page=>page.evaluate(()=>window.__pfB4CompactCollision.peek());

async function recordLayout(page,row,phase,size,mode,state){
  await settle(page);
  const v=await peek(page);
  assert.deepEqual(v.state,state,'Changing view changed the actual paused physics state');
  assert.equal(v.mode,mode);assert.deepEqual(v.viewport,[size.width,size.height]);
  const a=checkPainted(v);
  assert.ok(v.view.scale<=.58+1e-8,'Non-compact geometry switched onto the enlarged camera');
  const file=row.preset+'--'+phase+'--'+size.width+'x'+size.height+'.png';
  row.layouts.push({phase,state,view:v.view,diameterPx:a.balls[0].rx*2,
    ...writePng(await page.screenshot({type:'png'}),file,v.viewport)});
}

// A cold B4 create starts the lazy Rapier import but immediately publishes a
// paused snapshot whose rapierActive flag does not subscribe to module load.
// Observe route and marker separately, then use real Reset at t=0 to pick up
// the loaded cache. No Play/Step primer or substitute numerical state.
const readReadiness=page=>page.evaluate(()=>{
  const get=id=>document.querySelector('[data-testid="'+id+'"]');
  function parse(text){
    try{return JSON.parse(text??'null');}catch(error){return {parseError:String(error)};}
  }
  const canvas=get('simulation-canvas'),stage=get('app-shell'),observer=window.__pfB4CompactCollision;
  let painted=null,paintError=null;
  try{
    const f=observer?.peek();
    if(f)painted={t:f.state.t,rapierActive:f.state.rapierActive,bodies:f.paint.bodies.length,labels:f.paint.labels.length};
  }catch(error){paintError=String(error);}
  const top=get('topbar'),controls=get('fullscreen-controls');
  return {
    route:location.pathname+location.search,viewport:[innerWidth,innerHeight],
    model:stage?.dataset.modelId??null,preset:get('preset-select')?.value??null,
    canvas:canvas?{width:canvas.width,height:canvas.height,marker:parse(canvas.dataset.b4Rendered),camera:parse(canvas.dataset.b4Viewport)}:null,
    probeInstalled:typeof observer?.peek==='function',painted,paintError,
    play:(controls??top)?.querySelector('[data-testid="btn-play-pause"]')?.getAttribute('aria-label')??null,
    reset:top?.querySelector('[data-testid="btn-reset"]')?.textContent?.trim()??null
  };
});

async function prepareCollision(page,row,spec){
  const note=async phase=>{
    const read=await readReadiness(page);
    row.startup.observations.push({phase,...read});
    return read;
  };
  row.phase='route-selection';
  await page.waitForFunction(({model,preset})=>
    document.querySelector('[data-testid="app-shell"]')?.dataset.modelId===model&&
    document.querySelector('[data-testid="preset-select"]')?.value===preset,
    {model,preset:spec.id},{timeout:16000});
  await note('route-and-preset-confirmed');

  row.phase='initial-native-marker';
  await page.waitForFunction(scenario=>{
    const c=document.querySelector('[data-testid="simulation-canvas"]');
    return JSON.parse(c?.dataset.b4Rendered??'null')?.scenario===scenario;
  },scenario,{timeout:7000});
  await settle(page);
  const checkIdle=f=>{
    assert.equal(f.model,model,'Warm-up never changes the model');
    assert.equal(f.preset,spec.id,'Warm-up never changes the selected preset');
    assert.equal(f.play,'运行','Readiness preparation must not play or advance the simulation');
    assert.equal(f.canvas?.marker?.t,0,'Readiness preparation must stay at the true start');
    assert.equal(f.canvas?.marker?.scenario,scenario);
    assert.ok(f.canvas.marker.engineUnavailable!==1,'The real marker reports the WASM engine unavailable');
  };
  let state=await note('initial-paused-marker');
  checkIdle(state);
  row.phase='rapier-activation-at-zero';
  let attempts=0;
  if(state.canvas.marker.rapierActive!==1){
    const reset=page.getByTestId('topbar').getByTestId('btn-reset');
    assert.equal(state.reset,'重置','Use the actual workbench Reset control');
    const deadline=Date.now()+7000;
    for(;attempts<16&&Date.now()<deadline&&state.canvas.marker.rapierActive!==1;attempts++){
      await page.waitForTimeout(200);
      await reset.click();
      row.startup.resetAttempts=attempts+1;
      await settle(page);
      state=await note('after-real-reset-'+(attempts+1));
      checkIdle(state);
    }
  }
  row.startup.resetAttempts=attempts;
  assert.equal(state.canvas.marker.rapierActive,1,'Rapier did not publish a ready paused t=0 state after bounded real Reset attempts');

  row.phase='ready-painted-start';
  await page.waitForFunction(()=>{
    const p=window.__pfB4CompactCollision?.peek();
    return p?.state.t===0&&p.state.rapierActive===1;
  },undefined,{timeout:3500});
  state=await note('ready-zero-time-painted');
  checkIdle(state);
  assert.ok(state.probeInstalled&&state.painted?.rapierActive===1&&!state.paintError,'The passive native-paint probe must see the prepared t=0 state');
  row.startup.proof='Actual selected preset and idle t=0 recorded before preparation and ready native paint confirmed, using only the real Reset if needed.';
}

async function proveWallHover(page,row,spec,receipt,play){
  const pause=await peek(page);
  checkWallBracket(row,spec,receipt,pause);
  const pose=async(phase,hovered)=>{
    row.phase=phase;
    await settle(page);
    const paint=await page.evaluate(()=>window.__pfB4CompactCollision.pose());
    const file=spec.id+'--'+phase+'.png';
    row.keyFrames.push({phase,view:paint.view,raster:paint.raster,
      ...writePng(Buffer.from(paint.png.split(',')[1],'base64'),file,paint.view.backing)});
    assert.equal(await play.getAttribute('aria-label'),'运行','Actual fullscreen control must stay paused');
    assert.deepEqual(paint.view.state,pause.state,'Real mouse movement changed paused physics');
    assert.deepEqual(paint.view.view,pause.view,'Real mouse movement changed camera offsets or scale');
    const metrics=checkWallLabelPaint(paint.view,spec,hovered);
    assert.equal(paint.raster.length,3,'Corroborate each measured text with actual canvas pixels');
    for(const q of paint.raster){
      assert.ok(q.pixels>=10&&q.bounds,'No positive colored glyph ink on the actual canvas for '+q.text);
    }
    row.labelProof[phase]={...metrics,raster:paint.raster,pointer:paint.view.pointer,cursor:paint.view.cursor};
    return {view:paint.view,metrics};
  };
  const idle=await pose('wall-paused-idle',false);
  const {canvas}=idle.view,{dot}=idle.metrics;
  const hit={x:Math.round(canvas.l+dot.cx),y:Math.round(canvas.u+dot.cy)};
  const away={x:Math.round((canvas.l+canvas.r)/2),y:Math.round(canvas.u+dot.cy-90)};
  const send=async point=>{
    assert.ok(await page.evaluate(({x,y})=>document.elementFromPoint(x,y)===document.querySelector('[data-testid="simulation-canvas"]'),point),
      'The actual native canvas is covered at the real mouse coordinate');
    await page.mouse.move(point.x,point.y);
  };
  const pointerMatched=(v,point,cursor)=>{
    const p=v.pointer;
    assert.ok(p?.trusted&&p.type==='mouse'&&p.buttons===0,'Expected a real trusted hover without dragging');
    near(p.x,point.x,1,'Observed mouse x');near(p.y,point.y,1,'Observed mouse y');
    assert.equal(v.cursor,cursor);
  };
  const sameGeometry=other=>{
    const {metrics}=other;
    assert.deepEqual(metrics.balls,idle.metrics.balls,'Paused painted spheres moved on hover');
    assert.deepEqual(metrics.steel,idle.metrics.steel,'Paused painted walls moved on hover');
    assert.deepEqual([metrics.dot.cx,metrics.dot.cy],[dot.cx,dot.cy],'Actual painted handle anchor moved on hover');
    assert.deepEqual(metrics.ink.slice(0,2),idle.metrics.ink.slice(0,2),'Numeric speed ink jumped when hover opened');
  };

  row.phase='wall-trusted-hover-entry';
  await send(hit);
  await page.waitForFunction(()=>{
    const v=window.__pfB4CompactCollision.peek();
    return v?.cursor==='pointer'&&v.pointer?.trusted&&v.paint.labels.some(q=>q.text.startsWith('m₂=')&&q.card);
  },undefined,{timeout:2200});
  const hover=await pose('wall-paused-hover',true);
  pointerMatched(hover.view,hit,'pointer');
  sameGeometry(hover);
  row.layouts.push({phase:'wall-hover-full-page',state:hover.view.state,
    ...writePng(await page.screenshot({type:'png'}),spec.id+'--wall-hover-full-page-1280x720.png',hover.view.viewport)});
  row.phase='wall-trusted-hover-exit';
  await send(away);
  await page.waitForFunction(()=>{
    const v=window.__pfB4CompactCollision.peek();
    return v?.cursor==='grab'&&v.pointer?.trusted&&v.paint.labels.some(q=>q.text.startsWith('m₂=')&&!q.card);
  },undefined,{timeout:2200});
  const after=await pose('wall-paused-after-hover',false);
  pointerMatched(after.view,away,'grab');
  sameGeometry(after);
  assert.deepEqual(compactMassInk(after.view),compactMassInk(idle.view),'Idle caption did not return to its identical native pose');
  Object.assign(row.summary,{dotCanvasPx:[dot.cx,dot.cy],trustedHoverAtClientPx:hit,hoverExitClientPx:away,
    minimumIdleRightClearancePx:Math.min(...idle.metrics.clearance.map(q=>q.rightPx)),
    minimumHoverRightClearancePx:Math.min(hover.metrics.tooltip.rightPx,...hover.metrics.clearance.map(q=>q.rightPx))});
}

async function runPreset(spec){
  const row={preset:spec.id,status:'RUNNING',phase:'open-page',controls:null,keyFrames:[],trace:[],layouts:[],errors:[],
    startup:{observations:[],resetAttempts:0,console:[],requestProblems:[]}};
  report.rows.push(row);
  const page=await browser.newPage({viewport:compact,deviceScaleFactor:1,locale:'zh-CN',serviceWorkers:'block'});
  try{
    page.setDefaultTimeout(17000);
    page.on('pageerror',error=>row.errors.push(String(error)));
    page.on('console',entry=>{
      if(['warning','error'].includes(entry.type())&&row.startup.console.length<15)
        row.startup.console.push({type:entry.type(),text:entry.text().slice(0,500)});
    });
    page.on('requestfailed',req=>{
      if(row.startup.requestProblems.length<15)
        row.startup.requestProblems.push({path:new URL(req.url()).pathname,problem:req.failure()?.errorText??'request failed'});
    });
    page.on('response',response=>{
      if(response.status()>=400&&row.startup.requestProblems.length<15)
        row.startup.requestProblems.push({path:new URL(response.url()).pathname,status:response.status()});
    });
    await page.route('**/*',route=>{
      const url=route.request().url();
      if(/^https?:/.test(url)&&!url.startsWith(origin+'/')){
        report.externalRequests.push({preset:spec.id,url});
        return route.abort();
      }
      return route.continue();
    });
    await page.addInitScript({content:'('+installPaintProbe.toString()+')('+geometry.toString()+','+wallResponse.toString()+','+wallLabels+');'});
    await page.goto(origin+'/PhysForge/?model='+model+'&preset='+spec.id,{waitUntil:'domcontentloaded'});
    await prepareCollision(page,row,spec);
    row.phase='actual-controls';
    if(await page.locator('html').getAttribute('data-theme')!=='chalkboard'){
      const menu=page.getByTestId('tools-menu');
      if(!await menu.isVisible())await page.getByTestId('btn-tools-menu').click();
      await page.getByTestId('btn-theme').click();
      await page.waitForFunction(()=>document.documentElement.dataset.theme==='chalkboard');
      if(await menu.isVisible())await page.getByTestId('btn-tools-menu').click();
    }
    const top=page.getByTestId('topbar'),fullscreen=page.getByTestId('fullscreen-controls');
    const speed=top.getByLabel('播放倍速',{exact:true});
    await speed.selectOption('1');
    row.controls={preset:await page.getByTestId('preset-select').inputValue(),
      mass2:Number(await page.getByTestId('param-slider-massRatio').inputValue()),
      restitution:Number(await page.getByTestId('param-slider-restitution').inputValue()),
      playback:await speed.inputValue()};
    assert.deepEqual(row.controls,{preset:spec.id,mass2:spec.mass2,restitution:spec.restitution,playback:'1'});
    assert.equal(await top.getByTestId('btn-play-pause').getAttribute('aria-label'),'运行');
    await settle(page);
    const studio=await peek(page);
    assert.equal(studio.state.t,0);
    row.phase='enter-compact-and-check-arena';
    await page.getByTestId('btn-fullscreen-speech').click();
    await fullscreen.waitFor({state:'visible'});
    await settle(page);
    const initial=await peek(page);
    assert.deepEqual(initial.state,studio.state,'Entering compact view changed initial physics');
    if(!wallLabels)checkPainted(initial,{fullArena:true});
    const play=fullscreen.getByTestId('btn-play-pause');
    assert.equal(await play.getAttribute('aria-label'),'运行');
    const targetVx=oracle(spec).vx2;
    await page.evaluate(spec=>window.__pfB4CompactCollision.arm(spec),{targetVx,restitution:spec.restitution});
    row.phase='live-collision-brackets';
    let failure;
    try{
      await play.click();
      await page.waitForFunction(()=>window.__pfB4CompactCollision.finished(),undefined,{timeout:19000});
    }catch(error){failure=error;}
    const receipt=await page.evaluate(()=>window.__pfB4CompactCollision.finish());
    if((failure||!receipt?.complete)&&await play.getAttribute('aria-label')==='暂停')await play.click();
    assert.ok(receipt,'No browser trace was returned');
    row.trace=receipt.rows;
    for(const frame of receipt.frames){
      const file=spec.id+'--'+frame.name+'.png';
      row.keyFrames.push({phase:frame.name,view:frame.view,
        ...writePng(Buffer.from(frame.png.split(',')[1],'base64'),file,frame.view.backing)});
    }
    if(failure)throw failure;
    assert.ok(receipt.complete&&!receipt.error,'Live trace did not reach and pause after the real wall response: '+receipt.error);
    await page.waitForFunction(()=>document.querySelector('[data-testid="fullscreen-controls"] [data-testid="btn-play-pause"]')
      ?.getAttribute('aria-label')==='运行',undefined,{timeout:1800});
    await settle(page);
    if(wallLabels){
      row.phase='right-wall-ink';
      await proveWallHover(page,row,spec,receipt,play);
      assert.deepEqual(row.errors,[],'No actual page errors');
      row.status=passStatus;row.phase='complete';
      return;
    }
    const final=(await peek(page)).state;
    await page.waitForTimeout(160);
    assert.deepEqual((await peek(page)).state,final,'Paused physics did not freeze');
    checkTrace(row,spec,receipt,final);
    const compactStill=await page.screenshot({type:'png'});
    row.layouts.push({phase:'compact-paused',state:final,
      ...writePng(compactStill,spec.id+'--compact-paused-1280x720.png',[1280,720])});
    if(spec.restitution===1){
      row.phase='paused-legacy-views';
      await page.getByTestId('btn-exit-fullscreen-speech').click();
      await page.getByTestId('preset-select').waitFor({state:'visible'});
      await recordLayout(page,row,'studio-legacy-paused',compact,'studio',final);
      await page.setViewportSize(wide);
      await settle(page);
      await page.getByTestId('btn-fullscreen-speech').click();
      await fullscreen.waitFor({state:'visible'});
      await recordLayout(page,row,'wide-fullscreen-legacy-paused',wide,'fullscreen',final);
    }
    assert.deepEqual(row.errors,[],'No actual page errors');
    row.status=passStatus;
    row.phase='complete';
  }catch(error){
    row.errors.push(error.stack??String(error));row.status='FAIL';
    row.failure={phase:row.phase};
    try{
      row.failure.actual=await readReadiness(page);
      if(wallLabels)row.failure.focusedPaint=await peek(page);
    }
    catch(debugError){row.failure.readError=String(debugError);}
    try{
      const file=spec.id+'--debug-'+row.phase+'.png',size=page.viewportSize();
      const dimensions=row.failure.actual?.viewport??[size.width,size.height];
      row.failureOriginal=writePng(await page.screenshot({type:'png',timeout:5000}),file,dimensions);
    }catch(debugError){row.failure.screenshotError=String(debugError);}
  }finally{await page.close();}
}

try{
  browser=await launchBrowser();report.browser=browser.version();
  for(const spec of presets)await runPreset(spec);
}finally{
  if(browser)await browser.close();
  await new Promise(resolve=>server.close(resolve));
  const reportPath=path.join(out,'report.json');
  fs.writeFileSync(reportPath,JSON.stringify(report,null,2)+'\n');
  const entries=report.rows.flatMap(row=>[...row.keyFrames,...row.layouts,...(row.failureOriginal?[row.failureOriginal]:[])].map(f=>[f.sha256,f.file]));
  entries.push([hash(fs.readFileSync(reportPath)),'report.json']);
  fs.writeFileSync(path.join(out,'SHA256SUMS'),entries.map(([sha,file])=>sha+'  '+file).join('\n')+'\n');
  for(const row of report.rows)console.log(row.preset,row.status,JSON.stringify(row.summary??{}),row.errors.join('\n'));
  if(report.rows.length!==presets.length||report.rows.some(row=>row.status!==passStatus)||
    report.externalRequests.length)process.exitCode=1;
}
