import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {launchBrowser,startDistServer} from './visual-audit.mjs';
const offline=process.argv[2]==='offline',out='artifacts/dot-direct-waveoptics-'+(offline?'offline':'web');
fs.mkdirSync(out,{recursive:true});
const report={source:process.env.GITHUB_SHA,rows:[],images:[],errors:[]},site=offline?null:await startDistServer(),browser=await launchBrowser();
const canvasId=offline?'sf-canvas':'simulation-canvas';
const wait=async(p,key,expected)=>await p.waitForFunction(({key,expected,canvasId})=>{
 const f=JSON.parse(document.querySelector('[data-testid="'+canvasId+'"]')?.dataset[key]||'null');return f&&Object.entries(expected).every(([k,n])=>Math.abs(f[k]-n)<1e-5);
},{key,expected,canvasId});
async function screen(p,n){
 const file=n+'.png',b=await p.screenshot({path:out+'/'+file});
 report.images.push({file,sha256:createHash('sha256').update(b).digest('hex')});
}
async function run(model,preset,fn){
 const ctx=await browser.newContext({viewport:{width:1440,height:900},locale:'zh-CN',offline,serviceWorkers:'block'});
 const p=await ctx.newPage();p.setDefaultTimeout(12000);
 p.on('pageerror',e=>report.errors.push(e.message));p.on('request',r=>{if(/^https?:/.test(r.url())&&(!site||!r.url().startsWith(site.origin+'/')))report.errors.push(r.url());});
 try{
  await p.goto(offline?pathToFileURL(process.cwd()+'/artifacts/direct-offline-html/'+model+'.html').href:site.origin+'/PhysForge/?model='+model);
  if(!offline){await p.waitForFunction(id=>document.querySelector('[data-testid="app-shell"]')?.dataset.modelId===id,model);await p.getByTestId('preset-select').selectOption(preset);}
  await fn(p);
 }catch(e){report.rows.push({model,status:'HOLD',error:String(e.stack??e)});try{await screen(p,model+'-HOLD');}catch{}}
 finally{await ctx.close();}
}
async function edit(p,group,key,value) {
 const button=p.getByTestId('direct-scalar-'+group);await button.click();
 const input=p.getByTestId('direct-scalar-value-'+key);
 await input.fill(String(value));await input.locator('xpath=..').getByRole('button',{name:'应用'}).click();
 await p.waitForFunction(({id,value})=>Number(document.querySelector('[data-testid="'+id+'"]')?.value)===value,
 {id:(offline?'sf-param-':'param-slider-')+key,value});
}
try{
 await run('wave-2d-ripple-fdtd','fdtd-double-slit-interference',async p=>{
  await wait(p,'rippleRendered',{geometryValid:1,outerTime:0});
  const cv=p.getByTestId(canvasId);
  const {v,r,obs}=await cv.evaluate(e=>({v:JSON.parse(e.dataset.rippleView),r:e.getBoundingClientRect().toJSON(),obs:JSON.parse(e.dataset.rippleRendered)}));
  const g=obs.geometry,ppm=.24*Math.min(v.width,v.height)*v.scale;
  const Y=j=>(75-j)*.05;
  const a={x:r.x+.45*v.width+v.offsetX,y:r.y+.5*v.height+v.offsetY-(Y(g.apertures[0].firstJ)+.025)*ppm};
  const b={x:a.x,y:r.y+.5*v.height+v.offsetY-(Y(g.apertures[0].centerJ)+.20)*ppm};
  assert.equal(await p.evaluate(o=>document.elementFromPoint(o.x,o.y)?.getAttribute('data-testid'),a),canvasId);
  await p.mouse.move(a.x,a.y);await p.mouse.down();try{await p.mouse.move(b.x,b.y,{steps:8});}finally{await p.mouse.up();}
  await wait(p,'rippleRendered',{geometryValid:1,slitWidthCells:8,outerTime:0});
  const f=await cv.evaluate(e=>JSON.parse(e.dataset.rippleRendered));
  assert.equal(f.geometry.apertures.length,2);
  for(const opening of f.geometry.apertures)assert.equal(opening.lastJ-opening.firstJ+1,8);
  await edit(p,'wave-source','waveSpeed',1.2);
  await wait(p,'rippleRendered',{waveSpeed:1.2,outerTime:0});
  report.rows.push({model:'W02',status:'PASS_SCOPED',from:a,to:b,widthRows:f.geometry.apertures.map(x=>x.lastJ-x.firstJ+1),waveSpeed:1.2});
  await screen(p,'w02-real-opening');
 });
 await run('optics-wave-interference','air-wedge-flat-fringes',async p=>{
  const cv=p.getByTestId(canvasId);
  await cv.evaluate(e=>!!e.dataset.waveOpticsRendered);
  await edit(p,'o01-wedge-inputs','wavelengthNm',650);
  const d=await cv.evaluate(e=>JSON.parse(e.dataset.waveOpticsRendered));
  const mm=650e-6/(2*d.refractiveIndexN2*Math.tan(d.wedgeAngleDeg*Math.PI/180));
  assert.ok(Number.isFinite(mm)&&mm>0);
  await wait(p,'waveOpticsRendered',{wavelengthNm:650,wedgeFringeSpacingMm:mm});
  report.rows.push({model:'O01',status:'PASS_SCOPED',wavelengthNm:650,spacingMm:mm});
  await screen(p,'o01-real-wedge');
 });
 assert.equal(report.rows.filter(r=>r.status==='PASS_SCOPED').length,2);assert.deepEqual(report.errors,[]);
}finally{fs.writeFileSync(out+'/report.json',JSON.stringify(report,null,2));await browser.close();if(site)await new Promise(r=>site.server.close(r));}
