import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import {pathToFileURL} from 'node:url';
import {launchBrowser,startDistServer} from './visual-audit.mjs';

const MODEL='wave-vibration-coupling',STOCK='transverse-slope-rule',OUT=path.resolve('artifacts/v4-w01-luna-a-slope-print');
const BEFORE=path.resolve('simulations/wave-vibration-coupling/v4-slope-native/before-print.svg');
const BEFORE_SHA='9235b326ce4587f0a1fdf565a043e1123ab56159e2486374a596a15ae3be4afd';
const SHA=b=>createHash('sha256').update(b).digest('hex');
const git=(...args)=>execFileSync('git',args,{encoding:'utf8'}).trim();
const near=(a,b,id,tol=2e-9)=>assert.ok(Number.isFinite(a)&&Math.abs(a-b)<=tol,id+': '+JSON.stringify({actual:a,expected:b,tol}));
const pick=(o,n)=>o.getByTestId(n);
const settle=p=>p.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);});
const report={head:git('rev-parse','HEAD'),source:git('rev-parse','HEAD:simulations/wave-vibration-coupling/diagram.ts'),baseline:[47415516675,15885160862],cases:{},images:{}};
const read=c=>c.evaluate(e=>JSON.parse(e.dataset.waveRendered||'null'));
const view=c=>c.evaluate(e=>JSON.parse(e.dataset.waveView||'null'));
const wait=(p,t)=>p.waitForFunction(t=>Math.abs(Number(JSON.parse(document.querySelector('[data-testid=simulation-canvas]')?.dataset.waveRendered||'null')?.t)-t)<1e-10,t);
const bL='apps/web/dist';
const inventory=d=>fs.readdirSync(d,{withFileTypes:true}).sort((a,b)=>a.name<b.name?-1:a.name>b.name?1:0).flatMap(e=>{
  const f=path.join(d,e.name);return e.isDirectory()?inventory(f):[[path.relative(bL,f),SHA(fs.readFileSync(f))]];
});
const oracle=(s,t)=>{
 near(s.t,t,'actual physics clock');assert.equal(s.mode,'transverse');assert.equal(s.direction,'right');assert.equal(s.causalFront,false);
 near(s.wavelength,2.4,'λ');near(s.frequency,.8,'f');near(s.amplitude,.6,'A');near(s.probeX,1.5,'probe');
 const w=1.6*Math.PI,k=2*Math.PI/2.4,q=w*t-k*1.5;
 for(const [name,v] of Object.entries({waveSpeed:1.92,probeY:.6*Math.sin(q),probeVy:.6*w*Math.cos(q),spatialSlope:-.6*k*Math.cos(q)}))near(s[name],v,name);
};
const checkNames=['-4','-3','-2','-1','0','1','2','3','4','0.60','-0.60'];
const movedPattern=/<text x="([^"]+)" y="([^"]+)"([^>]*)>([^<]*)<\/text>/g;
const coords=(s)=>[...s.matchAll(movedPattern)].filter(m=>checkNames.includes(m[4])).map(m=>[m[4],+m[1],+m[2]]);
const normalize=(s)=>s.replace(movedPattern,(full,x,y,tail,label)=>checkNames.includes(label)?'<text x="X" y="Y"'+tail+'>'+label+'</text>':full);

fs.mkdirSync(OUT,{recursive:true});
let browser,server,origin,failed=false;
async function screenshot(p,name,locator){
 const buf=await (locator||p).screenshot({path:path.join(OUT,name),timeout:13000});
 report.images[name]={sha:SHA(buf),size:[buf.readUInt32BE(16),buf.readUInt32BE(20)]};
}
async function one(k,fn){
 const r=report.cases[k]={phase:'start',status:'STARTED',pageErrors:[],outside:[]};
 const context=await browser.newContext({viewport:{width:1280,height:720},deviceScaleFactor:1,locale:'zh-CN',serviceWorkers:'block',acceptDownloads:true});
 await context.addInitScript(()=>{
   window._w01={badge:null,input:[]};
   const f=CanvasRenderingContext2D.prototype.fillText;
   CanvasRenderingContext2D.prototype.fillText=function(q,...args){if(this.canvas.dataset.testid==='simulation-canvas'&&String(q).startsWith('随动参考系锁定:'))window._w01.badge=String(q);return f.call(this,q,...args);};
   for(const key of ['click','wheel','pointerdown','pointerup','keydown','change'])document.addEventListener(key,e=>{
    const n=e.target?.closest?.('button,select,input,[data-testid]')||e.target;
    window._w01.input.push({type:key,trusted:e.isTrusted,id:n?.getAttribute?.('data-testid'),key:e.key,value:n?.value,x:e.clientX,y:e.clientY,dy:e.deltaY});
   },true);
 });
 const p=await context.newPage();p.setDefaultTimeout(11500);
 p.on('pageerror',e=>r.pageErrors.push(e.message));
 p.on('request',e=>{if(/^https?:/.test(e.url())&&!e.url().startsWith(origin+'/'))r.outside.push(e.url());});
 try{
  await p.goto(origin+'/PhysForge/?model='+MODEL);
  await p.waitForFunction(({m,k})=>document.querySelector('[data-testid=app-shell]')?.dataset.modelId===m&&document.querySelector('[data-testid=preset-select]')?.value===k,{m:MODEL,k:STOCK});
  const c=pick(p,'simulation-canvas');await wait(p,0);await settle(p);oracle(await read(c),0);
  await fn(p,c,r);assert.deepEqual(r.pageErrors,[]);assert.deepEqual(r.outside,[]);
  r.status='CAPTURED_AND_ASSERTED';
 }catch(e){r.status='HOLD';r.error=String(e.stack||e);failed=true;try{await screenshot(p,k+'-first-unexpected.png');}catch{}}
 finally{try{r.inputs=await p.evaluate(()=>window._w01.input);}catch{}await context.close();}
}
try{
 const old=fs.readFileSync(BEFORE,'utf8');assert.equal(SHA(old),BEFORE_SHA);
 assert.equal(git('rev-parse','HEAD:simulations/wave-vibration-coupling/plugin.ts'),'96be2d7595e652ed2a87797978d36b07b7f5046c');
 assert.equal(git('rev-parse','HEAD:simulations/wave-vibration-coupling/engine.ts'),'537f61863b659607af66596db356bd36d2f29bea');
 assert.equal(git('rev-parse','HEAD:apps/web/src/components/SimulationStage.tsx'),'629f3fcdadb9d2245fa759aac06e4a4f8d461ac2');
 report.webBuild={index:SHA(fs.readFileSync(bL+'/index.html')),dist:SHA(JSON.stringify(inventory(bL)))};
 const d=await startDistServer();server=d.server;origin=d.origin;browser=await launchBrowser();report.browser=browser.version();
 await one('native-stock-print',async(p,c,r)=>{
  for(let i=1;i<=3;i++){await pick(p,'btn-step').click();await wait(p,i/60);}
  const s=await read(c);oracle(s,.05);r.physical=s;
  r.phase='capture actual browser-printed SVG and CJK preview';
  if(await pick(p,'btn-export-studio').isVisible())await pick(p,'btn-export-studio').click();
  else {await pick(p,'btn-tools-menu').click();await pick(p,'btn-export-studio-menu').click();}
  const svg=pick(p,'svg-preview-box').locator('svg');
  await svg.waitFor();await settle(p);await screenshot(p,'stock-slope-current-native-preview.png',svg);
  const ev=p.waitForEvent('download');await pick(p,'btn-download-svg').click();const dl=await ev;
  assert.equal(dl.suggestedFilename(),MODEL+'-diagram.svg');
  const dest=path.join(OUT,'w01-user-export-after.svg');await dl.saveAs(dest);
  const newer=fs.readFileSync(dest,'utf8');
  r.after={sha:SHA(newer),bytes:Buffer.byteLength(newer)};
  r.phase='the exact before SVG bytes can only differ in these eleven print positions';
  assert.equal(normalize(newer),normalize(old));
  const a=coords(newer),b=coords(old);
  assert.equal(a.length,11);assert.deepEqual(a.map(q=>q[0]),b.map(q=>q[0]));
  assert.equal(a.filter((q,i)=>q[1]!==b[i][1]||q[2]!==b[i][2]).length,11);
  const xnum=a.slice(0,9),anum=a.slice(9);
  assert.equal(new Set(xnum.map(q=>q[2])).size,1);
  assert.ok(xnum.every((q,i)=>(q[0]==='0'?q[1]>b[i][1]:q[1]===b[i][1])&&q[2]>b[i][2]));
  assert.ok(anum.every((q,i)=>q[1]<b[i+9][1]&&q[2]===b[i+9][2]));
  r.positions={before:b,after:a};
  const sf=await svg.evaluate((e,names)=>{
   const bounds=n=>{const b=n.getBBox();return [b.x,b.y,b.x+b.width,b.y+b.height];};
   const nums=[...e.querySelectorAll('text')].filter(n=>names.includes(n.textContent)).map(n=>[n.textContent,bounds(n)]);
   const hist=[...e.querySelectorAll('text')].find(n=>n.textContent.startsWith('固定质点'));
   const y0=[...e.querySelectorAll('text')].find(n=>n.textContent==='0.60');
   const y1=[...e.querySelectorAll('text')].find(n=>n.textContent==='-0.60');
   const zeroTopY=Number(y0.getAttribute('y')),zeroBottomY=Number(y1.getAttribute('y'));
   const left=Math.min(...[...e.querySelectorAll('polyline')].filter(n=>n.getAttribute('points').split(' ').length>300).flatMap(n=>n.getAttribute('points').split(' ').map(p=>Number(p.split(',')[0]))));
   const vertical=[...e.querySelectorAll('line[marker-end]')].find(n=>Number(n.getAttribute('x1'))===500&&Number(n.getAttribute('x2'))===500&&Number(n.getAttribute('y1'))>Number(n.getAttribute('y2')));
   return {nums,left,waveEnvelope:[zeroTopY,zeroBottomY],historyLabel:bounds(hist),yStem:[Number(vertical?.getAttribute('x1')),Number(vertical?.getAttribute('stroke-width'))]};
  },checkNames);
  const lowClear=Math.min(...sf.nums.slice(0,9).map(q=>q[1][1]-sf.waveEnvelope[1]));
  const histClear=Math.min(...sf.nums.slice(0,9).map(q=>sf.historyLabel[1]-q[1][3]));
  const leftClear=Math.min(...sf.nums.slice(9).map(q=>sf.left-q[1][2]));
  const axisClear=sf.nums.find(q=>q[0]==='0')[1][0]-sf.yStem[0]-sf.yStem[1]/2;
  r.ink={...sf,lowClear,histClear,leftClear,axisClear};
  assert.ok(axisClear>=6,'origin numeral should clear the actual vertical axis stem');
  assert.ok(lowClear>=9&&histClear>=8&&leftClear>=9,'phase-independent whole-envelope glyph clearance: '+JSON.stringify({lowClear,histClear,leftClear}));
  await pick(p,'btn-close-export-studio').click();assert.deepEqual(await read(c),s);
  const p2=await p.context().newPage();
  try{
   await p2.setViewportSize({width:1024,height:664});
   for(const [f,n] of [[BEFORE,'stock-print-before-intrinsic-1000.png'],[dest,'stock-print-after-intrinsic-1000.png']]){
    await p2.goto(pathToFileURL(f).href);await settle(p2);await screenshot(p2,n,p2.locator('svg'));
   }
  }finally{await p2.close();}
 });
 if(!process.env.PHYSFORGE_W01_PRINT_ONLY){
 await one('workbench-layer-and-reset',async(p,c,r)=>{
  const initial=await read(c);await pick(p,'btn-step').click();await wait(p,1/60);const s=await read(c);oracle(s,1/60);
  r.phase='expand the real summary before targeting the nested checkbox';
  await pick(p,'right-control-panel').locator('summary').filter({hasText:'更多参数与图层'}).click();
  const ghost=p.getByRole('checkbox',{name:'微平移法下一瞬虚线波形',exact:true});
  assert.ok(await ghost.isChecked());await settle(p);
  const data=()=>c.evaluate(e=>e.toDataURL());
  const a=await data();await ghost.uncheck();await settle(p);const b=await data();
  assert.notEqual(b,a);assert.deepEqual(await read(c),s);
  await screenshot(p,'workbench-paused-ghost-off.png');
  await ghost.check();await settle(p);assert.equal(await data(),a);assert.deepEqual(await read(c),s);
  r.backing={before:SHA(a),withoutGhost:SHA(b),restored:SHA(await data())};
  await pick(p,'btn-reset').click();await wait(p,0);assert.deepEqual(await read(c),initial);
  assert.ok(await pick(p,'wave-scope-empty').isVisible());r.reset=await read(c);
 });
 await one('ruler-and-camera',async(p,c,r)=>{
  const initial=await read(c),original=await view(c);
  const box=await c.boundingBox(),ppm=.24*Math.min(original.width,original.height)*original.scale;
  const screen=(x,y)=>({x:box.x+original.width*.45+original.offsetX+x*ppm,y:box.y+original.height*.5+original.offsetY-y*ppm});
  const menu=pick(p,'btn-tools-menu');
  r.phase='trusted wavelength ruler: true crests separated by λ, no ruler recovery assumption';
  await menu.click();await pick(p,'btn-menu-tool-ruler').click();await menu.click();
  for(const [i,x] of [-.6,1.8].entries()){
   const h=pick(p,'ruler-handle-'+i),b=await h.boundingBox(),q=screen(x,.6);
   const center={x:b.x+b.width/2,y:b.y+b.height/2};
   assert.ok(await p.evaluate(({i,x,y})=>document.elementFromPoint(x,y)?.getAttribute('data-testid')==='ruler-handle-'+i,{i,...center}),'real hit target '+i);
   await p.mouse.move(center.x,center.y);await p.mouse.down();await p.mouse.move(q.x,q.y,{steps:9});await p.mouse.up();
  }
  const text=(await pick(p,'ruler-measurement').textContent()).trim();
  r.ruler={text,crestPixels:[screen(-.6,.6),screen(1.8,.6)]};
  near(Number(text.match(/L=([0-9.]+) m/)?.[1]),2.4,'trusted λ in metres',.018);
  await screenshot(p,'workbench-ruler-wavelength.png');
  await menu.click();await pick(p,'btn-menu-tool-ruler').click();await menu.click();
  r.phase='scroll, drag and reset-view do not alter the stock time/physics';
  const point={x:box.x+110,y:box.y+75};
  await p.mouse.move(point.x,point.y);await p.mouse.wheel(0,96);await settle(p);
  const zoom=await view(c);near(zoom.scale,original.scale/1.12,'true wheel scaling');assert.equal(zoom.automatic,false);
  await p.mouse.move(point.x,point.y);await p.mouse.down();await p.mouse.move(point.x+34,point.y+18,{steps:6});await p.mouse.up();await settle(p);
  const pan=await view(c);near(pan.offsetX-zoom.offsetX,34,'manual x pan',.05);near(pan.offsetY-zoom.offsetY,18,'manual y pan',.05);
  await pick(p,'btn-reset-view').click();await settle(p);const reset=await view(c);assert.deepEqual(reset,original);assert.deepEqual(await read(c),initial);
  r.camera={before:original,wheel:zoom,pan,reset};
  r.phase='true wavefront follow action and real caption';
  await pick(p,'btn-step').click();await wait(p,1/60);const a=await read(c);const g=await view(c);
  await menu.click();const f=pick(p,'select-reference-frame');assert.equal(await f.inputValue(),'ground');await f.focus();await f.press('ArrowDown');
  assert.equal(await f.inputValue(),'wavefront');await menu.click();await settle(p);
  const follow=await view(c);assert.deepEqual(await read(c),a);
  const badge=await p.evaluate(()=>window._w01.badge);
  assert.equal(badge,'随动参考系锁定: ((X), 0.00) m'.replace('(X)',(a.waveSpeed*a.t).toFixed(2)));
  near(follow.offsetX,g.offsetX-ppm*a.waveSpeed*a.t,'project whole scene by physical c*t');
  await screenshot(p,'workbench-wavefront-follow.png');
  await menu.click();await f.focus();await f.press('ArrowUp');assert.equal(await f.inputValue(),'ground');await menu.click();await settle(p);
  assert.deepEqual(await read(c),a);assert.deepEqual(await view(c),g);r.frame={badge,ground:g,follow,returned:await view(c)};
 });
 }
}catch(e){report.fatal=String(e.stack||e);failed=true;}
finally{fs.writeFileSync(path.join(OUT,'report.json'),JSON.stringify(report,null,2));await browser?.close();if(server)await new Promise(r=>server.close(r));}
if(failed){console.error(JSON.stringify({fatal:report.fatal,cases:Object.fromEntries(Object.entries(report.cases).map(([k,v])=>[k,[v.phase,v.error]]))}));process.exitCode=1;}
