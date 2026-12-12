import assert from 'node:assert/strict';import fs from 'node:fs';import path from 'node:path';
import {pathToFileURL} from 'node:url';import {createHash} from 'node:crypto';
import {launchBrowser,startDistServer} from '../../../../scripts/visual-audit.mjs';
const spec=process.env.PF_SIZE,[W,H]=spec.split('x').map(Number),arm=process.env.PF_ARM,trial=arm==='after',sha=b=>createHash('sha256').update(b).digest('hex'),dir='evidence/'+arm;
assert.ok(Number.isInteger(W)&&Number.isInteger(H)&&['before','after'].includes(arm));fs.mkdirSync(dir,{recursive:true});
const model='em-electrostatic-field',keys=['dipole-opposite-charges','equal-same-sign-charges'];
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
  const [label,x,y]=args,cv=this.canvas,key=String(label).match(/^(q₁=|q₂=|v₀ )/)?.[1];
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
  let rec=cells.get(cv);if(!rec||key==='q₁=')rec={};
  rec[key]={label,box:[l,u,r,d],cv:[cv.width,cv.height],axis:[t.a,t.d],base:Array.from(bg.slice(i,i+4)),prior,covered,chars,traces};
  cells.set(cv,rec);return ret;
 };

 // Observe the real inset and all curve vertices, never insert a frame or rewrite a single draw argument.
 const frames=new WeakMap(),tracking=new WeakMap();window.__fieldRead=cv=>frames.get(cv);
 for(const name of ['roundRect','fillText','moveTo','lineTo','restore']){
  const draw=C[name];C[name]=function(...args){
   const cv=this.canvas,t=cv.dataset?.testid;
   if(t==='sf-canvas'||t==='simulation-canvas'){
    if(name==='roundRect'&&args[0]===0&&args[1]===0&&args[2]===200&&args[3]===114){
     const m=this.getTransform();tracking.set(this,{matrix:[m.a,m.b,m.c,m.d,m.e,m.f],pts:[],text:[],n:0});
    }
    const u=tracking.get(this);
    if(u){
     if(name==='fillText')u.text.push(args[0]);
     if(name==='moveTo'){u.pts=[[args[0],args[1]]];u.n++;}
     if(name==='lineTo')u.pts.push([args[0],args[1]]);
     if(name==='restore'){if(u.text.some(t=>t.startsWith('φ* '))&&u.pts.length===101)frames.set(cv,u);tracking.delete(this);}
    }
   }
   return Reflect.apply(draw,this,args);
  };
 }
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
   const u=window.__fieldRead(c);if(!u)throw Error('no actual canvas profile observed');
   const o=document.querySelector('[data-testid="direct-scalar-test-charge-ratio"]'),v=c.getBoundingClientRect(),q=o?.getBoundingClientRect(),[a,b,k,d,l,t]=u.matrix;
   if(Math.abs(b)>1e-9||Math.abs(k)>1e-9)throw Error('unexpected axis transform');
   const graph={x:v.left+l*v.width/c.width,y:v.top+t*v.height/c.height,w:a*200*v.width/c.width,h:d*114*v.height/c.height};
   const zone=w=>({x:w.left,y:w.top,w:w.width,h:w.height});
   const edges=w=>[graph.x-w.x-w.w,w.x-graph.x-graph.w,graph.y-w.y-w.h,w.y-graph.y-graph.h];
   const owner=q&&q.width?zone(q):null;
   const hit=owner?document.elementFromPoint(q.left+q.width/2,q.top+q.height/2)?.closest('[data-testid="direct-scalar-test-charge-ratio"]')===o:false;
   const keep=Array.from(document.querySelectorAll('[data-testid="right-control-panel"],[data-testid="floating-scope-dock"],[data-testid="fullscreen-title"],[data-testid="fullscreen-formula"],[data-testid="fullscreen-controls"],[data-testid="story-hud"]')).filter(e=>e.offsetWidth&&e.offsetHeight&&getComputedStyle(e).visibility!=='hidden').map(el=>[el.dataset.testid,Math.max(...edges(zone(el.getBoundingClientRect())))]);
   return {ink:window.__chargeInk(c),graph,canvas:zone(v),owner,hit,chrome:keep,room:owner?Math.max(...edges(owner)):null,overlap:owner?Math.max(0,Math.min(owner.x+owner.w,graph.x+graph.w)-Math.max(owner.x,graph.x))*Math.max(0,Math.min(owner.y+owner.h,graph.y+graph.h)-Math.max(owner.y,graph.y)):0,title:u.text[0],data:u.pts,readout:JSON.parse(c.dataset.electroRendered)};
  },active);
  const hold=r.readout;delete r.readout;
  const vals=Array.from({length:101},(_,i)=>{const t=-2.8+i*.056,x=key===keys[0]?t:0,y=key===keys[0]?.25:t;return 3/Math.hypot(x+1.2,y,.01)+(key===keys[0]?-3:3)/Math.hypot(x-1.2,y,.01)}),max=Math.max(1,...vals.map(Math.abs));
  r.maxSampleError=Math.max(...r.data.map(([x,y],i)=>Math.max(Math.abs(x-(32+i*158/100)),Math.abs(y-(60-32*vals[i]/max)))));
  assert.equal(r.data.length,101);r.dataSHA=sha(JSON.stringify(r.data));delete r.data;r.t=hold.t;r.layout=layout;r.active=active;row.samples.push(r);await shot(layout+(active?'-moved':'-initial'));
  assert.ok(r.maxSampleError<1e-8,'actual painted distribution differs from independent inverse-distance calculation');
  const g=r.graph,c=r.canvas;
  assert.ok(g.w>50&&g.h>28&&g.x>=c.x-.2&&g.y>=c.y-.2&&g.x+g.w<=c.x+c.w+.2&&g.y+g.h<=c.y+c.h+.2,'profile clipped '+JSON.stringify({g,c}));
  if(!active){
   assert.equal(r.t,0);
   for(const tag of ['q₁=','q₂=','v₀ ']){
    const m=r.ink[tag];assert.ok(m&&m.chars>4,'real glyph missing '+tag+' '+JSON.stringify(r.ink));
    const [x,y,X,Y]=m.box;assert.ok(x>=0&&y>=0&&X<=m.cv[0]&&Y<=m.cv[1],'actual glyph out of bitmap '+tag);
    if(trial)assert.equal(m.covered,0,'underlying ink intersects '+JSON.stringify({key,layout,theme,host,tag,m}));
   }assert.ok(r.owner&&r.hit&&await own.isEnabled(),'direct owner must stay hit-testable');
   if(trial)assert.ok(r.overlap===0&&r.room>=3,'initial η inset overlap: '+JSON.stringify({g,button:r.owner,room:r.room}));
  }else{assert.ok(r.t>.1,'play advanced');}
  if(trial)assert.ok(r.chrome.every(([n,d])=>d>=0),'overlapping chrome '+JSON.stringify(r.chrome));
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
  const first=await exact();assert.equal(first.q2MicroC,key===keys[0]?-3:3);
  for(const layout of ['studio','large']){
   if(layout==='large'){
    if(file){await btn('大屏模式').click();await p.locator('.big-screen-mode').waitFor({state:'visible'});}
    else{await get('btn-fullscreen-speech').click();await get('fullscreen-controls').waitFor({state:'visible'});}
   }
   await p.mouse.move(1,1);const now=await measure(layout,false);assert.deepEqual(await exact(),first);
   if(trial){
    await own.click();assert.equal(await own.getAttribute('aria-expanded'),'true');await settle();
    const editor=p.locator('[id="'+await own.getAttribute('aria-controls')+'"]');const r=await editor.boundingBox();
    assert.ok(r&&r.width>70&&r.height>30&&r.x>=-.5&&r.y>=-.5&&r.x+r.width<=W+.5&&r.y+r.height<=H+.5,'clipped edit panel '+JSON.stringify(r));
    now.editor=r;await own.click();assert.equal(await own.getAttribute('aria-expanded'),'false');assert.deepEqual(await exact(),first);
    if(layout==='large'){
     const play=file?get('sf-play-pause'):p.locator('[data-testid=fullscreen-controls] [data-testid=btn-play-pause]');
     await play.click();await p.waitForFunction(f=>JSON.parse(document.querySelector('[data-testid="'+(f?'sf-canvas':'simulation-canvas')+'"]').dataset.electroRendered).t>.16,file);await play.click();
     const moved=await measure(layout,true);assert.equal(moved.dataSHA,now.dataSHA);
     for(const d of ['x','y','w','h'])assert.ok(Math.abs(now.graph[d]-moved.graph[d])<.6,'profile jumped at play: '+JSON.stringify([now.graph,moved.graph]));
    }
   }
  }
  assert.deepEqual(row.errors,[]);row.state=trial?'PASS':'OBSERVED_BEFORE';
 }catch(e){row.error=String(e.stack||e);await shot('HOLD').catch(()=>{})}finally{await ctx.close();save()}
}
try{
 for(const key of keys)for(const host of ['web','file'])for(const theme of ['projector','chalkboard'])await run(key,theme,host);
 assert.equal(rep.rows.length,8);assert.ok(rep.rows.every(r=>!r.error),JSON.stringify(rep.rows.filter(q=>q.error).map(v=>[v.key,v.host,v.theme,v.error?.slice(0,200)])));
 if(!trial)console.log('Measured initial field intersections',rep.rows.flatMap(row=>row.samples.map(s=>[row.key,row.host,row.theme,s.layout,...Object.values(s.ink).map(t=>t.covered)])));
}finally{save();await b.close();await new Promise(y=>site.server.close(y));}
