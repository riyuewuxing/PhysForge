// Distinguish one painter epoch from a 65 ms historical window. Only two Bohr classroom cases. Browser observations are additive
// to the primary projection, direct-input and independent render gates.
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';
import {launchBrowser,startDistServer} from '../../../../scripts/visual-audit.mjs';
const H=b=>createHash('sha256').update(b).digest('hex'),read=f=>JSON.parse(fs.readFileSync(f));
const P=process.env.PF_PRODUCT,T=process.env.PF_ARTIFACT_SHA,host=process.env.PF_HOST,kind=process.env.PF_KIND,
      file=host==='file',modes={wave:'wave-vibration-coupling',magnet:'em-3d-magnetic-fields',levels:'modern-rutherford-bohr'},
      model=modes[kind],binding={wave:'waveRendered',magnet:'magneticRendered',levels:'atomicRendered'}[kind];
assert.ok(model&&['file','web'].includes(host));

const ppt='proof/p03-closure-build/',base=read(ppt+'pages.json');
assert.ok(base.product===P&&base.source===T);
assert.equal(H(fs.readFileSync('evidence/bound-files.txt')),base.manifestSha256);
const keys=['bohr-balmer-ensemble-vs-single','bohr-photon-vs-electron-excitation'];
const files={};for(const key of keys){
 const fn='offline/'+key+'.html',b=fs.readFileSync(fn);
 assert.equal(H(b),{"bohr-balmer-ensemble-vs-single":"5eb62df001d13e2b131ae27c8bf010055d530c1a5432b5c9fa5b573d9e0ef75e","bohr-photon-vs-electron-excitation":"92f426f0ee240fa25c880dc7f9c63a0a623cefacf24b4d2072caa6b45110b856"}[key]);
 assert.ok(b.includes(Buffer.from(key)));files[key]={path:fn,sha256:H(b),bytes:b.length};
}
assert.equal(kind,'levels');assert.ok(['file','web'].includes(host));
const out='evidence/bohr-epoch-'+host;
fs.mkdirSync(out,{recursive:true});
const response={source:process.env.GITHUB_SHA,product:P,runner:T,host,kind,model,binding,base,files,rows:[]};
const browser=await launchBrowser(),server=file?null:await startDistServer();

const obs=()=>{
 const P=CanvasRenderingContext2D.prototype,C=HTMLCanvasElement.prototype;
 const store=new WeakMap(),get=c=>{
   let m=store.get(c);if(!m){m={epoch:0,events:[],text:[],vertical:[]};store.set(c,m)}return m;
 };
 const monitored=c=>['sf-canvas','simulation-canvas'].includes(c?.dataset?.testid);
 const begin=(c,why)=>{
   const m=get(c),r=c.getBoundingClientRect();m.epoch++;
   m.events.push([m.epoch,why,c.width,c.height,r.width,r.height,performance.now()]);
   if(m.events.length>220)m.events.shift();
 };
 for(const key of ['width','height']){
   const d=Object.getOwnPropertyDescriptor(C,key);
   Object.defineProperty(C,key,{...d,set(v){
    const x=d.set.call(this,v);if(monitored(this))begin(this,key);return x;
   }});
 }
 const move=P.moveTo,line=P.lineTo,lastPoint=new WeakMap();
 P.moveTo=function(x,y){if(monitored(this.canvas))lastPoint.set(this,[x,y]);return move.apply(this,arguments)};
 P.lineTo=function(x,y){
   if(monitored(this.canvas)){
    const c=this.canvas,prior=lastPoint.get(this),t=get(c);
    if(prior&&x===prior[0]&&Math.abs(y-prior[1])>25){
      const tr=this.getTransform();if(Math.abs(tr.b)+Math.abs(tr.c)<1e-7){
        t.vertical.push([t.epoch,tr.a*x+tr.e,Math.min(y,prior[1])*tr.d+tr.f,Math.max(y,prior[1])*tr.d+tr.f]);
      }
    }
    lastPoint.set(this,[x,y]);
   }
   return line.apply(this,arguments);
 };
 const wipe=P.clearRect,fill=P.fillText;
 P.clearRect=function(...a){
   const c=this.canvas;
   if(monitored(c)){
     const t=this.getTransform(),[x,y,w,h]=a;
     if(Math.abs(t.b)+Math.abs(t.c)<1e-8&&t.a*x+t.e<1&&t.d*y+t.f<1&&t.a*(x+w)+t.e>=c.width-1&&t.d*(y+h)+t.f>=c.height-1)begin(c,'clear');
   }
   return wipe.apply(this,a);
 };
 P.fillText=function(...args){
   const c=this.canvas;
   if(monitored(c)){
     const [tx,x,y,max]=args,s=String(tx),m=this.measureText(s),tr=this.getTransform(),r=c.getBoundingClientRect(),t=get(c);
     const ratio=max>0&&m.width>0?Math.min(1,max/m.width):1;
     const rect=[x-m.actualBoundingBoxLeft*ratio,y-m.actualBoundingBoxAscent,x+m.actualBoundingBoxRight*ratio,y+m.actualBoundingBoxDescent];
     const bbox=rect.map((v,i)=>i%2?(tr.d*v+tr.f)*r.height/c.height:(tr.a*v+tr.e)*r.width/c.width);
     t.text.push({epoch:t.epoch,s,bbox,bitmap:[c.width,c.height],css:[r.width,r.height],font:this.font,alpha:this.globalAlpha,rotation:Math.abs(tr.b)+Math.abs(tr.c)>1e-8,t:performance.now()});
     if(t.text.length>1800)t.text.splice(0,600);
   }
   return fill.apply(this,args);
 };
 window.__readEpoch=c=>get(c);
};
const close=(actual,want,tol)=>assert.ok(Number.isFinite(actual)&&Math.abs(actual-want)<=tol,JSON.stringify({actual,want,tol}));
const configs={'bohr-balmer-ensemble-vs-single':[6,'ensemble','photon',12.09],'bohr-photon-vs-electron-excitation':[4,'single-atom','electron',12.5]};
function validate(s,key){
 const [n,pop,probe,ev]=configs[key];assert.ok(s.mode==='bohr'&&s.populationMode===pop&&s.excitedLevelN===n&&s.probeKind===probe);
 close(s.probeEnergyEv,ev,1e-7);assert.equal(s.totalCombinationLines,n*(n-1)/2);assert.equal(s.maxSingleAtomLines,n-1);
 assert.equal(s.bohrLinesCount,pop==='ensemble'?n*(n-1)/2:n-1);
}
async function run(key){
 const row={key,status:'HOLD',steps:[],errors:[],http:[]};response.rows.push(row);
 const ctx=await browser.newContext({viewport:{width:1440,height:900},locale:'zh-CN',deviceScaleFactor:1,serviceWorkers:'block',offline:file});
 const pg=await ctx.newPage();pg.setDefaultTimeout(10500);
 const get=k=>pg.getByTestId(k),id=file?'sf-canvas':'simulation-canvas',cv=get(id),readState=()=>cv.evaluate((el,m)=>JSON.parse(el.dataset[m]||'null'),binding);
 await pg.addInitScript(obs);
 pg.on('pageerror',e=>row.errors.push(e.message));
 await ctx.route('**/*',r=>{const u=new URL(r.request().url());if(/^https?:$/.test(u.protocol)&&(file||u.origin!==server.origin)){row.http.push(u.protocol+'//'+u.host);return r.abort()}return r.continue()});
 const snap=async tag=>{
  await pg.evaluate(async()=>{await document.fonts.ready;for(let i=0;i<5;i++)await new Promise(requestAnimationFrame);});
  const state=await readState();validate(state,key);

  const flag=await cv.evaluate(c=>{
   const {x,y,width:w,height:h}=c.getBoundingClientRect(),{events,text,epoch,vertical}=window.__readEpoch(c);
   const marks=text.filter(t=>t.epoch===epoch&&t.alpha>=.3&&!t.rotation&&t.s);
   const outside=b=>b.bbox[0]<-1||b.bbox[1]<-1||b.bbox[2]>w+1||b.bbox[3]>h+1;
   const offscreen=marks.filter(outside).map(t=>t.s),prior=text.filter(t=>t.epoch<epoch&&outside(t)&&t.alpha>=.3&&!t.rotation&&t.s);
   const used=marks.find(t=>t.s.includes('连续态'));
   const collisions=marks.filter(k=>k!==used&&used&&Math.min(k.bbox[2],used.bbox[2])-Math.max(k.bbox[0],used.bbox[0])>1&&Math.min(k.bbox[3],used.bbox[3])-Math.max(k.bbox[1],used.bbox[1])>1).map(t=>t.s);
   const axis=vertical.filter(t=>t[0]===epoch&&t[1]<w/2).sort((a,b)=>((b[3]-b[2])-(a[3]-a[2]))||a[1]-b[1])[0];
   const zero=marks.find(t=>t.s==='0 eV');
   const controls=[...document.querySelectorAll('button')].filter(e=>e.innerText?.trim().includes('发光原子')).map(e=>{
     const r=e.getBoundingClientRect();return [r.x-x,r.y-y,r.right-x,r.bottom-y];
   }).filter(r=>r[2]>r[0]&&r[3]>r[1]);
   const overlap=[];
   for(const r of controls)for(const d of marks){
    const area=Math.max(0,Math.min(r[2],d.bbox[2])-Math.max(r[0],d.bbox[0]))*Math.max(0,Math.min(r[3],d.bbox[3])-Math.max(r[1],d.bbox[1]));
    if(area>.25)overlap.push([d.s,area]);
   }
   return {controls,overlap,epoch,axis,zero:zero?.bbox,events,bitmap:[c.width,c.height],box:[x,y,w,h],view:[innerWidth,innerHeight],marks,prior:prior.slice(-45),offscreen,collisions,label:used?.bbox};
  });
  const f=key+'-'+tag+'.png',b=await pg.screenshot({path:out+'/'+f});
  assert.ok(!row.steps.some(u=>u.file===f),'overwriting a different original');row.steps.push({tag,state,...flag,file:f,sha256:H(b),bytes:b.length});
  assert.ok(flag.box[2]>50&&flag.box[3]>40&&flag.marks.length>=10&&flag.label,'missing settled paint');
 };
 try{
  const where=file?pathToFileURL(path.resolve(files[key].path)).href:server.origin+'/PhysForge/?model='+model+'&preset='+key;
  await pg.goto(where,{waitUntil:'load'});
  if(!file){
   await pg.waitForFunction(m=>document.querySelector('[data-testid=app-shell]')?.dataset.modelId===m,model);
   assert.equal(new URL(await pg.locator('script[type="module"][src]').first().getAttribute('src'),pg.url()).pathname,base.entry);
   if(kind==='magnet'&&!await cv.isVisible()){if(!await get('btn-view-3d').isVisible())await get('btn-tools-menu').click();await get('btn-view-3d').click();if(await get('tools-menu').isVisible())await get('btn-tools-menu').click();}
   if(!await get('preset-select').isVisible())await get('rail-btn-parameters').click();
   assert.equal(await get('preset-select').inputValue(),key);
  }else{
   assert.equal(new URL(pg.url()).protocol,'file:');assert.equal(await pg.evaluate(()=>navigator.onLine),false);
   assert.equal(await get('singlefile-shell').getAttribute('data-model-id'),model);
  }
  await pg.waitForFunction(([id,k])=>!!document.querySelector('[data-testid="'+id+'"]')?.dataset[k],[id,binding]);
  const initial=await readState();validate(initial,key);assert.equal(initial.outerTime??initial.t,0);
  await snap('normal');

  await pg.waitForTimeout(370);await snap('settled');
  for(const [width,height] of [[1024,571],[1024,640],[1280,720],[1729,863],[1920,1080],[2560,1440],[3840,2160]]){
   await pg.setViewportSize({width,height});await pg.waitForTimeout(370);await snap('teacher-'+width+'x'+height);
  }
  await pg.setViewportSize({width:1729,height:863});await pg.waitForTimeout(330);
  if(file){
   await pg.getByRole('button',{name:'大屏模式',exact:true}).click();await pg.waitForFunction(()=>document.querySelector('[data-testid="singlefile-shell"]')?.classList.contains('big-screen-mode'));
   const btn=get('sf-toggle-parameters'),panel=get('sf-parameter-panel');
   await pg.setViewportSize({width:390,height:844});await pg.waitForTimeout(330);
   assert.ok(await panel.isVisible());await btn.click();await panel.waitFor({state:'hidden'});await pg.waitForTimeout(310);
   assert.equal(await btn.getAttribute('aria-expanded'),'false');await snap('after-close');
   await pg.reload();await pg.waitForFunction(([id,k])=>!!document.querySelector('[data-testid="'+id+'"]')?.dataset[k],[id,binding]);
   await pg.waitForTimeout(350);assert.equal(await pg.evaluate(()=>navigator.onLine),false);assert.equal(await btn.getAttribute('aria-expanded'),'false');assert.ok(!await panel.isVisible());await snap('cold-mobile');
   await btn.click();await panel.waitFor({state:'visible'});await btn.click();await panel.waitFor({state:'hidden'});await pg.waitForTimeout(310);await snap('mobile-roundtrip');
  }else{
   await get('btn-fullscreen-speech').click();await pg.waitForFunction(()=>document.querySelector('[data-testid=app-shell]')?.dataset.appMode==='stage');
   await pg.waitForTimeout(380);await snap('speech-1729');
   await pg.setViewportSize({width:390,height:844});await pg.waitForTimeout(350);await snap('mobile-speech');
  }
  assert.equal(row.steps.length,file?12:11);
  for(const step of row.steps){
   assert.ok(step.axis&&step.zero&&step.label,'Must observe zero tick and vertical axis');
   assert.ok(step.axis[1]-step.zero[2]>=1,'zero label strikes axis '+JSON.stringify([step.axis,step.zero]));
   assert.ok(step.axis[2]-step.label[3]>=2,'continuum header over high n '+JSON.stringify([step.axis,step.label]));
   if(step.tag==='normal')assert.ok(step.controls.length>=1,'positive emission owner');
   assert.deepEqual(step.overlap,[]);
   assert.deepEqual(step.offscreen,[]);assert.deepEqual(step.collisions,[]);
   for(const t of step.marks)assert.deepEqual(t.bitmap,step.bitmap);
  }
  assert.deepEqual(row.errors,[]);assert.deepEqual(row.http,[]);row.status='OBSERVED';
 }catch(e){row.error=String(e.stack||e).slice(0,1800);await pg.screenshot({path:out+'/'+key+'-hold.png'}).catch(()=>{});console.log(key,row.error);}
 finally{await ctx.close();fs.writeFileSync(out+'/report.json',JSON.stringify(response));}
}
try{for(const key of keys)await run(key)}finally{await browser.close();if(server)await new Promise(r=>server.server.close(r));}
assert.ok(response.rows.length===keys.length&&response.rows.every(r=>r.status==='OBSERVED'));
