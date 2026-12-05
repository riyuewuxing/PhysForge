import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {pathToFileURL} from 'node:url';
import {launchBrowser,startDistServer} from './visual-audit.mjs';

const base='d8fa0e202561773359387b0a380b6a2f592f9e93',staged='95cc00d7ad34806c2897b5a4f13da8948cf2b9ee';
const model='mech-shm-resonance',stock='damped-phase-spiral';
const dir=path.resolve('artifacts/v4-m11-damped-native-r2'),dist=path.resolve('apps/web/dist');
const f=n=>path.join(dir,n),scene=path.resolve('native-damped-r1/damped-user-scene.json'),html=f('damped-real-file.html');
const git=(...q)=>execFileSync('git',q,{encoding:'utf8'}).trim();
const sha=q=>createHash('sha256').update(q).digest('hex');
const near=(x,y,e,l)=>assert.ok(Number.isFinite(x)&&Math.abs(x-y)<e,l+': '+x+' vs '+y);
const tid=(p,k)=>p.getByTestId(k);
fs.mkdirSync(f('raw'),{recursive:true});
const report={source:git('rev-parse','HEAD'),base,staged,run:process.env.GITHUB_RUN_ID,
 scope:'only exact damped arc/labels and actual stock file-origin after preserved root isolation repair; no live/Story/phase replay',
 reusedDirected:[47119412706,15727461890],reusedNative:[47464359519,15906934344],phases:[],holds:[]};
const save=()=>fs.writeFileSync(f('report.json'),JSON.stringify(report,null,2)+'\n');
const cap=async(p,file)=>{const b=await p.screenshot({path:f(file)});return {file,bytes:b.length,sha256:sha(b)};};
const settle=p=>p.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);});
const p0={mode:'damped-free',lengthL:1,gravityG:9.8,massM:1,initialAngleDeg:45,dampingGamma:.25,driveAccelAmp:0,driveOmega:3};
const e0=9.8*(1-Math.cos(Math.PI/4));
const difference=(a,b)=>Math.max(...a.map((q,i)=>Math.abs(q-b[i])));
function oracle(s){
 assert.ok(s);for(const [k,v] of Object.entries(p0))assert.equal(s[k],v,k+' exact stock');
 near(s.mechanicalEnergy,.5*s.omega*s.omega+9.8*(1-Math.cos(s.thetaRad)),1e-9,'independent mechanical energy');
 near(s.mechanicalEnergy+s.heatLostJ,e0,8e-8,'free damping work-energy balance');
 near(s.dissipationPowerW,.5*s.omega*s.omega,1e-10,'physical damping power');
 assert.equal(s.driveWorkJ,0);assert.equal(s.drivePowerW,0);assert.ok(s.heatLostJ>=0);
}
let browser,server,origin;
const install=()=>{window.__dampInput=[];for(const k of ['click','keydown','change'])document.addEventListener(k,e=>window.__dampInput.push([k,e.target.closest?.('[data-testid]')?.dataset.testid??null,e.isTrusted]),true);};
async function phase(name,viewport,fn,offline=false){
 const row={name,viewport,errors:[],outside:[]};report.phases.push(row);
 const ctx=await browser.newContext({viewport,deviceScaleFactor:1,locale:'zh-CN',serviceWorkers:'block',acceptDownloads:true,offline});
 const p=await ctx.newPage();p.setDefaultTimeout(13500);await p.addInitScript(install);await p.addInitScript({content:'window.__readDamped=('+nativeInfo.toString()+');'});
 p.on('pageerror',e=>row.errors.push(e.message));p.on('request',r=>{if(/^https?:/.test(r.url())&&(offline||!r.url().startsWith(origin+'/')))row.outside.push(r.url());});
 try{await fn(p,row,ctx);assert.deepEqual(row.errors,[]);assert.deepEqual(row.outside,[]);row.status='WITNESS_RECORDED';}
 catch(e){row.status='OBSERVED_HARNESS_OR_ASSERTION_STOP';row.error=String(e.stack??e);report.holds.push(name);row.originalStop=await cap(p,name+'-first-stop.png').catch(()=>null);}
 finally{row.input=await p.evaluate(()=>window.__dampInput).catch(()=>[]);save();await ctx.close();}
}
async function wait(p,q,name='simulation-canvas'){
 await p.waitForFunction(({q,name})=>{
  const x=JSON.parse(document.querySelector('[data-testid="'+name+'"]')?.dataset.shmRendered??'null');
  return x?.mode==='damped-free'&&x.initialAngleDeg===45&&x.dampingGamma===.25&&(q.t===undefined||Math.abs(x.t-q.t)<1e-9)&&(q.min===undefined||x.t>=q.min);
 },{q,name});
}
const read=(p,k='simulation-canvas')=>tid(p,k).evaluate(c=>JSON.parse(c.dataset.shmRendered??'null'));
async function select(p){
 await p.goto(origin+'/PhysForge/?model='+model,{waitUntil:'domcontentloaded'});await p.waitForFunction(m=>document.querySelector('[data-testid=app-shell]')?.dataset.modelId===m,model);
 await tid(p,'preset-select').selectOption(stock);await wait(p,{t:0});await settle(p);oracle(await read(p));
}
function nativeInfo(){
 const q=k=>document.querySelector('[data-testid="'+k+'"]'),c=q('simulation-canvas')??q('sf-canvas'),lab=q('shm-readouts')??q('sf-shm-readouts'),u=q('uplot-container');
 const obs=k=>(q('shm-'+k)??q('sf-shm-'+k))?.textContent??null;
 const box=k=>{const r=q(k)?.getBoundingClientRect();return r&&r.width&&r.height?[r.left,r.top,r.right,r.bottom]:null;};
 const formula=q('fullscreen-formula')??document.querySelector('[data-formula-id="pendulum-energy"]');
 return {s:JSON.parse(c?.dataset.shmRendered??'null'),paint:window.__dampPaint,
  dom:lab?Number(lab.dataset.sampleTime):null,plot:u?.dataset?.lastSampleT===undefined?null:Number(u.dataset.lastSampleT),n:u?.dataset?.sampleCount??null,
  channels:[u?.dataset.plotChannelA??null,u?.dataset.plotChannelB??null],plotCanvas:!!u?.querySelector('canvas'),
  E:obs('mechanicalEnergy'),Q:obs('heatLostJ'),W:obs('driveWorkJ'),omega:obs('omega'),theta:obs('thetaDeg'),
  formulas:[...(formula?.querySelectorAll('.pf-katex-row')??[])].map(x=>({a:[...x.querySelectorAll('annotation')].map(z=>z.textContent),width:x.clientWidth,scroll:x.scrollWidth})),
  boxes:Object.fromEntries(['fullscreen-title','fullscreen-formula','fullscreen-controls','story-hud'].map(x=>[x,box(x)]))};
}
const shot=async(p,r,k,file)=>{const x=await p.evaluate(nativeInfo);oracle(x.s);r[k]={...x,original:await cap(p,file)};save();return r[k];};
async function values(p){
 const x=tid(p,'btn-toggle-formula-values');if(await x.getAttribute('aria-pressed')!=='true')await x.click();await settle(p);
}
async function channel(p,id,name){
 const h=tid(p,id);for(let k=0;k<7&&await h.getAttribute('data-channel-key')!==name;k++)await h.click();assert.equal(await h.getAttribute('data-channel-key'),name);
}
async function drawer(p){if(await tid(p,'btn-export-studio').isVisible())await tid(p,'btn-export-studio').click();else {await tid(p,'btn-tools-menu').click();await tid(p,'btn-export-studio-menu').click();}}
async function download(p,id,file){const [d]=await Promise.all([p.waitForEvent('download'),tid(p,id).click()]);await d.saveAs(f(file));const b=fs.readFileSync(f(file));return {name:d.suggestedFilename(),file,bytes:b.length,sha256:sha(b)};}
async function print(p,ctx,file){
 await tid(p,'tab-export-svg').click();await tid(p,'svg-preview-box').locator('svg').first().waitFor({state:'visible'});
 const d=await download(p,'btn-download-svg',file+'.svg');
 const raw=fs.readFileSync(f(d.file),'utf8');assert.match(raw,/<svg[^>]*viewBox="0 0 \d+ \d+"/);
 const m=raw.match(/viewBox="0 0 (\d+) (\d+)"/),q=await ctx.newPage();
 try{
  await q.setViewportSize({width:Number(m[1]),height:Number(m[2])});await q.goto(pathToFileURL(f(d.file)).href);await settle(q);
  const native=await cap(q,file+'-native.png');
  const ink=await q.evaluate(()=>{
   const s=document.querySelector('svg'),num=(x,k)=>Number(x.getAttribute(k));
   return {text:[...s.querySelectorAll('text')].map(x=>{const a=x.getBBox();return {t:x.textContent,x:a.x,y:a.y,w:a.width,h:a.height};}),
    lines:[...s.querySelectorAll('line')].filter(x=>!x.closest('defs')).map(x=>({p:['x1','y1','x2','y2'].map(k=>num(x,k)),dash:x.getAttribute('stroke-dasharray')})),
    arcs:[...s.querySelectorAll('path')].filter(x=>!x.closest('defs')).map(x=>x.getAttribute('d')),
    circles:[...s.querySelectorAll('circle')].filter(x=>!x.closest('defs')).map(x=>['cx','cy','r'].map(k=>num(x,k)))};
  });
  return {download:d,native,ink};
 }finally{await q.close();}
}
const before=JSON.parse(fs.readFileSync(path.resolve('native-damped-r1/report.json'),'utf8'));
function validatePrint(q,old,s){
 const i=q.ink,z=old.ink,rod=i.lines.at(-1).p;
 assert.equal(i.lines.length,3);assert.equal(i.circles.length,1);assert.equal(i.arcs.length,1);
 const [x,y,ex,ey]=rod,p0x=x-z.lines.at(-1).p[0],p0y=y-z.lines.at(-1).p[1];
 for(const [j,r] of i.lines.entries()){
  const oldL=z.lines[j];assert.equal(r.dash,oldL.dash);
  for(const k of [0,2]){near(r.p[k],oldL.p[k]+p0x,.0021,'true support, equilibrium and rod X');near(r.p[k+1],oldL.p[k+1]+p0y,.0021,'true support, equilibrium and rod Y');}
 }
 for(const [i0,v] of i.circles.entries()){
  const p=z.circles[i0];near(v[0],p[0]+p0x,.0021,'real bob X');near(v[1],p[1]+p0y,.0021,'real bob Y');near(v[2],p[2],.0021,'real bob radius');
 }
 const m=i.arcs[0].match(/^M ([-\d.]+) ([-\d.]+) A ([-\d.]+) ([-\d.]+) 0 ([01]) ([01]) ([-\d.]+) ([-\d.]+)$/)?.slice(1).map(Number);
 assert.ok(m,'exactly one physical SVG arc');
 const [sx,sy,r,ry,large,sweep,xx,yy]=m;near(r,ry,1e-9,'true radius');
 assert.equal(large,0);assert.equal(sweep,s.thetaRad<0?1:0);
 near(sx,x,.0021,'arc starts at equilibrium X');near(sy,y+r,.0021,'arc starts at equilibrium Y');
 const measured=Math.atan2(xx-x,yy-y),theta=Math.atan2(ex-x,ey-y);
 near(measured,s.thetaRad,.00004,'real SVG arc angle rad');near(theta,s.thetaRad,.00002,'same rod angle rad');
 const chord=Math.hypot(xx-sx,yy-sy);
 near(chord,2*r*Math.sin(Math.abs(s.thetaRad)/2),.0021,'real geometric arc chord');
 assert.equal(i.text.length,2);assert.ok(i.text.every(a=>!a.t.includes('\\')&&a.x>Math.max(ex,i.circles[0][0]+i.circles[0][2])+12&&a.x+a.w<750));
 const label=i.text[0];assert.ok(label.t.includes('实际摆角 θ')&&i.text[1].t.includes('rad/s'));
 return {shift:[p0x,p0y],arcAngleRad:measured,rodAngleRad:theta,stateAngleRad:s.thetaRad,chordPx:chord,readableClearancePx:Math.min(...i.text.map(a=>a.x-Math.max(ex,i.circles[0][0]+i.circles[0][2])))};
}
async function worksheets(p,r,ctx){
 await select(p);await drawer(p);const old=before.phases[2],start=await read(p);
 r.start=await print(p,ctx,'41-actual-damped-start-true-45-degree-worksheet');r.start.state=start;r.start.proof=validatePrint(r.start,old.initial,start);save();
 await tid(p,'btn-close-export-studio').click();assert.deepEqual(await read(p),start);
 const step=tid(p,'topbar-transport').getByTestId('btn-step');
 for(let n=1;n<=33;n++){await step.press('Enter');await wait(p,{t:n/60});}
 const x=await read(p);oracle(x);near(x.thetaRad,old.nearZero.thetaRad,1e-9,'same held physical near-crossing angle');
 await drawer(p);r.near=await print(p,ctx,'42-actual-damped-near-crossing-true-small-angle-worksheet');
 r.near.state=x;r.near.proof=validatePrint(r.near,old.nearPrint,x);assert.ok(r.near.proof.chordPx<.09);
 await tid(p,'btn-close-export-studio').click();assert.deepEqual(await read(p),x);save();
}
async function offlineMath(p,r){
 const raw=fs.readFileSync(scene);
 assert.equal(sha(raw),'2134abb50a338fa68a848bb2ce293f3e6323e36537712456cd145076c6a93ae6');
 execFileSync('node',['apps/singlefile-exporter/export.mjs','--preset-file',scene,'--out',html],{encoding:'utf8',stdio:'pipe',timeout:120000});
 const b=fs.readFileSync(html);r.file={file:path.basename(html),bytes:b.length,sha256:sha(b),scene:sha(raw)};save();
 await p.goto(pathToFileURL(html).href);assert.equal(new URL(p.url()).protocol,'file:');await wait(p,{t:0},'sf-canvas');await settle(p);
 const readouts=tid(p,'sf-shm-readouts');await readouts.scrollIntoViewIfNeeded();
 const a=await shot(p,r,'initial','43-actual-file-origin-damped-start.png');
 const step=p.getByRole('button',{name:'单步',exact:true});
 for(let i=1;i<=12;i++){await step.press('Enter');await wait(p,{t:i/60},'sf-canvas');}
 await readouts.scrollIntoViewIfNeeded();await settle(p);
 const h=await shot(p,r,'open','44-actual-file-origin-heat-increases-no-drive.png');
 near(h.s.t,h.dom,1e-9,'standalone Canvas/readout clock');
 assert.ok(h.s.heatLostJ>0&&parseFloat(h.Q)>0&&parseFloat(h.E)<e0);
 assert.equal(h.W,null,'no irrelevant driver control/row in free damping');
 near(parseFloat(h.Q),h.s.heatLostJ,.000501,'settled genuine displayed Q');
 near(parseFloat(h.E),h.s.mechanicalEnergy,.000501,'settled genuine displayed E');
 await p.getByRole('button',{name:'复位',exact:true}).click();await wait(p,{t:0},'sf-canvas');await settle(p);
 r.reset=await read(p,'sf-canvas');assert.deepEqual(r.reset,a.s);
}
try{
 const m='simulations/mech-shm-resonance/';
 assert.equal(git('rev-parse','HEAD:apps/web/src/components/SimulationStage.tsx'),staged);
 assert.equal(git('diff','--name-only',base,'HEAD','--','apps','packages'),'');
 assert.deepEqual(git('diff','--name-only',base,'HEAD','--','simulations').split('\n').filter(x=>x&&!x.includes('/evidence/')),[m+'dampedPrint.test.ts',m+'plugin.ts',m+'zeroPrint.test.ts']);
 const exact=['apps/web/src/components/RightControlPanel.tsx','apps/singlefile-exporter/src/SingleFileApp.tsx','simulations/mech-spring-separation/classroomCompression.ts',m+'engine.ts',m+'plugin.ts',m+'presets.ts'];
 report.blobs=Object.fromEntries(exact.map(x=>[x,git('rev-parse','HEAD:'+x)]));
 const expected=['e51c499d958129e4ed2a994c936a895b1e42509f','358ee9a48874dc8ee5ce5271daa6a68259b26892','46d33b6f781990c8d23dbfd14c3d2b3f179924c2'];
 assert.deepEqual(exact.slice(0,3).map(x=>report.blobs[x]),expected);
 const walk=d=>fs.readdirSync(d,{withFileTypes:true}).flatMap(x=>{const n=path.join(d,x.name);return x.isDirectory()?walk(n):[path.relative(dist,n)];});
 const rows=walk(dist).sort().map(x=>[x,sha(fs.readFileSync(path.join(dist,x)))]);
 report.dist={files:rows.length,manifest:sha(JSON.stringify(rows)),index:sha(fs.readFileSync(path.join(dist,'index.html')))};
 const host=await startDistServer();server=host.server;origin=host.origin;browser=await launchBrowser();report.browser=browser.version();save();
 await phase('scoped-true-svg-geometry-worksheet',{width:1280,height:720},worksheets);
 await phase('true-file-after-exact-root-isolation-fix',{width:1280,height:800},offlineMath,true);
}catch(e){report.failure=String(e.stack??e);report.holds.push('init');}
finally{
 report.status=report.holds.length?'REAL_NARROW_PARTIAL':'WITNESSES_READY_FOR_READBACK_NOT_STRICT';
 save();await browser?.close();if(server)await new Promise(r=>server.close(r));
 console.log(JSON.stringify(report.phases.map(x=>[x.name,x.status,x.error??null])));
 if(report.holds.length)process.exitCode=1;
}
