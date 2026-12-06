import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {launchBrowser,selectPreset,startDistServer} from './visual-audit.mjs';

const model='mech-conical-turntable',out='artifacts/requalification-m07-turntable-edges',dist='apps/web/dist';
const digest=b=>createHash('sha256').update(b).digest('hex');
const git=args=>execFileSync('git',args,{encoding:'utf8'}).trim();
const source=git(['rev-parse','HEAD']),build=JSON.parse(fs.readFileSync(dist+'/t02-build-provenance.json','utf8'));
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
const profiles=[
 ['turntable-friction-flip',{A:1,B:2,a:.6,b:1.5},[1.3,1.5,1.6,1.9,2]],
 ['turntable-a-dominant',{A:5,B:.5,a:1.2,b:1.5},[1.3,1.6,1.7,1.8]],
 ['turntable-balanced',{A:2.5,B:1,a:.6,b:1.5},[0,2,4,6]]
];
const base={A:1,B:2,a:.6,b:1.5},G=9.8,photos={},results={},errors=[],outside=[];
const near=(a,b,e=2e-7)=>assert.ok(Number.isFinite(a)&&Math.abs(a-b)<=e*Math.max(1,Math.abs(b)),JSON.stringify({a,b,e}));
const expected=(w,mu,m)=>{
 const f=[mu*G*m.A,mu*G*m.B],k=[m.A*m.a*w*w,m.B*m.b*w*w];
 const lo=Math.max(0,k[0]-f[0],k[1]-f[1]),hi=Math.min(k[0]+f[0],k[1]+f[1]),D=m.B*m.b-m.A*m.a;
 return {lo,hi,D,f,k,ok:lo<=hi};
};
const forceFree=(t,m,w)=>{
 const L=m.a+m.b,C=(m.B*m.b-m.A*m.a)/(m.A+m.B),da=-m.B*L/(m.A+m.B),db=m.A*L/(m.A+m.B),c=Math.cos(w*t),s=Math.sin(w*t);
 return {xA:C+da*c,yA:C*w*t+da*s,xB:C+db*c,yB:C*w*t+db*s,vxA:-da*w*s,vyA:C*w+da*w*c,vxB:-db*w*s,vyB:C*w+db*w*c};
};
let browser;
try{
 browser=await launchBrowser();
 const page=await browser.newPage({viewport:{width:1440,height:900},locale:'zh-CN',serviceWorkers:'block'});
 page.on('pageerror',e=>errors.push(e.message));
 page.on('request',r=>{if(/^https?:/.test(r.url())&&!r.url().startsWith(origin+'/'))outside.push(r.url());});
 await page.goto(origin+'/PhysForge/?model='+model);
 await page.waitForFunction(()=>document.querySelector('[data-testid=app-shell]')?.dataset.modelId==='mech-conical-turntable');
 const play=page.locator('[data-testid=topbar] [data-testid=btn-play-pause]'),canvas=page.getByTestId('simulation-canvas');
 const expand=page.getByTestId('btn-expand-oscilloscope');if(await expand.isVisible())await expand.click();
 const read=async()=>JSON.parse(await canvas.getAttribute('data-turntable-rendered'));
 const settle=()=>page.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);});
 const shot=async tail=>{const n=tail+'.png';photos[n]=digest(await page.screenshot({path:out+'/'+n}));};
 const select=async id=>{await selectPreset(page,id,true);await settle();assert.equal((await read()).t,0);};
 const slide=async(k,v)=>{
  const e=page.getByTestId('param-slider-'+k);
  if(!await e.isVisible())await page.locator('details').filter({has:e}).locator('summary').click();
  await e.fill(String(v));near(Number(await e.inputValue()),v);await settle();return read();
 };
 for(const [id,m,values] of profiles){
  await select(id);const states=[];
  for(const w of values){
   const s=await slide('omega',w),x=expected(w,.3,m);
   near(s.staticTMin,x.lo);near(s.staticTMax,x.hi);assert.equal(s.slippingOut,+!x.ok);
   near(s.omega1,Math.sqrt(.3*G/Math.max(m.a,m.b)));
   if(x.D){near(s.omega2,Math.sqrt(x.f[x.D>0?1:0]/Math.abs(x.D)));near(s.omega3,Math.sqrt((x.f[0]+x.f[1])/Math.abs(x.D)));}
   else{assert.ok(!('omega2'in s)&&!('omega3'in s));assert.match(await page.getByTestId('turntable-omega3').innerText(),/不存在/);}
   if(x.ok){near(s.tensionN,x.lo);near(s.frictionAN,x.k[0]-x.lo);near(s.frictionBN,x.k[1]-x.lo);}
   states.push({w,s});
  }
  const k=id==='turntable-friction-flip'?'frictionAN':'frictionBN';
  if(id!=='turntable-balanced')assert.ok(states.some(q=>q.s.slippingOut===0&&q.s[k]>0)&&states.some(q=>q.s.slippingOut===0&&q.s[k]<0));
  else assert.ok(states.every(q=>q.s.slippingOut===0));
  await shot(id+'-end');
  results[id]={states};
 }
 const slip=[];
 for(const mu of [.3,0]){
  const id='turntable-breakout',w=3.2,m=base;await select(id);await slide('mu',mu);
  const ini=await read(),x=expected(w,mu,m);assert.equal(ini.slippingOut,1);near(ini.staticTMin,x.lo);near(ini.staticTMax,x.hi);
  await page.evaluate(()=>{cancelAnimationFrame(window.pfrM07Tick);window.pfrM07Trace=[];const fn=()=>{const v=window.pfrM07Trace,s=JSON.parse(document.querySelector('[data-testid=simulation-canvas]')?.dataset.turntableRendered||'null');if(s&&s.t>(v.at(-1)?.t??-1))v.push(s);window.pfrM07Tick=requestAnimationFrame(fn);};fn();});
  await play.click();await page.waitForFunction(()=>JSON.parse(document.querySelector('[data-testid=simulation-canvas]')?.dataset.turntableRendered||'null')?.t>=.32);
  await play.click();await settle();await shot(id+'-'+mu+'-during');
  await play.click();await page.waitForFunction(()=>JSON.parse(document.querySelector('[data-testid=simulation-canvas]')?.dataset.turntableRendered||'null')?.terminal===1,null,{timeout:20000});await settle();
  const terminal=await read();
  const trace=await page.evaluate(()=>{cancelAnimationFrame(window.pfrM07Tick);return window.pfrM07Trace;});
  assert.ok(trace.length>=10);
  for(const s of [...trace,terminal]){
   near(s.actualSeparation,2.1,1e-8);near(s.kineticEnergy+s.heat-s.diskWork,ini.kineticEnergy,6e-6);
   const ra=Math.hypot(s.xA,s.yA),rb=Math.hypot(s.xB,s.yB);near(s.rA,ra);near(s.rB,rb);assert.ok(Math.max(ra,rb)<2.600001);
   const ua=[s.vxA+w*s.yA,s.vyA-w*s.xA],ub=[s.vxB+w*s.yB,s.vyB-w*s.xB];near(ua[0],ub[0]);near(ua[1],ub[1]);near(s.relativeSpeed,Math.hypot(...ua));
   near(s.frictionAMagnitude,mu*G*m.A);near(s.frictionBMagnitude,mu*G*m.B);
   if(mu===0)for(const [k,v] of Object.entries(forceFree(s.t,m,w)))near(s[k],v);
  }
  near(Math.max(terminal.rA,terminal.rB),2.6,1e-8);
  let theoreticalTime=null;
  if(mu===0){
   const limit=t=>{const p=forceFree(t,m,w);return Math.max(Math.hypot(p.xA,p.yA),Math.hypot(p.xB,p.yB));};
   let lo=0,hi=.001;while(limit(hi)<2.6&&hi<5){lo=hi;hi+=.001;}assert.ok(hi<5);
   for(let j=0;j<60;j++){const mid=(lo+hi)/2;if(limit(mid)<2.6)lo=mid;else hi=mid;}
   theoreticalTime=(lo+hi)/2;near(terminal.t,theoreticalTime,1e-7);
  }
  const last=trace.filter(s=>!s.terminal).at(-1);assert.ok(last&&last.t<terminal.t);
  await page.getByTestId('btn-step').click();await settle();assert.deepEqual(await read(),terminal);
  await shot(id+'-'+mu+'-terminal');
  await page.getByTestId('btn-fullscreen-speech').click();await settle();assert.deepEqual(await read(),terminal);await shot(id+'-'+mu+'-full');
  await page.getByTestId('btn-exit-fullscreen-speech').click();await settle();slip.push({mu,trace,terminal,bracket:[last.t,terminal.t],theoreticalTime});
 }
 results['turntable-breakout']=slip;
 assert.deepEqual(errors,[]);assert.deepEqual(outside,[]);
 fs.writeFileSync(out+'/report.json',JSON.stringify({source,build,results,photos,errors,outside},null,2)+'\n');
}finally{await browser?.close();await new Promise(resolve=>server.close(resolve));}
