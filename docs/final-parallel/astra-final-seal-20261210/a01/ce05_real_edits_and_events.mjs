import assert from 'node:assert/strict';import fs from 'node:fs';import path from 'node:path';import {pathToFileURL} from 'node:url';import {createHash} from 'node:crypto';import {launchBrowser,startDistServer} from '../../../../scripts/visual-audit.mjs';
const pf=process.env.PF_PRODUCT,out='proof',H=b=>createHash("sha256").update(b).digest("hex");
const plan=JSON.parse(fs.readFileSync(process.env.A01+'/ce05_bound_33.json'));
assert.equal(plan.product,pf);
const cases=plan.rows.filter(q=>q.id.startsWith('em-capacitor-millikan/')).map(c=>({...c,file:'pupils/'+c.id.replace('/','--')+'.html'}));
assert.equal(cases.length,8);
for(const c of cases){const b=fs.readFileSync(c.file);assert.equal(H(b),c.sha256);assert.equal(b.length,c.bytes)}
const report={product:pf,source:process.env.GITHUB_SHA,web:H(fs.readFileSync("proof/pages.txt")),suite:process.env.SUITE,rows:[],natives:cases.map(t=>[t.id,t.sha256,t.bytes])};
assert.equal(report.web,"17687891871ce8d1a59508b4ab31c8e77ed05e15961b910621fd18bd00a8ef15");
const save=()=>fs.writeFileSync(out+'/proof.json',JSON.stringify(report));
const server=await startDistServer(),browser=await launchBrowser();
// Independent classroom oracle for the actual rendered states. Never call the plugin.
const ep=8.8541878128e-12,e=1.602176634e-19,G=9.8;
function near(x,y,unit=1,q=2e-7){assert.ok(Number.isFinite(x)&&Math.abs(x-y)<=q*Math.max(unit,Math.abs(y)),JSON.stringify({x,y,unit,q}))}
const initials={
 'open-switch-distance-invariant':[28,1,1,200,.4,'bottom','open-const-q'],
 'closed-switch-const-u':[16,.85,2.5,200,.5],
 'capacitor-reversed-polarity':[20,.3,2,-200,.4],
 'capacitor-reference-double-gap':[40,1,1,200,.25,'bottom','open-const-q'],
 'top-plate-grounded-potential':[24,1,1,200,.3,'top','open-const-q'],
 'millikan-oil-drop-balance':[20,1,1,200,.5,'bottom','closed-const-u',6],
 'millikan-free-fall':[20,1,1,0,.4,'bottom','closed-const-u',0],
 'millikan-rise-contact':[20,1,1,400,.4,'bottom','closed-const-u',0],
};
function starting(key){
 const [distanceMm,areaRatioS,dielectricEr,sourceVoltageU0,probeFracP,groundMode='bottom',switchMode='closed-const-u',stokesDrag]=initials[key];
 return {distanceMm,areaRatioS,dielectricEr,sourceVoltageU0,probeFracP,groundMode,switchMode,stokesDrag,dropChargeSteps:2,dropMassScale:1,dropStartFrac:.5,oilDropEnabled:stokesDrag!==undefined};
}
function truth(p,t){
 const d=p.distanceMm/1e3,S=.04*p.areaRatioS,k=ep*p.dielectricEr,open=p.switchMode==='open-const-q',Qref=ep*.04/.02*200;
 // Gauss-law route for the disconnected plate; no reversal via Q from the measured voltage.
 const E=open?-Qref/(k*S):-p.sourceVoltageU0/d,U=-E*d,Q=-E*k*S,C=k*S/d,B=p.groundMode==='bottom'?0:p.groundMode==='top'?-U:-U/2;
 const o={capacitancePF:C*1e12,chargeNC:Q*1e9,fieldEy:E,fieldE:Math.abs(E),voltageV:U,phiBottomV:B,phiTopV:B+U,phiPV:B-E*d*p.probeFracP,storedEnergyUJ:k*E*E*S*d/2*1e6};
 if(open)o.referenceChargeNC=Qref*1e9;
 if(p.oilDropEnabled){
  const q=-p.dropChargeSteps*e,m=2*e*10000/G*p.dropMassScale,a=q*E/m-G,b=p.stokesDrag;
  const v=b?-a*Math.expm1(-b*t)/b:a*t,dy=b?(a*t-v)/b:a*t*t/2;
  Object.assign(o,{dropHeightMm:(d*p.dropStartFrac+dy)*1e3,dropVyMmS:v*1e3,dropMassKg:m,dropChargeC:q,dropWeightN:m*G,dropElectricForceN:q*E,dropDragForceN:-b*m*v,dropAcceleration:a-b*v});
  if(b>0)o.terminalVelocityMmS=1000*a/b;
 }
 return o;
}
function verify(s,p){
 for(const k of ['distanceMm','areaRatioS','dielectricEr','sourceVoltageU0','groundMode','switchMode','oilDropEnabled'])assert.equal(s[k],p[k],k+' changed');
 const o=truth(p,s.t);
 for(const [k,v] of Object.entries(o))near(s[k],v,/ForceN|WeightN|MassKg|ChargeC/.test(k)?1e-20:1);
 assert.equal('referenceChargeNC'in s,p.switchMode==='open-const-q');
 assert.equal('dropHeightMm'in s,p.oilDropEnabled);
 if(p.oilDropEnabled){
   assert.equal(s.dropChargeSteps,p.dropChargeSteps);assert.ok(s.dropHeightMm>=0&&s.dropHeightMm<=p.distanceMm);
   const m=o.dropMassKg,v=s.dropVyMmS/1e3,dy=(s.dropHeightMm-p.distanceMm*p.dropStartFrac)/1e3;
   if(!p.stokesDrag)near((m*v*v/2+(m*G-o.dropChargeC*o.fieldEy)*dy)/m,0,1,1e-8);
 }
}
function collision(p){
 const a=truth(p,0).dropAcceleration;
 if(Math.abs(a)<1e-12)return null;
 const wall=a>0?p.distanceMm:0;
 if(!p.stokesDrag)return Math.sqrt(2*Math.abs(wall-p.distanceMm*p.dropStartFrac)/1000/Math.abs(a));
 let lo=0,hi=3;assert.ok((truth(p,hi).dropHeightMm-wall)*a>0);
 for(let i=0;i<70;i++){const mid=(lo+hi)/2; if((truth(p,mid).dropHeightMm-wall)*a>=0)hi=mid;else lo=mid;}
 return (lo+hi)/2;
}
async function measure(c,file,exercise){
 const name=c.id.split('/').pop(),p=starting(name),host=file?'file':'web',R={id:name,exercise,host,errors:[],screens:[],initial:null,actions:[],positions:[],traces:[]};report.rows.push(R);save();
 const ctx=await browser.newContext({viewport:{width:1729,height:863},hasTouch:file,locale:'zh-CN',offline:file,deviceScaleFactor:1,serviceWorkers:'block'}),page=await ctx.newPage();
 page.setDefaultTimeout(7000);page.on('pageerror',e=>R.errors.push(String(e)));page.on('request',r=>{if(/^https?:/.test(r.url())&&(file||!r.url().startsWith(server.origin+'/')))R.errors.push(r.url())});
 const g=k=>page.getByTestId(k),cv=g(file?'sf-canvas':'simulation-canvas'),sym=file?'sf-':'btn-',panel=k=>g((file?'sf-param-':'param-slider-')+k);
 const plot=file?'sf-uplot':'uplot-container',section=file?'sf-capacitor-readouts':'capacitor-readouts';
 const step=file?page.getByRole('button',{name:'单步',exact:true}):g('btn-step').first();
 const play=g(sym+'play-pause').first(),read=()=>cv.evaluate(el=>JSON.parse(el.dataset.capacitorRendered));
 const photo=async tag=>{const b=await page.screenshot(),hash=H(b);fs.writeFileSync('proof/'+hash+'.png',b);R.screens.push({tag,hash})};
 const settle=async()=>{await page.mouse.move(3,3);await page.evaluate(async()=>{await document.fonts.ready;for(let i=0;i<5;i++)await new Promise(requestAnimationFrame)})};
 const snapshot=async(tag,pars)=>{
   await settle();
   const state=await read();const rec={tag,state,tex:await page.locator('.katex annotation').allTextContents(),readouts:await g(section).first().textContent(),plot:await g(plot).first().evaluate(x=>({...x.dataset})),meter:await g(section).first().getAttribute('data-sample-time')};
   R.positions.push(rec);save();verify(state,pars);return state
 };
 const edit=async(key,value,group,a)=>{
  const before=await read(),button=g('direct-scalar-'+group),field=g('direct-scalar-value-'+key);
  const r={key,value,group,trigger:await button.boundingBox(),before};R.actions.push(r);save();
  assert.ok(await button.isVisible());await button.click();assert.equal(await button.getAttribute("aria-expanded"),"true");
  await field.scrollIntoViewIfNeeded();r.spec=await field.evaluate(el=>[el.type,+el.min,+el.max,+el.step,el.closest('form').querySelector('label').textContent]);
  assert.equal(r.spec[0],"number");assert.ok(r.spec[1]<=value&&r.spec[2]>=value);await field.fill(String(value));
  assert.ok(await field.evaluate(x=>x.validity.valid));
  await field.locator('xpath=ancestor::form[1]').locator('button[type="submit"]').click();
  await page.waitForFunction(([inputId,value,id])=>{
   const el=document.querySelector('[data-testid="'+inputId+'"]'),s=document.querySelector('[data-testid="'+id+'"]');
   return el&&+el.value===value&&s&&JSON.parse(s.dataset.capacitorRendered).t===0
  },[(file?'sf-param-':'param-slider-')+key,value,file?'sf-canvas':'simulation-canvas']);
  Object.assign(a,{[key]:value});r.after=await snapshot('apply '+key,a);r.sync=+await panel(key).inputValue();assert.equal(r.sync,value);assert.equal(await button.getAttribute("aria-expanded"),"false");
 };
 const px=async()=>cv.evaluate(el=>({box:el.getBoundingClientRect().toJSON(),v:JSON.parse(el.dataset.capacitorView)}));
 const drag=async(role,a)=>{
  const {box:b,v}=await px(),boxes=v.boxes,get=id=>boxes.find(x=>x.id===id),upper=get("top-plate"),lower=get("bottom-plate"),dot=get('probe-dot'),drop=get('drop-dot'),d=a.distanceMm,gap=lower.top-upper.bottom+4,ppm=(lower.right-lower.left-4)/3;
  let x,y,tx,ty,k,val;
  if(role==='probe'||role==='drop'){
   const o=role==='probe'?dot:drop;x=(o.left+o.right)/2;y=(o.top+o.bottom)/2;tx=x;ty=y-.15*gap;k=role==='probe'?'probeFracP':'dropStartFrac';val=+(a[k]+.15).toFixed(2)
  }else if(role==='area'){
   x=upper.left+2;y=upper.bottom-2;tx=x+(a.areaRatioS>.5?.3:-.3)*ppm;ty=y;k='areaRatioS';val=+(a.areaRatioS+(a.areaRatioS>.5?-.10:.10)).toFixed(2)
  }else{
   x=(lower.left+lower.right)/2-1.74*ppm;y=upper.bottom-2;tx=x;val=d===40?32:d+6;ty=y+(d-val)*gap/(2*d);k='distanceMm';
  }
  const map=(x,y)=>({x:b.x+x*b.width/v.width,y:b.y+y*b.height/v.height}),start=map(x,y),end=map(tx,ty),r={gesture:role,key:k,value:val,from:start,to:end,input:file?'touch':'mouse',before:await read()};R.actions.push(r);save();
  r.hit=await page.evaluate(v=>document.elementFromPoint(v.x,v.y)?.getAttribute("data-testid"),start);assert.equal(r.hit,file?'sf-canvas':'simulation-canvas');
  if(file){const cd=await ctx.newCDPSession(page);const push=(type,touchPoints)=>cd.send('Input.dispatchTouchEvent',{type,touchPoints});
   await push("touchStart",[start]);for(let i=1;i<=8;i++)await push("touchMove",[{x:start.x+(end.x-start.x)*i/8,y:start.y+(end.y-start.y)*i/8}]);await push("touchEnd",[]);await cd.detach()
  }else{await page.mouse.move(start.x,start.y);await page.mouse.down();await page.mouse.move(end.x,end.y,{steps:8});await page.mouse.up()}
  await settle();r.sync=+await panel(k).inputValue();r.after=await read();save();near(r.sync,val);a[k]=val;verify(r.after,a);
 };
 const animate=async(a,variant)=>{
  const clock=collision(a),sample={variant,params:{...a},clock};R.traces.push(sample);
  const speed=page.locator('select[aria-label*="倍速"],select[aria-label*="速度"]').first();
  if(await speed.count()&&await speed.isVisible()){
   const rates=await speed.locator('option').evaluateAll(nn=>nn.map(x=>x.value));
   if(rates.includes('0.1'))await speed.selectOption('0.1');sample.speed=await speed.inputValue();
  }
  const expand=g('btn-expand-oscilloscope');if(!file&&await expand.isVisible())await expand.click();
  await settle();sample.start=await read();assert.equal(sample.start.t,0);verify(sample.start,a);
  await cv.evaluate(el=>{
   const frames=window.capFrames=[];function observe(at){
     const state=JSON.parse(el.dataset.capacitorRendered);
     if(!frames.length||state.t>frames.at(-1).state.t)frames.push({at,state});
     window.capWatch=requestAnimationFrame(observe)
   }observe(performance.now());
  });
  await play.click();
  await page.waitForFunction(([id,go])=>{const s=JSON.parse(document.querySelector('[data-testid="'+id+'"]').dataset.capacitorRendered);return go?s.terminal===1:s.t>.27},[file?'sf-canvas':'simulation-canvas',clock!==null],{timeout:15000});
  if(clock===null)await play.click();
  sample.trace=await page.evaluate(()=>{cancelAnimationFrame(window.capWatch);return window.capFrames;});sample.end=await read();save();
  await page.waitForFunction(([id,ts,rt])=>{const get=k=>document.querySelector('[data-testid="'+k+'"]'),t=JSON.parse(get(id).dataset.capacitorRendered).t;return Math.abs(t-Number(get(ts)?.dataset.lastSampleT))<1e-9&&Math.abs(t-Number(get(rt)?.dataset.sampleTime))<1e-9},[file?'sf-canvas':'simulation-canvas',plot,section],{timeout:5200});
  const end=await snapshot(variant+' actual stop',a);sample.end=end;
  assert.ok(sample.trace.length>=3);assert.equal(sample.trace[0].state.t,0);
  for(let i=0;i<sample.trace.length;i++){const z=sample.trace[i];verify(z.state,a);if(i)assert.ok(z.at>=sample.trace[i-1].at&&z.state.t>sample.trace[i-1].state.t)}
  if(clock===null){near(end.dropHeightMm,a.distanceMm*a.dropStartFrac);near(end.dropVyMmS,0);assert.equal(end.terminal,0)}
  else{
    near(end.t,clock,1,1e-7);assert.equal(end.terminal,1);assert.equal(end.dropContact,Math.sign(truth(a,0).dropAcceleration));
    assert.ok(sample.trace.some(z=>z.state.t>0&&!z.state.terminal&&z.state.t<clock),'no resolved interior time');
    if(!await step.isDisabled()){await step.click();await settle();assert.deepEqual(await read(),end);sample.cannotAdvance="terminal state unchanged by an actual single step"}else sample.cannotAdvance="native step disabled at contact";
  }
  await photo(variant+' terminal or pause');save()
 };
 try{
  if(file){await page.goto(pathToFileURL(path.resolve(c.file)).href);await g('singlefile-shell').waitFor();assert.equal(await page.evaluate(()=>navigator.onLine),false);if(await g('sf-parameter-panel').getAttribute('hidden')!==null)await g('sf-toggle-parameters').click()}
  else{await page.goto(server.origin+'/PhysForge/?model=em-capacitor-millikan&preset='+name);await page.waitForFunction(()=>document.querySelector('[data-testid=app-shell]')?.dataset.modelId==='em-capacitor-millikan');if(!await g('preset-select').isVisible())await g('rail-btn-parameters').click();assert.equal(await g('preset-select').inputValue(),name)}
  await cv.waitFor();await settle();R.initial=await snapshot('stock',p);assert.equal(R.initial.t,0);assert.ok(R.initial.capacitancePF>0);const a={...p};
  if(exercise==='apply'){
   await edit('dielectricEr',p.dielectricEr+.5,'capacitor-dielectric',a);
   const open=p.switchMode==='open-const-q';
   if(open){near(R.actions[0].after.chargeNC,R.initial.chargeNC);assert.notEqual(R.actions[0].after.voltageV,R.initial.voltageV)}
   else{near(R.actions[0].after.voltageV,R.initial.voltageV);await edit('sourceVoltageU0',p.sourceVoltageU0===400?380:p.sourceVoltageU0+20,'capacitor-source-u0',a)}
   if(a.oilDropEnabled){for(const [k,v]of [['dropChargeSteps',3],['dropMassScale',1.2],['stokesDrag',p.stokesDrag?4:7]])await edit(k,v,'millikan-drop-properties',a);
    await step.click();const s=await snapshot('single step after n,m,beta',a);assert.ok(s.t>0)
   }
   await photo('applied local fields')
  }else if(exercise==='spatial'){
   await drag('probe',a);near(R.initial.fieldEy,R.actions[0].after.fieldEy);near(R.initial.chargeNC,R.actions[0].after.chargeNC);
   if(a.oilDropEnabled)await drag('drop',a);
   await drag('gap',a);await drag('area',a);await snapshot('pointer geometry and probe',a);await photo('pointer')
  }else if(exercise==='movie'){
   await animate(a,"stock")
  }else if(exercise==='viscous'){
   if(name==='millikan-oil-drop-balance')await edit('sourceVoltageU0',180,'capacitor-source-u0',a);else await edit('stokesDrag',7,'millikan-drop-properties',a);
   await animate(a,"damped")
  }else throw Error('unknown case');
  assert.deepEqual(R.errors,[]);R.status='observed'
 }catch(e){R.error=String(e.stack||e);await photo('failure').catch(()=>{});R.status='negative'}finally{save();await ctx.close()}
}
try{
 for(const [i,c]of cases.entries()){
  if(process.env.SUITE==='direct'){for(const file of [false,true])for(const s of ['apply','spatial'])await measure(c,file,s)}
  else if(process.env.SUITE==='motion'&&c.id.includes('/millikan-'))for(const file of [false,true])for(const s of ['movie','viscous'])await measure(c,file,s);
 }
 assert.equal(report.rows.length,process.env.SUITE==='direct'?32:12);assert.ok(report.rows.every(q=>q.status==='observed'),JSON.stringify(report.rows.filter(q=>q.error).map(x=>[x.id,x.host,x.exercise,x.error.slice(0,250)])));
}finally{save();await browser.close();await new Promise(ok=>server.server.close(ok))}
