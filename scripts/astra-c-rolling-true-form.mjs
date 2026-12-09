import assert from 'node:assert/strict';
import fs from 'node:fs';import path from 'node:path';import {execFileSync} from 'node:child_process';import {createHash} from 'node:crypto';import {pathToFileURL} from 'node:url';
import {launchBrowser,startDistServer} from './visual-audit.mjs';
const targets={ C01:['comp-rigid-rolling-slip','bowling-backspin-return','slip-properties','rigidRollingRendered'],
 C02:['comp-chaos-normal-coriolis','coupled-normal-modes-beat','normal-mode-inputs','advancedMechanicsRendered'],
 M07:['mech-conical-turntable','conical-pendulum-steady','conical-pendulum-operating-conditions','turntableRendered'],
 M03:['mech-constrained-velocity','dual-rope-asymmetric','m03-right-rope','constrainedRendered'],
 T01:['thermo-piston-gas-laws','cylinder-pin-detach','cylinder-gas-load','thermoRendered']
}, name=process.argv[2];assert.ok(Object.hasOwn(targets,name));const [model,preset,group,data]=targets[name],d='artifacts/c-slot/'+name;
fs.mkdirSync(d,{recursive:true});const html=path.resolve(d,'scoped.html');execFileSync('node',['apps/singlefile-exporter/export.mjs','--model',model,'--preset',preset,'--out',html],{stdio:'inherit'});
const sha=v=>createHash('sha256').update(v).digest('hex'),file=fs.readFileSync(html),rep={name,model,preset,source:process.env.GITHUB_SHA,html:{bytes:file.length,sha:sha(file)},rows:[]};
const browser=await launchBrowser(),site=await startDistServer();
function instrument(){
 const map=new WeakMap(),p=CanvasRenderingContext2D.prototype,txt=p.fillText,clear=p.clearRect,rect=p.fillRect;
 const fresh=c=>map.set(c,new Map());
 p.clearRect=function(x,y,w,h){if(w>=this.canvas.width*.9&&h>=this.canvas.height*.9)fresh(this.canvas);return clear.apply(this,arguments)};
 p.fillRect=function(x,y,w,h){let t=this.getTransform();if(x===0&&y===0&&Math.abs(w*t.a)>=this.canvas.width*.9&&Math.abs(h*t.d)>=this.canvas.height*.9)fresh(this.canvas);return rect.apply(this,arguments)};
 p.fillText=function(s,x,y){const c=this.canvas;if(c&&['sf-canvas','simulation-canvas'].includes(c.dataset?.testid)){
 if(!map.has(c))fresh(c);const z=String(s),b=this.measureText(z),t=this.getTransform(),B=[x-b.actualBoundingBoxLeft,y-b.actualBoundingBoxAscent,x+b.actualBoundingBoxRight,y+b.actualBoundingBoxDescent];
 const v=[[B[0],B[1]],[B[0],B[3]],[B[2],B[1]],[B[2],B[3]]].map(([a,b])=>[t.a*a+t.c*b+t.e,t.b*a+t.d*b+t.f]);
 const vs=map.get(c);vs.set(z+':'+x.toFixed(1)+':'+y.toFixed(1),{s:z,l:Math.min(...v.map(a=>a[0])),r:Math.max(...v.map(a=>a[0])),t:Math.min(...v.map(a=>a[1])),b:Math.max(...v.map(a=>a[1]))});if(vs.size>550)vs.delete(vs.keys().next().value);
 }return txt.apply(this,arguments)};
 window.__cslot=(id,g,pane)=>{
 const c=document.querySelector('[data-testid="'+id+'"]'),btn=document.querySelector('[data-testid="direct-scalar-'+g+'"]'),p=btn&&document.getElementById(btn.getAttribute('aria-controls')),r=c.getBoundingClientRect();
 const sx=r.width/c.width,sy=r.height/c.height,w=Math.floor(r.width),h=Math.floor(r.height),stride=w+1;
 const rect=e=>{if(!e)return null;const b=e.getBoundingClientRect();return {x:b.left-r.left,y:b.top-r.top,w:b.width,h:b.height}};
 const labels=[...(map.get(c)?.values()||[])].map(q=>({s:q.s,x:q.l*sx,y:q.t*sy,w:(q.r-q.l)*sx,h:(q.b-q.t)*sy}));
 const img=c.getContext('2d').getImageData(0,0,c.width,c.height).data,I=new Uint32Array((w+1)*(h+1)),blocked=new Uint32Array((w+1)*(h+1)),m=new Uint8Array(w*h);
 // Subsample topmost host obstacles on an 8px grid; native owner and form are not obstacles to themselves.
 for(let y=0;y<h;y+=8)for(let x=0;x<w;x+=8){let E=document.elementFromPoint(r.left+x+3,r.top+y+3),ok=E===c||!!E?.closest('[data-scalar-group]');if(!ok)for(let j=y;j<Math.min(h,y+8);j++)m.fill(1,j*w+x,j*w+Math.min(w,x+8));}
 for(let y=0;y<h;y++){let count=0,bad=0;for(let x=0;x<w;x++){const n=4*(Math.min(c.height-1,Math.floor((y+.5)/sy))*c.width+Math.min(c.width-1,Math.floor((x+.5)/sx))),a=img[n+3]/255,hi=Math.max(img[n],img[n+1],img[n+2]),lo=Math.min(img[n],img[n+1],img[n+2]);count+=a*hi>=108&&(a*lo>=105||a*(hi-lo)>=40)?1:0;bad+=m[y*w+x];I[(y+1)*stride+x+1]=I[y*stride+x+1]+count;blocked[(y+1)*stride+x+1]=blocked[y*stride+x+1]+bad;}}
 const pix=(ii,x,y,ww,hh)=>{const l=Math.max(0,Math.floor(x)),t=Math.max(0,Math.floor(y)),rr=Math.min(w,Math.ceil(x+ww)),b=Math.min(h,Math.ceil(y+hh));return rr<=l||b<=t?0:ii[b*stride+rr]-ii[t*stride+rr]-ii[b*stride+l]+ii[t*stride+l]};
 const pp=rect(p),bp=rect(btn),cross=(a,b)=>Math.max(0,Math.min(a.x+a.w,b.x+b.w)-Math.max(a.x,b.x))*Math.max(0,Math.min(a.y+a.h,b.y+b.h)-Math.max(a.y,b.y));
 const fieldSizes=p?[...p.querySelectorAll('form')].map(z=>({h:z.getBoundingClientRect().height,controls:[...z.querySelectorAll('label,input,select,button')].map(v=>[v.tagName,v.getBoundingClientRect().width])})):[];
 const slots=[];if(pane&&p){const pw=Math.ceil(pp.w),ph=Math.ceil(pp.h),fh=Math.ceil(Math.max(...fieldSizes.map(z=>z.h)))+14;
 for(const [kind,bw,bh] of [['full',pw,ph],['field',pw,fh],['owner',Math.ceil(bp.w),30]]){let best=null,clear=0;
 for(let y=5;y+bh<=h-5;y+=2)for(let x=5;x+bw<=w-5;x+=2){const ink=pix(I,x-2,y-2,bw+4,bh+4),host=pix(blocked,x,y,bw,bh),cost=ink*5+host;if(!best||cost<best.cost)best={x,y,ink,host,cost};if(cost===0)clear++}
 slots.push({kind,w:bw,h:bh,best,clear});}}
 const obstacles=['floating-scope-dock','btn-expand-oscilloscope','right-control-panel','left-catalog-sidebar','fullscreen-title','fullscreen-controls','fullscreen-formula','story-hud','stage-floating-tools','sf-m03-layers'].flatMap(k=>[...document.querySelectorAll('[data-testid="'+k+'"]')].filter(e=>e.getClientRects().length&&getComputedStyle(e).visibility!=='hidden').map(e=>({id:k,...rect(e)})));
 const composites=[];if(pane&&p&&bp){
 const ow=Math.ceil(bp.w),oh=Math.ceil(bp.h),states=[[218,Math.ceil(pp.h)],[195,76],[190,68],[180,66]].filter((q,i,a)=>!a.slice(0,i).some(prev=>prev[0]===q[0]&&prev[1]===q[1]));
 const clearAt=(x,y,ww,hh)=>{if(x<4||y<4||x+ww>w-4||y+hh>h-4||pix(I,x-2,y-2,ww+4,hh+4)||pix(blocked,x,y,ww,hh))return false;const R={x:x-1,y:y-1,w:ww+2,h:hh+2};return !labels.some(q=>cross(R,q)>.5)&&!obstacles.some(q=>cross(R,q)>.5)};
 for(const [ww,hh] of states){let near=null,cost=Infinity,clear=0;const landmarks=[];for(const x of Array.from({length:Math.ceil((w-ww-14)/6)},(_,i)=>18+i*6)){
 for(const t of Array.from({length:Math.ceil((h-hh-5)/6)},(_,i)=>6+i*6)){if(!clearAt(x,t,ww,hh))continue;
 for(const oy of [t-oh-3,t+hh+3,t-oh-9,t+hh+9,t-oh-21,t+hh+21]){if(!clearAt(x,oy,ow,oh))continue;const c=x*.55+t+Math.abs(oy-t)*.08;
 if(c<cost){cost=c;near={x,y:oy,top:t,bottom:t+hh,anchor:{x:x-12,y:oy+15}}}++clear;
 if(x===18&&landmarks.length<4)landmarks.push([oy,t]);}
 }}composites.push({width:ww,height:hh,clear,best:near,landmarks});}
 }
 const hit=btn&&document.elementFromPoint(r.left+bp.x+bp.w/2,r.top+bp.y+bp.h/2);
 const tophits=p?[.08,.5,.92].flatMap(f=>[.08,.5,.92].map(g=>{const e=document.elementFromPoint(r.left+pp.x+f*pp.w,r.top+pp.y+g*pp.h);return e===p||p.contains(e)})):null;
 return {C:{x:r.left,y:r.top,w,h},owner:bp,ownerHit:btn&&(hit===btn||btn.contains(hit)),ownerHitId:hit?.closest('[data-testid]')?.dataset.testid||null,ownerCoveredInk:bp?pix(I,bp.x,bp.y,bp.w,bp.h):null,popup:pp,hostObstacles:obstacles,popupHost:pp?obstacles.filter(e=>cross(e,pp)>0).map(e=>[e.id,cross(e,pp)]):[],ownerHost:bp?obstacles.filter(e=>cross(e,bp)>0).map(e=>[e.id,cross(e,bp)]):[],fullPopupTop:tophits,fields:fieldSizes,ink:pp?pix(I,pp.x,pp.y,pp.w,pp.h):null,ownerLabels:bp?labels.filter(q=>cross(q,bp)>0).map(q=>q.s):[],occludedLabels:pp?labels.filter(q=>cross(q,pp)>0).map(q=>q.s):[],labels,slots,composites};
 };
}
const near=(a,b)=>assert.ok(Number.isFinite(a)&&Number.isFinite(b)&&Math.abs(a-b)<1e-6,String(a)+' ≠ '+String(b));
const cases=[[390,844,'web'],[1024,768,'web'],[1024,768,'file']];
try{
 for(const [width,height,host] of cases){
 const offline=host==='file',id=offline?'sf-canvas':'simulation-canvas',row={host,width,height,status:'HOLD',errors:[],png:[]};rep.rows.push(row);
 let ctx,page;try{ctx=await browser.newContext({viewport:{width,height},deviceScaleFactor:1,locale:'zh-CN',hasTouch:true,offline,serviceWorkers:'block'});await ctx.addInitScript(instrument);page=await ctx.newPage();page.setDefaultTimeout(6000);page.on('pageerror',e=>row.errors.push(String(e)));page.on('request',r=>{if(/^https?:/.test(r.url())&&(offline||new URL(r.url()).origin!==site.origin))row.errors.push(r.url())});
 const u=new URL(site.origin+'/PhysForge/');u.searchParams.set('model',model);u.searchParams.set('preset',preset);await page.goto(offline?pathToFileURL(html).href:u.href,{waitUntil:offline?'domcontentloaded':'networkidle'});
 await page.waitForFunction(({id,data,name})=>{const c=document.querySelector('[data-testid="'+id+'"]'),f=JSON.parse(c?.dataset[data]||'null');return name==='C01'?f?.mode==='slipping'&&f.t===0:name==='M03'?f?.mode==='dual-rope-pull'&&f.t===0:name==='C02'?f?.mode==='normal-modes'&&f.t===0:name==='M07'?f?.rotatingCone===1&&f.t===0:f?.temperatureK===260&&f.outerTime===0},{id,data,name});
 const settle=()=>page.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame)});await settle();
 const frame=()=>page.getByTestId(id).evaluate((c,k)=>JSON.parse(c.dataset[k]),data);const initial=await frame();const proof={};if(name==='M03'){near(initial.projection1,1.5);near(initial.projection2,.9);Object.assign(proof,{left:initial.projection1,right:initial.projection2})}
 if(name==='C01'){near(initial.mu,.3);near(initial.m,2);near(initial.R,.12);near(initial.q.u,18.4);Object.assign(proof,{m:initial.m,R:initial.R,u:initial.q.u,mu:initial.mu})}
 if(name==='C02'){near(initial.q.w1,5);near(initial.q.w2,Math.sqrt(45));Object.assign(proof,{w1:initial.q.w1,w2:initial.q.w2,E:initial.q.E})}
 if(name==='M07'){near(initial.coneAngleDeg,180/Math.PI*Math.acos(9.8/(3.6**2*1.5)));near(initial.rA,1.5*Math.sin(initial.coneAngleDeg*Math.PI/180));near(initial.tensionN,3.6**2*1.5);Object.assign(proof,{angle:initial.coneAngleDeg,R:initial.rA,T:initial.tensionN})}
 if(name==='T01'){near(initial.pressureKPa,initial.molesN*8.314462618*initial.temperatureK/initial.volumeL);near(initial.pvOverNrt,1);Object.assign(proof,{T:initial.temperatureK,V:initial.volumeL,P:initial.pressureKPa})}row.proof=proof;
 const snapshot=()=>page.evaluate(({id,group})=>window.__cslot(id,group,true),{id,group}),btn=page.getByTestId('direct-scalar-'+group);
 const shot=async k=>{const b=await page.screenshot({animations:'disabled'}),f=host+'-'+width+'x'+height+'-'+k+'.png';fs.writeFileSync(d+'/'+f,b);row.png.push([f,sha(b)])};
 if(name==='M07'){if(offline)await page.getByRole('button',{name:'大屏模式',exact:true}).click();else await page.getByTestId('btn-fullscreen-speech').click();}
 if(name==='M03'){
   // Include the real panel-open surface, then independently close it before editor measurement.
   if(offline){const toggle=page.getByTestId('sf-toggle-parameters');if(await toggle.getAttribute('aria-expanded')!=='true')await toggle.click();}
   else{const panel=page.getByTestId('right-control-panel');if(!await panel.isVisible().catch(()=>false))await page.getByTestId('rail-btn-parameters').click();}
   await settle();row.withPanel=await snapshot();await shot('panel-open');
 }
 if(name==='M03'||name==='C02'||name==='C01'){if(offline){const toggle=page.getByTestId('sf-toggle-parameters');if(await toggle.getAttribute('aria-expanded')==='true')await toggle.click()}else{const close=page.getByTestId('btn-close-parameter-panel');if(await close.isVisible().catch(()=>false))await close.click()}}
 await settle();const beforeEditor=await frame();row.closed=await snapshot();await shot('closed');
 if(row.closed.ownerHit){await btn.click();await settle();row.open=await snapshot();await shot('open');if(!row.open.popup)throw Error('native popup missing');}
 const final=await frame();assert.deepEqual(final,beforeEditor,'opening the editor must not change the current model/camera');
 if(name==='C02'){assert.deepEqual(initial.params,final.params);assert.deepEqual(initial.q,final.q);near(initial.t,final.t);}
 else if(name==='C01'){for(const k of ['m','R','mu','v','omega','t','energy'])near(final[k],initial[k]);assert.deepEqual(final.q,initial.q);}else assert.deepEqual(final,initial);
 assert.deepEqual(row.errors,[]);row.status='MEASURED_ONLY';
 if(row.open){row.fieldReach=[];const editors=page.locator('[data-scalar-group="'+group+'"] form').locator('input,select');
   for(const input of await editors.all()){await input.scrollIntoViewIfNeeded();const v=await input.evaluate(e=>{const f=e.closest('form'),panel=f.parentElement,apply=f.querySelector('button'),label=f.querySelector('label'),pp=panel.getBoundingClientRect(),b=q=>q.getBoundingClientRect(),inside=q=>q.left>=pp.left-.01&&q.right<=pp.right+.01&&q.top>=pp.top-.01&&q.bottom<=pp.bottom+.01,hit=q=>{const t=b(q),h=document.elementFromPoint(t.x+t.width*.5,t.y+t.height*.5);return h===q||q.contains(h)};return {name:e.dataset.testid,label:inside(b(label)),field:inside(b(e))&&hit(e),apply:inside(b(apply))&&hit(apply),scroll:panel.scrollTop}});row.fieldReach.push(v);}
   row.clearProof=row.open.ink===0&&row.open.occludedLabels.length===0&&row.open.popupHost.length===0&&row.open.fullPopupTop.every(Boolean)&&row.fieldReach.every(v=>v.field&&v.apply&&v.label);
   if(name==='C01'){
     assert.ok(row.clearProof&&row.closed.ownerHit&&row.closed.ownerCoveredInk===0&&row.closed.ownerHost.length===0,'physical+host footprint/field reach '+JSON.stringify({covered:row.open.ink,labels:row.open.occludedLabels,host:row.open.popupHost,reach:row.fieldReach,closed:row.closed.ownerCoveredInk}));
     const field=page.getByTestId('direct-scalar-value-muK');
     await field.scrollIntoViewIfNeeded();await field.fill('0.4');await field.press('Escape');await settle();for(const k of ['m','R','mu','v','omega','t','energy'])near((await frame())[k],initial[k]);await btn.click();await field.scrollIntoViewIfNeeded();near(Number(await field.inputValue()),.3);await field.fill('0.4');await field.press('Enter');await page.waitForFunction(id=>JSON.parse(document.querySelector('[data-testid="'+id+'"]').dataset.rigidRollingRendered).mu===.4,id);
     const changed=await frame();for(const k of ['m','R','v','omega','t','energy'])near(changed[k],initial[k]);near(changed.q.f,-.4*changed.m*9.8*Math.sign(changed.q.u));near(changed.q.u,initial.q.u);assert.ok(changed.q.predictedTime<initial.q.predictedTime);row.physEdit={mu:changed.mu,u:changed.q.u,f:changed.q.f,tC:changed.q.predictedTime,cancel:true};await shot('committed');row.status='PASS_SCOPED_CLEAR';}
   if(host==='web'&&width===390&&['M07','M03','T01'].includes(name)){
     assert.ok(row.clearProof,'complete unobstructed editor with real native fields: '+JSON.stringify({ink:row.open.ink,labels:row.open.occludedLabels,H:row.open.popupHost,top:row.open.fullPopupTop,reach:row.fieldReach}));
     if(name==='M03')assert.ok(row.withPanel.ownerHit,'owner while parameter drawer open');row.status='PASS_SCOPED_CLEAR';
   }
 }
 assert.equal(row.status,'PASS_SCOPED_CLEAR');
 }catch(e){row.status='HOLD';row.error=String(e.stack||e);try{const b=await page.screenshot(),f=host+'-'+width+'x'+height+'-error.png';fs.writeFileSync(d+'/'+f,b);row.png.push([f,sha(b)])}catch{}}
 finally{if(ctx)await ctx.close();const brief=s=>s?{C:s.C,owner:s.owner,ownerHit:s.ownerHit,hitId:s.ownerHitId,ownerHost:s.ownerHost,popupHost:s.popupHost,obstacles:s.hostObstacles,ownerInk:s.ownerCoveredInk,ownerLabels:s.ownerLabels,popup:s.popup,popupInk:s.ink,top:s.fullPopupTop?.every(Boolean),labels:s.occludedLabels,slots:s.slots,composites:s.composites}:null;console.log('C_SLOT_RESULT '+JSON.stringify({name,host,width,height,status:row.status,error:row.error,physEdit:row.physEdit,reach:row.fieldReach,proof:row.proof,openPanel:brief(row.withPanel),closed:brief(row.closed),open:brief(row.open),png:row.png}));}
 }}
finally{fs.writeFileSync(d+'/report.json',JSON.stringify(rep,null,2));await browser.close();await new Promise(r=>site.server.close(r));if(rep.rows.length!==cases.length||rep.rows.some(r=>r.status==='HOLD'))process.exitCode=1;}