import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {launchBrowser,selectPreset,startDistServer} from './visual-audit.mjs';

const model='builder-circuit-mna',out='artifacts/requalification-b2-visual-closure',dist='apps/web/dist';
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
 ['divider-lamp-measurement','sliderR',15],['rc-charging-curve','r1',14,2.25],['rc-discharging-curve','r1',14,2.10],
 ['closed-circuit-max-power','sliderR',8],['bridge-capacitor-polarity','sliderR',8],['nonlinear-diode-iv','emf',9],
 ['closed-power-short-circuit','sliderR',.5],['series-parallel-branches','sliderR',18],['nonlinear-lamp-iv','emf',9],
];
const rows={},photos={},errors=[],outside=[];
let browser;
try{
 browser=await launchBrowser();
 const page=await browser.newPage({viewport:{width:1920,height:1080},locale:'zh-CN',serviceWorkers:'block'});
 page.on('pageerror',e=>errors.push(e.message));
 page.on('request',r=>{if(/^https?:/.test(r.url())&&!r.url().startsWith(origin+'/'))outside.push(r.url());});
 await page.goto(origin+'/PhysForge/?model='+model);
 const canvas=page.getByTestId('simulation-canvas'),play=page.locator('[data-testid="btn-play-pause"]:visible');
 const settle=()=>page.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);});
 const read=()=>canvas.evaluate(c=>JSON.parse(c.dataset.b2Rendered||'null'));
 const view=()=>canvas.evaluate(c=>JSON.parse(c.dataset.b2View||'null'));
 const pix=()=>canvas.evaluate(c=>c.toDataURL());
 const shot=async(id,tag)=>{const f=id+'-'+tag+'.png';photos[f]=digest(await page.screenshot({path:out+'/'+f}));return f;};
 const theme=async target=>{
  if(await page.locator('html').getAttribute('data-theme')===target)return;
  await page.getByTestId('btn-tools-menu').click();await page.getByTestId('btn-theme').click();
  await page.waitForFunction(t=>document.documentElement.dataset.theme===t,target);
  if(await page.getByTestId('tools-menu').isVisible())await page.getByTestId('btn-tools-menu').click();
  await settle();
 };
 for(const [id,key,value,duration] of cases){
  await page.setViewportSize({width:1920,height:1080});await theme('chalkboard');
  await selectPreset(page,id,true);await settle();const initial=await read();assert.equal(initial.t,0);
  let wiperDrag=null;const beforeFrames=[];
  if(id==='closed-power-short-circuit')beforeFrames.push(await shot(id,'short-initial-studio'));
  const input=page.getByTestId('param-slider-'+key);
  if(id==='divider-lamp-measurement'){
   const vv=await view(),b=await canvas.boundingBox(),from=Number(await input.inputValue());
   const ppm=.24*Math.min(vv.width,vv.height)*vv.scale;
   const py=r=>b.y+vv.height*.5+vv.offsetY-(-1.093+(1.427+1.093)*r/20)*ppm;
   const x=b.x+vv.width*.45+vv.offsetX+.17*ppm;
   await page.mouse.move(x,py(from));await page.mouse.down();
   const target=from<10?14:6;await page.mouse.move(x,py(target),{steps:16});await page.mouse.up();await settle();
   const actual=Number(await input.inputValue());
   assert.ok(Math.abs(actual-target)<=.5&&Math.abs(actual-from)>=2);
   wiperDrag={from,target,actual};beforeFrames.push(await shot(id,'canvas-wiper'));
  }
  await input.fill(String(value));await settle();const after=await read();
  assert.equal(Number(await input.inputValue()),value);assert.notDeepEqual(after,initial);
  const detail=page.locator('details').filter({has:page.locator('summary').filter({hasText:'更多参数与图层'})});
  const layer=page.getByRole('checkbox',{name:'交互电路图与节点电势',exact:true});
  if(!await layer.isVisible()&&await detail.getAttribute('open')===null)await detail.locator('summary').click();
  const before=await pix();await layer.uncheck();await settle();assert.notEqual(await pix(),before);assert.deepEqual(await read(),after);
  await layer.check();await settle();const frames=[...beforeFrames,await shot(id,'adjusted-studio')];
  const old=await view(),b=await canvas.boundingBox();assert.ok(b&&old);
  await page.mouse.move(b.x+b.width*.21,b.y+b.height*.24);await page.mouse.wheel(0,-125);await settle();const zoom=await view();
  assert.ok(zoom.scale>old.scale);await page.mouse.down();await page.mouse.move(b.x+b.width*.21+35,b.y+b.height*.24+17,{steps:8});await page.mouse.up();await settle();
  assert.ok(Math.abs((await view()).offsetX-zoom.offsetX)>20);assert.deepEqual(await read(),after);
  frames.push(await shot(id,'teacher-camera'));await page.getByTestId('btn-reset-view').click();await settle();
  await page.setViewportSize({width:1280,height:720});await page.getByTestId('btn-fullscreen-speech').click();await settle();assert.deepEqual(await read(),after);
  frames.push(await shot(id,'compact-full'));
  await page.getByTestId('btn-exit-fullscreen-speech').click();await page.setViewportSize({width:1920,height:1080});await theme('projector');
  await page.getByTestId('btn-fullscreen-speech').click();await settle();frames.push(await shot(id,'projector-initial'));
  if(id==='divider-lamp-measurement'){
   await page.setViewportSize({width:3840,height:2160});await settle();assert.deepEqual(await read(),after);
   frames.push(await shot(id,'projector-4k'));await page.setViewportSize({width:1920,height:1080});await settle();
  }
  const motion=[];let terminal=null;
  if(duration){
   await page.evaluate(()=>{
    window.pfB2Movie=[];const f=()=>{const c=document.querySelector('[data-testid=simulation-canvas]'),s=JSON.parse(c.dataset.b2Rendered||'null'),o=window.pfB2Movie;
     if(s&&(!o.length||s.t-o.at(-1).state.t>=.10))o.push({state:s,wall:performance.now(),image:c.toDataURL('image/jpeg',.8)});window.pfB2RAF=requestAnimationFrame(f);
    };f();
   });
   await play.click();await page.waitForFunction(d=>JSON.parse(document.querySelector('[data-testid=simulation-canvas]').dataset.b2Rendered).t>=d,duration);
   await play.click();await settle();terminal=await read();await page.waitForTimeout(150);assert.deepEqual(await read(),terminal);
   const movie=await page.evaluate(()=>{cancelAnimationFrame(window.pfB2RAF);return window.pfB2Movie;});
   assert.ok(movie.length>12&&movie.at(-1).state.t>=duration-.17);
   for(const [i,{image,state,wall}] of movie.entries()){
    const f=id+'-motion-'+String(i).padStart(2,'0')+'.jpg',raw=Buffer.from(image.split(',')[1],'base64');
    photos[f]=digest(raw);fs.writeFileSync(out+'/'+f,raw);motion.push({f,state,wall});
   }
   frames.push(await shot(id,'projector-terminal'));
  }
  await page.getByTestId('btn-exit-fullscreen-speech').click();await settle();assert.deepEqual(await read(),terminal??after);
  await selectPreset(page,id,true);await settle();assert.deepEqual(await read(),initial);
  rows[id]={key,value,initial,after,frames,motion,terminal,wiperDrag};
 }
 assert.deepEqual(errors,[]);assert.deepEqual(outside,[]);
 fs.writeFileSync(out+'/report.json',JSON.stringify({source,build,rows,photos,errors,outside},null,2)+'\n');
}finally{await browser?.close();await new Promise(resolve=>server.close(resolve));}
