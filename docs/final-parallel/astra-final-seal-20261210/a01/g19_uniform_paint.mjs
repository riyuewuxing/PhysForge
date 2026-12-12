import assert from 'node:assert/strict';import fs from 'node:fs';import path from 'node:path';
import {pathToFileURL} from 'node:url';import {createHash} from 'node:crypto';
import {launchBrowser,startDistServer} from '../../../../scripts/visual-audit.mjs';
const spec=process.env.PF_SIZE,[W,H]=spec.split('x').map(Number),arm=process.env.PF_ARM,trial=arm==='after',sha=b=>createHash('sha256').update(b).digest('hex'),dir='evidence/'+arm;
assert.ok(Number.isInteger(W)&&Number.isInteger(H)&&['before','after'].includes(arm));fs.mkdirSync(dir,{recursive:true});
const model='em-electrostatic-field',keys=['uniform-three-point-trisection','uniform-reordered-potential','uniform-equal-potential'];
const pins=Object.fromEntries(fs.readFileSync('new/p03-closure-build/native.SHA256SUMS','utf8').trim().split('\n').map(s=>{const [h,f]=s.split('  ');return[f,h]}));
const rep={source:process.env.GITHUB_SHA,product:trial?process.env.PF_PRODUCT:process.env.PF_UI_PRODUCT,arm,model,W,H,manifest:sha(fs.readFileSync(dir+'/manifest.txt')),rows:[]};
const b=await launchBrowser(),site=await startDistServer();const save=()=>fs.writeFileSync(dir+'/report.json',JSON.stringify(rep,null,2));
function observer(){
 const C=CanvasRenderingContext2D.prototype;
 // Measure backing pixels immediately around the actual glyph API call,
 // in the real canvas, not around an estimated string or a second drawing.
 const cells=new WeakMap(),real=C.fillText;
 window.__chargeInk=cv=>cells.get(cv)||{};
 C.fillText=function(...args){
  const [label,x,y]=args,cv=this.canvas,key=String(label).match(/^([ABC]\(|D |E = |v₀ )/)?.[1];
  if(!key||!['sf-canvas','simulation-canvas'].includes(cv?.dataset?.testid))return Reflect.apply(real,this,args);
  const t=this.getTransform(),z=this.measureText(label);
  const l=Math.floor(t.a*(x-z.actualBoundingBoxLeft)+t.e),u=Math.floor(t.d*(y-z.actualBoundingBoxAscent)+t.f);
  const r=Math.ceil(t.a*(x+z.actualBoundingBoxRight)+t.e),d=Math.ceil(t.d*(y+z.actualBoundingBoxDescent)+t.f);
  const w=Math.max(1,r-l),h=Math.max(1,d-u),read=()=>this.getImageData(l,u,w,h).data;
  const bg=read();const ret=Reflect.apply(real,this,args);const ink=read();
  const freq=new Map(),raw=new Uint32Array(bg.buffer,bg.byteOffset,bg.byteLength/4);
  for(const c of raw)freq.set(c,(freq.get(c)||0)+1);
  const peak=[...freq].sort((a,b)=>b[1]-a[1])[0],i=raw.indexOf(peak[0])*4;
  const diff=(a,j,b,k)=>Math.max(...[0,1,2,3].map(e=>Math.abs(a[j+e]-b[k+e])));
  let prior=0,covered=0,chars=0;const traces=[];
  for(let j=0;j<ink.length;j+=4){
   const under=diff(bg,j,bg,i)>=28,draw=diff(ink,j,bg,j)>=18;
   if(under)prior++;if(draw)chars++;if(under&&draw){covered++;if(traces.length<8)traces.push([l+j/4%w,u+Math.floor(j/4/w)]);}
  }
  let rec=cells.get(cv);if(!rec||key==='D '||key==='E = '&&String(label).includes('全平面'))rec={};
  rec[key]={label,box:[l,u,r,d],cv:[cv.width,cv.height],axis:[t.a,t.d],base:Array.from(bg.slice(i,i+4)),prior,covered,chars,traces};
  cells.set(cv,rec);return ret;
 };


}
async function run(key,theme,host){
 const file=host==='file',row={key,theme,host,state:'HOLD',samples:[],images:[],errors:[]};rep.rows.push(row);
 const ctx=await b.newContext({viewport:{width:W,height:H},deviceScaleFactor:1,locale:'zh-CN',serviceWorkers:'block',offline:file}),p=await ctx.newPage();
 p.setDefaultTimeout(11000);p.on('request',r=>{if(/^https?:/.test(r.url())&&(file||!r.url().startsWith(site.origin+'/')))row.errors.push(r.url())});p.on('pageerror',e=>row.errors.push(String(e)));p.on('console',e=>{if(e.type()==='error')row.errors.push(e.text())});await p.addInitScript(observer);
 const get=t=>p.getByTestId(t),btn=x=>p.getByRole('button',{name:x,exact:true}),cv=get(file?'sf-canvas':'simulation-canvas'),own=get('direct-scalar-test-charge-ratio');
 const settle=async()=>p.evaluate(async()=>{await document.fonts.ready;for(let j=0;j<6;j++)await new Promise(requestAnimationFrame)}),shot=async name=>{await settle();const f=key+'-'+theme+'-'+host+'-'+name+'.png';const z=await p.screenshot({path:dir+'/'+f});row.images.push({name:f,sha256:sha(z),bytes:z.length})};
 const exact=()=>cv.evaluate(el=>JSON.parse(el.dataset.electroRendered));
 async function measure(layout,active){
  await settle();
  const r=await cv.evaluate((c,active)=>{
   const ink=window.__chargeInk(c),v=c.getBoundingClientRect(),controls=[...document.querySelectorAll('[data-testid^="direct-scalar-"][aria-expanded],[data-testid="right-control-panel"],[data-testid="floating-scope-dock"],[data-testid="fullscreen-title"],[data-testid="fullscreen-formula"],[data-testid="fullscreen-controls"],[data-testid="story-hud"]')].filter(t=>t.offsetWidth&&t.offsetHeight&&getComputedStyle(t).visibility!=='hidden');
   const objects=controls.map(e=>{const d=e.getBoundingClientRect();return {id:e.dataset.testid,x:d.x,y:d.y,right:d.right,bottom:d.bottom,hit:document.elementFromPoint(d.x+d.width/2,d.y+d.height/2)?.closest('[data-testid]')===e}});
   for(const x of Object.values(ink)){
    const [l,t,r,b]=x.box,L=v.left+l*v.width/c.width,R=v.left+r*v.width/c.width,T=v.top+t*v.height/c.height,B=v.top+b*v.height/c.height;
    x.bounds=[L,T,R,B];x.covers=objects.filter(k=>Math.min(k.right,R)-Math.max(k.x,L)>0&&Math.min(k.bottom,B)-Math.max(k.y,T)>0).map(k=>k.id);
   }
   return {ink,controls:objects,viewport:[v.x,v.y,v.width,v.height],actual:JSON.parse(c.dataset.electroRendered)};
  },active);
  r.t=r.actual.t;r.layout=layout;r.active=active;row.samples.push(r);await shot(layout+(active?'-moved':'-initial'));
  assert.ok(active?r.t>.1:r.t===0,'physics clock');
  const n=Object.values(r.ink);
  for(const tag of ['A(','B(','C(','E = ',...(key===keys[2]?[]:['D '])]){
    const m=r.ink[tag];assert.ok(m&&m.chars>4,'real glyph missing '+tag+' '+JSON.stringify(r.ink));
  }
  for(const m of n){const [x,y,X,Y]=m.box;
   if(trial){assert.ok(x>=0&&y>=0&&X<=m.cv[0]&&Y<=m.cv[1],'actual glyph out of bitmap '+m.label);
   assert.equal(m.covered,0,'underlying ink intersects '+JSON.stringify({key,layout,theme,host,m}));
   assert.deepEqual(m.covers,[],'interactive obstacle on caption');}
  }
  return r;
 }
 try{
  if(file){
   const f=model+'--'+key+'.html',source='new/p03-closure-build/offline/'+f;row.html=sha(fs.readFileSync(source));assert.equal(row.html,pins[f]);
   await p.goto(pathToFileURL(path.resolve(source)).href);assert.equal(await p.evaluate(()=>navigator.onLine),false);
   assert.equal(await p.locator('[data-preset-id="'+key+'"]').getAttribute('aria-pressed'),'true');
  }else{
   await p.goto(site.origin+'/PhysForge/?model='+model+'&preset='+key);
   await p.waitForFunction(m=>document.querySelector('[data-testid=app-shell]')?.dataset.modelId===m,model);
   if(!await get('preset-select').isVisible())await get('rail-btn-parameters').click();assert.equal(await get('preset-select').inputValue(),key);
  }
  await cv.waitFor();await p.waitForFunction(f=>document.querySelector('[data-testid="'+(f?'sf-canvas':'simulation-canvas')+'"]')?.dataset.electroRendered,file);
  if(theme==='projector'){
   if(file)await btn('黑板深蓝').click();else{
    if(!await get('btn-theme').isVisible())await get('btn-tools-menu').click();await get('btn-theme').click();if(await get('tools-menu').isVisible())await get('btn-tools-menu').click();
    await p.waitForFunction(()=>document.documentElement.dataset.theme==='projector');
   }
  }
  const first=await exact();assert.equal(first.t,0);
  for(const layout of ['studio','large']){
   if(layout==='large'){
    if(file){await btn('大屏模式').click();await p.locator('.big-screen-mode').waitFor({state:'visible'});}
    else{await get('btn-fullscreen-speech').click();await get('fullscreen-controls').waitFor({state:'visible'});}
   }
   await p.mouse.move(1,1);const now=await measure(layout,false);assert.deepEqual(await exact(),first);
   if(layout==='large'){
    const play=file?get('sf-play-pause'):p.locator('[data-testid=fullscreen-controls] [data-testid=btn-play-pause]');
    await play.click();await p.waitForFunction(f=>JSON.parse(document.querySelector('[data-testid="'+(f?'sf-canvas':'simulation-canvas')+'"]').dataset.electroRendered).t>.32,file);await play.click();
    const moved=await measure(layout,true);assert.ok(moved.t>now.t);
   }
  }
  assert.deepEqual(row.errors,[]);row.state=trial?'PASS':'OBSERVED_BEFORE';
 }catch(e){row.error=String(e.stack||e);await shot('HOLD').catch(()=>{})}finally{await ctx.close();save()}
}
try{
 for(const key of keys)for(const host of ['web','file'])for(const theme of ['projector','chalkboard'])await run(key,theme,host);
 assert.equal(rep.rows.length,12);assert.ok(rep.rows.every(r=>!r.error),JSON.stringify(rep.rows.filter(q=>q.error).map(v=>[v.key,v.host,v.theme,v.error?.slice(0,200)])));
 if(!trial)console.log('Measured initial field intersections',rep.rows.flatMap(row=>row.samples.map(s=>[row.key,row.host,row.theme,s.layout,...Object.values(s.ink).map(t=>t.covered)])));
}finally{save();await b.close();await new Promise(y=>site.server.close(y));}
