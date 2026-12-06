import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {launchBrowser,selectPreset,startDistServer} from './visual-audit.mjs';

const model='em-ac-field-oscilloscope',out='artifacts/requalification-e03-visual-closure',dist='apps/web/dist';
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
const cases=[
 ['square-wave-four-phases',2.14,'periodT',2.4],['sine-wave-acceleration',2.14,'periodT',2.4],
 ['oscilloscope-lissajous-2to1',1.75,'uAccelV',1500],['crt-plate-contact',1.75,'uAccelV',500],['crt-screen-miss',1.75,'uAccelV',1500],['crt-no-acceleration',1.75,'uAccelV',100],
 ['equivalent-gravity-tilted',2.6,'eqFieldAccelX',7.5],['equivalent-gravity-zero',1.7,'eqFieldAccelY',9],['equivalent-rod-compression',1.7,'eqFieldAccelY',11]
];
const photos={},results={},errors=[],outside=[];
let browser;
try{
 browser=await launchBrowser();const page=await browser.newPage({viewport:{width:1920,height:1080},locale:'zh-CN',serviceWorkers:'block'});
 page.on('pageerror',e=>errors.push(e.message));
 page.on('request',r=>{if(/^https?:/.test(r.url())&&!r.url().startsWith(origin+'/'))outside.push(r.url());});
 await page.goto(origin+'/PhysForge/?model='+model);
 await page.waitForFunction(()=>document.querySelector('[data-testid=app-shell]')?.dataset.modelId==='em-ac-field-oscilloscope');
 const canvas=page.getByTestId('simulation-canvas'),menu=page.getByTestId('btn-tools-menu');
 const by=id=>page.locator('[data-testid="'+id+'"]:visible');
 const detail=page.locator('details').filter({has:page.locator('summary').filter({hasText:'更多参数与图层'})});
 const settle=()=>page.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);});
 const read=async()=>JSON.parse(await canvas.getAttribute('data-ac-rendered'));
 const view=async()=>JSON.parse(await canvas.getAttribute('data-ac-view'));
 const shot=async(id,tag)=>{const n=id+'-'+tag+'.png';photos[n]=digest(await page.screenshot({path:out+'/'+n}));return n;};
 const open=async id=>{await selectPreset(page,id,true);await settle();assert.equal((await read()).t,0);};
 const theme=async target=>{
  if((await page.locator('html').getAttribute('data-theme'))===target)return;
  if(!await page.getByTestId('tools-menu').isVisible())await menu.click();
  await page.getByTestId('btn-theme').click();await page.waitForFunction(t=>document.documentElement.dataset.theme===t,target);
  if(await page.getByTestId('tools-menu').isVisible())await menu.click();await settle();
 };
 const pix=()=>canvas.evaluate(c=>{const data=c.toDataURL();return data.length+':'+data.slice(-5000);});
 for(const [id,duration,key,value] of cases){
  await open(id);const initial=await read();
  const input=page.getByTestId('param-slider-'+key);
  if(!await input.isVisible()&&await detail.getAttribute('open')===null)await detail.locator('summary').click();
  await input.fill(String(value));await settle();assert.equal((await read())[key],value);
  const after=await read(),stage=page.getByRole('checkbox',{name:'粒子群 / 示波屏 / 等效轴',exact:true});
  if(!await stage.isVisible()&&await detail.getAttribute('open')===null)await detail.locator('summary').click();
  const before=await pix();await stage.uncheck();await settle();assert.notEqual(await pix(),before);
  assert.deepEqual(await read(),after);await stage.check();await settle();
  const old=await view(),b=await canvas.boundingBox();assert.ok(b);
  await page.mouse.move(b.x+b.width*.23,b.y+b.height*.30);await page.mouse.wheel(0,-125);await settle();
  const zoom=await view();assert.ok(zoom.scale>old.scale);
  await page.mouse.down();await page.mouse.move(b.x+b.width*.23+30,b.y+b.height*.30+18,{steps:8});await page.mouse.up();await settle();
  assert.ok(Math.abs((await view()).offsetX-zoom.offsetX)>20);assert.deepEqual(await read(),after);
  await shot(id,'adjusted-view');await page.getByTestId('btn-reset-view').click();await settle();
  await open(id);assert.deepEqual(await read(),initial);
  await page.setViewportSize({width:1280,height:720});await page.getByTestId('btn-fullscreen-speech').click();await settle();
  assert.deepEqual(await read(),initial);await shot(id,'compact-full');
  if(id.startsWith('equivalent-')){
   const fbd=by('btn-stage-fbd'),origin=await pix();
   await fbd.click();await settle();assert.equal(await fbd.getAttribute('aria-pressed'),'true');
   assert.notEqual(await pix(),origin);assert.deepEqual(await read(),initial);await shot(id,'compact-force');
   await fbd.click();await settle();assert.equal(await fbd.getAttribute('aria-pressed'),'false');
  }
  await page.getByTestId('btn-exit-fullscreen-speech').click();await page.setViewportSize({width:1920,height:1080});await theme('projector');
  await page.getByTestId('btn-fullscreen-speech').click();await settle();
  await page.evaluate(()=>{
   cancelAnimationFrame(window.pfrACCapture);window.pfrACMovie=[];
   const capture=()=>{
    const c=document.querySelector('[data-testid=simulation-canvas]'),s=JSON.parse(c?.dataset.acRendered||'null'),v=window.pfrACMovie,last=v.at(-1);
    if(s&&(!last||s.t-last.t>=.119||s.beamStatus!==last.state.beamStatus))
      v.push({t:s.t,wall:performance.now(),image:c.toDataURL('image/jpeg',.79),state:s,w:c.width,h:c.height});
    window.pfrACCapture=requestAnimationFrame(capture);
   };capture();
  });
  await by('btn-play-pause').click();
  await page.waitForFunction(t=>JSON.parse(document.querySelector('[data-testid=simulation-canvas]')?.dataset.acRendered||'null')?.t>=t,duration);
  await by('btn-play-pause').click();await settle();
  const last=await read();assert.ok(last.t>=duration);await shot(id,'end-light-full');
  const movie=await page.evaluate(()=>{cancelAnimationFrame(window.pfrACCapture);return window.pfrACMovie;});
  assert.ok(movie[0].t===0&&movie.at(-1).t>=duration-.18&&movie.length>=7);
  const trace=movie.map((s,i)=>{
   const {image,...x}=s;const f=id+'-motion-'+String(i).padStart(2,'0')+'.jpg',raw=Buffer.from(image.split(',')[1],'base64');
   photos[f]=digest(raw);fs.writeFileSync(out+'/'+f,raw);return {f,...x};
  });
  assert.ok(trace.every((s,i)=>i===0||s.t>trace[i-1].t&&s.wall>trace[i-1].wall));
  await page.waitForTimeout(170);assert.deepEqual(await read(),last);
  await page.getByTestId('btn-exit-fullscreen-speech').click();await settle();assert.deepEqual(await read(),last);
  await by('btn-play-pause').click();
  await page.waitForFunction(t=>JSON.parse(document.querySelector('[data-testid=simulation-canvas]')?.dataset.acRendered||'null')?.t>=t+.12,last.t);
  await by('btn-play-pause').click();await settle();
  const resumed=await read();assert.ok(resumed.t>last.t);
  await by('btn-reset').click();await settle();assert.deepEqual(await read(),initial);
  await theme('chalkboard');
  results[id]={control:key,value,trace,last,resumedTime:resumed.t};
 }
 assert.deepEqual(errors,[]);assert.deepEqual(outside,[]);
 fs.writeFileSync(out+'/report.json',JSON.stringify({source,build,results,photos,errors,outside},null,2)+'\n');
}finally{await browser?.close();await new Promise(resolve=>server.close(resolve));}
