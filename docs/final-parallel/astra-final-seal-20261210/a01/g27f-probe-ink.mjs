import fs from'node:fs';import path from'node:path';import{pathToFileURL}from'node:url';import{createHash}from'node:crypto';import assert from'node:assert/strict';import{launchBrowser,startDistServer}from'../../../../scripts/visual-audit.mjs';
const W=+process.env.PF_WIDTH,H=({1024:571,1280:720,1729:863,1920:1080,2560:1440,3840:2160})[W],host=process.env.PF_HOST,off=host==='file';assert.ok(H&&['web','file'].includes(host));const A01=process.env.A01,inv={"product":"trial:6abab68e1ec1097c286ae7f3dc20a9ce1ddd444b:53de48f8dc213bc8226affd132aabe1ae13d9d70","runner":"fe829da2a6731339e51e7c66db8fce3484812362","rows":[{"id":"builder-composite-em-field/misconception-lorentz-work","model":"builder-composite-em-field","key":"misconception-lorentz-work","authorization":"PASSIVE_OR_PREVIOUSLY_APPROVED_STATIONARY_CLASSROOM_ONLY","kind":"initialOnly","prior":["48331258904","48331258904"],"file":"misconception-lorentz-work.html","exit":0,"bytes":2196900,"sha256":"b6aa16295b077479f2c87da36b7267717411cf5cf049f510ce1911866a9f7236"},{"id":"em-ac-field-oscilloscope/crt-plate-contact","model":"em-ac-field-oscilloscope","key":"crt-plate-contact","authorization":"STATIC_FIXED_SCREEN_ONLY__NO_INPUT_OR_LATER_EVENT","kind":"initialOnly","prior":["48331258904","48331258904"],"file":"crt-plate-contact.html","exit":0,"bytes":2188837,"sha256":"1049347c3e1d00aa2a0d8644a157ff8a5897feb780fe67d34c171817d744bbb3"},{"id":"em-ac-field-oscilloscope/crt-screen-miss","model":"em-ac-field-oscilloscope","key":"crt-screen-miss","authorization":"STATIC_FIXED_SCREEN_ONLY__NO_INPUT_OR_LATER_EVENT","kind":"initialOnly","prior":["48331258904","48331258904"],"file":"crt-screen-miss.html","exit":0,"bytes":2188835,"sha256":"1388a0909ad1e7a5cedb967a16dee573cb59f122630727cc0ebd6e60379ae35d"},{"id":"em-ac-field-oscilloscope/crt-no-acceleration","model":"em-ac-field-oscilloscope","key":"crt-no-acceleration","authorization":"STATIC_FIXED_SCREEN_ONLY__NO_INPUT_OR_LATER_EVENT","kind":"initialOnly","prior":["48331258904","48331258904"],"file":"crt-no-acceleration.html","exit":0,"bytes":2188839,"sha256":"e825ab6275d0186e893b603226cf67d50e0a8a26a15aef6919e5b7ba8f2f82b9"},{"id":"stse-tokamak-magnetic-mirror/mirror-trapped-bounce","model":"stse-tokamak-magnetic-mirror","key":"mirror-trapped-bounce","authorization":"PASSIVE_APPROVED_STATIC_INITIAL_ONLY","kind":"initialOnly","prior":["48332297667","48331258904"],"file":"mirror-trapped-bounce.html","exit":0,"bytes":2186604,"sha256":"dff4fbf73339b554876472f2caf0e8e6ee7a9bed857385e4f7acb2ac485843d2"},{"id":"comp-relativity-quantum-tunneling/minkowski-lorentz-twins","model":"comp-relativity-quantum-tunneling","key":"minkowski-lorentz-twins","authorization":"AUTHORIZED_STATIC_EVENT_ONLY","kind":"staticEvent","prior":["48024875442","48024875442"],"file":"minkowski-lorentz-twins.html","exit":0,"bytes":2182931,"sha256":"7f040819f25a73599372fa2f28e4180e5d4ba30ca2e877c83972ecae5cc2f33b"}]},sha=b=>createHash('sha256').update(b).digest('hex');const P=process.env.PF_PRODUCT,current=new Map(inv.rows.map(r=>[r.id,r.sha256]));assert.equal(inv.product,P);assert.equal(inv.runner,process.env.PF_ARTIFACT_SHA);
const obs=()=>{
 const P=CanvasRenderingContext2D.prototype,C=HTMLCanvasElement.prototype;
 const store=new WeakMap(),get=c=>{
   let m=store.get(c);if(!m){m={epoch:0,events:[],text:[],vertical:[],circles:[]};store.set(c,m)}return m;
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
 const ring=P.arc;
 P.arc=function(x,y,r){
  const c=this.canvas;if(monitored(c)&&r>=4){
   const m=get(c),t=this.getTransform(),rect=c.getBoundingClientRect();
   if(Math.abs(t.b)+Math.abs(t.c)<1e-7)m.circles.push({epoch:m.epoch,fill:String(this.fillStyle),x:(t.a*x+t.e)*rect.width/c.width,y:(t.d*y+t.f)*rect.height/c.height,r:Math.abs(r*t.d)*rect.height/c.height});
   if(m.circles.length>200)m.circles.splice(0,100);
  }
  return ring.apply(this,arguments);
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
const scope=[['builder-composite-em-field','misconception-lorentz-work'],['em-ac-field-oscilloscope','crt-plate-contact'],['em-ac-field-oscilloscope','crt-screen-miss'],['em-ac-field-oscilloscope','crt-no-acceleration'],['stse-tokamak-magnetic-mirror','mirror-trapped-bounce'],['comp-relativity-quantum-tunneling','minkowski-lorentz-twins']];const root='evidence/stationary-ink-'+host+'-'+W;fs.mkdirSync(root,{recursive:true});const server=await startDistServer(),browser=await launchBrowser(),r={product:P,exactPupilSource:inv.product,runner:process.env.GITHUB_SHA,host,viewport:[W,H],scope:'Positive list only; observe real initial t=0 ink without any input, animation, camera or layer interaction. Web S01 Three is not measured as 2D.',rows:[]};const near=(a,b)=>assert.ok(Number.isFinite(a)&&Math.abs(a-b)<1e-7,JSON.stringify([a,b]));
try{for(const [model,key] of scope.filter(r=>off||!r[0].startsWith('stse-'))){const row=inv.rows.find(q=>q.model===model&&q.key===key);assert.ok(row&&['initialOnly','staticEvent'].includes(row.kind));assert.equal(current.get(row.id),row.sha256,'real current native pupil compiler SHA');const cx=await browser.newContext({offline:off,viewport:{width:W,height:H},deviceScaleFactor:1,serviceWorkers:'block',locale:'zh-CN'}),p=await cx.newPage();p.setDefaultTimeout(13000);await p.addInitScript(obs);const q={id:row.id,scope:row.authorization,images:[],reads:[],errors:[]};r.rows.push(q);p.on('pageerror',e=>q.errors.push(e.message));p.on('request',x=>{if(/^https?:/.test(x.url())&&(off||!x.url().startsWith(server.origin+'/')))q.errors.push(x.url());});const id=off?'sf-canvas':'simulation-canvas',sel=off?'[data-testid=singlefile-shell]':'[data-testid=app-shell]',can=(model==='stse-tokamak-magnetic-mirror'&&!off)?p.getByTestId('three-stage-container').locator('canvas').first():p.getByTestId(id),U=off?pathToFileURL(path.resolve('offline',row.file)).href:server.origin+'/PhysForge/?model='+encodeURIComponent(model)+'&preset='+encodeURIComponent(key);const read=()=>p.evaluate(({model,key,id,off})=>{const $=q=>document.querySelector('[data-testid="'+q+'"]'),real=model==='stse-tokamak-magnetic-mirror'&&!off?$('three-stage-container')?.querySelector('canvas'):$(id);if(!real)return null;const rr=real.getBoundingClientRect(),base={box:[rr.x,rr.y,rr.width,rr.height],buffer:[real.width,real.height]};if(model==='stse-tokamak-magnetic-mirror'){if(off){const j=JSON.parse(real.dataset.s01Rendered||'null');if(!j)return null;return {...base,t:j.outerTime??j.t,source:'authored pupil static canvas'};}else{const shell=$('app-shell'),text=shell?.innerText||'',label=$('btn-play-pause')?.getAttribute('aria-label')||'';if(!/t\s*=\s*0\.00\s*s/i.test(text)||!/运行|播放/.test(label))return null;return {...base,t:0,paused:label,source:'real Three canvas; only on-screen clock and paused control read'};}}if(model==='builder-composite-em-field'){if(real.dataset.b1Time===undefined)return null;return {...base,t:Number(real.dataset.b1Time)};}if(model==='em-ac-field-oscilloscope'){const j=JSON.parse(real.dataset.acRendered||'null');if(!j||j.beamOn===undefined)return null;return {...base,t:j.t,mode:j.mode,lit:!!j.beamOn};}const j=JSON.parse(real.dataset.relativityQuantumRendered||'null');if(!j||j.mode!=='minkowski-relativity')return null;return {...base,mode:j.mode,t:j.t,beta:j.params.lorentzBeta,x:j.params.eventX,ct:j.params.eventCt,gamma:j.lorentz.gamma,xPrime:j.lorentz.xPrime,ctPrime:j.lorentz.ctPrime,s2:j.lorentz.s2,roundTrip:j.lorentz.err};},{model,key,id,off});const snap=async name=>{const f=key+'-'+name+'.png',b=await p.screenshot({path:root+'/'+f});q.images.push({file:f,sha256:sha(b),bytes:b.length});};try{if(off){const b=fs.readFileSync(path.resolve('offline',row.file));assert.equal(sha(b),row.sha256);q.html={bytes:b.length,sha256:row.sha256};}for(const phase of ['cold','reload']){if(phase==='cold')await p.goto(U);else await p.reload();await p.waitForFunction(({s,m})=>document.querySelector(s)?.dataset.modelId===m,{s:sel,m:model});if(off)assert.equal(await p.evaluate(()=>navigator.onLine),false);await can.waitFor();const selected=await p.evaluate(({key,off})=>off?Array.from(document.querySelectorAll('select')).some(e=>e.value===key)||document.querySelector('[data-preset-id="'+key+'"]')?.getAttribute('aria-pressed')==='true':document.querySelector('[data-testid=preset-select]')?.value===key,{key,off});assert.ok(selected,'named native authored stock');await p.evaluate(async()=>{await document.fonts.ready;await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));});let m;for(let i=0;i<25;i++){m=await read();if(m&&m.t===0)break;await p.waitForTimeout(60);}assert.ok(m&&m.t===0,'did not obtain stationary author frame');assert.ok(m.box[2]>150&&m.box[3]>100&&m.buffer[0]>0&&m.buffer[1]>0);if(model==='em-ac-field-oscilloscope')assert.equal(m.lit,key==='crt-screen-miss','authored t=0 indicator only, not a later event');if(model==='comp-relativity-quantum-tunneling'){near(m.beta,.6);near(m.x,3);near(m.ct,5);const gamma=1/Math.sqrt(1-m.beta*m.beta),xp=gamma*(m.x-m.beta*m.ct),ctp=gamma*(m.ct-m.beta*m.x);near(m.gamma,gamma);near(m.xPrime,xp);near(m.ctPrime,ctp);near(m.s2,ctp*ctp-xp*xp);near(m.s2,16);near(m.roundTrip,0);}await p.waitForTimeout(280);const later=await read();assert.deepEqual(later,m,'passively observed clock/state unchanged');q.reads.push({phase,observation:m});await snap(phase);}
 const draw=await can.evaluate(e=>{
  const r=e.getBoundingClientRect(),idx=window.__readEpoch(e);
  const current=idx.text.filter(t=>t.epoch===idx.epoch&&t.alpha>.8&&!t.rotation);
  const marks=Array.from(new Map(current.map(t=>[JSON.stringify([t.s,t.bbox]),t])).values());
  const hit=(a,b)=>Math.max(0,Math.min(a[2],b[2])-Math.max(a[0],b[0]))*Math.max(0,Math.min(a[3],b[3])-Math.max(a[1],b[1]));
  const controls=[...document.querySelectorAll('button, [role="button"], [data-testid="stage-tool-dock"], [data-testid*="tool-palette"], [data-testid*="quick-tools"], [data-testid*="camera-toolbar"], [data-testid*="chart-card"]')].flatMap(t=>{
   const rr=t.getBoundingClientRect(),s=getComputedStyle(t),box=[rr.x-r.x,rr.y-r.y,rr.right-r.x,rr.bottom-r.y];
   if(rr.width<4||rr.height<4||s.visibility!=='visible'||+s.opacity<.3||!hit(box,[0,0,r.width,r.height]))return [];
   if(rr.width>r.width*.94&&rr.height>r.height*.93)return [];
   return [{name:(t.getAttribute('data-testid')||t.title||t.getAttribute('aria-label')||t.innerText||t.tagName).slice(0,70),box,text:t.innerText?.slice(0,36)}];
  });
  const cuts=marks.flatMap(m=>controls.flatMap(t=>hit(m.bbox,t.box)>0?[[m.s,t.name,hit(m.bbox,t.box)]]:[])),mutual=marks.flatMap((m,k)=>marks.slice(k+1).flatMap(n=>hit(m.bbox,n.bbox)>0?[[m.s,n.s,hit(m.bbox,n.bbox)]]:[]));
  const circles=idx.circles.filter(a=>a.epoch===idx.epoch).sort((a,b)=>b.r-a.r);
  return {epoch:idx.epoch,ownerCircles:e.dataset.b1FieldHud?circles.filter(t=>['#4ade80','#166534'].includes(t.fill)):[],decorative:e.dataset.b1FieldHud?JSON.parse(e.dataset.b1FieldHud).glyphs:null,ring:circles[0]||null,size:[r.width,r.height],marks,controls,cuts,mutual,hud:e.dataset.b1FieldHud?JSON.parse(e.dataset.b1FieldHud).hud:null};
 });
 q.ink=draw;assert.ok(draw.marks.length>=2,'read actual stationary text at t=0');
 if(key==='misconception-lorentz-work'){
  const a=draw.marks.find(m=>m.s==='v');assert.ok(a);
  const clear=(box,k)=>Math.hypot(Math.max(0,box[0]-k.x,k.x-box[2]),Math.max(0,box[1]-k.y,k.y-box[3]))-k.r-1;
  draw.gap=draw.ownerCircles.map(k=>clear(a.bbox,k));
  const bb=draw.marks.filter(m=>m.s==='v'||m.s.includes('m/s')).map(m=>m.bbox);
  draw.glyphCut=draw.decorative.flatMap(g=>bb.flatMap(b=>Math.min(g.right,b[2])>Math.max(g.left,b[0])&&Math.min(g.bottom,b[3])>Math.max(g.top,b[1])?[[b,g]]:[]));
  assert.deepEqual(draw.glyphCut,[]);
 }
 if(key.startsWith('crt-')){
  const rim=draw.ring;assert.ok(rim&&rim.r>15);
  const title=draw.marks.find(g=>g.s.startsWith('准静态双轴')),status=draw.marks.find(g=>!g.s.startsWith('准静态双轴'));
  assert.ok(title&&status);draw.clearance=[rim.y-rim.r-title.bbox[3],status.bbox[1]-rim.y-rim.r];
  assert.ok(draw.clearance.every(v=>v>=3),'CRT ink overlaps fixed screen rim');
 }
 assert.ok(draw.marks.every(m=>m.bbox[0]>=0&&m.bbox[1]>=0&&m.bbox[2]<=draw.size[0]&&m.bbox[3]<=draw.size[1]),'ink off presentation surface');
 assert.deepEqual(draw.cuts,[],'no control may cover text '+JSON.stringify(draw.cuts));
 assert.deepEqual(draw.mutual,[],'ensure ink is independent '+JSON.stringify(draw.mutual));
assert.deepEqual(q.errors,[]);q.status='VERIFIED_AUTHORIZED_INITIAL_OR_STATIC_EVENT_ONLY';}catch(e){q.failure=String(e.stack||e);await snap('HOLD').catch(()=>{});}finally{await cx.close();fs.writeFileSync(root+'/report.json',JSON.stringify(r,null,2));}}
}finally{await browser.close();await new Promise(r=>server.server.close(r));}assert.equal(r.rows.length,off?6:5);assert.ok(r.rows.every(x=>x.status==='VERIFIED_AUTHORIZED_INITIAL_OR_STATIC_EVENT_ONLY'),JSON.stringify(r.rows.filter(x=>x.failure).map(x=>[x.id,x.failure])));
