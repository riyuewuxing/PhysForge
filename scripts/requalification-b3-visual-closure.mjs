import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {launchBrowser,selectPreset,startDistServer} from './visual-audit.mjs';

const model='builder-optics-ray',out='artifacts/requalification-b3-visual-closure',dist='apps/web/dist';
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
 ['tir-water-air','incidentAngleDeg',48,9.70],['parallel-glass-slab','incidentAngleDeg',62],
 ['prism-dispersion','incidentAngleDeg',53],['optical-fiber','incidentAngleDeg',45],
 ['double-slit-interference','wavelengthNm',680],['thin-lens-real-image','objectDistanceM',.5],
];
const rows={},photos={},errors=[],outside=[];
let browser;
try{
 browser=await launchBrowser();
 const page=await browser.newPage({viewport:{width:1920,height:1080},locale:'zh-CN',serviceWorkers:'block'});
 await page.addInitScript(()=>{
  const proto=CanvasRenderingContext2D.prototype,samples=new WeakMap();
  for(const key of ['beginPath','moveTo','lineTo','closePath','stroke']){
   const native=proto[key];
   proto[key]=function(...args){
    if(this.canvas.dataset.testid==='simulation-canvas'){
     if(key==='beginPath')samples.set(this,{points:[],close:false});
     const sample=samples.get(this);
     if(sample){
      if(key==='moveTo'||key==='lineTo')sample.points.push(args.slice(0,2));
      if(key==='closePath')sample.close=true;
      if(key==='stroke'&&sample.close&&sample.points.length===3&&['#7dd3fc','#0369a1'].includes(this.strokeStyle)){
       const xs=sample.points.map(p=>p[0]),ys=sample.points.map(p=>p[1]);
       window.pfPrismBody={left:Math.min(...xs),right:Math.max(...xs),top:Math.min(...ys),bottom:Math.max(...ys),viewport:[innerWidth,innerHeight]};
      }
     }
    }
    return native.apply(this,args);
   };
  }
 });
 page.on('pageerror',e=>errors.push(e.message));
 page.on('request',r=>{if(/^https?:/.test(r.url())&&!r.url().startsWith(origin+'/'))outside.push(r.url());});
 await page.goto(origin+'/PhysForge/?model='+model);
 const canvas=page.getByTestId('simulation-canvas'),play=page.locator('[data-testid="btn-play-pause"]:visible');
 const settle=()=>page.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);});
 const read=()=>canvas.evaluate(c=>JSON.parse(c.dataset.b3Rendered||'null'));
 const view=()=>canvas.evaluate(c=>JSON.parse(c.dataset.b3View||'null'));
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
  const beforeFrames=[await shot(id,'initial-studio')];let lensDrag=null;
  const input=page.getByTestId('param-slider-'+key);
  const ensure=async el=>{if(!await el.isVisible())await page.locator('details').filter({has:el}).locator('summary').click();};
  await ensure(input);
  if(id==='thin-lens-real-image'){
   const vv=await view(),b=await canvas.boundingBox(),from=Number(await input.inputValue());
   const ppm=.24*Math.min(vv.width,vv.height)*vv.scale;
   const px=u=>b.x+.45*vv.width+vv.offsetX-u*ppm,y=b.y+.5*vv.height+vv.offsetY-.55*ppm;
   await page.mouse.move(px(from),y);await page.mouse.down();await page.mouse.move(px(1.1),y,{steps:12});await page.mouse.up();await settle();
   const actual=Number(await input.inputValue());assert.ok(Math.abs(actual-1.1)<.035&&from-actual>.3);
   lensDrag={from,target:1.1,actual};beforeFrames.push(await shot(id,'physical-lens-handle'));
  }
  await input.fill(String(value));await settle();const after=await read();
  assert.equal(Number(await input.inputValue()),value);assert.notDeepEqual(after,initial);
  const layer=page.getByRole('checkbox',{name:'光路射线',exact:true});
  const detail=page.locator('details').filter({has:page.locator('summary').filter({hasText:'更多参数与图层'})});
  if(!await layer.isVisible()&&await detail.getAttribute('open')===null)await detail.locator('summary').click();
  const before=await pix();await layer.uncheck();await settle();assert.notEqual(await pix(),before);assert.deepEqual(await read(),after);
  await layer.check();await settle();const frames=[...beforeFrames,await shot(id,'adjusted-studio')],prismBody={};
  const measure=async(k,minWidth)=>{
   const box=await page.evaluate(()=>window.pfPrismBody??null);
   assert.ok(box&&box.right-box.left>=minWidth&&box.bottom>box.top,JSON.stringify(box));
   assert.ok(Math.abs((box.right-box.left)/(box.bottom-box.top)-2*Math.tan(Math.PI/6))<.01);
   prismBody[k]=box;
  };
  if(id==='prism-dispersion')await measure('workbench',185);
  const old=await view(),b=await canvas.boundingBox();assert.ok(b&&old);
  await page.mouse.move(b.x+b.width*.21,b.y+b.height*.24);await page.mouse.wheel(0,-125);await settle();const zoom=await view();
  assert.ok(zoom.scale>old.scale);await page.mouse.down();await page.mouse.move(b.x+b.width*.21+35,b.y+b.height*.24+17,{steps:8});await page.mouse.up();await settle();
  assert.ok(Math.abs((await view()).offsetX-zoom.offsetX)>20);assert.deepEqual(await read(),after);
  frames.push(await shot(id,'teacher-camera'));await page.getByTestId('btn-reset-view').click();await settle();
  if(duration){
   const sweep=page.getByRole('checkbox',{name:'连续扫描入射角（运行模式）',exact:true});
   if(!await sweep.isVisible()&&await detail.getAttribute('open')===null)await detail.locator('summary').click();
   assert.equal(await sweep.isChecked(),false);await sweep.check();await settle();
  }
  await page.setViewportSize({width:1280,height:720});await page.getByTestId('btn-fullscreen-speech').click();await settle();assert.deepEqual(await read(),after);
  frames.push(await shot(id,'compact-full'));
  if(id==='prism-dispersion')await measure('compact',175);
  await page.getByTestId('btn-exit-fullscreen-speech').click();await page.setViewportSize({width:1920,height:1080});await theme('projector');
  await page.getByTestId('btn-fullscreen-speech').click();await settle();frames.push(await shot(id,'projector-initial'));
  if(id==='prism-dispersion')await measure('projector1080p',300);
  if(id==='tir-water-air'||id==='prism-dispersion'){
   await page.setViewportSize({width:3840,height:2160});await settle();assert.deepEqual(await read(),after);
   frames.push(await shot(id,'projector-4k'));if(id==='prism-dispersion')await measure('projector4k',640);await page.setViewportSize({width:1920,height:1080});await settle();
  }
  const motion=[];let terminal=null;
  if(duration){
   await page.evaluate(()=>{
    window.pfB3Movie=[];const f=()=>{const c=document.querySelector('[data-testid=simulation-canvas]'),s=JSON.parse(c.dataset.b3Rendered||'null'),o=window.pfB3Movie;
     if(s&&(!o.length||s.t-o.at(-1).state.t>=.19||(s.interfaceTransmittance===0)!==(o.at(-1).state.interfaceTransmittance===0)))o.push({state:s,wall:performance.now(),image:c.toDataURL('image/jpeg',.8)});window.pfB3RAF=requestAnimationFrame(f);
    };f();
   });
   await play.click();await page.waitForFunction(d=>JSON.parse(document.querySelector('[data-testid=simulation-canvas]').dataset.b3Rendered).t>=d,duration);
   await play.click();await settle();terminal=await read();await page.waitForTimeout(150);assert.deepEqual(await read(),terminal);
   const movie=await page.evaluate(()=>{cancelAnimationFrame(window.pfB3RAF);return window.pfB3Movie;});
   assert.ok(movie.length>30&&movie.at(-1).state.t>=duration-.23);
   const angles=movie.map(x=>x.state.incidentAngleDeg);
   assert.ok(Math.max(...angles)>74&&Math.min(...angles)<9);
   assert.ok(movie.some(x=>x.state.interfaceTransmittance===0)&&movie.some(x=>x.state.interfaceTransmittance>0));
   for(const [i,{image,state,wall}] of movie.entries()){
    const f=id+'-motion-'+String(i).padStart(2,'0')+'.jpg',raw=Buffer.from(image.split(',')[1],'base64');
    photos[f]=digest(raw);fs.writeFileSync(out+'/'+f,raw);motion.push({f,state,wall});
   }
   frames.push(await shot(id,'projector-terminal'));
  }
  await page.getByTestId('btn-exit-fullscreen-speech').click();await settle();assert.deepEqual(await read(),terminal??after);
  if(id==='prism-dispersion'){
   const extras=page.getByTestId('param-slider-prismApexDeg');
   for(const [angle,apex] of [[12,75],[81,30]]){
    await ensure(extras);await extras.fill(String(apex));await ensure(input);await input.fill(String(angle));await settle();
    assert.equal((await read()).incidentAngleDeg,angle);
    frames.push(await shot(id,'edge-angle-'+angle));
   }
  }
  await selectPreset(page,id,true);await settle();assert.deepEqual(await read(),initial);
  rows[id]={key,value,initial,after,frames,motion,terminal,lensDrag,prismBody};
 }
 assert.deepEqual(errors,[]);assert.deepEqual(outside,[]);
 fs.writeFileSync(out+'/report.json',JSON.stringify({source,build,rows,photos,errors,outside},null,2)+'\n');
}finally{await browser?.close();await new Promise(resolve=>server.close(resolve));}
