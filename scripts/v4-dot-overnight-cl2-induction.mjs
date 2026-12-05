import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {pathToFileURL} from 'node:url';
import {launchBrowser,startDistServer} from './visual-audit.mjs';



const PRODUCT='453365a4279b215a0aac2802737f8b9ba1d49522';
const PRODUCT_TREE='c2bab72df4534813d8b895f149c7de039f3c5151';
const DIST_RUN='47538721018',DIST_ARTIFACT='15940551496',DIST_TRIGGER='cf172f3299dfed188c4ce087ab5a2c8f38f69fed';
const DIST_ARCHIVE='75b6888adbc988a83bb29402e1327aac433166ec3514457f91728dce0a35de24';
const DIST_FILES=651,DIST_HASH='d5c1cb1fd21c32a8d0ada0f47158894ab8ff3e0002eb1aebdf19c6384b1899ee';
const INDEX_HASH='ba7e63025936c24260b669d82b0cc0bf9bb6dba7e367523c123bf0f1ad59d2a9';
const WORKFLOW='.github/workflows/v4-dot-overnight-cl2-induction.yml';
const SCRIPT='scripts/v4-dot-overnight-cl2-induction.mjs';
const SCOPED_PATHS=new Set([WORKFLOW,SCRIPT,'LUNA_CL2_NIGHT_RUN_STATE.json','docs/V4_DOT_NIGHT_CL2_INDUCTION_20261205.md']);
const E05='em-wireframe-rotation',E06='em-eddy-vortex-field';
const fall='wireframe-gravity-fall',rot='rotating-rod',disk='faraday-disk',vortex='betatron-vortex',damp='eddy-damping-compare';
const modules={
  [E05]:[
    {id:'dual-opposite-field-2x-emf',mode:fall,shape:'square',profile:'dual-opposite',B:1.5,L:.8,R:1,H:1,M:.5,g:9.8,v0:2,duration:1.57,events:6,film:true},
    {id:'triangle-loop-linear-emf',mode:fall,shape:'triangle',profile:'single-zone',B:1.8,L:.9,R:.8,H:1.4,M:.5,g:9.8,v0:1,duration:.65},
    {id:'rotating-rod-cutting',mode:rot,B:1.5,L:1,R:.5,w:4,duration:.45,film:true},
    {id:'faraday-copper-disk',mode:disk,B:1.2,L:1,R:.4,w:5,duration:.4},
    {id:'wireframe-offgrid-flux',mode:fall,shape:'square',profile:'single-zone',B:2,L:1,R:2,H:2,M:1,g:0,v0:1,duration:.64,events:1},
    {id:'disk-driven-power',mode:disk,B:2,L:1,R:2,w:3,duration:.44},
    {id:'disk-reverse-drive',mode:disk,B:2,L:1,R:2,w:-3,duration:.44,film:true},
    {id:'circle-gradient-flux',mode:fall,shape:'circle',profile:'linear-gradient',B:1,L:.8,R:2,H:1,M:1,g:9.8,v0:1,duration:.8,events:4,film:true},
  ],
  [E06]:[
    {id:'betatron-vortex-acceleration',mode:vortex,R:1.2,b:1,slope:1.5,q:1.6,r0:.9,duration:.55,expectOutside:false},
    {id:'eddy-solid-vs-slotted-pendulum',mode:damp,L:1,c1:2.4,c2:.06,theta:35,duration:.95,film:true},
    {id:'outer-region-1overr-decay',mode:vortex,R:.8,b:.5,slope:2,q:1.2,r0:1.25,duration:.77,expectOutside:true,film:true},
    {id:'vortex-negative-charge',mode:vortex,R:1.2,b:1,slope:1.5,q:-1.6,r0:.9,duration:.55},
    {id:'vortex-neutral-crossing',mode:vortex,R:1.2,b:1,slope:0,q:0,r0:.6,duration:1.84,events:1,film:true},
    {id:'vortex-zero-ramp',mode:vortex,R:1.8,b:2,slope:0,q:1,r0:.3,duration:.55},
    {id:'eddy-zero-damping',mode:damp,L:1,c1:0,c2:0,theta:35,duration:.8},
  ]
};
const layers={
  [E05]:['单/双/梯度磁场区域','闭合线框或旋转导体'],
  [E06]:['磁场区域与感生环 / 阻尼极区','试探粒子轨迹 / 双摆']
};
const sizes=[[1024,571,1],[1280,720,1],[1920,1080,1],[2560,1440,1],[3840,2160,1],[390,844,2]];
const themes=['chalkboard','projector'];
const [model,group]=process.argv.slice(2),inventory=modules[model];
const focused=false;
assert.ok(inventory&&['a','b'].includes(group),'explicit scoped E05/E06 and group required');
const chosen=inventory.filter((_,i)=>i%2===(group==='a'?0:1));
const out=path.resolve('artifacts/v4-dot-night-cl2-'+group);
fs.mkdirSync(out,{recursive:true});
const git=(args)=>execFileSync('git',args,{encoding:'utf8'}).trim();
const sha=b=>createHash('sha256').update(b).digest('hex');
const fam=model===E05?'wire':'eddy',ds=fam+'Rendered',vs=fam+'View';
const rects=['right-control-panel','floating-scope-dock','fullscreen-title','fullscreen-formula','fullscreen-controls','story-hud'];
const T=(page,id)=>page.getByTestId(id);
const K=(page)=>T(page,'simulation-canvas');
const report={schema:'pf-v4-night-cl2-native/v1',repository:'riyuewuxing/PhysForge',product:PRODUCT,model,group,
  auditSha:git(['rev-parse','HEAD']),runner:process.env.RUNNER_OS??null,runnerImage:process.env.ImageOS??null,runId:process.env.GITHUB_RUN_ID??null,
  runAttempt:process.env.GITHUB_RUN_ATTEMPT??null, rows:[],issues:[],
  boundaries:['Only current educational induction and damping models.','Historical physics oracle reused where its dependencies match.',
    'Timed painted observations are not WebM frame counts and are not a time-continuous proof.',
    'Automated geometry is not Sol independent visual/strict adjudication.','Physical devices, no-system-CJK independence, BYOK and L3 NOT_RUN.']};
const issue=(row,key,detail)=>row.issues.push({key,detail});
const check=(row,key,ok,detail)=>{if(!ok)issue(row,key,detail);};
const near=(a,b,e=1e-7)=>typeof a==='number'&&Number.isFinite(a)&&Math.abs(a-b)<=e*Math.max(1,Math.abs(b));
const must=(a,b,key,e=1e-7)=>assert.ok(near(a,b,e),key+' '+a+' != '+b);
const wait=async (p,testId,key,expected)=>p.waitForFunction(([id,ds,k,v])=>{
  const d=JSON.parse(document.querySelector('[data-testid="'+id+'"]')?.dataset[ds]||'null');
  return d&&d[k]===v;
},[testId,ds,key,expected]);
const read=(p,id='simulation-canvas')=>T(p,id).evaluate((e,k)=>JSON.parse(e.dataset[k]||'null'),ds);
const settle=p=>p.evaluate(async()=>{await document.fonts.ready;for(let i=0;i<3;i++)await new Promise(requestAnimationFrame);});
const simple=(x)=>JSON.stringify(x);
const same=(a,b)=>simple(a)===simple(b);

function verifyDist() {
  const root=path.resolve('apps/web/dist'), p=JSON.parse(fs.readFileSync(path.join(root,'t02-build-provenance.json'),'utf8'));
  assert.equal(git(['rev-parse',PRODUCT+'^{tree}']),PRODUCT_TREE);
  assert.equal(git(['merge-base',PRODUCT,report.auditSha]),PRODUCT);
  const paths=git(['diff','--name-only',PRODUCT,report.auditSha]).split('\n').filter(Boolean);
  assert.ok(paths.length>0&&paths.every(f=>SCOPED_PATHS.has(f)),'sealed dist consumer diff includes product paths '+JSON.stringify(paths));
  assert.equal(p.source,PRODUCT);assert.equal(p.sourceTree,PRODUCT_TREE);assert.equal(p.base,'/PhysForge/');
  assert.equal(p.visibleRepo,'riyuewuxing/PhysForge');assert.equal(sha(fs.readFileSync('pnpm-lock.yaml')),p.lockfileSha256);
  assert.equal(String(p.runId),DIST_RUN);assert.equal(p.auditTriggerSha,DIST_TRIGGER);
  const files=(dir)=>fs.readdirSync(dir,{withFileTypes:true}).sort((a,b)=>a.name<b.name?-1:a.name>b.name?1:0).flatMap(e=>{
    const fin=path.join(dir,e.name);if(e.isDirectory())return files(fin);
    assert.ok(e.isFile(),'dist contains unexpected non-file: '+fin);
    if(e.name==='t02-build-provenance.json'&&dir===root)return [];
    return [[path.relative(root,fin),sha(fs.readFileSync(fin))]];
  });
  const manifest=files(root);
  assert.equal(manifest.length,DIST_FILES);assert.equal(p.distFiles,DIST_FILES);
  assert.equal(sha(simple(manifest)),DIST_HASH);assert.equal(p.distSha256,DIST_HASH);
  assert.equal(sha(fs.readFileSync(path.join(root,'index.html'))),INDEX_HASH);assert.equal(p.indexSha256,INDEX_HASH);
  return {...p,artifactId:DIST_ARTIFACT,expectedOuterZipSha256:DIST_ARCHIVE,dependencyDiff:paths};
}

function observePaint(){
  const map=new WeakMap();window.__pfNightCl4=map;
  const proto=CanvasRenderingContext2D.prototype;
  const isTarget=c=>['simulation-canvas','sf-canvas'].includes(c.canvas.dataset.testid)||!!c.canvas.closest('[data-testid="uplot-container"]');
  const key=c=>map.get(c.canvas);
  const fresh=c=>{
    const r=c.canvas.getBoundingClientRect();
    const q={sx:r.width/c.canvas.width,sy:r.height/c.canvas.height,text:[],arcs:[],insets:[],straightInk:[]};
    map.set(c.canvas,q);return q;
  };
  const coord=(c,q,x,y)=>{
    const t=c.getTransform();
    return [(t.a*x+t.c*y+t.e)*q.sx,(t.b*x+t.d*y+t.f)*q.sy];
  };
  for(const k of ['clearRect','fillRect']){
    const orig=proto[k];
    proto[k]=function(x,y,w,h){
      if(isTarget(this)&&x===0&&y===0){
        const t=this.getTransform();
        if(w*t.a>=this.canvas.width-2&&h*t.d>=this.canvas.height-2)fresh(this);
      }
      return orig.apply(this,arguments);
    };
  }
  for(const k of ['fillText','strokeText']){
    const orig=proto[k];
    proto[k]=function(text,x,y,maxWidth){
      if(isTarget(this)){
        const q=key(this)??fresh(this);
        if(q.text.length<160){
          const tm=this.measureText(String(text)),[cx,cy]=coord(this,q,x,y),t=this.getTransform();
          const sx=t.a*q.sx,sy=t.d*q.sy;
          q.text.push({kind:k,text:String(text),x:cx,y:cy,font:this.font,color:typeof this.fillStyle==='string'?this.fillStyle:null,
            box:[cx-tm.actualBoundingBoxLeft*sx,cy-tm.actualBoundingBoxAscent*sy,cx+tm.actualBoundingBoxRight*sx,cy+tm.actualBoundingBoxDescent*sy],
            maxWidth:maxWidth??null});
        }
      }
      return orig.apply(this,arguments);
    };
  }

  // Track actual browser Canvas operations for semantic field arrows.
  // Restrict to two-vertex straight strokes on the known electric-field palettes.
  // This never replaces a call's data, WebGL state, or playback behavior.
  const inkColors=new Set(['#0369a1','#38bdf8','#166534','#4ade80','#92400e','#fbbf24','#be123c','#fb7185']);
  const linePath=new WeakMap();
  const begin=proto.beginPath,move=proto.moveTo,line=proto.lineTo,stroke=proto.stroke;
  proto.beginPath=function(){
    if(isTarget(this)&&inkColors.has(this.strokeStyle))linePath.set(this,{points:[],count:0});
    else linePath.delete(this);
    return begin.apply(this,arguments);
  };
  proto.moveTo=function(x,y){
    const v=linePath.get(this);
    if(v){v.count++;if(v.count===1)v.points.push([x,y]);}
    return move.apply(this,arguments);
  };
  proto.lineTo=function(x,y){
    const v=linePath.get(this);
    if(v){v.count++;if(v.count===2)v.points.push([x,y]);}
    return line.apply(this,arguments);
  };
  proto.stroke=function(){
    const v=linePath.get(this),q=key(this);
    if(v?.count===2&&v.points.length===2&&q&&q.straightInk.length<150&&inkColors.has(this.strokeStyle)){
      const [a,b]=v.points.map(pt=>coord(this,q,...pt));
      q.straightInk.push({a,b,color:this.strokeStyle,width:this.lineWidth,dash:this.getLineDash()});
    }
    return stroke.apply(this,arguments);
  };
  const arc=proto.arc,rr=proto.roundRect;
  proto.arc=function(x,y,r){
    if(isTarget(this)){
      const q=key(this)??fresh(this);
      if(q.arcs.length<120){
        const p=coord(this,q,x,y),end=coord(this,q,x+r,y);
        q.arcs.push({p,r:end[0]-p[0],color:typeof this.fillStyle==='string'?this.fillStyle:null});
      }
    }
    return arc.apply(this,arguments);
  };
  proto.roundRect=function(x,y,w,h){
    if(isTarget(this)&&w===200&&h===114){
      const q=key(this)??fresh(this);
      if(q.insets.length<8)q.insets.push([...coord(this,q,x,y),...coord(this,q,x+w,y+h)]);
    }
    return rr.apply(this,arguments);
  };
}


function checkInitial(spec,v){
  assert.ok(v&&v.t===0,'current initial canvas witness missing');
  assert.equal(v.mode,spec.mode);
  assert.equal(v.eventCount,0);
  if(model===E05){
    must(v.magneticB,spec.B,'stock B');must(v.loopSizeL,spec.L,'stock L');
    if(spec.mode===fall){
      assert.equal(v.loopShape,spec.shape);assert.equal(v.fieldProfile,spec.profile);
      must(v.vy,-spec.v0,'stock signed vy');must(v.centerY,spec.L/2+.25,'stock apparent center');
    }else {must(v.omegaRadS,spec.w,'stock instrument omega');must(v.angleRad,0,'stock angle');}
  }else if(spec.mode===vortex){
    must(v.cylinderRadiusR,spec.R,'stock cylinder R');must(v.bDotRate,spec.slope,'stock ramp');
    must(v.particleChargeRatio,spec.q,'stock pedagogical eta');must(v.px,spec.r0,'stock particle x');must(v.py,0,'stock particle y');
  }else{
    must(v.pendulumLengthL,spec.L,'stock pendulum L');must(v.solidAngleDeg,spec.theta,'stock solid angle');
    must(v.slottedAngleDeg,spec.theta,'stock slotted angle');must(v.solidHeatSpecific,0,'stock solid heat');must(v.slottedHeatSpecific,0,'stock slotted heat');
  }
}
function checkRenderedPhysics(spec,v,initial){
  assert.ok(v&&Number.isFinite(v.t)&&v.t>=0,'painted frame time missing');
  if(model===E05){
    if(spec.mode===fall){
      const R=spec.R,G=v.cuttingFactorWbPerM;
      must(v.emfV,-G*v.vy,'actual electromotive force from signed gradient and velocity');
      must(v.currentA,v.emfV/R,'current direction and resistance');
      must(v.ampereForceN,G*v.currentA,'force sign');
      must(v.ampereForceN*v.vy,-v.currentA*v.currentA*R,'motion braking vs dissipated power');
      must(v.kineticEnergy,.5*spec.M*v.vy*v.vy,'kinetic readout');
      must(v.potentialEnergy,spec.M*spec.g*v.centerY,'gravitational readout');
      if(initial)must(v.totalEnergyJ,initial.totalEnergyJ,'sampled energy vs t0',2e-5);
      if(v.t===0||v.magneticB===0)must(v.fluxWb,0,'initial/no-field flux');
      assert.ok(v.jouleHeatJ>=0);
    }else{
      const c=.5*v.magneticB*v.loopSizeL**2,w=v.omegaRadS,emf=c*w,I=emf/spec.R,power=I*I*spec.R;
      must(v.angleRad,w*v.t,'signed angle');must(v.emfV,emf,'signed emf');must(v.currentA,I,'signed current');
      must(v.emTorqueNm,-c*I,'signed torque');must(v.sweptFluxWb,c*w*v.t,'swept not true flux');
      must(v.drivePowerW,power,'external drive');must(v.driveWorkJ,power*v.t,'drive work');
      must(v.jouleHeatJ,v.driveWorkJ,'work and heat');
      if(spec.mode===disk)must(v.fluxWb,v.magneticB*Math.PI*v.loopSizeL**2,'actual disk flux');
      else assert.ok(!('fluxWb' in v),'a rod swept area must not be an actual disk flux');
    }
  }else if(spec.mode===vortex){
    const r=Math.hypot(v.px,v.py),R=v.cylinderRadiusR;
    const c=.5*v.bDotRate*Math.min(1,R**2/r**2);
    must(v.bCurrent,spec.b+v.bDotRate*v.t,'field reading synchronized');
    must(v.particleRadius,r,'radial geometry');must(v.Ex,c*v.py,'field x');must(v.Ey,-c*v.px,'field y');
    must(v.eVortexMag,Math.hypot(v.Ex,v.Ey),'norm of actual E');
    must(v.bLocal,v.inCore?v.bCurrent:0,'B local separated from cylinder');
    if(Math.abs(r-R)>1e-6)assert.equal(v.inCore,r<R?1:0);
    const K=.5*(v.vx**2+v.vy**2);
    must(v.specificKineticEnergy,K,'specific kinetic');
    must(K-.18,v.specificElectricWork,'specific energy relation',3e-6);
    if(v.particleChargeRatio===0){
      must(v.px,spec.r0,'neutral x');must(v.py,-.6*v.t,'neutral y');must(v.specificElectricWork,0,'neutral work');
    }
    if(v.bDotRate===0)must(v.specificElectricWork,0,'zero ramp electric work');
    assert.equal(v.boundaryAmbiguous,0,'active real stock mathematical boundary should not halt ambiguously');
  }else{
    const E0=9.8*spec.L*(1-Math.cos(spec.theta*Math.PI/180));
    for(const name of ['solid','slotted']){
      const kinetic=.5*spec.L**2*v[name+'Omega']**2,potential=9.8*spec.L*(1-Math.cos(v[name+'AngleDeg']*Math.PI/180));
      must(v[name+'EnergySpecific'],kinetic+potential,'observed '+name+' mechanical energy');
      must(kinetic+potential+v[name+'HeatSpecific'],E0,'observed '+name+' energy and heat',2e-6);
      assert.ok(v[name+'HeatSpecific']>=0);
    }
    if(spec.c1===0&&spec.c2===0){
      must(v.solidHeatSpecific,0,'zero damp heat');must(v.slottedHeatSpecific,0,'zero damp heat');
      must(v.solidAngleDeg,v.slottedAngleDeg,'zero damp coincident phase');
    }
  }
}

const fmt=(f)=>({file:path.relative(out,f),sha256:sha(fs.readFileSync(f)),bytes:fs.statSync(f).size});
async function readScene(p,canvas='simulation-canvas'){
  return T(p,canvas).evaluate((c,{keys,vs})=>{
    const r=c.getBoundingClientRect(),q=window.__pfNightCl4?.get(c);
    const box=(e)=>{const b=e.getBoundingClientRect();return [b.left,b.top,b.right,b.bottom];};
    const chrome=keys.flatMap(k=>{
      const n=document.querySelector('[data-testid="'+k+'"]');
      return n&&n.getClientRects().length&&getComputedStyle(n).visibility!=='hidden'?[{id:k,box:box(n)}]:[];
    });
    return {paint:q??null,stage:box(c),pixelSize:[c.width,c.height],chrome,
      view:JSON.parse(c.dataset[vs]||'null'),theme:document.documentElement.dataset.theme,
      title:document.querySelector('[data-testid="fullscreen-title"]')?.textContent??null,
      story:document.querySelector('[data-testid="story-progress"]')?.textContent??null,
      caption:document.querySelector('[data-testid="story-caption"]')?.textContent??null};
  },{keys:rects,vs});
}


function reviewGeometry(row,stageName,spec,o){
  const [sx,sy,ex,ey]=o.stage,w=ex-sx,h=ey-sy,f=row.frames[stageName]?.state;
  if(!(w>0&&h>0&&o.paint&&f)){
    issue(row,'B/missing-native-paint',{stageName,stage:o.stage});
    return;
  }
  const ink=o.paint.text.filter(x=>x.kind==='fillText'&&(model===E05?/磁区|^B[=(]|^ℰ=|^y=|^Φ=|^L=|^R=|^P驱动|恒速驱动/.test(x.text):/铜板|阻尼极区|^θ=|^Q\/m=|^柱内 B=|^dB\/dt=|粒子处 |磁区在视窗外/.test(x.text)));
  check(row,'B/no-model-ink',ink.length>0,stageName);
  const intersects=(a,b)=>Math.min(a[2],b[2])-Math.max(a[0],b[0])>1&&Math.min(a[3],b[3])-Math.max(a[1],b[1])>1;
  for(const item of ink){
    const b=item.box;
    if(b[0]<-1||b[1]<-1||b[2]>w+1||b[3]>h+1)issue(row,'B/ink-stage-clip',{stageName,text:item.text,box:b,stage:[w,h]});
    for(const x of o.chrome){
      const chrome=[x.box[0]-sx,x.box[1]-sy,x.box[2]-sx,x.box[3]-sy];
      if(intersects(b,chrome))issue(row,'B/ink-under-'+x.id,{stageName,text:item.text,ink:b,obstacle:chrome});
    }
  }
  for(const [i,a] of ink.entries())for(const b of ink.slice(i+1))if(a.text!==b.text&&intersects(a.box,b.box))
    issue(row,'B/ink-overlap',{stageName,text:[a.text,b.text],boxes:[a.box,b.box]});
  const native=o.paint.straightInk??[];
  const rod=native.find(h=>['#92400e','#fbbf24'].includes(h.color)&&near(h.width,5));
  const direction=({a,b})=>Math.atan2(a[1]-b[1],b[0]-a[0]);
  const angle=(a,b)=>Math.abs(Math.atan2(Math.sin(a-b),Math.cos(a-b)));
  if(model===E05&&spec.mode!==fall){
    check(row,'E/visible-rod',!!rod,stageName);
    if(rod){
      check(row,'E/painted-rod-angle',angle(direction(rod),f.angleRad)<.001,{stageName,rod,painted:direction(rod),rendered:f.angleRad});
      const ch=native.find(h=>['#be123c','#fb7185'].includes(h.color)&&near(h.width,2));
      check(row,'E/signed-current-arrow',f.currentA===0?!ch:!!ch&&angle(direction(ch),f.angleRad+(f.currentA<0?Math.PI:0))<.001,
        {stageName,current:f.currentA,sample:ch,angle:f.angleRad});
      check(row,'B/rod-ends-outside',rod.a.every(Number.isFinite)&&rod.b.every(Number.isFinite)&&[rod.a,rod.b].every(([x,y])=>x>=-1&&y>=-1&&x<=w+1&&y<=h+1),{stageName,stage:[w,h],rod});
    }
  }
  if(model===E06&&spec.mode===vortex){
    const green=o.paint.arcs.filter(p=>['#166534','#4ade80'].includes(p.color)).at(-1);
    const fields=native.filter(h=>['#92400e','#fbbf24'].includes(h.color)&&near(h.width,1.8));
    const fa=green?fields.find(h=>Math.hypot(h.a[0]-green.p[0],h.a[1]-green.p[1])<1):undefined;
    check(row,'E/native-particle',!!green,stageName);
    if(f.eVortexMag>0)check(row,'E/local-arrow-consistent',!!fa&&angle(direction(fa),Math.atan2(f.Ey,f.Ex))<.001,
      {stageName,Ex:f.Ex,Ey:f.Ey,green,arrow:fa});
    else check(row,'E/zero-no-false-arrow',fields.length===0,{stageName,fields});
    if(green){
      const [x,y]=green.p,d=green.r;
      check(row,'B/particle-offstage',x-d>=-1&&y-d>=-1&&x+d<=w+1&&y+d<=h+1,{stageName,stage:[w,h],green});
    }
  }
  if(model===E06&&spec.mode===damp){
    check(row,'E/native-pendulum-types',ink.some(x=>x.text==='整块铜板')&&ink.some(x=>x.text==='开槽铜板'),stageName);
  }
}

async function photo(p,name,{element}={}){
  const file=path.join(out,name+'.png');
  const data=await (element?element.screenshot({path:file}):p.screenshot({path:file,scale:'device'}));
  assert.equal(data.readUInt32BE(0),0x89504e47);
  return {...fmt(file),width:data.readUInt32BE(16),height:data.readUInt32BE(20)};
}
async function record(p,row,stageName,spec,{canvas='simulation-canvas',viewport}={}){
  await settle(p);
  const o=await readScene(p,canvas),s=await read(p,canvas);
  const image=await photo(p,row.name+'-'+stageName);
  row.frames[stageName]={image,state:s,scene:o};
  if(viewport){
    check(row,'B/original-size',image.width===viewport[0]*viewport[2]&&image.height===viewport[1]*viewport[2],{stageName,image,viewport});
  }
  reviewGeometry(row,stageName,spec,o);
  return s;
}
async function toolsMenu(p){if(!await T(p,'tools-menu').isVisible())await T(p,'btn-tools-menu').click();}
async function showSelect(p){
  if(!await T(p,'preset-select').isVisible()){await toolsMenu(p);await T(p,'btn-tools-parameter-panel').click();}
  await T(p,'preset-select').waitFor({state:'visible'});
  return T(p,'preset-select');
}
async function switchTheme(p,theme){
  const current=()=>p.locator('html').getAttribute('data-theme');
  if(await current()!==theme){
    await toolsMenu(p);await T(p,'btn-theme').click();
    await p.waitForFunction(t=>document.documentElement.dataset.theme===t,theme);
    if(await T(p,'tools-menu').isVisible())await T(p,'btn-tools-menu').click();
  }
  assert.equal(await current(),theme);
}
async function openStock(p,spec,theme){
  const url=new URL('/PhysForge/',origin);url.searchParams.set('model',model);
  await p.goto(url.href,{waitUntil:'domcontentloaded'});
  await p.waitForFunction(m=>document.querySelector('[data-testid="app-shell"]')?.dataset.modelId===m,model);
  const select=await showSelect(p);
  assert.deepEqual(await select.locator('option[value]:not([value=""])').evaluateAll(es=>es.map(e=>e.value)),inventory.map(x=>x.id),'visible preset inventory differs by identity/order');
  await select.selectOption(spec.id);assert.equal(await select.inputValue(),spec.id);
  await switchTheme(p,theme);
  await wait(p,'simulation-canvas','t',0);
  await settle(p);
  const s=await read(p);checkInitial(spec,s);checkRenderedPhysics(spec,s);
  return s;
}

async function measureFormula(p,loc,row,tag,{pointer=false}={}){
  const selector='.pf-katex-row .katex-html, .pf-live-formula-markup .katex-html';
  await loc.locator(selector).first().waitFor({state:'attached',timeout:2500});
  const capture=()=>loc.evaluate((host)=>{
    const wrap=e=>{const r=e.getBoundingClientRect(),st=getComputedStyle(e);return {x:r.x,y:r.y,w:r.width,h:r.height,top:r.top,bottom:r.bottom,sh:e.scrollHeight,ch:e.clientHeight,st:e.scrollTop,overflow:st.overflowY};};
    const rows=[...host.querySelectorAll('.pf-katex-row,.pf-live-formula-markup')].filter(e=>e.offsetWidth>0).map(e=>{
      const k=e.querySelector('.katex'),i=k?.querySelector('.katex-html'),b=e.getBoundingClientRect();
      const r=document.createRange();if(i)r.selectNodeContents(i);
      const ink=i?[...r.getClientRects()].filter(x=>x.width>0&&x.height>0):[];
      return {id:e.getAttribute('data-readout-id')??e.closest('[data-formula-id]')?.getAttribute('data-formula-id'),source:k?.querySelector('annotation')?.textContent??null,
        markup:i?.textContent??null,error:!!e.querySelector('.katex-error'),scroll:e.scrollWidth,width:e.clientWidth,scrollLeft:e.scrollLeft,
        size:k?parseFloat(getComputedStyle(k).fontSize):0,inkLeft:ink.length?Math.min(...ink.map(x=>x.left))-b.left:null,
        inkRight:ink.length?Math.max(...ink.map(x=>x.right))-b.left:null,...wrap(e)};
    });
    return {host:wrap(host),readouts:host.querySelector('[data-testid="stage-formula-values"]')?wrap(host.querySelector('[data-testid="stage-formula-values"]')):null,rows};
  });
  const before=await capture();row.formulas??={};row.formulas[tag]={before};
  check(row,'F/formula-missing',before.rows.length>0,tag);
  for(const f of before.rows){
    if(f.error||!f.markup||!f.size)issue(row,'F/formula-render',{tag,id:f.id,error:f.error,ink:f.markup,size:f.size});
    if(f.inkRight!==null&&f.inkRight>f.width+1&&f.scroll<=f.width+1)issue(row,'F/formula-horizontal-clip',{tag,id:f.id,inkRight:f.inkRight,width:f.width,scroll:f.scroll});
  }
  if(!pointer)return;
  for(const target of [loc,loc.getByTestId('stage-formula-values')]){
    if(!await target.isVisible())continue;
    const entry=await target.evaluate(e=>{
      const b=e.getBoundingClientRect();
      return {left:b.left,right:b.right,top:Math.max(0,b.top),bottom:Math.min(innerHeight,b.bottom),
         scroll:e.scrollHeight-e.clientHeight,at:e.scrollTop};
    });
    if(entry.bottom-entry.top<4){issue(row,'F/formula-window-too-small',{tag,entry});continue;}
    const initialTail=await target.evaluate(e=>{
      const last=[...e.querySelectorAll('.katex-html')].at(-1)?.getBoundingClientRect();
      if(!last)return null;
      let top=0,bottom=innerHeight;
      for(let n=e;n;n=n.parentElement){
        const s=getComputedStyle(n),r=n.getBoundingClientRect();
        if(n===e||['auto','scroll','hidden','clip'].includes(s.overflowY)){top=Math.max(top,r.top);bottom=Math.min(bottom,r.bottom);}
      }
      return {top:last.top,bottom:last.bottom,visible:last.top>=top-1&&last.bottom<=bottom+1};
    });
    if(initialTail?.visible){
      row.formulas[tag].initialTail??=[];row.formulas[tag].initialTail.push({actualAlreadyVisible:true,entry,initialTail});
      continue;
    }
    // The parent formula card need not scroll its inner readout chrome, but
    // a nested unreadable tail must itself be certified in the next loop.
    if(entry.scroll<=1){
      if(target!==loc)issue(row,'F/formula-hidden-without-scroll',{tag,entry,initialTail});
      continue;
    }
    const anchor=()=>target.evaluate(e=>{
      const r=e.getBoundingClientRect(),l=Math.max(0,r.left),right=Math.min(innerWidth,r.right),
        t=Math.max(0,r.top),bottom=Math.min(innerHeight,r.bottom);
      for(const x of [right-9,l+9,(l+right)/2])for(const f of [.52,.34,.69]){
        const y=t+(bottom-t)*f,hit=document.elementFromPoint(x,y);
        // Probe real hit ownership; don't send wheel through an overlapping
        // DOM widget or a different nested vertical scroll container.
        let owner=hit;
        while(owner&&owner!==e&&!((getComputedStyle(owner).overflowY==='auto'||getComputedStyle(owner).overflowY==='scroll')&&owner.scrollHeight>owner.clientHeight+1))owner=owner.parentElement;
        if(owner===e&&hit&&e.contains(hit))return {x,y,hit:hit.closest('[data-testid]')?.dataset.testid??null};
      }
      return null;
    });
    async function wheel(towardsEnd){
      const at=await anchor();
      if(!at)return {hit:null,top:await target.evaluate(e=>e.scrollTop)};
      await p.mouse.move(at.x,at.y);
      await p.mouse.wheel(0,(towardsEnd?1:-1)*Math.max(300,entry.scroll+40));
      const top=await target.evaluate((e,last)=>new Promise(resolve=>{
        const end=performance.now()+750;
        const tick=()=>{
          if(performance.now()>end||(last?e.scrollTop>=e.scrollHeight-e.clientHeight-2:e.scrollTop<=2))resolve(e.scrollTop);
          else requestAnimationFrame(tick);
        };
        requestAnimationFrame(tick);
      }),towardsEnd);
      return {hit:at,top};
    }
    // Direct and generated Story can share an already-bottom scroll position.
    const asc=entry.at>1?await wheel(false):{hit:null,top:entry.at};
    const from=asc.top;
    check(row,'F/formula-scroll-start-unreachable',from<=2,{tag,entry,from,asc});
    const desc=await wheel(true);
    await settle(p);
    const after=await target.evaluate(e=>{
      const h=e.getBoundingClientRect(),items=[...e.querySelectorAll('.katex-html')];
      const b=items.at(-1)?.getBoundingClientRect();
      return {scroll:e.scrollTop,max:e.scrollHeight-e.clientHeight,tail:b?{top:b.top,bottom:b.bottom}:null,
        visible:!!b&&b.top>=Math.max(0,h.top)-1&&b.bottom<=Math.min(innerHeight,h.bottom)+1};
    });
    row.formulas[tag].wheels??=[];row.formulas[tag].wheels.push({entry,from,after,asc,desc});
    check(row,'F/formula-scroll-unreachable',!!desc.hit&&after.scroll>from&&after.scroll>=after.max-2,{tag,entry,from,after,asc,desc});
    if(target!==loc)check(row,'F/formula-tail-clipped',after.visible,{tag,after});
  }
}

async function withPage(name,vp,action,{offline=false,video=false}={}){
  const row={name,vp,frames:{},issues:[],errors:[],external:[]};
  report.rows.push(row);
  const [width,height,deviceScaleFactor]=vp;
  const ctx=await browser.newContext({viewport:{width,height},deviceScaleFactor,locale:'zh-CN',serviceWorkers:'block',offline,
    ...(video?{recordVideo:{dir:path.join(out,'recordings'),size:{width:1280,height:720}}}:{})});
  await ctx.addInitScript(observePaint);
  if(offline)await ctx.route(/^https?:\/\//,r=>r.abort());
  const p=await ctx.newPage();
  p.setDefaultTimeout(5000);
  p.on('pageerror',e=>row.errors.push(e.message));
  p.on('request',r=>{if(/^https?:/.test(r.url())&&(offline||!r.url().startsWith(origin+'/')))row.external.push(r.url());});
  const vid=p.video();
  try{await action(p,row);}
  catch(e){
    issue(row,'probe-assertion',String(e.stack||e));
    try{row.failure=await photo(p,name+'-hold');}catch(screenError){issue(row,'failure-capture',String(screenError));}
  }finally{await ctx.close();}
  if(vid)try{row.nativeWebM=fmt(await vid.path());}catch(e){issue(row,'video-finalize',String(e));}
  if(row.errors.length)issue(row,'page-error',row.errors);
  if(row.external.length)issue(row,'network',row.external);
  row.result=row.issues.length?'HOLD':'SCOPED_PASS';
  const rollup=[...new Set(row.issues.map(x=>x.key))];
  fs.writeFileSync(path.join(out,'progress.json'),JSON.stringify({product:PRODUCT,auditSha:report.auditSha,model,group,finishedRows:report.rows.map(r=>[r.name,r.result,Object.keys(r.frames)])},null,2)+'\n');
  console.log('CL2_CASE '+simple({name,result:row.result,frames:Object.keys(row.frames),issues:rollup,first:row.issues.slice(0,1),samples:row.trace?.length,measured:row.observed?{t:row.observed.last.t,eventCount:row.observed.last.eventCount,eventTime:row.observed.last.eventTime??null,brackets:row.observed.brackets,emf:row.observed.last.emfV??null,vy:row.observed.last.vy??null}:null,svg:row.svg?.sha256,file:row.html?.sha256}));
}
async function assertStory(p,spec,row,vp){
  const button=T(p,'btn-toggle-story');await button.click();
  const hud=T(p,'story-hud');await hud.waitFor({state:'visible'});
  const n=inventory.indexOf(spec)+1,progress=n+'/'+inventory.length;
  const dot=hud.getByRole('button',{name:new RegExp('^第 '+n+' 镜：')});
  await dot.click();
  await p.waitForFunction(x=>document.querySelector('[data-testid="story-progress"]')?.textContent===x,progress);
  assert.equal(await dot.getAttribute('aria-current'),'step');
  await settle(p);
  const pre=await read(p);
  checkInitial(spec,pre);checkRenderedPhysics(spec,pre);
  const s=await record(p,row,'story',spec,{viewport:vp});
  check(row,'A/story-state-changed',same(s,pre),{s,pre});
  try{await measureFormula(p,T(p,'fullscreen-formula'),row,'story',{pointer:vp[0]===1024||vp[0]===390});}
  catch(e){issue(row,'F/story-formula-probe',String(e));}
  if(row.formulas?.story?.wheels?.length)row.storyTail=await photo(p,row.name+'-story-formula-tail');
}
async function matrixCase(spec,vp,theme){
  await withPage(spec.id+'-'+vp[0]+'x'+vp[1]+'-'+theme,vp,async(p,row)=>{
    const first=await openStock(p,spec,theme);
    row.theme=theme;
    if(!spec.signed&&!focused){
      try{await measureFormula(p,T(p,'formula-card'),row,'workbench');}
      catch(e){issue(row,'F/workbench-formula-probe',String(e));}
      if(vp[0]<900)await T(p,'btn-close-parameter-panel').click();
      const s=await record(p,row,'workbench',spec,{viewport:vp});
      assert.deepEqual(s,first);
    }else if(vp[0]<900)await T(p,'btn-close-parameter-panel').click();
    await T(p,'btn-fullscreen-speech').click();
    await T(p,'btn-exit-fullscreen-speech').waitFor({state:'visible'});
    const direct=await record(p,row,'direct',spec,{viewport:vp});
    assert.deepEqual(direct,first,'paused fullscreen changes simulation state');
    try{await measureFormula(p,T(p,'fullscreen-formula'),row,'direct',{pointer:vp[0]===1024||vp[0]===390});}
    catch(e){issue(row,'F/direct-formula-probe',String(e));}
    if(row.formulas?.direct?.wheels?.length)row.directTail=await photo(p,row.name+'-direct-formula-tail');
    await assertStory(p,spec,row,vp);
    await T(p,'btn-toggle-story').click();await T(p,'story-hud').waitFor({state:'hidden'});
    await T(p,'btn-exit-fullscreen-speech').click();
    await T(p,'topbar').waitFor({state:'visible'});
    check(row,'A/stage-exit-reset',same(await read(p),first),'return preserves same stock initial state');
  });
}


async function checkPortion(row,key,fn){
  try{await fn();}catch(e){issue(row,key,String(e.stack||e));}
}
async function changeParam(p,key,value){
  const panel=T(p,'right-control-panel');
  const el=typeof value==='string'?panel.locator('#param-'+key):T(p,'param-slider-'+key);
  if(!await el.isVisible()){
    const d=panel.locator('details').filter({has:panel.getByText('更多参数与图层',{exact:false})});
    if(await d.count()===1&&(await d.getAttribute('open'))===null)await d.locator('summary').click();
  }
  if(typeof value==='string')await el.selectOption(value);
  else await el.fill(String(value));
  await settle(p);
  return el.inputValue();
}
const datum=async(p)=>sha(await K(p).evaluate(c=>c.toDataURL('image/png')));
async function axis(p){
  return p.evaluate(()=>{
    const scope=document.querySelector('[data-testid="floating-scope-dock"]');
    const q=scope?.querySelector('[data-testid="uplot-container"]');
    const channel=id=>{
      const n=scope?.querySelector('[data-testid="scope-channel-'+id+'"]');
      return n?{key:n.dataset.channelKey,label:n.textContent,title:n.title,color:getComputedStyle(n).color}:null;
    };
    return {units:scope?.dataset.scopeUnits??null,A:channel('a'),B:channel('b'),count:Number(q?.dataset.sampleCount||0),
      last:Number(q?.dataset.lastSampleT??NaN),plotA:q?.dataset.plotChannelA,plotB:q?.dataset.plotChannelB,
      plotSize:q?.querySelector('canvas')?[q.querySelector('canvas').width,q.querySelector('canvas').height]:null,
      actualInk:window.__pfNightCl4?.get(q?.querySelector('canvas'))?.text?.filter(t=>t.kind==='fillText')??[]};
  });
}

async function enableScope(p){
  if(!await T(p,'floating-scope-dock').isVisible()){
    const b=T(p,'btn-expand-oscilloscope');
    if(await b.isVisible())await b.click();
  }
  await T(p,'floating-scope-dock').waitFor({state:'visible'});
}
async function validateSync(p,s){
  const readout=fam+'-readouts';
  await p.waitForFunction(([id,t])=>{
    const r=document.querySelector('[data-testid="'+id+'"]'),plot=document.querySelector('[data-testid="uplot-container"]');
    return r&&plot&&Math.abs(Number(r.dataset.sampleTime)-t)<1e-8&&Math.abs(Number(plot.dataset.lastSampleT)-t)<1e-8;
  },[readout,s.t],{timeout:3000});
}

async function cameraChecks(p,row,snapshot){
  const c=K(p),b=await c.boundingBox(),zoom=T(p,'viewport-zoom-badge');
  assert.ok(b&&b.width>10&&b.height>10);
  const original=await zoom.textContent(),start=await datum(p);
  await p.mouse.move(b.x+b.width*.34,b.y+b.height*.42);
  await p.mouse.down({button:'middle'});
  await p.mouse.move(b.x+b.width*.34+35,b.y+b.height*.42+19,{steps:4});
  await p.mouse.up({button:'middle'});
  await p.mouse.move(8,8);await settle(p);
  const afterPan=await datum(p);
  check(row,'F/camera-pan-no-effect',afterPan!==start,{start,afterPan});
  await p.mouse.move(b.x+b.width*.34,b.y+b.height*.42);
  await p.mouse.wheel(0,-180);await settle(p);
  const changed=await zoom.textContent();
  assert.notEqual(changed,original,'trusted wheel did not modify camera zoom');
  await T(p,'btn-reset-view').click();await p.mouse.move(8,8);await settle(p);
  const end=await datum(p);
  check(row,'F/camera-reset-state-or-scale',same(await read(p),snapshot)&&await zoom.textContent()===original,{original,changed,end});
  row.camera={start,afterPan,end,original,changed};
}


function axisChecks(row,pair,state){
  const units=unitsFor(state),a=units[pair.A?.key],b=units[pair.B?.key];
  check(row,'F/axes-units',!!a&&!!b&&pair.A.title.includes('('+a+')')&&pair.B.title.includes('('+b+')'),{a,b,pair});
  if(a&&b)check(row,'F/axes-split',pair.units===(a===b?'shared':'separate'),{a,b,pair});
  check(row,'F/plot-binding',pair.A?.key===pair.plotA&&pair.B?.key===pair.plotB&&pair.count>=2&&pair.plotSize?.every(x=>x>0),pair);
  const wallTicks=[...new Set(pair.actualInk.filter(t=>/^-?\d+(?:\.\d+)?s$/.test(t.text)).map(t=>t.text))];
  check(row,'F/real-time-ink',wallTicks.length>=2,{wallTicks,ink:pair.actualInk.map(t=>[t.text,t.font])});
}


function unitsFor(){
  return model===E05?{fluxWb:'Wb',emfV:'V',currentA:'A',ampereForceN:'N',centerY:'m',vy:'m/s',cuttingFactorWbPerM:'Wb/m',jouleHeatJ:'J',sweptFluxWb:'Wb',emTorqueNm:'N·m',drivePowerW:'W',driveWorkJ:'J'}:
    {bCurrent:'T',eVortexMag:'V/m',bLocal:'T',Ex:'V/m',Ey:'V/m',particleSpeed:'m/s',particleRadius:'m',specificKineticEnergy:'J/kg',specificElectricWork:'J/kg',solidAngleDeg:'°',slottedAngleDeg:'°',solidOmega:'rad/s',slottedOmega:'rad/s',solidEnergySpecific:'J/kg',slottedEnergySpecific:'J/kg',solidHeatSpecific:'J/kg',slottedHeatSpecific:'J/kg'};
}
async function witnessReadouts(p,v,file=false){
  const unit=unitsFor(v);
  const keys=model===E05?(v.mode===fall?['fluxWb','emfV','currentA','ampereForceN']:['emfV','currentA','emTorqueNm','drivePowerW',...(v.mode===disk?['fluxWb']:['sweptFluxWb'])]):
    v.mode===vortex?['bCurrent','bLocal','Ex','Ey','particleRadius','specificKineticEnergy','specificElectricWork']:['solidAngleDeg','slottedAngleDeg','solidHeatSpecific','slottedHeatSpecific'];
  const want=Object.fromEntries(keys.map(key=>[key,v[key].toFixed(4)+' '+unit[key]]));
  const prefix=(file?'sf-':'')+fam+'-';
  await p.waitForFunction(([want,prefix])=>Object.entries(want).every(([key,v])=>document.querySelector('[data-testid="'+prefix+key+'"]')?.textContent===v),[want,prefix],{timeout:3000});
  return {time:v.t,values:want};
}
async function layerChecks(p,row,spec){
  const panel=T(p,'right-control-panel'),advanced=panel.locator('details').filter({hasText:'更多参数与图层'});
  if(await advanced.count()===1&&(await advanced.getAttribute('open'))===null)await advanced.locator('summary').click();
  const first=await read(p);row.layers=[];
  for(const label of layers[model]){
    await checkPortion(row,'F/layer-probe',async()=>{
      const box=panel.getByRole('checkbox',{name:label,exact:true});
      assert.ok(await box.isChecked(),'stock layer should be active: '+label);
      await box.scrollIntoViewIfNeeded();await p.mouse.move(8,8);await settle(p);
      const before=await datum(p);
      await box.uncheck();await p.mouse.move(8,8);await settle(p);const off=await datum(p);
      await box.check();await p.mouse.move(8,8);await settle(p);const restored=await datum(p);
      row.layers.push({label,before,off,restored,changed:off!==before,sameState:same(await read(p),first)});
      assert.notEqual(off,before,label+' did not change the real backing buffer');
      assert.equal(restored,before,label+' did not restore the real backing buffer');
      assert.deepEqual(await read(p),first,'layer operation changed physics');
    });
  }
}
function plan(spec){
  if(model===E05)return spec.mode===fall?['magneticB',0]:['omegaRadS',-spec.w];
  if(spec.mode===vortex)return ['bDotRate',spec.slope?0:1];
  return ['solidDampingGamma',spec.c1?0:.6];
}
async function paramChecks(p,row,spec,first){
  const [key,changed]=plan(spec),seen=await changeParam(p,key,changed);
  assert.equal(Number(seen),changed);
  const now=await read(p);
  assert.equal(now.t,0);
  const ph=model===E06&&spec.mode===damp?{...spec,c1:changed}:spec;
  checkRenderedPhysics(ph,now,first);
  if(key in now)must(now[key],changed,'real rendered parameter change');
  if(key==='omegaRadS'){
    must(now.emfV,-first.emfV,'reversed emf');must(now.currentA,-first.currentA,'reversed current');
    must(now.emTorqueNm,-first.emTorqueNm,'reversed brake sign');must(now.drivePowerW,first.drivePowerW,'unchanged positive drive power');
  }else if(key==='bDotRate'){
    assert.notEqual(now.eVortexMag,first.eVortexMag,'visible induced field responds to ramp');
  }else if(key==='solidDampingGamma'){
    // The parameter is not independently exposed in the draw dataset.
    const panel=T(p,'formula-card'),toggle=T(p,'btn-toggle-formula-values');
    if(await toggle.getAttribute('aria-pressed')!=='true')await toggle.click();
    const tokens=panel.locator('[data-formula-id="damping-equation"] .pf-katex-row').last();
    await tokens.locator('annotation').waitFor({state:'attached'});
    const notation=await tokens.locator('annotation').textContent();
    assert.ok(notation?.includes(changed.toFixed(2)),'actual substituted damping formula did not update');
    row.changedDampingNotation=notation;
  }
  row.params={key,seen,values:await witnessReadouts(p,now)};
  await record(p,row,'parameter-control',spec);
}
async function recordMotion(p,row,spec,initial){
  await enableScope(p);
  const bar=T(p,'topbar-transport'),play=bar.getByTestId('btn-play-pause'),step=T(p,'btn-step'),reset=bar.getByTestId('btn-reset');
  assert.ok(await play.isEnabled(),'evolving educational preset should permit start');
  await p.evaluate(ds=>{
    const trace=[];
    const loop=now=>{
      const v=JSON.parse(document.querySelector('[data-testid="simulation-canvas"]')?.dataset[ds]||'null');
      if(v&&(trace.length===0||v.t>trace.at(-1).v.t))trace.push({raf:now,v});
      window.__cl2Animation=requestAnimationFrame(loop);
    };
    window.__cl2Trace=trace;window.__cl2Animation=requestAnimationFrame(loop);
  },ds);
  await settle(p);await play.click();
  await p.waitForFunction(([ds,t])=>{
    const v=JSON.parse(document.querySelector('[data-testid="simulation-canvas"]')?.dataset[ds]||'null');
    return v&&v.t>=t;
  },[ds,spec.duration],{timeout:9000});
  await play.click();
  await p.waitForFunction(()=>document.querySelector('[data-testid="topbar-transport"] [data-testid="btn-play-pause"]')?.getAttribute('aria-label')==='运行');
  const final=await read(p);await validateSync(p,final);
  row.trace=await p.evaluate(()=>{cancelAnimationFrame(window.__cl2Animation);return window.__cl2Trace;});
  assert.ok(row.trace.length>=5,'too few painted samples');
  assert.equal(row.trace[0].v.t,0);
  const brackets=[];
  for(const [i,s] of [...row.trace,{v:final}].entries()){
    checkRenderedPhysics(spec,s.v,initial);
    const prev=i>0?row.trace[i-1]?.v:null;
    if(prev&&s.v.eventCount!==prev.eventCount){
      brackets.push({before:prev.t,after:s.v.t,eventCount:[prev.eventCount,s.v.eventCount],eventTime:s.v.eventTime??null,centerY:s.v.centerY??null});
    }
  }
  if(spec.events!==undefined){
    assert.equal(final.eventCount,spec.events,'actual candidate boundary events');
    assert.equal(brackets.length,spec.events,'true browser event bracket coverage');
  }
  if(spec.id==='vortex-neutral-crossing'){
    const hit=Math.sqrt(spec.R**2-spec.r0**2)/.6;
    must(final.eventTime,hit,'stock neutral geometric exit',1e-7);
    assert.ok(brackets[0].before<=hit+1e-10&&brackets[0].after>=hit-1e-10);
    assert.equal(final.inCore,0);
  }
  if(spec.expectOutside)assert.equal(final.inCore,0,'outer-stock endpoint outside');
  if(spec.mode===damp&&spec.c1>spec.c2)assert.ok(final.solidHeatSpecific>final.slottedHeatSpecific,'both models use same launch with different heating');
  row.observed={last:final,brackets,dom:await witnessReadouts(p,final)};
  await record(p,row,'pause',spec);
  row.axes=[await axis(p)];axisChecks(row,row.axes[0],final);
  const u=T(p,'scope-channel-a'),original=await u.getAttribute('data-channel-key');
  await u.click();
  await p.waitForFunction(original=>{
    const p=document.querySelector('[data-testid="uplot-container"]'),a=document.querySelector('[data-testid="scope-channel-a"]');
    return p&&a&&a.dataset.channelKey!==original&&p.dataset.plotChannelA===a.dataset.channelKey;
  },original);
  const axes=await axis(p);row.axes.push(axes);axisChecks(row,axes,final);
  await settle(p);
  assert.deepEqual(await read(p),final,'real pause and pan-free channel change preserves physical state');
  await step.click();await settle(p);
  const tick=await read(p);
  must(tick.t-final.t,1/60,'actual fixed single step',1e-8);
  checkRenderedPhysics(spec,tick,initial);await validateSync(p,tick);
  row.step={tBefore:final.t,tAfter:tick.t};
  await reset.click();await wait(p,'simulation-canvas','t',0);
  checkInitial(spec,await read(p));
}

async function exportSvg(p,row,spec){
  const b=T(p,'btn-export-studio');
  if(await b.isVisible())await b.click();else{await toolsMenu(p);await T(p,'btn-export-studio-menu').click();}
  const preview=T(p,'svg-preview-box');await preview.waitFor({state:'visible'});
  const [d]=await Promise.all([p.waitForEvent('download'),T(p,'btn-download-svg').click()]);
  const file=path.join(out,row.name+'.svg');await d.saveAs(file);
  const xml=fs.readFileSync(file,'utf8');
  const marks=await p.evaluate(raw=>{
    const svg=new DOMParser().parseFromString(raw,'image/svg+xml').documentElement;
    const count=s=>[...svg.querySelectorAll(s)].filter(x=>!x.closest('defs')).length;
    return {root:svg.localName,viewbox:svg.getAttribute('viewBox'),circle:count('circle'),lines:count('line'),polylines:count('polyline'),
      rectangles:count('rect'),arrows:count('line[marker-end]'),text:[...svg.querySelectorAll('text')].map(e=>e.textContent.trim()),invalid:!!svg.querySelector('parsererror')};
  },xml);
  row.svg={...fmt(file),marks};
  assert.ok(marks.root==='svg'&&marks.viewbox&&!marks.invalid&&!/NaN|Infinity/.test(xml),'actual finite SVG expected');
  if(model===E05){
    if(spec.mode===fall){
      assert.ok(marks.text.some(t=>t.startsWith('y=')), 'genuine schematic center label');
      assert.ok(spec.shape==='circle'?marks.circle>=1:marks.polylines>=1,'actual conductor shape in export');
    }else{
      assert.ok(marks.circle>=2&&marks.lines>=1&&marks.text.some(t=>t.includes('τ=')),'actual rod/disk with signed electromotive caption');
      assert.ok(marks.text.some(t=>t.includes('ω='+spec.w.toFixed(1))),'signed printable angular speed');
    }
  }else if(spec.mode===damp){
    assert.ok(['整块铜板','开槽铜板'].every(t=>marks.text.includes(t))&&marks.lines>=2&&marks.polylines>=1,'actual two-pendulum print');
  }else{
    assert.ok(marks.circle>=2);
    assert.ok(spec.slope?marks.arrows>=2:marks.arrows===0,'real SVG directed E arrows or zero control');
  }
  row.svgPreview=await photo(p,row.name+'-svg-preview',{element:preview});
}

async function representativePointer(p,row,spec,first){
  // Use world and viewport measurements from the existing current painted
  // state. Move the real handle with trusted mouse events, never set store data.
  const canvas=K(p),rect=await canvas.boundingBox(),initial=await readScene(p);
  const v=initial.view;
  assert.ok(rect&&v&&v.width>0&&v.height>0,'real handle coordinate provenance missing');
  const k=Math.min(v.width,v.height)*.24*v.scale,wx=v.width*.45+v.offsetX,wy=v.height*.5+v.offsetY;
  const coord=(x,y)=>({x:rect.x+(wx+x*k)*rect.width/v.width,y:rect.y+(wy-y*k)*rect.height/v.height});
  const param=model===E05?'loopSizeL':'cylinderRadiusR';
  const from=first[param],expected=Number((from+.2).toFixed(1));
  const a=coord(from,0),b=coord(expected,0);
  assert.ok(k>40,'insufficient real handle control scale');
  await p.mouse.move(a.x,a.y);await settle(p);
  await p.mouse.down({button:'left'});
  await p.mouse.move(b.x,b.y,{steps:4});
  await p.mouse.up({button:'left'});await p.mouse.move(8,8);await settle(p);
  const changed=await read(p);
  assert.equal(changed.t,0);
  must(changed[param],expected,'trusted pointer reached requested model parameter');
  checkRenderedPhysics(spec,changed);
  row.pointer={pageFrom:a,pageTo:b,actualParam:param,stock:from,observed:changed[param],rendered:changed};
  await record(p,row,'native-handle',spec);
}
async function representativeFrame(p,row,spec,first){
  const capture=async()=>({state:await read(p),view:await readScene(p),pixels:await datum(p)});
  const before=await capture(),sel=T(p,'select-reference-frame');
  const id=model===E05?'loop-comoving':'eddy-probe';
  await toolsMenu(p);await sel.selectOption(id);assert.equal(await sel.inputValue(),id);
  if(await T(p,'tools-menu').isVisible())await T(p,'btn-tools-menu').click();
  await p.mouse.move(8,8);await settle(p);
  const frame=await capture();
  assert.deepEqual(frame.state,first,'switching reference frame affects camera, not simulation history');
  assert.notEqual(frame.pixels,before.pixels,'exact canvas changes in the actual moving frame');
  row.referenceFrame={id,before,after:frame};
  row.referenceFrame.photo=await photo(p,row.name+'-reference-frame');
  await toolsMenu(p);await sel.selectOption('ground');assert.equal(await sel.inputValue(),'ground');
  if(await T(p,'tools-menu').isVisible())await T(p,'btn-tools-menu').click();
  await p.mouse.move(8,8);await settle(p);
  assert.deepEqual(await read(p),first,'ground frame recovers same paused state');
}

async function controlsCase(spec){
  await withPage(spec.id+'-controls',[1280,720,1],async(p,row)=>{
    const initial=await openStock(p,spec,'chalkboard');
    await checkPortion(row,'F/camera',()=>cameraChecks(p,row,initial));
    await checkPortion(row,'F/layers',()=>layerChecks(p,row,spec));
    if(spec.id==='outer-region-1overr-decay'){
      await checkPortion(row,'F/native-follow',()=>representativeFrame(p,row,spec,initial));
      await checkPortion(row,'F/native-handle',()=>representativePointer(p,row,spec,initial));
      await openStock(p,spec,'chalkboard');
    }
    await checkPortion(row,'D/motion',()=>recordMotion(p,row,spec,initial));
    await openStock(p,spec,'chalkboard');
    await checkPortion(row,'F/parameters',()=>paramChecks(p,row,spec,initial));
    await openStock(p,spec,'chalkboard');
    await checkPortion(row,'E/svg',()=>exportSvg(p,row,spec));
  },{video:!!spec.film});
}

async function offlineCase(spec){
  const f=path.join(out,spec.id+'.html');
  await withPage(spec.id+'-file',[1024,571,1],async(p,row)=>{
    execFileSync(process.execPath,['apps/singlefile-exporter/export.mjs','--model',model,'--preset',spec.id,'--out',f],{stdio:'inherit',timeout:90000});
    row.html=fmt(f);row.html.source=PRODUCT;
    await p.goto(pathToFileURL(f).href,{waitUntil:'domcontentloaded'});
    await T(p,'sf-canvas').waitFor({state:'visible'});
    assert.equal(new URL(p.url()).protocol,'file:');
    assert.equal(await p.evaluate(()=>navigator.onLine),false);
    await wait(p,'sf-canvas','t',0);await settle(p);
    const first=await read(p,'sf-canvas');checkInitial(spec,first);checkRenderedPhysics(spec,first);
    await record(p,row,'start',spec,{canvas:'sf-canvas',viewport:[1024,571,1]});
    const step=p.getByRole('button',{name:'单步',exact:true}),rst=p.getByRole('button',{name:'复位',exact:true});
    await step.click();await settle(p);
    const sampled=await read(p,'sf-canvas');must(sampled.t,1/60,'true offline single step',1e-8);
    checkRenderedPhysics(spec,sampled,first);
    row.fileDomReadouts=await witnessReadouts(p,sampled,true);
    await record(p,row,'step',spec,{canvas:'sf-canvas'});
    await rst.click();await wait(p,'sf-canvas','t',0);
    const back=await read(p,'sf-canvas');assert.deepEqual(back,first,'offline reset restores exact initial scope');
    row.offline={source:PRODUCT,urlProtocol:'file:',onLine:false,time:[first.t,sampled.t,back.t],network:row.external};
  },{offline:true});
}


let browser,server,origin;
try{
  report.dist=verifyDist();
  const served=await startDistServer();server=served.server;origin=served.origin;
  browser=await launchBrowser();report.browser=browser.version();
  for(const spec of chosen){
    for(const vp of sizes)for(const theme of themes)await matrixCase(spec,vp,theme);
    await controlsCase(spec);await offlineCase(spec);
  }
}catch(e){report.issues.push(String(e.stack||e));}
finally{
  await browser?.close();if(server)await new Promise(r=>server.close(r));
  const expected=chosen.length*(sizes.length*themes.length+2);
  report.expectedRows=expected;
  if(report.rows.length!==expected)report.issues.push('Missing exact rows: expected '+expected+', got '+report.rows.length);
  report.result=report.issues.length||report.rows.some(r=>r.result!=='SCOPED_PASS')?'HOLD':'SCOPED_AUTOMATED_PASS_NOT_STRICT';
  const f=path.join(out,'report.json');fs.writeFileSync(f,JSON.stringify(report,null,2)+'\n');
  const summary={product:PRODUCT,auditSha:report.auditSha,model,group,browser:report.browser,result:report.result,rows:report.rows.length,
    passed:report.rows.filter(r=>r.result==='SCOPED_PASS').length,
    images:report.rows.reduce((n,r)=>n+Object.keys(r.frames).length+(['directTail','storyTail','failure','svgPreview'].filter(k=>r[k]).length+(r.referenceFrame?.photo?1:0)),0),
    samples:report.rows.reduce((n,r)=>n+(r.trace?.length||0),0),
    svg:report.rows.filter(r=>r.svg).length,html:report.rows.filter(r=>r.offline).length,video:report.rows.filter(r=>r.nativeWebM).length,
    faults:report.issues,holds:report.rows.filter(r=>r.result==='HOLD').map(r=>[r.name,[...new Set(r.issues.map(x=>x.key))]]),
    reportSha256:fmt(f).sha256};
  fs.writeFileSync(path.join(out,'summary.json'),JSON.stringify(summary,null,2)+'\n');
  console.log('CL2_SUMMARY '+simple(summary));
}
if(report.result==='HOLD')process.exitCode=1;
