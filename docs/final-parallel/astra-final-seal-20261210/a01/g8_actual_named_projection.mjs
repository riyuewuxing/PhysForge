// Recheck each changed on-screen owner. Browser observations are additive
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
assert.equal(P,'4fc0a6ad00d323cabf0f1c0c4b66803eaccdcf14');assert.equal(T,'759d8e0125e8a04e1f5526add75b266b209312ff');
const ppt='proof/p03-closure-build/',ownerDir='local/authorized-owners/';
const stock=read(ownerDir+'receipt.json'),base=read(ppt+'pages.json');
for(const r of [stock,base])assert.ok(r.product===P&&r.source===T);
assert.equal(base.manifestSha256,'8bc1d5442168cc0573b00d5ea50a40d299fa30a68236ade837b134c1a2b171c7');
assert.equal(H(fs.readFileSync('evidence/bound-files.txt')),base.manifestSha256);
const plan=fs.readFileSync(process.env.A01+'/g7_authorized_paper_subset.json');
assert.equal(H(plan),'06b9c8f41452a665473ad5ab13b3973cd6b6fa1a0b12977c4e908fed0265e6b5');
const keys=JSON.parse(plan).flat().filter(t=>t[0]===model).map(t=>t[1]);
assert.equal(keys.length,{wave:13,magnet:9,levels:2}[kind]);
const files={};for(const key of keys){
 const f=model+'--'+key+'.html',anchor=key==='finite-solenoid-3d',fn=(anchor?ppt:ownerDir)+f,b=fs.readFileSync(fn);
 if(anchor)assert.ok(fs.readFileSync(ppt+'singlefiles.sha256','utf8').split('\n').includes(H(b)+'  '+f));
 else{const row=stock.rows.find(r=>r.model===model&&r.key===key);assert.ok(row.file===f&&row.bytes===b.length&&row.sha256===H(b));}
 files[key]={path:fn,sha256:H(b),bytes:b.length};
}
const out='evidence/'+host+'-'+kind;
fs.mkdirSync(out,{recursive:true});
const response={source:process.env.GITHUB_SHA,product:P,runner:T,host,kind,model,binding,base,files,rows:[]};
const browser=await launchBrowser(),server=file?null:await startDistServer();
const obs=()=>{const P=CanvasRenderingContext2D.prototype,draw=P.fillText;const store=new WeakMap();
 window.__a01labels=c=>store.get(c)||[];
 P.fillText=function(...args){
   const c=this.canvas,id=c.dataset?.testid;
   if(id==='sf-canvas'||id==='simulation-canvas'){
     const [tx,x,y,max]=args,str=String(tx),m=this.measureText(str),tr=this.getTransform(),
          ratio=max>0&&m.width>0?Math.min(1,max/m.width):1,scale=c.getBoundingClientRect().width/c.width;
     const rect=[x-m.actualBoundingBoxLeft*ratio,y-m.actualBoundingBoxAscent,x+m.actualBoundingBoxRight*ratio,y+m.actualBoundingBoxDescent];
     const bbox=rect.map((v,i)=>((i%2?tr.d:tr.a)*v+(i%2?tr.f:tr.e))*scale);
     const r={s:str,bbox,alpha:this.globalAlpha,font:this.font,rotation:Math.abs(tr.b)+Math.abs(tr.c)>1e-8,t:performance.now()};
     const list=store.get(c)||[];list.push(r);if(list.length>500)list.splice(0,list.length-420);store.set(c,list);
   }
   return draw.apply(this,args);
 };
};
const close=(actual,want,tol)=>assert.ok(Number.isFinite(actual)&&Math.abs(actual-want)<=tol,JSON.stringify({actual,want,tol}));
function check(s){
 const c=s.frequency*s.wavelength,w=2*Math.PI*s.frequency,k=2*Math.PI/s.wavelength,A=s.amplitude,t=s.t;
 close(s.waveSpeed,c,1e-8);
 let y=0,vy=0;
 if(s.mode==='transverse'){
  const sign=s.direction==='left'?-1:1,d=sign*s.probeX,active=!s.causalFront||(d>=0&&d<=c*t);
  if(s.causalFront&&Math.abs(d-c*t)<1e-8)return; // one-sided discontinuity
  if(active){const z=w*t-k*d;y=A*Math.sin(z);vy=A*w*Math.cos(z);}
  close(s.spatialSlope,-sign*vy/c,1e-7);
 }else if(s.mode==='standing'){
  const a=2*A*Math.sin(k*s.probeX);y=a*Math.cos(w*t);vy=-a*w*Math.sin(w*t);
  close(s.analyticalAmplitude,Math.abs(a),1e-7);
 }else if(s.mode==='interference'){
  const r1=Math.hypot(s.probeX+s.sourceSeparation/2,s.receiverY),r2=Math.hypot(s.probeX-s.sourceSeparation/2,s.receiverY);
  if(s.causalFront&&Math.min(Math.abs(r1-c*t),Math.abs(r2-c*t))<1e-8)return;
  const phases=[w*t-k*r1,w*t-k*r2+s.phaseDiffDeg*Math.PI/180].filter((_,i)=>!s.causalFront||[r1,r2][i]<=c*t);
  close(s.activeCount,phases.length,0);close(s.signedPathDifference,r2-r1,1e-7);
  y=A*phases.reduce((z,q)=>z+Math.sin(q),0);vy=A*w*phases.reduce((z,q)=>z+Math.cos(q),0);
 }else{
  const X=s.probeX+2,Y=s.receiverY,u=c*s.sourceSpeedRatio;
  close(s.sourceX,-2+u*t,1e-8);
  assert.equal(s.arrivalCount,s.retardedTimes.length);
  if(s.probeSampleDefined===0){assert.ok(!('probeY'in s)&&!('localFrequencyHz'in s));return;}
  const times=s.retardedTimes,observed=[];
  const arrival=tau=>tau+Math.hypot(X-u*tau,Y)/c;
  const turn=u>c?(X-c*Math.abs(Y)/Math.sqrt(s.sourceSpeedRatio**2-1))/u:NaN;
  const f0=arrival(0)-t,ft=arrival(t)-t;
  if(Number.isFinite(turn)&&turn>0&&turn<t){
   const drop=arrival(turn)-t;
   if(Math.min(Math.abs(f0),Math.abs(ft),Math.abs(drop))>1e-8){
    assert.equal(times.length,Number(f0*drop<0)+Number(ft*drop<0));
   }
  }else if(Math.min(Math.abs(f0),Math.abs(ft))>1e-8)assert.equal(times.length,Number(f0*ft<0));
  for(let i=0;i<times.length;i++){
   const tau=times[i],D=Math.hypot(X-u*tau,Y);
   assert.ok(tau>=-1e-9&&tau<=t+1e-9&&(i===0||tau>times[i-1]));
   close(arrival(tau),t,1e-7);
   const J=1-u*(X-u*tau)/(c*D);assert.ok(Math.abs(J)>1e-10);
   y+=A*Math.sin(w*tau);vy+=A*w*Math.cos(w*tau)/J;observed.push(Math.abs(s.frequency/J));
  }
  if(times.length===1)close(s.localFrequencyHz,observed[0],1e-6);
  else assert.ok(!('localFrequencyHz'in s));
  if(s.sourceSpeedRatio>=1)assert.ok(!('frontFreq'in s));
  else close(s.frontFreq,s.frequency/(1-s.sourceSpeedRatio),1e-8);
 }
 close(s.probeY,y,1e-6);close(s.probeVy,vy,2e-5);
}

const configs={'bohr-balmer-ensemble-vs-single':[6,'ensemble','photon',12.09],'bohr-photon-vs-electron-excitation':[4,'single-atom','electron',12.5]};
function validate(s,key){
 if(kind==='wave'){check(s);return}
 if(kind==='magnet'){assert.ok(Number.isFinite(s.t)&&s.fieldDefined&&!s.domainHalted);return}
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
   const {x,y,width:w,height:h}=c.getBoundingClientRect();
   const memory=window.__a01labels(c),keys=new Set(),seen=[];
   for(const b of memory.slice().reverse()){
     if(b.alpha<.3||b.rotation||!b.s||keys.has(b.s))continue;
     // Store distinct drawn glyphs from the last 65ms of painting, not
     // the full historical sequence accumulated before a window change.
     if(memory.at(-1).t-b.t>65)break;
     keys.add(b.s);seen.push(b);
   }
   return {box:[x,y,w,h],view:[innerWidth,innerHeight],marks:seen,offscreen:seen.filter(b=>b.bbox[0]<-1||b.bbox[1]<-1||b.bbox[2]>w+1||b.bbox[3]>h+1).map(t=>t.s)};
  });
  const f=key+'-'+tag+'.png',b=await pg.screenshot({path:out+'/'+f});
  row.steps.push({tag,state,...flag,file:f,sha256:H(b),bytes:b.length});
  assert.ok(flag.box[2]>50&&flag.box[3]>40&&flag.marks.length,'missing actual frame');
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
  if(kind==='wave'){
   const play=file?get('sf-play-pause'):get('topbar').getByTestId('btn-play-pause');
   await cv.evaluate(c=>{window.__a01Wave=[];const m=new MutationObserver(()=>{
    const t=JSON.parse(c.dataset.waveRendered);if(t.t!==window.__a01Wave.at(-1)?.t)window.__a01Wave.push(t);
   });m.observe(c,{attributes:true,attributeFilter:['data-wave-rendered']});window.__a01WaveObserver=m;});
   await play.click();await pg.waitForFunction(()=>window.__a01Wave.length>=12&&window.__a01Wave.at(-1).t>=.45);
   await play.click();row.actualFrames=await pg.evaluate(()=>{window.__a01WaveObserver.disconnect();return window.__a01Wave;});
   for(let i=0;i<row.actualFrames.length;i++){const s=row.actualFrames[i];validate(s,key);if(i)assert.ok(s.t>row.actualFrames[i-1].t);}
   const stop=await readState();await pg.waitForTimeout(90);assert.equal((await readState()).t,stop.t);await snap('evolved');
  }
  await pg.setViewportSize({width:1024,height:640});await pg.waitForTimeout(310);await snap('compact');
  await pg.setViewportSize({width:1729,height:863});await pg.waitForTimeout(350);
  if(file){await pg.getByRole('button',{name:'大屏模式',exact:true}).click();await pg.waitForFunction(()=>document.querySelector('[data-testid="singlefile-shell"]')?.classList.contains('big-screen-mode'));}
  else{await get('btn-fullscreen-speech').click();await pg.waitForFunction(()=>document.querySelector('[data-testid=app-shell]')?.dataset.appMode==='stage');}
  await pg.waitForTimeout(310);await snap('presentation');
  if(kind==='levels'){await pg.setViewportSize({width:390,height:844});await pg.waitForTimeout(340);await snap('portrait');}
  assert.deepEqual(row.errors,[]);assert.deepEqual(row.http,[]);row.status='OBSERVED';
 }catch(e){row.error=String(e.stack||e).slice(0,1800);await pg.screenshot({path:out+'/'+key+'-hold.png'}).catch(()=>{});console.log(key,row.error);}
 finally{await ctx.close();fs.writeFileSync(out+'/report.json',JSON.stringify(response));}
}
try{for(const key of keys)await run(key)}finally{await browser.close();if(server)await new Promise(r=>server.server.close(r));}
assert.ok(response.rows.length===keys.length&&response.rows.every(r=>r.status==='OBSERVED'));
