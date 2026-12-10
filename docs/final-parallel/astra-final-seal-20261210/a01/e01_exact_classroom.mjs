import fs from 'node:fs';
import path from 'node:path';import {pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync,spawnSync} from 'node:child_process';
import {launchBrowser,selectPreset,startDistServer} from '../../../../scripts/visual-audit.mjs';

const model='em-electrostatic-field',out='artifacts/a01-e01-field-'+process.env.PF_HOST,dist='apps/web/dist';
const digest=b=>createHash('sha256').update(b).digest('hex');
const git=args=>execFileSync('git',args,{encoding:'utf8'}).trim();
const source=git(['rev-parse','HEAD']),build=JSON.parse(fs.readFileSync('artifacts/premerge/exact-selected-build.json','utf8'));
const walk=p=>fs.readdirSync(p,{withFileTypes:true}).sort((a,b)=>a.name<b.name?-1:a.name>b.name?1:0).flatMap(e=>{
  const f=path.join(p,e.name);return e.isDirectory()?walk(f):e.name==='t02-build-provenance.json'?[]:[[path.relative(dist,f),digest(fs.readFileSync(f))]];
});
assert.equal(build.distSha256,digest(JSON.stringify(walk(dist))));
assert.equal(build.indexSha256,digest(fs.readFileSync(dist+'/index.html')));
assert.equal(git(['merge-base',build.source,source]),build.source);
assert.ok(git(['diff','--name-only',build.source,source]).split('\n').filter(Boolean).every(s=>/^(scripts\/|docs\/|\.github\/workflows\/)/.test(s)));
if(process.env.PHYSFORGE_PRODUCT_SHA)assert.equal(build.source,process.env.PHYSFORGE_PRODUCT_SHA);
fs.mkdirSync(out,{recursive:true});
const {server,origin}=await startDistServer();
const tests=[
 ['dipole-opposite-charges','q2MicroC',-3,.85],['equal-same-sign-charges','q2MicroC',3,.85],
 ['uniform-three-point-trisection','phiB',4,.7],['uniform-reordered-potential','phiB',12,.7],['uniform-equal-potential','phiC',4,.65],
 ['deflection-capacitor-tube','testChargeRatio',1,.68],['deflection-negative-charge','testChargeRatio',-1,.68],
 ['deflection-plate-contact','uDeflectV',16,.45],['deflection-neutral','testChargeRatio',0,.7]
];
const V=[[-1.4,-.9],[.2,1.1],[1.5,-.7]];
const near=(a,b,e=2e-6)=>assert.ok(Number.isFinite(a)&&Math.abs(a-b)<=e*Math.max(1,Math.abs(b)),JSON.stringify({a,b,e}));
const photoHashes={},result={},errors=[],external=[];
let browser;
try{
 browser=await launchBrowser();
 const offline=process.env.PF_HOST==='file', c=offline?'sf-canvas':'simulation-canvas', rd=offline?'sf-electro-readouts':'electro-readouts', plot=offline?'sf-uplot':'uplot-container';let exports=[];
 for(const [id,key,value,duration] of tests){
  const ctx=await browser.newContext({viewport:{width:1440,height:900},locale:'zh-CN',serviceWorkers:'block',offline}),page=await ctx.newPage();const contact=id==='deflection-plate-contact';
  page.setDefaultTimeout(15000);page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>{if(/^https?:/.test(r.url())&&(offline||!r.url().startsWith(origin+'/')))external.push(r.url());});
  const play=offline?page.getByTestId('sf-play-pause'):page.locator('[data-testid=topbar] [data-testid=btn-play-pause]');
  try{if(offline){const h=path.resolve(out,id+'.html');const r=spawnSync(process.execPath,['apps/singlefile-exporter/export.mjs','--model',model,'--preset',id,'--out',h],{encoding:'utf8',timeout:160000,maxBuffer:8e6});assert.equal(r.status,0,String(r.stderr).slice(-1000));const a=fs.readFileSync(h);assert.ok(a.length<2500000);exports.push({id,bytes:a.length,sha256:digest(a)});await page.goto(pathToFileURL(h).href);assert.equal(await page.evaluate(()=>navigator.onLine),false);assert.equal(await page.getByTestId('singlefile-shell').getAttribute('data-model-id'),model);const pan=page.getByTestId('sf-toggle-parameters');if(await pan.count()&&await pan.getAttribute('aria-expanded')==='false')await pan.click();}
  else{await page.goto(origin+'/PhysForge/?model='+model+'&preset='+id);await page.waitForFunction(()=>document.querySelector('[data-testid=app-shell]')?.dataset.modelId==='em-electrostatic-field');const expand=page.getByTestId('btn-expand-oscilloscope');if(await expand.isVisible())await expand.click();await selectPreset(page,id,true);}
  await page.waitForFunction(([key,value,c])=>{const s=JSON.parse(document.querySelector('[data-testid="'+c+'"]')?.dataset.electroRendered||'null');return s?.t===0&&s[key]===value;},[key,value,c]);
  await page.evaluate(c=>{cancelAnimationFrame(window.pfElRequest);window.pfElTrace=[];const sample=()=>{
   const s=JSON.parse(document.querySelector('[data-testid="'+c+'"]')?.dataset.electroRendered||'null'),v=window.pfElTrace;
   if(s&&s.t>(v.at(-1)?.t??-1))v.push(s);window.pfElRequest=requestAnimationFrame(sample);};sample();},c);
  const pic=async tag=>{const n=id+'-'+tag+'.png';photoHashes[n]=digest(await page.screenshot({path:out+'/'+n}));};
  await pic('initial');
  await play.click();
  const tmid=id.startsWith('deflection')&&id!=='deflection-neutral'?.19:duration/2;
  const active=async t=>await page.waitForFunction(([t,c])=>{const s=JSON.parse(document.querySelector('[data-testid="'+c+'"]')?.dataset.electroRendered||'null');return s&&(s.t>=t||s.terminal===1);},[t,c]);
  await active(tmid);
  await play.click();await pic('during');
  await play.click();await active(duration);
  if(!contact)await play.click();
  await page.waitForFunction(([c,rd,plot])=>{const s=JSON.parse(document.querySelector('[data-testid="'+c+'"]')?.dataset.electroRendered||'null');return s&&Math.abs(s.t-Number(document.querySelector('[data-testid="'+rd+'"]')?.dataset.sampleTime))<1e-9&&Math.abs(s.t-Number(document.querySelector('[data-testid="'+plot+'"]')?.dataset.lastSampleT))<1e-9;},[c,rd,plot],{timeout:8000});
  await pic('final');
  const canvas=page.getByTestId(c);
  const final=JSON.parse(await canvas.getAttribute('data-electro-rendered'));
  const trace=await page.evaluate(()=>{cancelAnimationFrame(window.pfElRequest);return window.pfElTrace;});
  assert.ok(trace.length>=8,id);const initial=trace[0];assert.equal(initial.t,0);assert.equal(trace.at(-1).t,final.t);
  let brackets=[];
  if(initial.mode==='dipole-point-charges'){
   const f=(x,y)=>[-1.2,1.2].map((xc,i)=>{const dx=x-xc,q=i?initial.q2MicroC:initial.q1MicroC,r=Math.hypot(dx,y,.01);return [q/r,q*dx/r**3,q*y/r**3];}).reduce((a,b)=>a.map((n,i)=>n+b[i]),[0,0,0]);
   const [pm,xm,ym]=f(0,.6);if(initial.q2MicroC<0){near(pm,0);near(ym,0);assert.ok(xm>0);}else{near(xm,0);assert.ok(pm>0&&ym>0);const [,x,y]=f(0,0);near(x,0);near(y,0);}
   for(const s of trace){
    const [p,x,y]=f(s.px,s.py);near(s.phi,p);near(s.Ex,x);near(s.Ey,y);near(s.ek+s.testChargeRatio*p,initial.totalEnergy,1e-5);
   }
   assert.ok(Math.abs(final.vy-initial.vy)>.03,id);
  }else if(initial.mode==='uniform-three-point'){
   const phi=[initial.phiA,initial.phiB,initial.phiC],[[ax,ay],[bx,by],[cx,cy]]=V;
   for(const s of trace){
    near(-s.Ex*(bx-ax)-s.Ey*(by-ay),phi[1]-phi[0]);near(-s.Ex*(cx-ax)-s.Ey*(cy-ay),phi[2]-phi[0]);
    near(s.phi,phi[0]-s.Ex*(s.px-ax)-s.Ey*(s.py-ay));
    for(const [p0,v0,p,v,E] of [[initial.px,initial.vx,s.px,s.vx,s.Ex],[initial.py,initial.vy,s.py,s.vy,s.Ey]]){
     const a=s.testChargeRatio*E;near(v,v0+a*s.t);near(p,p0+v0*s.t+a*s.t**2/2);
    }
    if(phi.every(p=>p===phi[0])){assert.equal(s.constructionDefined,0);assert.ok(!('constructionEndX'in s));}
    else{assert.equal(s.constructionDefined,1);near(s.constructionFraction,1/3);
     const pot=(x,y)=>phi[0]-s.Ex*(x-ax)-s.Ey*(y-ay);
     near(pot(s.constructionStartX,s.constructionStartY),4);near(pot(s.constructionEndX,s.constructionEndY),4);}
   }
  }else{
   const q=initial.testChargeRatio,vx=Math.sqrt(2*Math.abs(q)*initial.uAccelV),a=q*initial.uDeflectV/2;
   const enter=vx?.4/vx:Infinity,leave=vx?2.4/vx:Infinity,hit=a?enter+Math.sqrt(2/Math.abs(a)):Infinity;
   const fails=hit<=leave&&vx>0;
   for(const s of trace){
    const t=s.t,inside=Math.max(0,Math.min(t,leave,hit)-enter);
    const phase=s.terminal?3:t>=leave-1e-12?2:t>=enter-1e-12?1:0;
    assert.equal(s.tubePhase,phase);near(s.px,-1.4+vx*t);near(s.vx,vx);near(s.vy,a*inside);
    const y=a*inside**2/2+a*inside*Math.max(0,t-leave);near(s.py,y);near(s.tubeWork,(a*inside)**2/2);
    near(s.Ey,phase===1||phase===3?initial.uDeflectV/2:0);
    if(phase<2||phase===3)assert.ok(!('yExit'in s));else near(s.yExit,a*(leave-enter)**2/2);
   }
   brackets=trace.slice(1).flatMap((s,i)=>{const p=trace[i];return p.tubePhase===s.tubePhase?[]:[[p.tubePhase,s.tubePhase,p.t,s.t]];});
   const wanted=vx?[[0,1,enter],[1,fails?3:2,fails?hit:leave]]:[];
   assert.equal(brackets.length,wanted.length);
   for(const [[from,to,lo,hi],[f,g,t]] of brackets.map((b,i)=>[b,wanted[i]])){
    assert.equal(from,f);assert.equal(to,g);assert.ok(lo<=t+1e-12&&hi>=t-1e-12,JSON.stringify({lo,hi,t}));
   }
   if(fails){near(final.t,hit,1e-7);near(final.py,Math.sign(a),1e-7);await page.waitForTimeout(250);assert.equal(JSON.parse(await canvas.getAttribute('data-electro-rendered')).t,final.t);}
  }
  result[id]={trace,brackets,status:'PASS_SCOPED'};console.log(id,trace.length,JSON.stringify(brackets));
  }catch(e){result[id]={status:'HOLD',error:String(e.stack||e)};}finally{await ctx.close();fs.writeFileSync(out+'/report.json',JSON.stringify({source,build,result,photoHashes,exports,errors,external},null,2)+'\n');}
 }
 assert.deepEqual(errors,[]);assert.deepEqual(external,[]);assert.equal(Object.values(result).filter(x=>x.status==='PASS_SCOPED').length,9,'all nine per-host classroom contracts');
 fs.writeFileSync(out+'/report.json',JSON.stringify({source,build,result,photoHashes,exports,errors,external},null,2)+'\n');
}finally{await browser?.close();await new Promise(resolve=>server.close(resolve));}
