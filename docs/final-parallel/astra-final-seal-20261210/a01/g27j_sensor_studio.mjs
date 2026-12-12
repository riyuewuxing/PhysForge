import assert from 'node:assert/strict';
import http from 'node:http';import fs from 'node:fs';import path from 'node:path';import {pathToFileURL} from 'node:url';import {createHash} from 'node:crypto';
import {launchBrowser,startDistServer} from '../../../../scripts/visual-audit.mjs';
const rows=[{"id":"comp-relativity-quantum-tunneling/minkowski-lorentz-twins","model":"comp-relativity-quantum-tunneling","key":"minkowski-lorentz-twins","kind":"staticEvent","authorization":"AUTHORIZED_STATIC_EVENT_ONLY","measurement":"relativityQuantumRendered","mode":"minkowski-relativity"},{"id":"stse-em-devices-suite/hall-electron-vs-hole","model":"stse-em-devices-suite","key":"hall-electron-vs-hole","kind":"staticHallOrFlow","authorization":"APPROVED_CLASSROOM_HALL_FLOW_ONLY","measurement":"deviceRendered","mode":"hall-sensor"},{"id":"stse-em-devices-suite/flowmeter-open-circuit","model":"stse-em-devices-suite","key":"flowmeter-open-circuit","kind":"staticHallOrFlow","authorization":"APPROVED_CLASSROOM_HALL_FLOW_ONLY","measurement":"deviceRendered","mode":"em-flowmeter"},{"id":"modern-rutherford-bohr/bohr-balmer-ensemble-vs-single","model":"modern-rutherford-bohr","key":"bohr-balmer-ensemble-vs-single","kind":"atomicLightOnly","authorization":"AUTHORIZED_BOHR_CLASSROOM_ONLY","measurement":"atomicRendered","mode":"bohr"},{"id":"modern-rutherford-bohr/bohr-photon-vs-electron-excitation","model":"modern-rutherford-bohr","key":"bohr-photon-vs-electron-excitation","kind":"atomicLightOnly","authorization":"AUTHORIZED_BOHR_CLASSROOM_ONLY","measurement":"atomicRendered","mode":"bohr"},{"id":"modern-nuclear-recoil-decay/half-life-mc-ensemble","model":"modern-nuclear-recoil-decay","key":"half-life-mc-ensemble","kind":"syntheticHalfLifeOnly","authorization":"AUTHORIZED_SYNTHETIC_HALF_LIFE_ONLY","measurement":"nuclearRendered","mode":"half-life-mc"}];
const W=Number(process.env.PF_WIDTH),H=({1024:571,1280:720,1729:863,1920:1080,2560:1440,3840:2160})[W], host=process.env.PF_HOST,offline=host==='file',theme=process.env.PF_THEME,sha=x=>createHash('sha256').update(x).digest('hex');
const files=JSON.parse(fs.readFileSync('offline/six.json'));assert.equal(files.product,process.env.PF_PRODUCT);assert.equal(files.rows.length,6);assert.deepEqual(files.rows.map(x=>x.id),rows.map(x=>x.id));
assert.ok(H&&['file','web'].includes(host)&&['chalkboard','projector'].includes(theme));assert.equal(rows.length,6);assert.equal(new Set(rows.map(x=>x.model+'/'+x.key)).size,6);
const out='evidence/classroom-'+host+'-'+W+'-'+theme;fs.mkdirSync(out,{recursive:true});const server=await startDistServer(),browser=await launchBrowser();const rep={source:process.env.GITHUB_SHA,product:process.env.PF_PRODUCT,viewport:[W,H],dpr:1,host,theme,browser:browser.version(),networkCalibration:null,rows:[],images:[],status:'HOLD',scope:'Only six classroom surfaces by exact positive ID. Minkowski static event, Hall/flow, massless Bohr light and synthetic count. Kinematics unchanged while choosing genuine studio/stage or pupil large-mode class; no injected native requestFullscreen, input remapping, model-play request, mock physics or blanket physical-device signoff.'};rep.inventorySha256=sha(fs.readFileSync('offline/six.json'));
async function witness(row){const {model,key,measurement}=row,ctx=await browser.newContext({offline,locale:'zh-CN',viewport:{width:W,height:H},deviceScaleFactor:1,hasTouch:false,serviceWorkers:'block'}),p=await ctx.newPage(),q={model,key,status:'HOLD',errors:[],images:[]};p.setDefaultTimeout(13000);p.on('pageerror',e=>q.errors.push(e.message));p.on('request',req=>{if(/^https?:/.test(req.url())&&(offline||!req.url().startsWith(server.origin+'/')))q.errors.push('unexpected HTTP:'+req.url());});const b=x=>p.getByTestId(x),cv=b(offline?'sf-canvas':'simulation-canvas');const shot=async role=>{const name=key+'-'+role+'.png',buf=await p.screenshot({path:out+'/'+name,timeout:18000});const meta={name,sha256:sha(buf),bytes:buf.length,role};rep.images.push(meta);q.images.push(meta)};const state=()=>cv.evaluate((el,k)=>{if(!k)return null;const a=JSON.parse(el.dataset[k]||'null');return a&&{t:a.outerTime??a.demoTime??a.t,mode:a.mode||a.device,time:a.t??null};},measurement);
async function surface(role){const res=await cv.evaluate(el=>{const y=el.getBoundingClientRect(),dx=el.width,dy=el.height,t=document.createElement('canvas');t.width=96;t.height=56;const ct=t.getContext('2d',{willReadFrequently:true});ct.drawImage(el,0,0,t.width,t.height);const ar=ct.getImageData(0,0,t.width,t.height).data;const cols=new Set();let opaque=0;for(let i=0;i<ar.length;i+=4){cols.add((ar[i]<<16)|(ar[i+1]<<8)|ar[i+2]);if(ar[i+3]>64)opaque++;}return {x:y.x,y:y.y,w:y.width,h:y.height,width:dx,height:dy,viewport:[innerWidth,innerHeight],dpr:devicePixelRatio,colors:cols.size,opaque};});assert.deepEqual(res.viewport,[W,H]);assert.equal(res.dpr,1);assert.ok(res.w>240&&res.h>175&&res.x>=-1&&res.y>=-1&&res.x+res.w<=W+1&&res.y+res.h<=H+1,role+' owner surface '+JSON.stringify(res));assert.ok(res.colors>8&&res.opaque>0,role+' actual native scene must contain independent drawn marks rather than only a canvas rectangle: '+JSON.stringify(res));return res;}
const measuredOwner= ['hall-sensor','em-flowmeter','half-life-mc'].includes(row.mode);
 if(measuredOwner)await p.addInitScript(()=>{
  const proto=CanvasRenderingContext2D.prototype,fill=proto.fillText,clear=proto.clearRect,forget=new WeakMap();
  function paint(t,x,y,max){
    const el=this.canvas;
    if(el instanceof HTMLCanvasElement&&el.width>250&&el.height>150){
      const a=this.getTransform(),m=this.measureText(String(t)),s=max&&max<m.width?max/m.width:1,box=el.getBoundingClientRect(),l=x-m.actualBoundingBoxLeft*s,r=x+m.actualBoundingBoxRight*s,top=y-m.actualBoundingBoxAscent,bottom=y+m.actualBoundingBoxDescent;
      if(box.width&&box.height){
        const pts=[[l,top],[r,top],[l,bottom],[r,bottom]].map(([xx,yy])=>[(xx*a.a+yy*a.c+a.e)*box.width/el.width,(xx*a.b+yy*a.d+a.f)*box.height/el.height]);
        let d=forget.get(el);if(!d){d=new Map();forget.set(el,d)}
        d.set(String(t),{s:String(t),l:Math.min(...pts.map(t=>t[0])),r:Math.max(...pts.map(t=>t[0])),t:Math.min(...pts.map(t=>t[1])),b:Math.max(...pts.map(t=>t[1]))});
      }
    }
    return Reflect.apply(fill,this,arguments);
  }
  proto.clearRect=function(...args){if(this.canvas instanceof HTMLCanvasElement&&args[2]>=this.canvas.width*.85&&args[3]>=this.canvas.height*.85)forget.delete(this.canvas);return Reflect.apply(clear,this,args)};
  proto.fillText=paint;
  const arcs=new WeakMap(),grids=new WeakMap(),arc=proto.arc,rect=proto.fillRect;
  proto.arc=function(x,y,r,...args){
    const el=this.canvas,m=this.getTransform();
    if(el instanceof HTMLCanvasElement&&m.a===1&&m.d===1&&r>0&&r<60){
      const cp=arcs.get(el)||[];cp.push({x:x+m.e,y:y+m.f,r});if(cp.length>16)cp.shift();arcs.set(el,cp);
    }
    return Reflect.apply(arc,this,arguments);
  };
  proto.fillRect=function(x,y,w,h){
    const el=this.canvas;
    if(el instanceof HTMLCanvasElement&&w>0&&w<50&&['#15803d','#4ade80'].includes(this.fillStyle)){
      const cp=grids.get(el)||[];cp.push({x,y,w,h});if(cp.length>1600)cp.shift();grids.set(el,cp);
    }
    return Reflect.apply(rect,this,arguments);
  };
  window.__cfSymbols=el=>{
    const c=grids.get(el)||[];
    return {circles:arcs.get(el)||[],grid:c.length?{n:c.length,l:Math.min(...c.map(t=>t.x)),r:Math.max(...c.map(t=>t.x+t.w)),t:Math.min(...c.map(t=>t.y)),b:Math.max(...c.map(t=>t.y+t.h))}:null}
  };
  window.__cfObserved=el=>Array.from(forget.get(el)?.values()??[]);
 });
 const overlapProbe=async(label)=>{
  const id=({'hall-sensor':'hall-material-inputs','em-flowmeter':'flowmeter-inputs','half-life-mc':'n03-half-life-initial-sample'})[row.mode];
  const inspect=()=>cv.evaluate((el,id)=>{
   const box=el.getBoundingClientRect();
   const intersect=(a,b)=>Math.max(0,Math.min(a.r,b.r)-Math.max(a.l,b.l))*Math.max(0,Math.min(a.b,b.b)-Math.max(a.t,b.t));
   const boxOf=v=>{if(!v||!v.getClientRects().length)return null;const b=v.getBoundingClientRect();return {l:b.left-box.left,r:b.right-box.left,t:b.top-box.top,b:b.bottom-box.top}};
   const trigger=document.querySelector('[data-testid="direct-scalar-'+id+'"]'),chip=boxOf(trigger),popup=boxOf(trigger&&document.getElementById(trigger.getAttribute('aria-controls')));
   const ink=window.__cfObserved(el),inkHits=[],chipHits=[],popupHits=[];
   for(let i=0;i<ink.length;i++){
    const x=ink[i];if(chip&&intersect(x,chip)>0)chipHits.push([x.s,intersect(x,chip)]);
    if(popup&&intersect(x,popup)>0)popupHits.push([x.s,intersect(x,popup)]);
    for(const y of ink.slice(i+1)){const a=intersect(x,y);if(a>0)inkHits.push([x.s,y.s,a])}
   }
   const edge=ink.filter(t=>t.l<-.1||t.t<-.1||t.r>box.width+.1||t.b>box.height+.1);
   const symbols=window.__cfSymbols(el),ins=[];
   if(box.width===684&&box.height===220){
    if(id==='n03-half-life-initial-sample'){
      const a=ink.find(a=>a.s==='0.5');
      if(symbols.grid?.n!==1600||!a||a.l-symbols.grid.r<5)ins.push(['0.5',a?.l-symbols.grid?.r]);
    }else for(const k of ink.filter(t=>['电子漂移','v','E_H','F洛'].includes(t.s)))for(const c of symbols.circles){
      const gap=Math.hypot(Math.max(k.l-c.x,0,c.x-k.r),Math.max(k.t-c.y,0,c.y-k.b))-c.r;
      if(gap<2)ins.push([k.s,c,gap]);
    }
   }
   return {w:box.width,h:box.height,chip,popup,ink,edge,inkHits,chipHits,popupHits,symbols,ins};
  },id);
  const before=await inspect();const detail={before};q[label+"Detail"]=detail;
  if(before.chip){
    const t=b('direct-scalar-'+id);await t.click({timeout:3500});await stable();detail.opened=await inspect();assert.ok(detail.opened.popup,'unexpanded local owner');await shot(label+'-editor');await t.click({timeout:3500});await stable();assert.equal(await t.getAttribute('aria-expanded'),'false');
  }else if(label==='studio'||offline)throw Error('missing visible trigger '+id+' '+label);
  q[label+'Detail']=detail;
 };
const stable=()=>p.evaluate(async()=>{await document.fonts.ready;await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));});try{const a=files.rows.find(x=>x.model===model&&x.key===key);assert.ok(a);
 if(offline){const name='offline/'+a.file,buf=fs.readFileSync(name);assert.equal(sha(buf),a.sha256);q.individualHTML={bytes:buf.length,sha256:sha(buf)};await p.goto(pathToFileURL(path.resolve(name)).href);assert.equal(await p.evaluate(()=>navigator.onLine),false);assert.equal(await b('singlefile-shell').getAttribute('data-model-id'),model);assert.ok(await p.evaluate(k=>Array.from(document.querySelectorAll('select')).some(s=>s.value===k)||document.querySelector('[data-preset-id="'+k+'"]')?.getAttribute('aria-pressed')==='true',key));}
 else{await p.goto(server.origin+'/PhysForge/?model='+encodeURIComponent(model)+'&preset='+encodeURIComponent(key));await p.waitForFunction(m=>document.querySelector('[data-testid=app-shell]')?.dataset.modelId===m,model);if(!await b('preset-select').isVisible())await b('rail-btn-parameters').click();assert.equal(await b('preset-select').inputValue(),key);}
 await cv.waitFor({state:'visible'});await p.waitForFunction(({id,k,mode})=>{const a=JSON.parse(document.querySelector('[data-testid="'+id+'"]')?.dataset[k]||'null');return a&&(a.mode===mode||a.device===mode)&&(a.outerTime??a.demoTime??a.t)===0;},{id:offline?'sf-canvas':'simulation-canvas',k:measurement,mode:row.mode});
 if(theme==='projector'){if(offline){await p.getByRole('button',{name:'黑板深蓝',exact:true}).click();await p.getByRole('button',{name:'投影白底',exact:true}).waitFor({state:'visible'});}else{if(!await b('btn-theme').isVisible())await b('btn-tools-menu').click();await b('btn-theme').click();if(await b('tools-menu').isVisible())await b('btn-tools-menu').click();await p.waitForFunction(()=>document.documentElement.dataset.theme==='projector');}}
 else{if(offline)assert.ok(await p.getByRole('button',{name:'黑板深蓝',exact:true}).isVisible());else assert.equal(await p.locator('html').getAttribute('data-theme'),'chalkboard');}
 await stable();q.initial=await state();assert.equal(q.initial.mode,row.mode);assert.equal(q.initial.t,0);q.studio=await surface('initial');await shot('studio');if(measuredOwner)await overlapProbe('studio');
 if(offline){await p.getByRole('button',{name:'大屏模式',exact:true}).click();await p.locator('.big-screen-mode').waitFor({state:'visible'});}
 else{await b('btn-fullscreen-speech').click();await b('fullscreen-controls').waitFor({state:'visible'});const h=b('fullscreen-title');await h.waitFor({state:'visible'});q.heading=await h.evaluate(el=>{const b=el.getBoundingClientRect();return {text:el.innerText,left:b.left,right:b.right,top:b.top,bottom:b.bottom,client:el.clientWidth,scroll:el.scrollWidth}});assert.ok(q.heading.text&&q.heading.left>=-1&&q.heading.right<=W+1&&q.heading.top>=-1&&q.heading.bottom<=H+1&&q.heading.scroll<=q.heading.client+1,'in-app stage heading region '+JSON.stringify(q.heading));}
 await stable();q.nativeFullscreenTriggeredByProduct=await p.evaluate(()=>!!document.fullscreenElement);q.stage=await surface('large');await shot('presentation');if(measuredOwner)await overlapProbe('presentation');
 const middle=await state();if(q.initial)assert.deepEqual(middle,q.initial,'no physical step on presentation');
 if(offline){await p.getByRole('button',{name:'大屏模式',exact:true}).click();await p.locator('.big-screen-mode').waitFor({state:'detached'});}
 else{await b('btn-exit-fullscreen-speech').click();await b('btn-fullscreen-speech').waitFor({state:'visible'});}
 await stable();q.restored=await surface('returned');if(q.initial)assert.deepEqual(await state(),q.initial);assert.deepEqual(q.errors,[]);q.growth=q.stage.w*q.stage.h/(q.studio.w*q.studio.h);q.restoredError=Math.max(...['w','h','x','y','width','height'].map(t=>Math.abs(q.restored[t]-q.studio[t])));
 assert.ok(q.growth>1,'true presentation area increase required: '+q.growth);
 assert.equal(q.restoredError,0);
 if(measuredOwner)for(const detail of [q.studioDetail,q.presentationDetail]){
   assert.ok(detail.before.ink.length>=5,'measured marks must be from the actual native frame');
   assert.deepEqual(detail.before.chipHits,[]);assert.deepEqual(detail.before.edge,[]);
   assert.deepEqual(detail.before.inkHits,[]);assert.deepEqual(detail.before.ins,[]);if(detail.before.w===684&&detail.before.h===220&&row.mode!=='half-life-mc')assert.ok(detail.before.symbols.circles.length>=12);
   if(detail.opened){assert.deepEqual(detail.opened.popupHits,[]);assert.equal(detail.opened.chipHits.length,0);}
 }
 q.status='PASS_SCOPED_TRUE_STUDIO_AND_STAGE';
 }catch(e){q.failure=String(e.stack||e);await shot('HOLD').catch(()=>{});}finally{await ctx.close();rep.rows.push(q);fs.writeFileSync(out+'/report.json',JSON.stringify(rep,null,2));}}
const netSentinel=http.createServer((req,res)=>{if(req.url==='/public-network-check.txt'){res.writeHead(200,{'content-type':'text/plain'});res.end('network-only, no application initialized');}else{res.writeHead(404);res.end();}});await new Promise(y=>netSentinel.listen(0,'127.0.0.1',y));const probe='http://127.0.0.1:'+netSentinel.address().port+'/public-network-check.txt';try{if(offline){const online=await browser.newContext({serviceWorkers:'block'}),p=await online.newPage();const res=await p.goto(probe);assert.equal(res.status(),200);await online.close();const off=await browser.newContext({offline:true,serviceWorkers:'block'}),p2=await off.newPage();let why='';try{await p2.goto(probe);}catch(e){why=e.message}assert.match(why,/ERR_INTERNET_DISCONNECTED/);rep.networkCalibration={online:200,offline:why.split('\n')[0],routeHandlers:false};await off.close();}
 const targets=rows.filter(x=>['hall-sensor','em-flowmeter','half-life-mc'].includes(x.mode));assert.equal(targets.length,3);for(const row of targets)await witness(row);
 assert.equal(rep.rows.length,targets.length);assert.ok(rep.rows.every(z=>z.status==='PASS_SCOPED_TRUE_STUDIO_AND_STAGE'),rep.rows.filter(z=>z.failure).map(z=>[z.key,z.failure]).join('\n'));rep.status='PASS_SCOPED_TRUE_STUDIO_AND_STAGE';
}finally{fs.writeFileSync(out+'/report.json',JSON.stringify(rep,null,2));await browser.close();await new Promise(r=>server.server.close(r));await new Promise(r=>netSentinel.close(r));}
