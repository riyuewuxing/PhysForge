import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {pathToFileURL} from 'node:url';
import {launchBrowser,startDistServer} from './visual-audit.mjs';

const m='mech-dynamic-equilibrium', key='hinged-rod-compression-tension';
const baseline='3123e796c054164c73073b75abca598a158fa403', sealed='84a7db8422c593cd85748a2c4f38fad6e3549117';
const dist='apps/web/dist', replay=path.resolve('m02-r1-input/stock-hinged-rod-real-file.html');
const root=path.resolve('artifacts/v4-m02-hinged-rod-luna-a-r2');
const sh=b=>createHash('sha256').update(b).digest('hex');
const git=(...a)=>execFileSync('git',a,{encoding:'utf8'}).trim();
const walk=d=>fs.readdirSync(d,{withFileTypes:true}).sort((a,b)=>a.name<b.name?-1:a.name>b.name?1:0).flatMap(x=>{
 const n=path.join(d,x.name);return x.isDirectory()?walk(n):x.name==='t02-build-provenance.json'?[]:[[path.relative(dist,n),sh(fs.readFileSync(n))]];
});
fs.mkdirSync(root,{recursive:true});
const report={scope:'R2: only trusted non-default Web scope channels and direct file-origin analysis switches on one stock M02 hinged rod. Not a strict admission.',
 baseline,head:git('rev-parse','HEAD'),priorNative:[47423617870,15888657725],phases:[],holds:[]};
const tid=(p,k)=>p.getByTestId(k);
const paint=(p,k)=>tid(p,k).evaluate(e=>JSON.parse(e.dataset.equilibriumRendered||'null'));
const image=(p,k)=>tid(p,k).evaluate(e=>e.toDataURL());
const settle=p=>p.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);});
const waitT=(p,k,t)=>p.waitForFunction(({k,t})=>Math.abs(JSON.parse(document.querySelector('[data-testid="'+k+'"]')?.dataset.equilibriumRendered||'null')?.t-t)<1e-8,{k,t});
const waitMode=(p,k,v)=>p.waitForFunction(({k,v})=>document.querySelector('[data-testid="'+k+'"]')?.dataset.equilibriumView===v,{k,v});
const note=async(p,file)=>{
 const b=await p.screenshot({type:'png'});fs.writeFileSync(path.join(root,file),b);return {file,bytes:b.length,sha256:sh(b)};
};
function validate(s,t=s.t){
 const a=.9*t, beta=60+90*Math.sin(a), rad=Math.PI/180, d=Math.sin((30+beta)*rad);
 assert.ok(d>0&&s.solutionDefined===1);assert.ok(Math.abs(s.t-t)<1e-10);
 assert.ok(Math.abs(s.angleDeg-beta)<1e-9);
 assert.ok(Math.abs(s.rodAxialForceN-19.6*Math.cos(beta*rad)/d)<1e-10);
 assert.ok(Math.abs(s.force2-19.6*Math.cos(30*rad)/d)<1e-10);
 assert.ok(s.netResidualN<1e-10&&Math.abs(s.momentResidualNm)<1e-10);
}
let browser,server,origin;
async function stage(name,viewport,offline,run){
 const r={name,viewport,offline,errors:[],unexpectedRequests:[]};report.phases.push(r);
 const ctx=await browser.newContext({viewport,deviceScaleFactor:1,locale:'zh-CN',serviceWorkers:'block',offline});
 const p=await ctx.newPage();p.setDefaultTimeout(10000);
 p.on('pageerror',e=>r.errors.push(e.message));p.on('request',q=>{const u=q.url();if(/^https?:/.test(u)&&(offline||!u.startsWith(origin+'/')))r.unexpectedRequests.push(u);});
 await p.addInitScript(()=>{
   window.__m02Input=[];
   for(const k of ['pointerdown','pointerup','click','change','keydown'])document.addEventListener(k,e=>{
     const id=e.target.closest('[data-testid]')?.dataset.testid;
     if(id&&window.__m02Input.length<150)window.__m02Input.push([k,id,e.isTrusted,e.key??null]);
   },true);
 });
 try{
   await run(p,r);
   r.input=await p.evaluate(()=>window.__m02Input);
   assert.deepEqual(r.errors,[]);assert.deepEqual(r.unexpectedRequests,[]);
   for(const selector of r.expectedTrusted??[])assert.ok(r.input.some(x=>x[0]==='click'&&x[1]===selector&&x[2]===true),selector);
   r.result='PASS_SCOPED_NATIVE_NOT_STRICT';
 }catch(e){r.result='HOLD';r.error=String(e.stack??e);report.holds.push(name);try{r.input=await p.evaluate(()=>window.__m02Input);r.stopped=await note(p,name+'-stopped.png');}catch{}}
 finally{await ctx.close();}
}
try{
 const b=JSON.parse(fs.readFileSync(path.join(dist,'t02-build-provenance.json')));
 assert.equal(b.source,sealed);assert.equal(b.run,'47417328507');
 assert.equal(b.distSha256,'bcde42ebd8ee9f83d19d7109a58a9e75d7afdbf342f84b2697b1286e20133f7b');
 assert.equal(b.distSha256,sh(JSON.stringify(walk(dist))));
 assert.equal(b.indexSha256,sh(fs.readFileSync(path.join(dist,'index.html'))));
 const paths=['simulations/mech-dynamic-equilibrium','packages/sim-sdk','apps/web/src/App.tsx','apps/web/src/store/useClassroomStore.ts',
   'apps/web/src/components/RightControlPanel.tsx','apps/web/src/components/SimulationStage.tsx','apps/singlefile-exporter','pnpm-lock.yaml'];
 assert.equal(git('diff','--name-only',report.head,baseline,'--',...paths),'');
 const stagePath='apps/web/src/components/SimulationStage.tsx';
 const delta=git('diff','--unified=0',sealed,report.head,'--',stagePath);
 assert.equal(sh(delta),'7aa7e955d297609ae9d8499547db94381a6934eae47b68fb94d71d7b73e42bcf');
 const raw=fs.readFileSync(replay);const htmlSha=sh(raw);
 assert.equal(raw.length,2156181);assert.equal(htmlSha,'11962b3f5c9a54f7e4d754caf566ea1f3fc69d2433e21a16dc4b81b0e8500730');
 report.provenance={source:sealed,run:b.run,distSha256:b.distSha256,indexSha256:b.indexSha256,unchangedFromBaseline:paths,
    m11AndW02StageDeltaSha256:sh(delta),exactPriorHtmlSha256:htmlSha,htmlBytes:raw.length};
 const srv=await startDistServer();server=srv.server;origin=srv.origin;
 browser=await launchBrowser();report.browser=browser.version();

 await stage('trustedPlotMixedUnits',{width:1280,height:720},false,async(p,r)=>{
   await p.goto(origin+'/PhysForge/?model='+m,{waitUntil:'domcontentloaded'});
   await tid(p,'preset-select').selectOption(key);const k='simulation-canvas';await waitT(p,k,0);
   const initial=await paint(p,k);validate(initial,0);
   const collapsed=tid(p,'btn-expand-oscilloscope'), dock=tid(p,'floating-scope-dock'),plot=tid(p,'uplot-container');
   assert.equal(await collapsed.isVisible(),true,'the initial scope must be explicitly opened');
   assert.equal(await plot.count(),0,'no mount while collapsed');await collapsed.click();await dock.waitFor();
   const a=tid(p,'scope-channel-a'),b=tid(p,'scope-channel-b');
   const n=7, t=n/60, step=tid(p,'topbar').getByTestId('btn-step');
   for(let i=1;i<=n;i++){await step.press('Enter');await waitT(p,k,i/60);}
   const s=await paint(p,k);validate(s,t);
   const read=async(ka,kb)=>{
     await p.waitForFunction(({ka,kb,n,t})=>{
       const q=document.querySelector('[data-testid=uplot-container]'),d=q?.dataset;
       return !!q&&d.plotChannelA===ka&&d.plotChannelB===kb&&Number(d.sampleCount)===n+1&&
         Math.abs(Number(d.lastSampleT)-t)<1e-9&&d.scopeTimeType==='elapsed'&&!!q.querySelector('canvas');
     },{ka,kb,n,t});
     await settle(p);
     return {...await plot.evaluate(e=>({a:e.dataset.plotChannelA,b:e.dataset.plotChannelB,n:Number(e.dataset.sampleCount),
       t:Number(e.dataset.lastSampleT),time:e.dataset.scopeTimeType,visible:getComputedStyle(e).visibility,
       rect:[e.clientWidth,e.clientHeight]})),units:await dock.getAttribute('data-scope-units'),
       labelA:await a.innerText(),labelB:await b.innerText(),
       ink:sh(Buffer.from(await plot.locator('canvas').first().evaluate(e=>e.toDataURL())))};
   };
   r.openedFromCollapsed=true;r.physics=s;
   r.shared=await read('force1','force2');assert.equal(r.shared.units,'shared');
   assert.equal(r.shared.visible,'visible');assert.match(r.shared.labelA,/· N/);assert.match(r.shared.labelB,/· N/);
   await b.click();r.b=await read('force1','angleDeg');assert.equal(r.b.units,'separate');
   assert.match(r.b.labelA,/· N/);assert.match(r.b.labelB,/· °/);assert.notEqual(r.b.ink,r.shared.ink);
   assert.deepEqual(await paint(p,k),s);
   await a.click();r.a=await read('force2','angleDeg');assert.equal(r.a.units,'separate');assert.match(r.a.labelA,/F₂/);
   assert.notEqual(r.a.ink,r.b.ink);assert.deepEqual(await paint(p,k),s);
   r.original=await note(p,'r2-01-native-web-m02-force-angle-scope.png');
   // A force2 -> angleDeg -> force1; B angleDeg -> force1 -> force2.
   await a.click();await a.click();await b.click();await b.click();
   r.restored=await read('force1','force2');assert.deepEqual(r.restored,r.shared);
   assert.deepEqual(await paint(p,k),s);
   await tid(p,'btn-toggle-oscilloscope').click();await collapsed.waitFor();
   assert.equal(await plot.count(),0);assert.deepEqual(await paint(p,k),s);
   r.closedPreservingPhysics=true;r.expectedTrusted=['btn-expand-oscilloscope','scope-channel-a','scope-channel-b','btn-toggle-oscilloscope'];
 });

 await stage('directFileOriginLayerInteraction',{width:1280,height:800},true,async(p,r)=>{
   await p.goto(pathToFileURL(replay).href,{waitUntil:'domcontentloaded'});assert.equal(new URL(p.url()).protocol,'file:');
   const k='sf-canvas';await waitT(p,k,0);await waitMode(p,k,'angle-curve');
   const panel=tid(p,'sf-parameter-panel');
   if(!await panel.isVisible())await tid(p,'sf-toggle-parameters').click();
   const layer=tid(p,'sf-equilibrium-layers'),aux=layer.getByTestId('sf-layer-aux-circle'),
     curve=layer.getByTestId('sf-layer-angle-curve'),tri=layer.getByTestId('sf-layer-triangle');
   assert.deepEqual([await aux.isChecked(),await curve.isChecked(),await tri.isChecked()],[false,true,true]);
   await p.getByRole('button',{name:'单步',exact:true}).press('Enter');await waitT(p,k,1/60);
   const s=await paint(p,k);validate(s,1/60);r.held=s;
   const filter=async v=>{await waitMode(p,k,v);await settle(p);assert.deepEqual(await paint(p,k),s);return sh(Buffer.from(await image(p,k)));};
   const angle=await filter('angle-curve');
   await aux.click();assert.equal(await aux.isChecked(),true);const priority=await filter('angle-curve');assert.equal(angle,priority);
   await curve.click();assert.equal(await curve.isChecked(),false);const auxiliary=await filter('aux-circle');assert.notEqual(auxiliary,angle);
   r.original=await note(p,'r2-02-file-origin-m02-direct-auxiliary-layer.png');
   await aux.click();const triangle=await filter('triangle');assert.notEqual(triangle,auxiliary);
   await tri.click();const onlyStructure=await filter('none');assert.notEqual(onlyStructure,triangle);
   await tri.click();const returnedTriangle=await filter('triangle');assert.equal(returnedTriangle,triangle);
   await curve.click();const returnedAngle=await filter('angle-curve');assert.equal(returnedAngle,angle);
   assert.deepEqual([await aux.isChecked(),await curve.isChecked(),await tri.isChecked()],[false,true,true]);
   r.paintHashes={angle,priority,auxiliary,triangle,onlyStructure,returnedTriangle,returnedAngle};
   r.expectedTrusted=['sf-layer-aux-circle','sf-layer-angle-curve','sf-layer-triangle'];
 });
 report.result=report.holds.length?'HOLD_NATIVE_PARTIALS_RETAINED':'COMPLETED_SCOPED_NATIVE_NOT_STRICT';
 if(report.holds.length)process.exitCode=1;
}catch(e){report.result='HOLD_PRECHECK';report.error=String(e.stack??e);process.exitCode=1;}
finally{
 await browser?.close();await new Promise(r=>server?.close(r)??r());
 fs.writeFileSync(path.join(root,'report.json'),JSON.stringify(report,null,2)+'\n');
 console.log(JSON.stringify({result:report.result,error:report.error,holds:report.holds,phases:report.phases.map(({name,error})=>({name,error}))}));
}
