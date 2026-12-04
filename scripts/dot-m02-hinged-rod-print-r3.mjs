import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {pathToFileURL} from 'node:url';
import {launchBrowser,startDistServer} from './visual-audit.mjs';

const phase=process.argv[2], id='mech-dynamic-equilibrium';
assert.ok(phase==='before'||phase==='after');
const hinge='hinged-rod-compression-tension';
const coverage=['dead-knot-triangle','active-pulley-symmetry','similar-triangle-support','hemisphere-suspended-rope',hinge,'fixed-rod-support-moment'];
const dir=path.resolve('artifacts/v4-m02-hinged-stock-worksheet');
const dist=path.resolve('apps/web/dist'), policy='stock named hinged-rod worksheet and five byte-exact SVG controls only';
const base='3123e796c054164c73073b75abca598a158fa403';
const hash=b=>createHash('sha256').update(b).digest('hex');
const git=(...a)=>execFileSync('git',a,{encoding:'utf8'}).trim();
const walk=d=>fs.readdirSync(d,{withFileTypes:true}).sort((a,b)=>a.name<b.name?-1:a.name>b.name?1:0).flatMap(x=>{
 const n=path.join(d,x.name);return x.isDirectory()?walk(n):x.name==='t02-build-provenance.json'?[]:[[path.relative(dist,n),hash(fs.readFileSync(n))]];
});
const priorSvg='062187ae8abbbf332675b1f6732b7bfe893bdc89f33e36b12927e74b120f9464';
const tid=(p,k)=>p.getByTestId(k);
const mk=(p,f)=>path.join(dir,p+'-'+f);
fs.mkdirSync(dir,{recursive:true});
const out={phase,policy,base,head:git('rev-parse','HEAD'),run:process.env.GITHUB_RUN_ID,rows:[],errors:[],unexpectedNetwork:[]};
let br,sv,check;
try{
 assert.equal(git('diff','--name-only',base,out.head,'--','packages/export-studio','packages/sim-sdk','apps/web','apps/singlefile-exporter','simulations/mech-dynamic-equilibrium/engine.ts','simulations/mech-dynamic-equilibrium/analysis.ts','simulations/mech-dynamic-equilibrium/presets.ts','pnpm-lock.yaml'),'');
 const af=walk(dist), h=hash(JSON.stringify(af));out.commitBlob=git('rev-parse',out.head+':simulations/mech-dynamic-equilibrium/plugin.ts');
 out.dist={sha256:h,files:af.length,indexSha256:hash(fs.readFileSync(path.join(dist,'index.html')))};
 if(phase==='before'){
   const sealed=JSON.parse(fs.readFileSync(path.join(dist,'t02-build-provenance.json')));
   assert.equal(sealed.source,'84a7db8422c593cd85748a2c4f38fad6e3549117');
   assert.equal(sealed.run,'47417328507');
   assert.equal(h,'bcde42ebd8ee9f83d19d7109a58a9e75d7afdbf342f84b2697b1286e20133f7b');
   assert.equal(out.dist.indexSha256,sealed.indexSha256);
   out.sealed={source:sealed.source,run:sealed.run};
 }else{
   assert.ok(fs.existsSync(mk('before','report.json')),'not without the six actual baseline downloads');
   assert.equal(fs.existsSync(path.join(dist,'t02-build-provenance.json')),false,'no archived fallback');
   out.checkoutSource=out.head;
 }
 const host=await startDistServer();sv=host.server;br=await launchBrowser();out.browser=br.version();
 const ctx=await br.newContext({viewport:{width:1280,height:720},deviceScaleFactor:1,locale:'zh-CN',serviceWorkers:'block',acceptDownloads:true});
 for(const stock of coverage){
   const p=await ctx.newPage();p.setDefaultTimeout(13000); p.on('pageerror',e=>out.errors.push(e.message));
   p.on('request',e=>{const u=e.url();if(/^https?:/.test(u)&&!u.startsWith(host.origin+'/'))out.unexpectedNetwork.push(u);});
   await p.addInitScript(()=>{window.__px=[];document.addEventListener('click',e=>{
      const k=e.target.closest('[data-testid]')?.dataset.testid;if(k)window.__px.push([k,e.isTrusted]);
   },true);});
   await p.goto(host.origin+'/PhysForge/?model='+id,{waitUntil:'domcontentloaded'});
   await p.waitForFunction(m=>document.querySelector('[data-testid=app-shell]')?.dataset.modelId===m,id);
   await tid(p,'preset-select').selectOption(stock);
   await p.waitForFunction(()=>{const s=JSON.parse(document.querySelector('[data-testid=simulation-canvas]')?.dataset.equilibriumRendered||'null');return s?.t===0;});
   const state=await tid(p,'simulation-canvas').evaluate(e=>JSON.parse(e.dataset.equilibriumRendered));
   if(stock===hinge){
     assert.equal(state.angleDeg,60);assert.equal(state.solutionDefined,1);
     assert.ok(Math.abs(state.rodAxialForceN-9.8)<1e-12&&Math.abs(state.force2-16.974097914175)<1e-12);
   }
   if(await tid(p,'btn-export-studio').isVisible())await tid(p,'btn-export-studio').click();
   else{await tid(p,'btn-tools-menu').click();await tid(p,'btn-export-studio-menu').click();}
   await tid(p,'tab-export-svg').click();
   const nativePreview=tid(p,'svg-preview-box').locator('svg').first();await nativePreview.waitFor();
   await p.evaluate(()=>document.fonts.ready);
   const d=p.waitForEvent('download');await tid(p,'btn-download-svg').click();
   const download=await d, file=mk(phase,stock+'.svg');
   await download.saveAs(file);const b=fs.readFileSync(file), sha256=hash(b);
   assert.match(b.toString(),/<svg[^>]*viewBox="0 0 900 860"/);assert.ok(!/\b(?:NaN|Infinity)\b/.test(b.toString()));
   const input=await p.evaluate(()=>window.__px);
   assert.ok(input.some(q=>q[0]==='btn-download-svg'&&q[1]===true));
   const row={stock,state,bytes:b.length,sha256,controls:input,download:download.suggestedFilename()};
   if(phase==='after'){
     const old=fs.readFileSync(mk('before',stock+'.svg'));
     row.beforeSha256=hash(old);
     row.byteExact=b.equals(old);
     assert.equal(row.byteExact,stock!==hinge,stock);
   }
   if(stock===hinge){
     const imagePath=mk(phase,'hinged-ui-preview.png');
     await nativePreview.screenshot({path:imagePath});row.preview={file:path.basename(imagePath),sha256:hash(fs.readFileSync(imagePath))};
     if(phase==='before')assert.equal(sha256,priorSvg,'exact original already reviewed in R1 when analysis layer was selected');
   }
   out.rows.push(row);await p.close();
 }
 assert.deepEqual(out.errors,[]);assert.deepEqual(out.unexpectedNetwork,[]);
 const pngctx=await br.newContext({viewport:{width:900,height:860},deviceScaleFactor:1,locale:'zh-CN',offline:true,serviceWorkers:'block'});
 check=await pngctx.newPage();
 const b=mk(phase,hinge+'.svg');await check.goto(pathToFileURL(b).href,{waitUntil:'domcontentloaded'});
 await check.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);});
 assert.equal(new URL(check.url()).protocol,'file:');
 const size=await check.locator('svg').evaluate(e=>[e.width.baseVal.value,e.height.baseVal.value,innerWidth,innerHeight]);
 assert.deepEqual(size,[900,860,900,860]);const graph=mk(phase,'hinged-native-900x860.png');
 await check.screenshot({path:graph});out.sheet={file:path.basename(graph),sha256:hash(fs.readFileSync(graph)),native:size};
 if(phase==='after'){
   const old=fs.readFileSync(mk('before',hinge+'.svg'),'utf8');
   const now=fs.readFileSync(b,'utf8');
   const vector=await check.evaluate(([old,now])=>{
     const get=x=>new DOMParser().parseFromString(x,'image/svg+xml').documentElement;
     const a=get(old),b=get(now), toNums=(e,names)=>names.map(x=>Number(e.getAttribute(x)));
     const traces=[...a.children].filter(e=>e.localName==='line'&&Math.abs(Number(e.getAttribute('x2'))-Number(e.getAttribute('x1'))-246/180)<.002);
     const oldRuns=[];
     for(const trace of traces){
       const [x,y,x2,y2]=toNums(trace,['x1','y1','x2','y2']);
       const last=oldRuns.at(-1)?.at(-1);
       if(!last||last[0]!==x||last[1]!==y)oldRuns.push([[x,y]]);
       oldRuns.at(-1).push([x2,y2]);
     }
     const paths=[...b.children].filter(e=>e.localName==='polyline');
     const newRuns=paths.map(e=>e.getAttribute('points').split(/\s+/).map(s=>s.split(',').map(Number)));
     const swatch=[...b.children].filter(e=>e.localName==='line'&&Number(e.getAttribute('y1'))===519.4&&Number(e.getAttribute('y2'))===519.4);
     const strip=(svg,omit)=>[...svg.children].filter(e=>!omit.includes(e)).map(e=>e.outerHTML);
     return {oldRuns,newRuns,svgUnchangedApartFromTracesAndKey:JSON.stringify(strip(a,traces))===JSON.stringify(strip(b,[...paths,...swatch])),
       oldStyles:[...new Set(traces.map(e=>[e.getAttribute('stroke'),e.getAttribute('stroke-width'),e.getAttribute('stroke-dasharray')].join('/')))],
       pathStyles:paths.map(e=>[e.getAttribute('stroke'),e.getAttribute('stroke-width'),e.getAttribute('stroke-dasharray')]),
       swatch:swatch.map(e=>[...toNums(e,['x1','x2','y1']),e.getAttribute('stroke-width'),e.getAttribute('stroke-dasharray')]),
       caption:[...b.querySelectorAll('text')].filter(e=>e.textContent==='|C| / N'||e.textContent==='T / N').map(e=>{
         const q=e.getBBox?.();
         return [e.textContent,e.getAttribute('x'),e.getAttribute('y'),q?.width??null];
       })
     };
   },[old,now]);
   assert.deepEqual(vector.oldRuns.map(v=>v.length),[179,179]);
   assert.deepEqual(vector.newRuns,vector.oldRuns,'all 358 actual before/after sample vertices must match');
   assert.equal(vector.svgUnchangedApartFromTracesAndKey,true);
   assert.deepEqual(vector.oldStyles,['#111827/1.5/']);
   assert.deepEqual(vector.pathStyles,[['#111827','1.2',null],['#111827','1.35','5,4']]);
   assert.deepEqual(vector.swatch,[[196.8,229.2,519.4,'1.2',null],[307.2,339.6,519.4,'1.35','5,4']]);
   assert.deepEqual(vector.caption.map(x=>x.slice(0,3)),[['|C| / N','144','522.4'],['T / N','390','522.4']]);
   const x60=267;
   const at=vector.newRuns.map(v=>v.find(p=>p[0]===x60)?.[1]);
   assert.ok(at.every(Number.isFinite)&&Math.abs((at[0]-at[1])-1.369)<.001);
   const cross=vector.newRuns.map(v=>v.find(p=>p[0]===226)?.[1]);assert.deepEqual(cross,[734.66,734.66]);
   const {oldRuns,newRuns,...slim}=vector;
   out.vector={...slim,sampleCount:newRuns.map(x=>x.length),knownBeta60:{x:x60,y:at,gap:at[0]-at[1]},knownBeta30SamePoint:{x:226,y:cross[0]}};
 }
 out.result='PASS_NATIVE_SCOPED_NOT_STRICT';
}catch(e){out.result='HOLD';out.error=String(e.stack??e);process.exitCode=1;
 if(check)try{await check.screenshot({path:mk(phase,'stopped.png')});}catch{}
}finally{
 await br?.close();await new Promise(r=>sv?.close(r)??r());
 fs.writeFileSync(mk(phase,'report.json'),JSON.stringify(out,null,2)+'\n');
 console.log(JSON.stringify({phase,result:out.result,error:out.error,rows:out.rows.map(r=>[r.stock,r.sha256,r.byteExact??null]),vector:out.vector}));
}
