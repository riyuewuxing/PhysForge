import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {launchBrowser,startDistServer} from './visual-audit.mjs';
const ids=['conical-pendulum-steady'],dist='apps/web/dist',out='artifacts/dot-m07-cone-two-period';
const h=b=>createHash('sha256').update(b).digest('hex');fs.mkdirSync(out,{recursive:true});
const walk=d=>fs.readdirSync(d,{withFileTypes:true}).sort((a,b)=>a.name<b.name?-1:a.name>b.name?1:0).flatMap(e=>{const f=path.join(d,e.name);return e.isDirectory()?walk(f):[[path.relative(dist,f),h(fs.readFileSync(f))]];});
const report={scope:'M07 steady cone only, original 75-state gate retained and two full periods to give adequate real render coverage',source:execFileSync('git',['rev-parse','HEAD'],{encoding:'utf-8'}).trim(),dist:h(JSON.stringify(walk(dist))),cases:[],photos:{},errors:[],outside:[]};
assert.equal(report.dist,'1a5fdbdb487765c68a6e3461b82ff015322dcd8dc8a0f02f3e585ce836644ea4');
const {server,origin}=await startDistServer();let b,c,p;
try{
 b=await launchBrowser();report.browser=b.version();
 for(const id of ids){
  const disk=false,folder=out+'/'+id;fs.mkdirSync(folder,{recursive:true});
  c=await b.newContext({viewport:{width:3840,height:2160},deviceScaleFactor:1,locale:'zh-CN',serviceWorkers:'block',recordVideo:{dir:folder,size:{width:1280,height:720}}});
  await c.addInitScript(()=>{
   const proto=CanvasRenderingContext2D.prototype, stores=new WeakMap(),paths=new WeakMap();
   for(const op of ['fillRect','strokeRect','beginPath','arc','fill','fillText']){
    const fn=proto[op];proto[op]=function(...a){
     const canvas=this.canvas;
     if(canvas?.dataset.testid==='simulation-canvas'){
      const box=canvas.getBoundingClientRect(),m=this.getTransform(),sx=box.width/canvas.width,sy=box.height/canvas.height;
      const xy=(x,y)=>[(m.a*x+m.c*y+m.e)*sx,(m.b*x+m.d*y+m.f)*sy];
      if(op==='fillRect'&&a[0]===0&&a[1]===0&&Math.abs(a[2]*m.a-canvas.width)<2&&Math.abs(a[3]*m.d-canvas.height)<2)stores.set(canvas,{a:null,b:null,bobs:[],labels:[]});
      const q=stores.get(canvas),color=String(this.strokeStyle).toLowerCase();
      if(q&&op==='strokeRect'&&['#0369a1','#be185d'].includes(color)){
       q[color==='#0369a1'?'a':'b']=xy(a[0]+a[2]/2,a[1]+a[3]/2);
      }
      if(op==='beginPath')paths.delete(this);
      if(op==='arc')paths.set(this,xy(a[0],a[1]));
      if(q&&op==='fill'&&String(this.fillStyle).toLowerCase()==='#b45309'&&paths.has(this))q.bobs.push(paths.get(this));
      if(q&&op==='fillText'&&['A','B','θ 真倾角','水平俯视 · 同一相位'].includes(a[0]))q.labels.push({name:a[0],xy:xy(a[1],a[2]),font:this.font});
     }
     return fn.apply(this,a);
    };
   }
   window.pfM07ActorRead=()=>{const e=document.querySelector('[data-testid=simulation-canvas]');if(!e?.dataset.turntableRendered)return null;
    return {s:JSON.parse(e.dataset.turntableRendered),v:JSON.parse(e.dataset.turntableViewport),paint:stores.get(e),ms:performance.now()};
   };
   let recording=false;const a=[];window.pfM07ActorTrace=a;window.pfM07Start=()=>{recording=true;};
   const loop=()=>{if(recording&&a.length<1600){const f=window.pfM07ActorRead();if(f?.paint&&(!a.length||f.s.t>a.at(-1).s.t))a.push(f);}requestAnimationFrame(loop);};requestAnimationFrame(loop);
  });
  p=await c.newPage();p.on('pageerror',e=>report.errors.push(e.message));p.on('request',r=>{if(/^https?:/.test(r.url())&&!r.url().startsWith(origin+'/'))report.outside.push(r.url())});
  const t=x=>p.getByTestId(x),sample=()=>p.evaluate(()=>window.pfM07ActorRead());
  const settle=()=>p.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);});
  await p.goto(origin+'/PhysForge/?model=mech-conical-turntable');await p.waitForFunction(()=>Boolean(window.pfM07ActorRead()));
  await t('btn-tools-menu').click();await t('btn-theme').click();if(await t('tools-menu').isVisible())await t('btn-tools-menu').click();
  await p.waitForFunction(()=>document.documentElement.dataset.theme==='projector');
  await t('preset-select').selectOption(id);await t('btn-fullscreen-speech').click();await settle();
  const initial=await sample();assert.equal(initial.s.t,0);
  const startName=id+'-initial.png';report.photos[startName]=h(await p.screenshot({path:out+'/'+startName}));
  const play=p.locator('[data-testid=btn-play-pause]:visible');await p.evaluate(()=>window.pfM07Start());
  await play.click();await p.waitForFunction(()=>window.pfM07ActorRead()?.s.phaseRad>=4*Math.PI+.055,null,{timeout:14000});
  await play.click();await settle();const end=await sample();
  const trace=await p.evaluate(()=>window.pfM07ActorTrace);
  fs.writeFileSync(folder+'/trace.json',JSON.stringify(trace));
  const errors=[]; const minInset=[];
  for(const [i,z] of trace.entries()){
   const {s,v,paint}=z,k=.24*Math.min(v.width,v.height)*v.scale,m=(x,y)=>[.45*v.width+v.offsetX+x*k,.5*v.height+v.offsetY-y*k];
   const d=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
   let real;
   if(disk){
    assert.ok(paint.a&&paint.b,'missing actual block stroke at frame '+i);
    real=[paint.a,paint.b];errors.push(d(m(s.xA,s.yA),paint.a),d(m(s.xB,s.yB),paint.b));
   }else{
    assert.equal(paint.bobs.length,2,'both actual cone projections must exist at frame '+i);real=paint.bobs;
    const L=s.ropeLength,second=m(2.4*L+s.rA*Math.cos(s.phaseRad),1.1-.53*L+s.rA*Math.sin(s.phaseRad));
    errors.push(d(m(s.xA,s.yA),real[0]),d(second,real[1]));
   }
   for(const [x,y] of real)minInset.push(Math.min(x,y,v.width-x,v.height-y));
  }
  assert.ok(trace.length>=75,'must have at least 75 real Canvas render states (unchanged gate)');
  assert.ok(Math.max(...errors)<2,'paint centers differ from exact mapped positions');
  assert.ok(Math.min(...minInset)>20,'paint centers not projected within the display');
  const modelOracle=trace.map(({s})=>{
    const w=3.6,L=1.5,g=9.8,m=1;
    const cos=g/(w*w*L),r=L*Math.sqrt(1-cos*cos);
    return Math.max(Math.abs(s.tensionN-m*w*w*L),Math.abs(s.rA-r),
      Math.abs(s.xA-r*Math.cos(w*s.t)),Math.abs(s.phaseRad-w*s.t),Math.abs(s.period-2*Math.PI/w));
  });assert.ok(Math.max(...modelOracle)<1e-9);
  assert.ok(end.s.phaseRad>4*Math.PI&&Object.is((await sample()).s.t,end.s.t));
  const maxGap=Math.max(...trace.slice(1).map((z,i)=>z.s.t-trace[i].s.t));assert.ok(maxGap<.12);
  const endName=id+'-period-held.png';report.photos[endName]=h(await p.screenshot({path:out+'/'+endName}));
  const recording=p.video();await c.close();c=null;p=null;
  const f=await recording.path();const bytes=fs.readFileSync(f);
  report.cases.push({id,initial:initial.s,end:end.s,traceCount:trace.length,maxGap,oracleError:Math.max(...modelOracle),pixelError:Math.max(...errors),inset:Math.min(...minInset),video:{file:path.relative(out,f),bytes:bytes.length,sha256:h(bytes)},firstLabel:initial.paint?.labels,lastLabel:end.paint?.labels});
 }
 assert.deepEqual(report.errors,[]);assert.deepEqual(report.outside,[]);
 report.status='M07_STEADY_CONE_TWO_PERIOD_NATIVE_PASS_PENDING_VISUAL';
}catch(e){report.failure=e.stack;if(p){try{report.photos['unexpected.png']=h(await p.screenshot({path:out+'/unexpected.png',timeout:2400}));}catch{}}throw e;}
finally{fs.writeFileSync(out+'/report.json',JSON.stringify(report,null,2)+'\n');await c?.close();await b?.close();await new Promise(resolve=>server.close(resolve));}
