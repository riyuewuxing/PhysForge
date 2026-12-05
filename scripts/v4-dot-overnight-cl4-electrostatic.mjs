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
const WORKFLOW='.github/workflows/v4-dot-overnight-cl4-electrostatic.yml';
const SCRIPT='scripts/v4-dot-overnight-cl4-electrostatic.mjs';
const SCOPED_PATHS=new Set([WORKFLOW,SCRIPT,'LUNA_CL4_RUN_STATE.json','docs/V4_DOT_NIGHT_CL4_ELECTROSTATIC_20261205.md']);
const E01='em-electrostatic-field',E02='em-capacitor-millikan';
const modules={
  [E01]:[
    {id:'dipole-opposite-charges',mode:'point',q2:-3,signed:true},
    {id:'equal-same-sign-charges',mode:'point',q2:3},
    {id:'uniform-three-point-trisection',mode:'uniform',phi:[0,4,12],change: ['phiB',6]},
    {id:'deflection-capacitor-tube',mode:'tube',eta:1,u1:16,u2:8,change:['uDeflectV',6]},
    {id:'uniform-reordered-potential',mode:'uniform',phi:[4,12,0],change:['phiA',5]},
    {id:'uniform-equal-potential',mode:'uniform',phi:[4,4,4],change:['phiB',5]},
    {id:'deflection-plate-contact',mode:'tube',eta:2,u1:4,u2:16,hit:1,change:['uDeflectV',14]},
    {id:'deflection-negative-charge',mode:'tube',eta:-1,u1:16,u2:8,change:['testChargeRatio',1]},
    {id:'deflection-neutral',mode:'tube',eta:0,u1:16,u2:8,change:['testChargeRatio',1]},
  ],
  [E02]:[
    {id:'open-switch-distance-invariant',mode:'cap',d:28,u:200,s:'open-const-q',g:'bottom',area:1,er:1,f:.4,signed:true},
    {id:'closed-switch-const-u',mode:'cap',d:16,u:200,s:'closed-const-u',g:'bottom',area:.85,er:2.5,f:.5,signed:true},
    {id:'millikan-oil-drop-balance',mode:'oil',d:20,u:200,s:'closed-const-u',g:'bottom',area:1,er:1,f:.5,beta:6},
    {id:'top-plate-grounded-potential',mode:'cap',d:24,u:200,s:'open-const-q',g:'top',area:1,er:1,f:.3,change:['groundMode','bottom']},
    {id:'millikan-free-fall',mode:'oil',d:20,u:0,s:'closed-const-u',g:'bottom',area:1,er:1,f:.4,beta:0,hit:-1,change:['stokesDrag',4]},
    {id:'millikan-rise-contact',mode:'oil',d:20,u:400,s:'closed-const-u',g:'bottom',area:1,er:1,f:.4,beta:0,hit:1,change:['stokesDrag',4]},
    {id:'capacitor-reversed-polarity',mode:'cap',d:20,u:-200,s:'closed-const-u',g:'bottom',area:.3,er:2,f:.4,change:['sourceVoltageU0',0]},
    {id:'capacitor-reference-double-gap',mode:'cap',d:40,u:200,s:'open-const-q',g:'bottom',area:1,er:1,f:.25,change:['distanceMm',20]},
  ],
};
const layers={
  [E01]:['等势线（虚线）','电场线及电场方向','试探粒子及轨迹','电势剖面（坐标见图）'],
  [E02]:['可拖动平行极板与电介质','电压读数与示意静电计','密立根油滴与 P 点电势探针'],
};
const sizes=[[1024,571,1],[1280,720,1],[1920,1080,1],[2560,1440,1],[3840,2160,1],[390,844,2]];
const themes=['chalkboard','projector'];
const [model,group]=process.argv.slice(2);
const lastTwo=process.env.CL4_FOCUS==='e01-last2';
const dampingOnly=process.env.CL4_FOCUS==='e02-damping';
if(dampingOnly)assert.equal(model,E02,'focused exact E02 damping replay only');
const focused=process.env.CL4_FOCUS==='e01-tail'||lastTwo;
const focusCases=new Set([
  "dipole-opposite-charges-1024x571-chalkboard",
  "dipole-opposite-charges-390x844-projector",
  "equal-same-sign-charges-1024x571-chalkboard",
  "equal-same-sign-charges-1024x571-projector",
  "equal-same-sign-charges-390x844-chalkboard",
  "equal-same-sign-charges-390x844-projector",
  "uniform-three-point-trisection-1024x571-chalkboard",
  "uniform-three-point-trisection-1024x571-projector",
  "uniform-three-point-trisection-390x844-chalkboard",
  "uniform-reordered-potential-1024x571-chalkboard",
  "uniform-reordered-potential-1024x571-projector",
  "uniform-reordered-potential-390x844-chalkboard",
  "uniform-equal-potential-1024x571-chalkboard",
  "uniform-equal-potential-1024x571-projector",
  "deflection-capacitor-tube-390x844-chalkboard",
  "deflection-capacitor-tube-390x844-projector",
  "deflection-plate-contact-390x844-chalkboard",
  "deflection-plate-contact-390x844-projector",
  "deflection-negative-charge-390x844-chalkboard",
  "deflection-negative-charge-390x844-projector",
  "deflection-neutral-390x844-chalkboard",
  "deflection-neutral-390x844-projector"
]);
if(lastTwo){
  const last=new Set(["uniform-three-point-trisection-1024x571-chalkboard","uniform-equal-potential-1024x571-chalkboard"]);
  for(const n of focusCases)if(!last.has(n))focusCases.delete(n);
  assert.equal(focusCases.size,2);
}
if(focused)assert.equal(model,E01,'focused exact E01 replay only');
const inventory=modules[model];
assert.ok(inventory&&['field','motion'].includes(group),'explicit E01/E02 group required');
const selected=inventory.filter(x=>model===E01?(x.mode!=='tube')===(group==='field'):(x.mode!=='oil')===(group==='field'));
const out=path.resolve('artifacts/v4-dot-night-cl4-'+group);
fs.mkdirSync(out,{recursive:true});
const git=(args)=>execFileSync('git',args,{encoding:'utf8'}).trim();
const sha=b=>createHash('sha256').update(b).digest('hex');
const ds=model===E01?'electroRendered':'capacitorRendered';
const rects=['right-control-panel','floating-scope-dock','fullscreen-title','fullscreen-formula','fullscreen-controls','story-hud'];
const T=(page,id)=>page.getByTestId(id);
const K=(page)=>T(page,'simulation-canvas');
const report={schema:'pf-v4-night-cl4-probe/v1',repository:'riyuewuxing/PhysForge',product:PRODUCT,model,group,
  scope:focused?'only-previous-formula-scroll-observer-holds':dampingOnly?'only-two-advanced-damping-control-holds':'complete-model-evidence',auditSha:git(['rev-parse','HEAD']),runner:process.env.RUNNER_OS??null,runId:process.env.GITHUB_RUN_ID??null,
  runAttempt:process.env.GITHUB_RUN_ATTEMPT??null, rows:[],issues:[],
  boundaries:['Acts only on classroom simulations.','Rendered samples are not encoded video frame counts.',
    'Geometry is measured browser triage, not independent visual sign-off.','Physical devices, system-CJK independence, BYOK and L3 NOT_RUN.']};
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
  const isTarget=c=>['simulation-canvas','sf-canvas'].includes(c.canvas.dataset.testid);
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
  const inkColors=new Set(['#0369a1','#38bdf8','#166534','#4ade80']);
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
  assert.ok(v&&v.t===0,'real selected initial state missing');
  if(model===E01){
    assert.equal(v.mode,{point:'dipole-point-charges',uniform:'uniform-three-point',tube:'deflection-tube'}[spec.mode]);
    if(spec.mode==='point'){assert.equal(v.q1MicroC,3);assert.equal(v.q2MicroC,spec.q2);}
    if(spec.mode==='uniform')assert.deepEqual([v.phiA,v.phiB,v.phiC],spec.phi);
    if(spec.mode==='tube')assert.deepEqual([v.testChargeRatio,v.uAccelV,v.uDeflectV],[spec.eta,spec.u1,spec.u2]);
  }else{
    assert.deepEqual([v.distanceMm,v.sourceVoltageU0,v.switchMode,v.groundMode,v.areaRatioS,v.dielectricEr,v.oilDropEnabled],
      [spec.d,spec.u,spec.s,spec.g,spec.area,spec.er,spec.mode==='oil']);
  }
}
function checkRenderedPhysics(spec,v,initial){
  assert.ok(v&&typeof v.t==='number','physical snapshot not from the canvas');
  if(model===E01){
    if(spec.mode==='point'){
      const fields=[[-1.2,v.q1MicroC],[1.2,v.q2MicroC]].map(([x,q])=>{
        const dx=v.px-x,r=Math.hypot(dx,v.py,.01);return [q/r,q*dx/r**3,q*v.py/r**3];
      });
      const [phi,ex,ey]=fields[0].map((n,i)=>n+fields[1][i]);must(v.phi,phi,'normalized potential');must(v.Ex,ex,'normalized Ex');must(v.Ey,ey,'normalized Ey');
    }else if(spec.mode==='uniform'){
      const [a,b,c]=[v.phiA,v.phiB,v.phiC],ex=(.2*(b-a)-2*(c-a))/5.48,ey=(1.6*(c-a)-2.9*(b-a))/5.48;
      must(v.Ex,ex,'uniform field Ex');must(v.Ey,ey,'uniform field Ey');
      must(v.phi,a-ex*(v.px+1.4)-ey*(v.py+.9),'uniform sampled potential');
      assert.equal(v.constructionDefined,a===b&&b===c?0:1);
      if(v.constructionDefined){
        must(v.constructionPhi,[a,b,c].sort((x,y)=>x-y)[1],'mid-value equipotential');
        must(ex*(v.constructionEndX-v.constructionStartX)+ey*(v.constructionEndY-v.constructionStartY),0,'orthogonality');
      }else assert.equal(v.constructionEndX,undefined);
    }else{
      const speed=Math.sqrt(2*Math.abs(v.testChargeRatio)*v.uAccelV),a=v.testChargeRatio*v.uDeflectV/2;
      must(v.vx,speed,'tube longitudinal speed');
      if(!speed){
        must(v.px,-1.4,'neutral stationary x');must(v.py,0,'neutral stationary y');must(v.vy,0,'neutral vertical speed');
        assert.equal(v.tubePhase,0);assert.equal(v.yExit,undefined);return;
      }
      const enter=.4/speed,leave=2.4/speed,inside=Math.min(Math.max(v.t-enter,0),leave-enter),after=Math.max(0,v.t-leave);
      must(v.py,inside*inside*a/2+after*inside*a,'tube v-directed y',1e-6);must(v.vy,inside*a,'tube vy',1e-6);
      if(v.terminal===1){must(v.t,enter+Math.sqrt(2/Math.abs(a)),'tube contact time');must(v.py,Math.sign(a),'tube contact y');assert.equal(v.yExit,undefined);}
      if(v.tubePhase===2){must(v.yExit,.5*a*(leave-enter)**2,'tube exit y');must(v.Ey,0,'no fringe field');}
    }
  }else{
    const D=v.distanceMm/1e3,C=8.8541878128e-12*.04*v.areaRatioS*v.dielectricEr/D;
    const voltage=v.switchMode==='open-const-q'?8.8541878128e-12*.04/.02*v.sourceVoltageU0/C:v.sourceVoltageU0;
    const bottom=v.groundMode==='bottom'?0:v.groundMode==='top'?-voltage:-voltage/2;
    must(v.capacitancePF,C*1e12,'C pF');must(v.chargeNC,C*voltage*1e9,'signed Q nC');
    must(v.voltageV,voltage,'signed voltage');must(v.fieldEy,-voltage/D,'signed Ey');
    must(v.phiTopV,bottom+voltage,'top reference');must(v.phiBottomV,bottom,'bottom reference');must(v.phiPV,bottom+voltage*spec.f,'probe reference');
    if(v.oilDropEnabled){
      const b=spec.beta,a=9.8*(voltage/(D*10000)-1),h=D/2;
      const H=b?-Math.expm1(-b*v.t)/b:v.t;
      must(v.dropHeightMm,1e3*(h+a*(b?(v.t-H)/b:v.t*v.t/2)),'drop height in mm',1e-6);
      must(v.dropVyMmS,1e3*a*H,'drop speed in mm/s',1e-6);
      must(v.dropAcceleration,a-b*v.dropVyMmS/1e3,'drop acceleration');
      assert.ok(v.dropChargeC<0,'negative drop sign');
      if(v.terminal){assert.equal(v.dropContact,Math.sign(a));must(v.dropHeightMm,v.dropContact===1?D*1e3:0,'terminal at real plate');}
    }else assert.equal(v.dropHeightMm,undefined);
  }
  if(initial&&spec.mode==='cap'){
    assert.deepEqual({...v,t:0},{...initial,t:0},'static capacitor geometry/field drifted during observer clock');
  }
}
const fmt=(f)=>({file:path.relative(out,f),sha256:sha(fs.readFileSync(f)),bytes:fs.statSync(f).size});
async function readScene(p,canvas='simulation-canvas'){
  return T(p,canvas).evaluate((c,keys)=>{
    const r=c.getBoundingClientRect(),q=window.__pfNightCl4?.get(c);
    const box=(e)=>{const b=e.getBoundingClientRect();return [b.left,b.top,b.right,b.bottom];};
    const chrome=keys.flatMap(k=>{
      const n=document.querySelector('[data-testid="'+k+'"]');
      return n&&n.getClientRects().length&&getComputedStyle(n).visibility!=='hidden'?[{id:k,box:box(n)}]:[];
    });
    return {paint:q??null,stage:box(c),pixelSize:[c.width,c.height],chrome,
      view:JSON.parse(c.dataset.capacitorView||'null'),theme:document.documentElement.dataset.theme,
      title:document.querySelector('[data-testid="fullscreen-title"]')?.textContent??null,
      story:document.querySelector('[data-testid="story-progress"]')?.textContent??null,
      caption:document.querySelector('[data-testid="story-caption"]')?.textContent??null};
  },rects);
}
function reviewGeometry(row,stageName,spec,o){
  const [sx,sy,ex,ey]=o.stage;
  const w=ex-sx,h=ey-sy;
  if(!(w>0&&h>0&&o.paint)){
    issue(row,'B/missing-native-paint',{stageName,stage:o.stage});
    return;
  }
  const lines=o.paint.text.filter(t=>t.kind==='fillText');
  const important=(x)=>model===E01?/^[ABC]\(|^(?:q[₁₂]|D \(|E = )|极板|全平面等势|φ\* (?:剖面|中垂线)/.test(x):/上板|下板|正对|油滴|静电计|接地|^P[: （]|^[-−]?\d+(?:\.\d+)?\s*V$/.test(x);
  const ink=lines.filter(x=>important(x.text));
  check(row,'B/no-semantic-ink',ink.length>0,stageName);
  const intersects=(a,b)=>Math.min(a[2],b[2])-Math.max(a[0],b[0])>1&&Math.min(a[3],b[3])-Math.max(a[1],b[1])>1;
  for(const item of ink){
    const b=item.box;
    if(b[0]<-1||b[1]<-1||b[2]>w+1||b[3]>h+1)issue(row,'B/ink-stage-clip',{stageName,text:item.text,box:b,stage:[w,h]});
    for(const x of o.chrome){
      const chrome=[x.box[0]-sx,x.box[1]-sy,x.box[2]-sx,x.box[3]-sy];
      if(intersects(b,chrome))issue(row,'B/ink-behind-'+x.id,{stageName,text:item.text,ink:b,obstacle:chrome});
    }
  }
  for(const [i,a] of ink.entries())for(const b of ink.slice(i+1))if(a.text!==b.text&&intersects(a.box,b.box))
    issue(row,'B/ink-overlap',{stageName,text:[a.text,b.text],boxes:[a.box,b.box]});
  if(model===E01&&spec.mode==='point'){
    const signs=lines.filter(x=>/^[+−]$/.test(x.text));
    check(row,'E/charge-signs',signs.some(x=>x.text==='+')&&(spec.q2<0?signs.some(x=>x.text==='−'):signs.filter(x=>x.text==='+').length>=2),{stageName,signs});
    check(row,'E/profile-native',o.paint.insets.length>0&&ink.some(x=>spec.q2>0?x.text.includes('中垂线'):x.text.includes('剖面')),{stageName,profile:o.paint.insets,visibleText:ink.map(x=>x.text)});
  }
  if(model===E01&&spec.mode==='uniform'){
    check(row,'E/point-labels',['A','B','C'].every((l,i)=>lines.some(x=>x.text===l+'('+spec.phi[i]+'V)')),stageName);
    check(row,'E/zero-construction-label',ink.some(x=>x.text.includes('全平面等势'))===spec.phi.every(v=>v===spec.phi[0]),stageName);
  }
  if(model===E01&&spec.mode==='tube')check(row,'E/plates-signed',lines.some(x=>x.text.includes('+ 极板'))&&lines.some(x=>x.text.includes('− 极板')),stageName);
  if(model===E02&&o.view){
    const meter=o.view.boxes?.find(b=>b.id==='meter');
    if(meter)for(const a of o.chrome){
      const b=[meter.left*w/o.view.width,meter.top*h/o.view.height,meter.right*w/o.view.width,meter.bottom*h/o.view.height];
      const c=[a.box[0]-sx,a.box[1]-sy,a.box[2]-sx,a.box[3]-sy];
      if(intersects(b,c))issue(row,'B/meter-behind-'+a.id,{stageName,meter:b,chrome:c});
    }
  }
  if(model===E02&&row.frames[stageName]?.state){
    const s=row.frames[stageName].state;
    const marks=lines.filter(v=>v.text==='+'||v.text==='−');
    const arrows=o.paint.straightInk?.filter(v=>['#166534','#4ade80'].includes(v.color)&&Math.abs(v.a[0]-v.b[0])<1&&Math.abs(v.a[1]-v.b[1])>.25)??[];
    const down=Math.sign(-s.fieldEy);
    if(s.fieldEy===0)check(row,'E/zero-field-ink',arrows.length===0&&marks.length===0,{stageName,arrows,marks});
    else{
      check(row,'E/electrical-arrow-direction',arrows.length>=2&&arrows.every(v=>Math.sign(v.b[1]-v.a[1])===down),{stageName,physicalEy:s.fieldEy,arrows});
      const plus=marks.filter(v=>v.text==='+'),minus=marks.filter(v=>v.text==='−');
      const topSigned=s.chargeNC>0?plus:minus,bottomSigned=s.chargeNC>0?minus:plus;
      check(row,'E/polarity-paint',topSigned.length>=2&&bottomSigned.length>=2&&Math.max(...topSigned.map(v=>v.y))<Math.min(...bottomSigned.map(v=>v.y)),
        {stageName,physicalQ:s.chargeNC,topSigned,bottomSigned});
    }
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
    if(entry.scroll<=1||entry.bottom-entry.top<4)continue;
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
  console.log('CL4_CASE '+simple({name,result:row.result,frames:Object.keys(row.frames),issues:rollup,first:row.issues.slice(0,1),samples:row.trace?.length,svg:row.svg?.sha256,file:row.html?.sha256}));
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
    const d=panel.locator('details').filter({hasText:'更多参数与图层'});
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
      plotSize:q?.querySelector('canvas')?[q.querySelector('canvas').width,q.querySelector('canvas').height]:null};
  });
}
function unitsFor(s){
  if(model===E02)return {dropHeightMm:'mm',dropVyMmS:'mm/s',dropAcceleration:'m/s²',distanceMm:'mm',voltageV:'V',phiPV:'V',capacitancePF:'pF',chargeNC:'nC',fieldE:'V/m',fieldEy:'V/m',storedEnergyUJ:'μJ'};
  return s.mode==='deflection-tube'?{py:'m',vy:'m/s',ek:'J',tubeWork:'J'}:
    {phi:s.mode==='dipole-point-charges'?'Φ₀':'V',eMag:s.mode==='dipole-point-charges'?'E₀':'V/m',ek:'J',totalEnergy:'J'};
}
async function enableScope(p){
  if(!await T(p,'floating-scope-dock').isVisible()){
    const b=T(p,'btn-expand-oscilloscope');
    if(await b.isVisible())await b.click();
  }
  await T(p,'floating-scope-dock').waitFor({state:'visible'});
}
async function validateSync(p,s){
  const readout=model===E01?'electro-readouts':'capacitor-readouts';
  await p.waitForFunction(([id,t])=>{
    const r=document.querySelector('[data-testid="'+id+'"]'),plot=document.querySelector('[data-testid="uplot-container"]');
    return r&&plot&&Math.abs(Number(r.dataset.sampleTime)-t)<1e-8&&Math.abs(Number(plot.dataset.lastSampleT)-t)<1e-8;
  },[readout,s.t],{timeout:3000});
}
async function layerChecks(p,row,spec){
  const panel=T(p,'right-control-panel'),advanced=panel.locator('details').filter({hasText:'更多参数与图层'});
  if(await advanced.count()===1&&(await advanced.getAttribute('open'))===null)await advanced.locator('summary').click();
  const state=await read(p);row.layerChecks=[];
  for(const [i,label] of layers[model].entries()){
    const applicable=model===E02?true:(i===0?spec.mode!=='tube'&&!(spec.mode==='uniform'&&spec.phi.every(x=>x===spec.phi[0])):i===3?spec.mode==='point':true);
    const box=panel.getByRole('checkbox',{name:label,exact:true});
    if(!await box.count()){
      row.layerChecks.push({label,applicable,control:'absent'});
      check(row,'F/layer-control-missing',!applicable,label);continue;
    }
    await checkPortion(row,'F/layer-probe',async()=>{
      assert.ok(await box.isChecked(),'stock layer off: '+label);
      await box.scrollIntoViewIfNeeded();await p.mouse.move(8,8);await settle(p);
      const before=await datum(p);
      await box.uncheck();await p.mouse.move(8,8);await settle(p);const off=await datum(p);
      await box.check();await p.mouse.move(8,8);await settle(p);const restored=await datum(p);
      const stateUnchanged=same(await read(p),state);
      row.layerChecks.push({label,applicable,before,off,restored,changed:off!==before,stateUnchanged});
      check(row,'F/layer-no-effect',!applicable||off!==before,label);
      check(row,'F/layer-nonreversible',before===restored&&stateUnchanged,label);
    });
  }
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

async function parameterChecks(p,row,spec,initial){
  if(spec.mode==='point'){
    if(spec.signed)return;
    const plan=['q2MicroC',2],actual=await changeParam(p,...plan),s=await read(p);
    assert.equal(Number(actual),2);assert.equal(s.q2MicroC,2);checkRenderedPhysics(spec,s);
    row.params={plan,state:s};return;
  }
  if(model===E02&&spec.id==='millikan-oil-drop-balance'){
    row.params={variants:[]};
    for(const u of [210,190]){
      const value=await changeParam(p,'sourceVoltageU0',u),s=await read(p);
      assert.equal(Number(value),u);assert.equal(s.sourceVoltageU0,u);assert.equal(s.t,0);
      checkRenderedPhysics(spec,s);assert.equal(Math.sign(s.dropAcceleration),Math.sign(u-200));
      row.params.variants.push({value,state:s});
      await T(p,'btn-step').click();await settle(p);const tick=await read(p);
      assert.ok(tick.t>0);checkRenderedPhysics(spec,tick);
      assert.equal(Math.sign(tick.dropVyMmS),Math.sign(u-200));
      row.params.variants.at(-1).step=tick;
    }
    return;
  }
  if(!spec.change)return;
  const [key,value]=spec.change,actual=await changeParam(p,key,value),s=await read(p);
  assert.equal(actual,String(value));assert.equal(s.t,0);
  if(key in s)assert.equal(s[key],value);
  checkRenderedPhysics(key==='stokesDrag'?{...spec,beta:value}:spec,s);
  if(key==='groundMode'){
    for(const k of ['voltageV','fieldEy','chargeNC','capacitancePF'])must(s[k],initial[k],'gauge leaves '+k);
    assert.notEqual(s.phiPV,initial.phiPV);
  }
  if(spec.id==='capacitor-reversed-polarity')assert.equal(s.fieldEy,0);
  if(spec.id==='capacitor-reference-double-gap'){
    must(s.chargeNC,initial.chargeNC,'fixed charge');must(s.fieldEy,initial.fieldEy,'fixed field');must(s.voltageV,initial.voltageV/2,'half voltage');
  }
  if(key==='stokesDrag')assert.ok(s.terminalVelocityMmS!==undefined,'damping witness missing after genuine input');
  if(key in s)assert.notEqual(s[key],initial[key],'stock and changed values must differ');
  row.params={plan:spec.change,state:s};
}

async function signedReadout(p,s,offline=false){
  const keys=[['capacitancePF','pF'],['chargeNC','nC'],['voltageV','V'],['fieldEy','V/m'],['phiPV','V']];
  if(s.oilDropEnabled)keys.push(['dropHeightMm','mm'],['dropVyMmS','mm/s'],['dropAcceleration','m/s²']);
  const wanted=Object.fromEntries(keys.map(([key,unit])=>[key,s[key].toFixed(3)+' '+unit]));
  const prefix=offline?'sf-capacitor-':'capacitor-';
  await p.waitForFunction(([prefix,wanted])=>Object.entries(wanted).every(([k,v])=>document.querySelector('[data-testid="'+prefix+k+'"]')?.textContent===v),
    [prefix,wanted],{timeout:3000});
  return {sampleTime:s.t,values:wanted};
}

function axisChecks(row,pair,state){
  const units=unitsFor(state),a=units[pair.A?.key],b=units[pair.B?.key];
  check(row,'F/axes-units',!!a&&!!b&&pair.A.title.includes('('+a+')')&&pair.B.title.includes('('+b+')'),{a,b,pair});
  if(a&&b)check(row,'F/axes-split',pair.units===(a===b?'shared':'separate'),{a,b,pair});
  check(row,'F/plot-binding',pair.A?.key===pair.plotA&&pair.B?.key===pair.plotB&&pair.count>=2&&pair.plotSize?.every(x=>x>0),pair);
}
async function recordMotion(p,row,spec,initial){
  await enableScope(p);
  const play=T(p,'topbar-transport').getByTestId('btn-play-pause');
  const step=T(p,'btn-step'),reset=T(p,'topbar-transport').getByTestId('btn-reset');
  const hit=!!spec.hit,end=spec.mode==='tube'?.63:spec.mode==='oil'?.36:.3;
  assert.ok(await play.isEnabled(),'this lesson has an observable browser clock, even when geometry is static');
  await p.evaluate((ds)=>{
    const trace=[];
    function loop(now){
      const d=JSON.parse(document.querySelector('[data-testid="simulation-canvas"]')?.dataset[ds]||'null');
      if(d&&(!trace.length||d.t!==trace.at(-1).render.t))trace.push({raf:now,render:d});
      window.__cl4MotionRequest=requestAnimationFrame(loop);
    }
    window.__cl4Motion=trace;window.__cl4MotionRequest=requestAnimationFrame(loop);
  },ds);
  await settle(p);
  await play.click();
  await p.waitForFunction(([ds,end,hit])=>{
    const d=JSON.parse(document.querySelector('[data-testid="simulation-canvas"]')?.dataset[ds]||'null');
    return d&&(hit?d.terminal===1:d.t>=end);
  },[ds,end,hit]);
  if(!hit&&await play.getAttribute('aria-label')==='暂停')await play.click();
  if(hit)await p.waitForFunction(()=>document.querySelector('[data-testid="topbar-transport"] [data-testid="btn-play-pause"]')?.getAttribute('aria-label')==='运行');
  const final=await read(p);
  await validateSync(p,final);
  if(model===E02)row.currentDomReadouts=await signedReadout(p,final);
  row.trace=await p.evaluate(()=>{cancelAnimationFrame(window.__cl4MotionRequest);return window.__cl4Motion;});
  assert.ok(row.trace.length>=3,'not enough distinct actual painted samples: '+row.trace.length);
  assert.equal(row.trace[0].render.t,0);
  for(const x of [...row.trace,{render:final}])checkRenderedPhysics(spec,x.render,initial);
  if(hit){
    const firstHit=row.trace.findIndex(x=>x.render.terminal===1);
    assert.ok(firstHit>0&&row.trace[firstHit-1].render.t<final.t,'missing actual preterminal position');
    if(spec.mode==='oil')must(final.t,Math.sqrt(2*(spec.d/2e3)/9.8),'free-flight first contact',1e-7);
    assert.equal(final.terminal,1);
  }
  if(spec.mode==='tube'&&spec.eta&&!hit){
    assert.ok(row.trace.some(x=>x.render.tubePhase===1)&&row.trace.some(x=>x.render.tubePhase===2));
  }
  await record(p,row,'native-stop',spec);
  row.axes=[await axis(p)];axisChecks(row,row.axes[0],final);
  const ch=T(p,'scope-channel-a');const key=await ch.getAttribute('data-channel-key');
  await ch.click();
  await p.waitForFunction(k=>{
    const a=document.querySelector('[data-testid="scope-channel-a"]'),q=document.querySelector('[data-testid="uplot-container"]');
    return a&&q&&a.dataset.channelKey!==k&&q.dataset.plotChannelA===a.dataset.channelKey;
  },key);
  const after=await axis(p);row.axes.push(after);axisChecks(row,after,final);
  await settle(p);
  check(row,'D/pause-drift',same(await read(p),final),final.t);
  await step.click();await settle(p);
  const tick=await read(p);
  if(hit)assert.deepEqual(tick,final,'terminal step should not fake further evolution');
  else{
    must(tick.t-final.t,1/60,'true single step',1e-8);
    checkRenderedPhysics(spec,tick,initial);
  }
  await validateSync(p,tick);row.step={before:final.t,after:tick.t,state:tick};
  await reset.click();await wait(p,'simulation-canvas','t',0);checkInitial(spec,await read(p));
}
async function exportSvg(p,row,spec){
  const control=T(p,'btn-export-studio');
  if(await control.isVisible())await control.click();
  else {await toolsMenu(p);await T(p,'btn-export-studio-menu').click();}
  const preview=T(p,'svg-preview-box');await preview.waitFor({state:'visible'});
  const [download]=await Promise.all([p.waitForEvent('download'),T(p,'btn-download-svg').click()]);
  const file=path.join(out,row.name+'.svg');await download.saveAs(file);
  const xml=fs.readFileSync(file,'utf8');
  const observed=await p.evaluate(raw=>{
    const d=new DOMParser().parseFromString(raw,'image/svg+xml'),e=d.documentElement;
    const count=(tag)=>[...e.querySelectorAll(tag)].filter(x=>!x.closest('defs')).length;
    return {root:e.localName,viewBox:e.getAttribute('viewBox'),lines:count('line'),circles:count('circle'),polylines:count('polyline'),paths:count('path'),
      text:[...e.querySelectorAll('text')].map(x=>x.textContent.trim()),
      arrowShafts:[...e.querySelectorAll('line[marker-end]')].filter(x=>!x.closest('defs')).map(x=>['x1','y1','x2','y2'].map(k=>Number(x.getAttribute(k)))),
      parseError:!!d.querySelector('parsererror')};
  },xml);
  row.svg={...fmt(file),observed,suggestedName:download.suggestedFilename()};
  assert.ok(observed.root==='svg'&&!observed.parseError&&observed.viewBox&&observed.circles>=1&&!/NaN|Infinity/.test(xml),'not actual finite printable SVG');
  if(spec.mode==='uniform')assert.ok(['A','B','C'].every(l=>observed.text.some(t=>t.startsWith(l+' '))),'native SVG named potential points missing');
  if(model===E02){
    assert.ok(['上板','下板','P '].every(l=>observed.text.some(t=>t.startsWith(l))),'native SVG signed readings missing');
    const state=await read(p),down=Math.sign(-state.fieldEy);
    const arrows=observed.arrowShafts;
    assert.ok(state.fieldEy===0?arrows.length===0:arrows.length===5&&arrows.every(([x1,y1,x2,y2])=>x1===x2&&Math.sign(y2-y1)===down),
      'native SVG signed electric field differs from actual canvas sample');
  }
  row.svgPreview=await photo(p,row.name+'-svg-preview',{element:preview});
}
async function controlsCase(spec){
  const motion=spec.mode==='tube'&&spec.eta!==0||spec.mode==='oil'&&!!spec.hit;
  await withPage(spec.id+'-controls',[1280,720,1],async(p,row)=>{
    let initial=await openStock(p,spec,'chalkboard');
    row.controlScope='native/pause/reset/axes/parameters; exported using actual button after stock restored';
    await checkPortion(row,'F/camera',()=>cameraChecks(p,row,initial));
    await checkPortion(row,'F/layers',()=>layerChecks(p,row,spec));
    await checkPortion(row,'D/motion',()=>recordMotion(p,row,spec,initial));
    // Restore by real preset selector even when a distinct diagnostic failed.
    await openStock(p,spec,'chalkboard');
    initial=await read(p);
    await checkPortion(row,'F/parameters',async()=>{
      await parameterChecks(p,row,spec,initial);
      if(model===E02&&row.params){
        row.changedDomReadouts=await signedReadout(p,await read(p));
        await record(p,row,'actual-parameter-changed',spec);
      }
    });
    await openStock(p,spec,'chalkboard');
    await checkPortion(row,'E/svg',()=>exportSvg(p,row,spec));
  },{video:motion});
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
    if(model===E02)row.fileDomReadouts=await signedReadout(p,sampled,true);
    await record(p,row,'step',spec,{canvas:'sf-canvas'});
    await rst.click();await wait(p,'sf-canvas','t',0);
    const back=await read(p,'sf-canvas');assert.deepEqual(back,first,'offline reset restores exact initial scope');
    row.offline={source:PRODUCT,urlProtocol:'file:',onLine:false,time:[first.t,sampled.t,back.t],network:row.external};
  },{offline:true});
}

async function dampingCase(spec){
  await withPage(spec.id+'-advanced-damping',[1280,720,1],async(p,row)=>{
    const stock=await openStock(p,spec,'chalkboard');
    assert.equal(stock.terminalVelocityMmS,undefined,'stock is explicitly undamped');
    await parameterChecks(p,row,spec,stock);
    const held=await read(p);
    assert.ok(held.terminalVelocityMmS!==undefined,'actual damped cap state missing');
    row.changedDomReadouts=await signedReadout(p,held);
    row.frames.beforeStep={image:await photo(p,row.name+'-beta4'),state:held};
    await T(p,'btn-step').click();
    await settle(p);
    const stepped=await read(p);
    must(stepped.t,1/60,'real damped single step before contact',1e-8);
    checkRenderedPhysics({...spec,beta:4},stepped,held);
    assert.equal(Math.sign(stepped.dropVyMmS),spec.hit,'signed damping direction from actual browser');
    assert.equal(stepped.terminal,0,'before first contact');
    row.stepDomReadouts=await signedReadout(p,stepped);
    row.frames.step={image:await photo(p,row.name+'-step'),state:stepped};
    await openStock(p,spec,'chalkboard');
    assert.deepEqual(await read(p),stock,'actual re-selection restores stock before further work');
  });
}

let browser,server,origin;
try{
  report.dist=verifyDist();
  const served=await startDistServer();origin=served.origin;server=served.server;
  browser=await launchBrowser();report.browser=browser.version();
  for(const spec of selected){
    if(dampingOnly){if(spec.mode==='oil'&&spec.hit)await dampingCase(spec);continue;}
    if(focused){
      for(const vp of sizes)for(const theme of themes)if(focusCases.has(spec.id+'-'+vp[0]+'x'+vp[1]+'-'+theme))await matrixCase(spec,vp,theme);
      continue;
    }
    if(spec.signed){
      for(const [vp,theme] of [[sizes[0],'chalkboard'],[sizes[5],'projector']])await matrixCase(spec,vp,theme);
      continue;
    }
    for(const vp of sizes)for(const theme of themes)await matrixCase(spec,vp,theme);
    await controlsCase(spec);
    await offlineCase(spec);
  }
}catch(e){report.issues.push(String(e.stack||e));}
finally{
  await browser?.close();
  if(server)await new Promise(r=>server.close(r));
  const expected=dampingOnly?2:focused?[...focusCases].filter(n=>selected.some(s=>n.startsWith(s.id+'-'))).length:selected.reduce((n,s)=>n+(s.signed?2:14),0);
  report.expectedRows=expected;
  if(report.rows.length!==expected)report.issues.push('Missing matrix rows: expected '+expected+'; observed '+report.rows.length);
  report.result=report.issues.length||report.rows.some(r=>r.result!=='SCOPED_PASS')?'HOLD':'SCOPED_AUTOMATED_PASS_NOT_STRICT';
  const file=path.join(out,'report.json');
  fs.writeFileSync(file,JSON.stringify(report,null,2)+'\n');
  const summary={product:PRODUCT,auditSha:report.auditSha,browser:report.browser,result:report.result,
    rows:report.rows.length,passed:report.rows.filter(r=>r.result==='SCOPED_PASS').length,
    images:report.rows.reduce((n,r)=>n+Object.keys(r.frames).length+(['directTail','storyTail','failure','svgPreview'].filter(k=>r[k]).length),0),
    samples:report.rows.reduce((n,r)=>n+(r.trace?.length||0),0),
    svg:report.rows.filter(r=>r.svg).length,html:report.rows.filter(r=>r.offline).length,video:report.rows.filter(r=>r.nativeWebM).length,
    faults:report.issues,holds:report.rows.filter(r=>r.result==='HOLD').map(r=>[r.name,[...new Set(r.issues.map(x=>x.key))]]),
    reportSha256:fmt(file).sha256};
  fs.writeFileSync(path.join(out,'summary.json'),JSON.stringify(summary,null,2)+'\n');
  console.log('CL4_SUMMARY '+simple(summary));
}
if(report.result==='HOLD')process.exitCode=1;
