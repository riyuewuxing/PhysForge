// MIT. Authorized real file:// journeys, 7 fixed T02 pages only.
import {chromium,firefox,webkit} from 'playwright';
import fs from 'node:fs';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
const {PF_UI_PRODUCT:product,PF_ART_SOURCE:build,GITHUB_SHA:runner,PF_LANE:lane,PF_BROWSER:kind}=process.env;
const out='artifacts/'+kind+'-'+lane;
const files='bound/products/';
fs.mkdirSync(out,{recursive:true});
const sha=v=>createHash('sha256').update(v).digest('hex');
const read=v=>JSON.parse(fs.readFileSync(v));
const stamp=read(files+'native.json');
assert.equal(stamp.source,build);assert.equal(stamp.product,product);
const scope=read(process.env.PF_QA+'/scope.json');
const all=scope.allowed.filter(v=>v.model==='thermo-cycles-kinetic-md');
assert.equal(all.length,7);
const report={product,build,runner,kind,lane,rows:[],network:[]};
const save=()=>fs.writeFileSync(out+'/report.json',JSON.stringify(report,null,2));
const browser=await ({chromium,firefox,webkit})[kind].launch(kind==='chromium'?{headless:true,executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH}:{headless:false});
report.browser=browser.version();
async function scene(c){
 const v=JSON.parse(c.dataset.thermalDirectViewport), s=JSON.parse(c.dataset.thermalRendered);
 const {width:w,height:h}=v;
 const box=e=>{const r=e.getBoundingClientRect();return [r.x,r.y,r.width,r.height]};
 const b=box(c),shell=c.closest('[data-testid=singlefile-shell]'),name=shell.dataset.activePreset;
 const f=s.mode==='kinetic-md-box',bad=s.mode==='cycle-carnot'&&!(s.tHotK>s.tColdK);
 const [x0,x1,y0,y1]=f?[-2.52,2.52,-1.63,1.5]:bad?[-2.3,2.3,-1.35,1.40]:[-2.76,2.52,-1.82,1.55];
 const ppm=.24*Math.min(w,h)*v.scale, px=x=>.45*w+v.offsetX+x*ppm,py=y=>.50*h+v.offsetY-y*ppm;
 const bounds=[px(x0),py(y1),px(x1),py(y0)];
 const [l,t,r,d]=bounds,trigger=shell.querySelector('[data-scalar-group]>button');
 const pad=trigger&&trigger.getClientRects().length ? box(trigger):null;
 const clearance=pad?Math.max(l-(pad[0]+pad[2]-b[0]),t-(pad[1]+pad[3]-b[1])):null;
 const axis=f?[px(-2.34),py(.72),py(-.83)]:null;
 const root=c.closest('section');
 return {v,b,bounds,axis,ppm,name,pad,clearance,canvas:[c.width,c.height],available:[root.clientHeight,root.scrollHeight],layout:shell.querySelector('main').dataset.layout,
  panel:!shell.querySelector('aside').hidden,mode:s.mode,fullscreen:!!document.fullscreenElement,surface:shell.dataset.presentationSurface,
  N:s.particleCountN,pollen:s.pollenCount,sim:s.outerTime,clock:shell.querySelector('[data-testid=sf-summary-clock]').dataset.sampleTime,
  pos:[innerWidth,innerHeight],over:[document.documentElement.scrollWidth-innerWidth,document.documentElement.scrollHeight-innerHeight],
  ts:s.gasSpeeds?.length,speed:s.mdSpeedScale};
}
const cases=lane==='edge'?[[390,844],[768,1024],[844,390],[601,800],[900,550],[1440,900],[1920,1080]].map(([w,h])=>[all.find(s=>s.preset==='md-400-pollen'),w,h,w<900]):all.map((k,i)=>[k,lane==='tablet'?820:1024,lane==='tablet'?1180:571,lane==='tablet']);
try{
 for(const [s,width,height,touch] of cases){
 const key=s.id,md=s.profile==='FULL_ADVANCE',v=stamp.rows.find(r=>r.file===key+'.html');
 assert.ok(v&&v.profile===s.profile&&s.profile.startsWith('FULL_')&&v.sha256===sha(fs.readFileSync(files+v.file)));
 const row={key,width,height,touch,sha256:v.sha256,images:[],errors:[]};report.rows.push(row);
 const ctx=await browser.newContext({offline:true,serviceWorkers:'block',viewport:{width,height},hasTouch:touch,deviceScaleFactor:1,locale:'zh-CN'});
 await ctx.route(/^https?:/,req=>{report.network.push(req.request().url());return req.abort()});
 const p=await ctx.newPage();p.setDefaultTimeout(6200);
 p.on('pageerror',e=>row.errors.push(e.message));
 const $=id=>p.getByTestId(id),cv=$('sf-canvas'),btn=p.locator('[data-scalar-group]>button:visible').first();
 const tap=el=>touch?el.tap():el.click();
 const wait=async()=>{await p.waitForTimeout(200);await p.evaluate(()=>document.fonts.ready.then(()=>true));};
 const snap=async(label,saveImage=false)=>{
   await wait();const q=await cv.evaluate(scene);q.label=label;row.images.push(q);
   if(saveImage){
    q.namePNG=String(report.rows.length).padStart(2,'0')+'-'+label+'.png';
    q.hashPNG=sha(await p.screenshot({path:out+'/'+q.namePNG}));
   }
   assert.ok(q.over.every(n=>n<=1));
   const [l,t,r,b]=q.bounds;
   assert.ok(l>=5&&t>=5&&r<=q.v.width-5&&b<=q.v.height-5,JSON.stringify(q));
   assert.ok(q.clearance===null||q.clearance>=2,'overlap '+JSON.stringify(q));
   if(md){assert.ok(q.axis[0]>5&&q.ts===q.N&&q.axis[2]<q.v.height&&q.axis[1]>0);}
   return q
 };
 try{
  await p.goto(pathToFileURL(path.resolve(files+v.file)).href);await cv.waitFor();
  await p.waitForFunction(()=>!!document.querySelector('[data-testid=sf-canvas]')?.dataset.thermalRendered);
  assert.equal(await p.evaluate(()=>navigator.onLine),false);
  const cold=await snap('cold',kind==='chromium'||s.preset==='md-400-pollen');
  assert.equal(cold.name,s.preset);assert.ok(cold.pad,'no on-plot inputs');
  if(lane==='tablet'){assert.equal(cold.layout,'tablet-portrait');assert.equal(cold.panel,true)}
  assert.equal(await $('sf-play-pause').isDisabled(),!md);
  await tap(btn);const dock=p.locator('#sf-thermal-owner-editor');
  const num=dock.locator('input[type=number]').first();await num.waitFor();
  const edit=await num.evaluate(x=>{
   const n=+x.value,d=+x.step||1;return {name:x.name,before:n,after:+(n+d<=+x.max?n+d:n-d).toFixed(6)};
  });
  await num.fill(String(edit.after));await tap(num.locator('xpath=ancestor::form').locator('button[type=submit]'));
  await num.waitFor({state:'hidden'});await wait();await tap(btn);await num.waitFor();
  edit.back=Number(await num.inputValue());row.direct=edit;assert.equal(edit.back,edit.after);assert.notEqual(edit.back,edit.before);
  await tap($('sf-thermal-end-local-edit'));await num.waitFor({state:'hidden'});
  if(md){
   const vals=await cv.evaluate(scene);assert.equal(vals.N,edit.after);
   await tap($('sf-play-pause'));
   await p.waitForFunction(()=>JSON.parse(document.querySelector('[data-testid=sf-canvas]').dataset.thermalRendered).outerTime>0);
   await tap($('sf-play-pause'));await wait();
   const elapsed=await cv.evaluate(scene);assert.ok(elapsed.sim>0);row.elapsed=elapsed.sim;
   await $('sf-uplot').scrollIntoViewIfNeeded();await wait();
   row.readable=await $('sf-uplot').evaluate(el=>{
     const b=el.getBoundingClientRect(),s=el.closest('section').getBoundingClientRect();
     return [b.height,Math.min(b.bottom,s.bottom,innerHeight)-Math.max(0,s.top,b.top)];
   });
   assert.ok(row.readable[1]>30);
   await tap(p.getByRole('button',{name:'复位',exact:true}));
   await cv.evaluate(el=>el.closest('section').scrollTo(0,0));await wait();
  }
  await tap($('sf-toggle-parameters'));const flip=await snap('panel-toggle');
  assert.notEqual(flip.panel,cold.panel);await tap($('sf-toggle-parameters'));await wait();
  if(lane!=='edge'){
   await tap(p.getByRole('button',{name:'黑板深蓝'}));await tap($('sf-presentation'));
   await p.waitForFunction(()=>document.querySelector('[data-testid=singlefile-shell]').dataset.presentationSurface!=='off');
   const speech=await snap('projection',s.preset==='md-400-pollen'||s.preset==='carnot-ideal-cycle');
   assert.ok(speech.fullscreen||speech.surface==='window');
   await tap($('sf-presentation'));await p.waitForFunction(()=>document.querySelector('[data-testid=singlefile-shell]').dataset.presentationSurface==='off');
  }
  const back=await snap('return');assert.equal(back.panel,cold.panel);assert.equal(back.sim,0);
  await p.reload();await cv.waitFor();await wait();const again=await cv.evaluate(scene);assert.equal(again.name,s.preset);assert.equal(again.N,cold.N);
  assert.deepEqual(row.errors,[]);row.status='CHECKED';
 }catch(e){row.status='FAILED';row.error=String(e.stack).slice(0,1300);console.log(key,row.error);await p.screenshot({path:out+'/'+report.rows.length+'-error.png'}).catch(()=>{});}
 finally{await ctx.close();save()}
 }
 assert.equal(report.rows.length,7);assert.deepEqual(report.network,[]);assert.ok(report.rows.every(q=>q.status==='CHECKED'));
}finally{save();await browser.close()}
