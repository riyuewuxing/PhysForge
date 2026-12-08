import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {launchBrowser,startDistServer,selectPreset} from './visual-audit.mjs';

const small=process.argv.includes('--compact-only');
const MODEL='exp-mechanics-error-lab',PRESET='af-under-compensated-f-intercept',OUT='artifacts/dot-direct-x01-wide-presentation';
const source=process.env.GITHUB_SHA;assert.match(source||'',/^[a-f0-9]{40}$/);
const sha=b=>createHash('sha256').update(b).digest('hex');
const report={schema:'physforge.dot-direct.x01-wide-presentation.v1',source,scope:'Two explicit emulated Web browser dimensions, chosen by the run. Exact authored X01 only. No genuine display hardware, no stock physics/cancel/camera replay.',rows:[],status:'HOLD'};
await fs.mkdir(OUT,{recursive:true});
const {origin,server}=await startDistServer(),browser=await launchBrowser();
for(const viewport of small?[{width:1280,height:720},{width:1024,height:768}]:[{width:1920,height:1080},{width:3840,height:2160}]){
 let p,ctx;
 const row={viewport,status:'HOLD',shots:[],errors:[]};report.rows.push(row);
 try{
  ctx=await browser.newContext({viewport,deviceScaleFactor:1,locale:'zh-CN',serviceWorkers:'block'});
  await ctx.route('**/*',route=>{const u=new URL(route.request().url());if(/^https?:$/.test(u.protocol)&&u.origin!==origin){row.errors.push(u.href);return route.abort();}return route.continue();});
  p=await ctx.newPage();p.on('pageerror',e=>row.errors.push(String(e)));p.on('console',m=>{if(m.type()==='error')row.errors.push(m.text());});
  const url=new URL(origin);url.searchParams.set('model',MODEL);
  await p.goto(url.href,{waitUntil:'networkidle'});
  const shell=p.getByTestId('app-shell');
  await p.waitForFunction(id=>document.querySelector('[data-testid=app-shell]')?.dataset.modelId===id,MODEL);
  await selectPreset(p,PRESET,true);
  const canvas=p.getByTestId('simulation-canvas');
  await p.waitForFunction(()=>{const c=document.querySelector('[data-testid=simulation-canvas]');return JSON.parse(c?.dataset.mechanicsErrorRendered||'null')?.scenario==='under-compensated';});
  async function read(){return canvas.evaluate(c=>{
    const b=c.getBoundingClientRect().toJSON(),v=JSON.parse(c.dataset.x01DirectViewport||'null'),s=JSON.parse(c.dataset.mechanicsErrorRendered||'null');
    return {b,v,s,dpr:devicePixelRatio,cw:c.width,ch:c.height,scroll:[scrollX,scrollY],vw:innerWidth,vh:innerHeight,
      overlays:['fullscreen-title','fullscreen-controls','fullscreen-formula'].map(id=>{const e=document.querySelector('[data-testid='+id+']');const r=e?.getBoundingClientRect();return r?.width&&r?.height?{id,...r.toJSON()}:null;}).filter(Boolean)};
  });}
  const phys=s=>{const {screenBounds,...physical}=s;return physical;};
  const baseline=await read();assert.equal(baseline.s.t,0);assert.equal(baseline.s.scenario,'under-compensated');
  assert.equal(await shell.getAttribute('data-app-mode'),'studio');
  await p.getByTestId('btn-fullscreen-speech').click();
  await p.getByTestId('btn-exit-fullscreen-speech').waitFor({state:'visible'});
  await p.waitForFunction(()=>document.querySelector('[data-testid=app-shell]')?.dataset.appMode==='stage');
  const stage=await read();assert.deepEqual(phys(stage.s),phys(baseline.s),'physical readbacks at rest unchanged');
  assert.equal(stage.vw,viewport.width);assert.equal(stage.vh,viewport.height);assert.equal(stage.dpr,1);
  assert.ok(stage.v?.width>0&&stage.v.height>0&&stage.s.screenBounds.length===2);
  const pm=.24*Math.min(stage.v.width,stage.v.height)*stage.v.scale;
  const sx=.45*stage.v.width+stage.v.offsetX+stage.s.zeroX*pm;
  const sy=.5*stage.v.height+stage.v.offsetY-1.20*pm;
  const ruler={x:stage.b.x+sx*stage.b.width/stage.v.width,y:stage.b.y+sy*stage.b.height/stage.v.height};
  const inBox=(r,x,y)=>x>=r.left&&x<=r.right&&y>=r.top&&y<=r.bottom;
  assert.ok(inBox(stage.b,ruler.x,ruler.y)&&ruler.x>=0&&ruler.y>=0&&ruler.x<viewport.width&&ruler.y<viewport.height,'geometry must be painted inside actual viewport');
  const overlayAtRuler=stage.overlays.filter(r=>inBox(r,ruler.x,ruler.y)).map(r=>r.id);
  row.stage={viewport:stage.v,canvas:stage.b,backing:[stage.cw,stage.ch],ruler,overlayAtRuler,overlays:stage.overlays,t:stage.s.t};
  const hit=await p.evaluate(({x,y})=>document.elementFromPoint(x,y)?.getAttribute('data-testid'),ruler);
  assert.equal(hit,'simulation-canvas','actual native ruler point must not be occluded');
  await p.mouse.move(ruler.x,ruler.y);
  await p.waitForFunction(()=>getComputedStyle(document.querySelector('[data-testid=simulation-canvas]')).cursor==='pointer',null,{timeout:5000});
  const title=stage.overlays.find(r=>r.id==='fullscreen-title'),dock=stage.overlays.find(r=>r.id==='fullscreen-controls');
  for(const r of [title,dock])assert.ok(r&&r.left>=0&&r.top>=0&&r.right<=stage.vw&&r.bottom<=stage.vh,'presented control chrome must be on screen');
  async function snap(k){const file=path.join(OUT,viewport.width+'-'+k+'.png'),buf=await p.screenshot({path:file,animations:'disabled'});row.shots.push({path:file,sha256:sha(buf)});}
  await snap('actual-stage-native-ruler');
  await p.getByTestId('btn-exit-fullscreen-speech').click();
  await p.getByTestId('btn-fullscreen-speech').waitFor({state:'visible'});
  const after=await read();assert.equal(await shell.getAttribute('data-app-mode'),'studio');assert.deepEqual(phys(after.s),phys(baseline.s),'presentation exit unchanged');
  await snap('actual-studio-return');assert.deepEqual(row.errors,[]);
  row.status='PASS_SCOPED_X01_WIDE_PRESENTATION';
 }catch(e){row.failure=String(e?.stack||e);if(p)try{const file=path.join(OUT,viewport.width+'-HOLD.png'),buf=await p.screenshot({path:file});row.shots.push({path:file,sha256:sha(buf)});}catch{}}
 finally{if(ctx)await ctx.close().catch(()=>{});}
}
await browser.close();await new Promise(resolve=>server.close(resolve));
report.status=report.rows.length===2&&report.rows.every(r=>r.status.startsWith('PASS'))?'PASS_SCOPED_X01_WIDE_PRESENTATION':'HOLD';
const data=JSON.stringify(report,null,2)+'\n';await fs.writeFile(path.join(OUT,'report.json'),data);await fs.writeFile(path.join(OUT,'report.sha256'),sha(Buffer.from(data))+'  report.json\n');console.log(data);if(report.status==='HOLD')process.exitCode=1;
