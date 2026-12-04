import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {pathToFileURL} from 'node:url';
import {launchBrowser,startDistServer} from './visual-audit.mjs';

const base='e48c74fe6e3bac56d8451f8b50be81875c0d7c4a',model='mech-dynamic-equilibrium',stock='dead-knot-triangle';
const md='simulations/'+model+'/',out=path.resolve('artifacts/v4-m02-dead-knot-inner-caption-check'),dist=path.resolve('apps/web/dist');
const params={mode:'dead-knot-rotate',mass:2,baseAngleDeg:37,sweepAngleDeg:37,autoSweep:true},mg=19.6,rad=Math.PI/180;
fs.mkdirSync(out,{recursive:true});
const f=n=>path.join(out,n),sha=b=>createHash('sha256').update(b).digest('hex');
const git=(...a)=>execFileSync('git',a,{encoding:'utf8'}).trim();
const report={base,head:git('rev-parse','HEAD'),run:process.env.GITHUB_RUN_ID,stock,params,
  modelBoundary:'Two tension ropes and a vertical equivalent load at the knot. Quasi-static teaching, not rigging and no separately modelled third cable or suspended endpoint.',phases:[],failure:[]};
const save=()=>fs.writeFileSync(f('report.json'),JSON.stringify(report,null,2)+'\n');
const tid=(p,k)=>p.getByTestId(k);
const settle=p=>p.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);});
const ref=(b,n)=>({file:n,bytes:b.length,sha:sha(b)});
const shot=async(p,n)=>ref(await p.screenshot({path:f(n)}),n);
const canvas=(p,k='simulation-canvas')=>tid(p,k);
const state=(p,k)=>canvas(p,k).evaluate(e=>JSON.parse(e.dataset.equilibriumRendered??'null'));
const same=(a,b,e=1e-9)=>assert.ok(Number.isFinite(a)&&Math.abs(a-b)<e,String(a)+' vs '+String(b));
const D=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
const nearPt=(a,b,e=1e-6)=>assert.ok(D(a,b)<e,'geometry '+JSON.stringify({a,b,delta:D(a,b)}));
const plus=(a,b,s=1)=>({x:a.x+b.x*s,y:a.y+b.y*s});
const polar=beta=>({x:Math.cos(beta*rad),y:Math.sin(beta*rad)});
async function waitFor(p,c,k='simulation-canvas'){
 await p.waitForFunction(({c,k})=>{
   const s=JSON.parse(document.querySelector('[data-testid="'+k+'"]')?.dataset.equilibriumRendered??'null');
   return s&&(c.theta===undefined||Math.abs(s.angleDeg-c.theta)<1e-8)&&(c.t===undefined||Math.abs(s.t-c.t)<1e-8)
    &&(c.min===undefined||s.t>=c.min)&&(c.defined===undefined||s.solutionDefined===c.defined);
 },{c,k});
}
function oracle(s,a){
 const alpha=a*rad,beta=s.angleDeg*rad,c=Math.cos(alpha-beta);
 const l={x:-Math.sin(alpha),y:Math.cos(alpha)},r={x:Math.cos(beta),y:Math.sin(beta)};
 same(s.minPullForceN,mg*Math.sin(alpha));
 if(c<=1e-12){
  assert.equal(s.solutionDefined,0);assert.ok(!('force1'in s)&&!('force2'in s)&&!('netResidualN'in s));
  return {l,r,c,defined:false};
 }
 assert.equal(s.solutionDefined,1);
 const T1=mg*Math.cos(beta)/c,T2=mg*Math.sin(alpha)/c;
 same(s.force1,T1);same(s.force2,T2);
 const residual=Math.hypot(l.x*s.force1+r.x*s.force2,l.y*s.force1+r.y*s.force2-mg);assert.ok(residual<1e-10);
 return {l,r,c,defined:true,T1,T2,residual,forces:[plus({x:0,y:0},l,T1),plus({x:0,y:0},r,T2),{x:0,y:-mg}]};
}
const autoBeta=t=>22.5+52.5*Math.sin(.9*t+Math.asin((37-22.5)/52.5));
let browser,server,origin;
async function phase(name,viewport,fn,offline=false){
 const r={name,viewport,errors:[],outside:[]};report.phases.push(r);save();
 const ctx=await browser.newContext({viewport,deviceScaleFactor:1,locale:'zh-CN',serviceWorkers:'block',offline,acceptDownloads:true});
 const p=await ctx.newPage();p.setDefaultTimeout(12000);
 p.on('pageerror',e=>r.errors.push(e.message));p.on('request',q=>{const u=q.url();if(/^https?:/.test(u)&&(offline||!u.startsWith(origin+'/')))r.outside.push(u);});
 await p.addInitScript(()=>{
   window.__inputs=[];
   for(const k of ['pointerdown','click','keydown','change'])document.addEventListener(k,e=>{
     const t=e.target.closest?.('[data-testid],button,select');if(t)window.__inputs.push({k,id:t.getAttribute('data-testid')??t.getAttribute('aria-label'),trusted:e.isTrusted,key:e.key,value:t.value});
   },true);
 });
 try{await fn(p,r);assert.deepEqual(r.errors,[]);assert.deepEqual(r.outside,[]);r.status='REAL_SCOPED_WITNESS_RECORDED';}
 catch(e){r.status='HOLD_OR_PARTIAL';r.error=String(e.stack??e);report.failure.push({name,error:r.error});r.partial=await shot(p,name+'-first-stop.png').catch(()=>null);}
 finally{r.input=await p.evaluate(()=>window.__inputs).catch(()=>[]);save();await ctx.close();}
}
async function stockPage(p){
 await p.goto(origin+'/PhysForge/?model='+model,{waitUntil:'domcontentloaded'});
 await p.waitForFunction(m=>document.querySelector('[data-testid=app-shell]')?.dataset.modelId===m,model);
 const w=tid(p,'preset-select');await w.focus();await p.keyboard.press('Home');
 if(await w.inputValue()!==stock)await p.keyboard.press('ArrowDown');
 assert.equal(await w.inputValue(),stock);
 await waitFor(p,{theta:37,t:0,defined:1});await settle(p);oracle(await state(p),37);
}
function endsIntersect([p,q],bounds){
 let l=0,h=1;
 for(const [c,z,a,b] of [[p.x,q.x-p.x,bounds.left,bounds.right],[p.y,q.y-p.y,bounds.top,bounds.bottom]]){
  if(Math.abs(z)<1e-10){if(c<a||c>b)return false;continue;}
  const d=(a-c)/z,e=(b-c)/z;l=Math.max(l,Math.min(d,e));h=Math.min(h,Math.max(d,e));
  if(l>h)return false;
 }
 return true;
}
async function openExport(p){
 if(await tid(p,'btn-export-studio').isVisible())await tid(p,'btn-export-studio').click();
 else{await tid(p,'btn-tools-menu').click();await tid(p,'btn-export-studio-menu').click();}
}
async function download(p,id,n){
 const [d]=await Promise.all([p.waitForEvent('download'),tid(p,id).click()]);await d.saveAs(f(n));
 return ref(fs.readFileSync(f(n)),n);
}

const ROOT_SVG='12-real-stock-dead-knot-worksheet-native.png';
const RAW_SVG='01-real-stock-dead-knot-worksheet.svg';
const beforeDigest='1a712406cd7be328e6e69ee322c8f33dc3e9c74abb74cd2b4eb376a019f581af';
const stripShape=s=>s.replace(/\n  <text [^>\n]+>T₁=15\.65N<\/text>/,'').replace(/\n  <text [^>\n]+>T₂=11\.80N<\/text>/,'');
async function capturePrint(p,r){
 await stockPage(p);
 await openExport(p);await tid(p,'tab-export-svg').click();await tid(p,'svg-preview-box').locator('svg').first().waitFor({state:'visible'});
 const s=await download(p,'btn-download-svg','01-stock-dead-knot-clean-worksheet.svg');
 const before=fs.readFileSync('m02-dead-knot-before/'+RAW_SVG);assert.equal(sha(before),beforeDigest);
 const beforeImage=fs.readFileSync('m02-dead-knot-before/'+ROOT_SVG);assert.equal(sha(beforeImage),'28bd42ba8b50f59111c5c203d5bd43fc7c68b9380547800dcb41bebbcae40f77');
 fs.writeFileSync(f('00-before-actual-native-worksheet.svg'),before);fs.writeFileSync(f('00-before-actual-native-worksheet-900x540.png'),beforeImage);
 r.file=s;
 const stripCurveNames=x=>x.replace(/\n  <text [^>\n]+>T[₁₂] 曲线<\/text>/g,'');
 r.identicalPhysicalSvg=stripShape(before.toString())===stripCurveNames(stripShape(fs.readFileSync(f(s.file),'utf8')));save();
 assert.ok(r.identicalPhysicalSvg,'only the first real T1/T2 text elements may move; all other raw SVG bytes including axes and arrows identical');
}
function clearance([a,b],r){
 if(endsIntersect([a,b],r))return 0;
 const rec=p=>Math.hypot(Math.max(0,r.left-p.x,p.x-r.right),Math.max(0,r.top-p.y,p.y-r.bottom));
 const ab={x:b.x-a.x,y:b.y-a.y},l=ab.x*ab.x+ab.y*ab.y;
 const dist=p=>{
  const t=l?Math.min(1,Math.max(0,((p.x-a.x)*ab.x+(p.y-a.y)*ab.y)/l)):0;
  return D(p,plus(a,ab,t));
 };
 return Math.min(rec(a),rec(b),...[{x:r.left,y:r.top},{x:r.left,y:r.bottom},{x:r.right,y:r.top},{x:r.right,y:r.bottom}].map(dist));
}
async function viewPrint(p,r){
 const one=async(n,shotName)=>{
  await p.goto(pathToFileURL(f(n)).href,{waitUntil:'load'});await settle(p);
  const o=await p.evaluate(()=>{
   const svg=document.querySelector('svg'),head=[...svg.children].filter(x=>x.tagName==='line').slice(0,2);
   const cords=head.map(x=>[{x:+x.getAttribute('x1'),y:+x.getAttribute('y1')},{x:+x.getAttribute('x2'),y:+x.getAttribute('y2')}]);
   const t=[...svg.querySelectorAll('text')];
   const texts=['T₁=15.65N','T₂=11.80N'].map(label=>{
     const b=t.find(a=>a.textContent===label)?.getBBox();return {label,left:b.x,right:b.x+b.width,top:b.y,bottom:b.y+b.height};
   });
   const tensionBoxes=t.filter(el=>/^T[₁₂]=/.test(el.textContent)).map(el=>{const b=el.getBBox();return {label:el.textContent,left:b.x,right:b.x+b.width,top:b.y,bottom:b.y+b.height};});
   const endpoints=t.filter(el=>/^T[₁₂] 曲线$/.test(el.textContent)).map(el=>{const b=el.getBBox();return {s:el.textContent,r:[b.x,b.y,b.x+b.width,b.y+b.height]};});
   return {cords,texts,tensionBoxes,endpoints,raster:[innerWidth,innerHeight],svg:[svg.getAttribute('width'),svg.getAttribute('height')]};
  });
  o.clear=o.texts.map((x,i)=>clearance(o.cords[i],x));
  if(shotName)o.img=await shot(p,shotName);
  return o;
 };
 r.before=await one('00-before-actual-native-worksheet.svg');
 r.after=await one('01-stock-dead-knot-clean-worksheet.svg','02-actual-native-complete-900x860-worksheet.png');save();
 assert.deepEqual(r.before.cords,r.after.cords);assert.deepEqual(r.after.svg,['900','860']);
 assert.ok(r.before.clear.every(x=>x===0),'both previous labels hit their respective real rope bounding lines');
 assert.ok(r.after.clear.every(x=>x>7),'new separate text box outside each true rope');
 const [left,right,inner1,inner2]=r.after.tensionBoxes;assert.ok([left,right,inner1,inner2].every(Boolean));
 const gutters=[inner1.left-right.right,inner2.left-right.right];
 r.rightToOtherTensionClearancePx=Math.min(...gutters);
 assert.ok(r.rightToOtherTensionClearancePx>3,JSON.stringify({tensionBoxes:r.after.tensionBoxes,gutters}));
 assert.deepEqual(r.after.endpoints.map(x=>x.s),['T₁ 曲线','T₂ 曲线']);
 const [a,b]=r.after.endpoints;assert.ok(a.r[0]>393&&b.r[0]>393&&Math.max(a.r[1]-b.r[3],b.r[1]-a.r[3])>5,JSON.stringify(r.after.endpoints));
}
function expected(t){
 const angle=autoBeta(t),alpha=37*rad,b=angle*rad,c=Math.cos(alpha-b);
 return {angle,force1:mg*Math.cos(b)/c,force2:mg*Math.sin(alpha)/c};
}
function fromDOM(x){
 const angle=Number(x.formulaA.match(/\\beta=([-.\d]+)/)?.[1]);
 const force1=Number(x.formulaF.match(/T_1=([-.\d]+)/)?.[1]);
 const force2=Number(x.formulaF.match(/T_2=([-.\d]+)/)?.[1]);
 return {angle,force1,force2};
}
const relative=(a,b)=>({angle:Math.abs(a.angle-b.angle),force1:Math.abs(a.force1-b.force1),force2:Math.abs(a.force2-b.force2)});
const values=o=>({angle:o.angleDeg,force1:o.force1,force2:o.force2});
const max=(rows,fn)=>Math.max(...rows.map(fn));
async function atomicRead(p){
 return p.evaluate(()=>{
  const cv=document.querySelector('[data-testid=simulation-canvas]'),panel=document.querySelector('[data-testid=equilibrium-readouts]');
  const all=id=>Array.from(document.querySelectorAll('[data-testid=formula-card] [data-formula-id="'+id+'"] annotation[encoding="application/x-tex"]')).map(a=>a.textContent);
  const val=k=>parseFloat(panel?.querySelector('[data-testid=equilibrium-'+k+']')?.textContent??'');
  const u=document.querySelector('[data-testid=uplot-container]');
  return {s:JSON.parse(cv?.dataset.equilibriumRendered??'null'),domT:+panel?.dataset.sampleTime,dom:{angle:val('angleDeg'),force1:val('force1'),force2:val('force2')},
   formulaA:all('eq-forces').find(v=>v.startsWith('\\beta='))??'',formulaF:all('eq-law').find(v=>v.includes('T_1=')&&v.includes('\\mathrm N'))??'',
   plot:{t:+u?.dataset.lastSampleT,n:+u?.dataset.sampleCount,a:u?.dataset.plotChannelA,b:u?.dataset.plotChannelB,canvas:!!u?.querySelector('.uplot canvas')}};
 });
}
async function live(p,r){
 await stockPage(p);
 const toggle=tid(p,'btn-toggle-formula-values');
 if(await toggle.getAttribute('aria-pressed')!=='true')await toggle.click();
 await tid(p,'formula-card').scrollIntoViewIfNeeded();
 const show=tid(p,'btn-expand-oscilloscope');if(await show.isVisible())await show.click();await settle(p);
 const t=tid(p,'topbar-transport'),play=t.getByTestId('btn-play-pause');await t.getByLabel('播放倍速',{exact:true}).selectOption('1');await settle(p);
 const init=await atomicRead(p);
 if(!init.formulaA||!init.formulaF){r.selectors=init;save();throw Error('actual numeric worksheet is not visible in this host');}
 const ready=await p.evaluate(()=>{
  window.deadKnotReadback=[];
  window.deadKnotLiveTrack=new Promise((done,fail)=>{
   const out=window.deadKnotReadback,deadline=performance.now()+4500;let last=-1;
   const q=k=>document.querySelector('[data-testid="'+k+'"]');
   function frame(ms){
    const s=JSON.parse(q('simulation-canvas')?.dataset.equilibriumRendered??'null'),panel=q('equilibrium-readouts'),u=q('uplot-container');
    if(s&&s.t>last){
     const annotations=id=>[...q('formula-card')?.querySelectorAll('[data-formula-id="'+id+'"] annotation[encoding="application/x-tex"]')??[]].map(a=>a.textContent);
     const v=k=>parseFloat(panel?.querySelector('[data-testid=equilibrium-'+k+']')?.textContent??'');
     out.push({ms,wall:performance.timeOrigin+ms,s,domT:+panel?.dataset.sampleTime,
      dom:{angle:v('angleDeg'),force1:v('force1'),force2:v('force2')},
      formulaA:annotations('eq-forces').find(a=>a.startsWith('\\beta='))??'',
      formulaF:annotations('eq-law').find(a=>a.includes('T_1=')&&a.includes('\\mathrm N'))??'',
      plot:{t:+u?.dataset.lastSampleT,n:+u?.dataset.sampleCount,a:u?.dataset.plotChannelA,b:u?.dataset.plotChannelB,canvas:!!u?.querySelector('.uplot canvas')}});
     last=s.t;
    }
    if(last>=.65){done(out);return;}if(ms>deadline){fail(Error('real sweep never reached short time '+last));return;}
    requestAnimationFrame(frame);
   }
   requestAnimationFrame(frame);
  });
  return true;
 });
 assert.ok(ready);await play.click();
 const a=await p.evaluate(()=>window.deadKnotLiveTrack);await play.click();await settle(p);
 const last=await atomicRead(p);r.paused=last;r.initial=init;
 const b=a.map(x=>{
  oracle(x.s,37);
  const f=fromDOM(x),domOwn=relative(x.dom,expected(x.domT)),shownForDom=relative(f,expected(x.domT)),vsCanvas=relative(f,values(x.s));
  return {...x,parsed:f,gaps:{dom:x.s.t-x.domT,plot:x.s.t-x.plot.t},domOwn,shownForDom,vsCanvas};
 });
 const ordinary=b.filter(x=>x.s.t>=.05);
 const g=a.slice(1).map((x,i)=>x.ms-a[i].ms).sort((u,v)=>u-v);
 const pct=(arr,p)=>arr[Math.floor((arr.length-1)*p)];
 fs.writeFileSync(f('04-real-short-raf-and-formula-dom.json'),JSON.stringify(b,null,2)+'\n');
 r.trace={n:a.length,t:[a[0]?.s.t,a.at(-1)?.s.t],actualDistinct:new Set(a.map(x=>x.s.angleDeg)).size,
  domUpdates:new Set(a.map(x=>x.domT)).size,plotUpdates:new Set(a.map(x=>x.plot.t)).size,
  medianRafMs:pct(g,.5),p95RafMs:pct(g,.95),maxRafMs:g.at(-1),sameTimeRows:ordinary.filter(x=>Math.abs(x.gaps.dom)<1e-8).length,
  formulaChangedDisagreement:ordinary.filter(x=>x.vsCanvas.angle>.0501||x.vsCanvas.force1>.00501||x.vsCanvas.force2>.00501).length,
  maxDomLagS:max(ordinary,x=>x.gaps.dom),maxDomLeadS:-Math.min(...ordinary.map(x=>x.gaps.dom)),maxPlotLagS:max(ordinary,x=>x.gaps.plot),
  maxVsCanvas:{angle:max(ordinary,x=>x.vsCanvas.angle),force1:max(ordinary,x=>x.vsCanvas.force1),force2:max(ordinary,x=>x.vsCanvas.force2)},
  maxOwnFormula:{angle:max(ordinary,x=>x.shownForDom.angle),force1:max(ordinary,x=>x.shownForDom.force1),force2:max(ordinary,x=>x.shownForDom.force2)},
  maxOwnSidebar:{angle:max(ordinary,x=>x.domOwn.angle),force1:max(ordinary,x=>x.domOwn.force1),force2:max(ordinary,x=>x.domOwn.force2)},
  showWorst:ordinary.reduce((a,b)=>a.vsCanvas.angle>=b.vsCanvas.angle?a:b),
  pausedSameTime:Math.abs(last.s.t-last.domT)<1e-8,pausedPlotLag:last.s.t-last.plot.t,pausedFormula:relative(fromDOM(last),values(last.s)),
  source:'Stage requestAnimationFrame paints independent fixed-step state; generic emitTelemetrySummary 90ms gate, compute formatting from chosen snapshot; uPlot generic 50ms gate and recorded samples; per-frame force flush only active-pulley, not dead-knot.'};
 r.photo=await shot(p,'05-atomic-live-check-paused-original.png');save();
 assert.ok(a.length>=25&&r.trace.actualDistinct>25&&r.trace.domUpdates>=3);
 for(const x of ordinary){
  assert.ok([x.formulaA,x.formulaF].every(Boolean)&&Number.isFinite(x.domT));
  assert.ok(x.domOwn.angle<=.000501&&x.domOwn.force1<=.000501&&x.domOwn.force2<=.000501,'3dp numeric panel agrees with its own true sample');
  assert.ok(x.shownForDom.angle<=.05001&&x.shownForDom.force1<=.00501&&x.shownForDom.force2<=.00501,'formula DSL agrees with its own real sampled physics');
 }
 assert.ok(last.plot.canvas&&last.plot.n>=20&&r.trace.pausedSameTime);
 assert.ok(r.trace.pausedFormula.angle<=.05001&&r.trace.pausedFormula.force1<=.00501&&r.trace.pausedFormula.force2<=.00501);
}
try{
 assert.equal(git('diff','--name-only',base,'HEAD','--','apps','packages',md+'engine.ts',md+'presets.ts',md+'analysis.ts'),'','no shared or physical changes beyond the already verified current Stage');
 report.stage=git('rev-parse','HEAD:apps/web/src/components/SimulationStage.tsx');
 report.plugin=git('rev-parse','HEAD:'+md+'plugin.ts');
 const a=git('show',base+':'+md+'plugin.ts'),b=git('show','HEAD:'+md+'plugin.ts');
 assert.equal(a.slice(a.indexOf('  formatFormulas:')),b.slice(b.indexOf('  formatFormulas:')));
 const walk=d=>fs.readdirSync(d,{withFileTypes:true}).sort((a,b)=>a.name<b.name?-1:a.name>b.name?1:0).flatMap(x=>{
  const n=path.join(d,x.name);return x.isDirectory()?walk(n):[[path.relative(dist,n),sha(fs.readFileSync(n))]];});
 const m=walk(dist);report.dist={files:m.length,digest:sha(JSON.stringify(m)),index:sha(fs.readFileSync(path.join(dist,'index.html')))};
 const srv=await startDistServer();server=srv.server;origin=srv.origin;browser=await launchBrowser();report.browser=browser.version();
 await phase('native-current-stock-svg-download',{width:1280,height:720},capturePrint);
 await phase('native-complete-before-after-worksheet',{width:900,height:860},viewPrint,true);
}catch(e){report.failure.push({phase:'setup',error:String(e.stack??e)});}
finally{report.status=report.failure.length?'PARTIAL_OR_RED':'REAL_WITNESSES_NOT_STRICT_SIGNOFF';save();await browser?.close();if(server)await new Promise(r=>server.close(r));console.log(JSON.stringify(report.phases.map(x=>[x.name,x.status,x.error])));if(report.failure.length)process.exitCode=1;}
