import assert from 'node:assert/strict';import fs from 'node:fs';import {createHash} from 'node:crypto';
import{launchBrowser,startDistServer}from '../../../../scripts/visual-audit.mjs';
const W=Number(process.env.PF_WIDTH),H=({1024:571,1280:720,1729:863,1920:1080,2560:1440,3840:2160})[W],host='web',offline=false;
const sha=x=>createHash('sha256').update(x).digest('hex'),out='evidence/direct',base=sha(fs.readFileSync(out+'/bound-files.txt'));
assert.ok(H);assert.equal(base,'2c44c8da49df76292b013d4b98a594b659aeb00392f0b0e3fac50c66f5e782c6');
const model='thermo-cycles-kinetic-md',keys=["carnot-ideal-cycle","carnot-crossed-reservoirs","rect-pv-thermo-cycle","rect-pv-wide"];
const rep={source:process.env.GITHUB_SHA,product:process.env.PF_PRODUCT,base,W,H,images:[],rows:[],scope:'Real compiled studio. Paired initial presentation is already measured separately. No injected styles or model parameters; genuine user input only.'};const server=await startDistServer(),browser=await launchBrowser();let theme;
const near=(a,b,t,label)=>assert.ok(Number.isFinite(a)&&Number.isFinite(b)&&Math.abs(a-b)<=t,label+': '+a+' vs '+b+' (±'+t+')');
function staticOracle(q,type){
  assert.equal(q.t,0);assert.equal(q.outerTime,0);assert.equal(q.pollenCount,0);assert.deepEqual(q.gasSpeeds,[]);
  const c=q.cycle;
  if(type==='invalid'){
    assert.equal(q.mode,'cycle-carnot');assert.equal(q.cycleValid,0);assert.ok(q.tHotK===400||q.tHotK===450);assert.equal(q.tColdK,450);
    assert.ok(!Object.hasOwn(q,'efficiencyPct')&&!Object.hasOwn(q,'sumWJ'));assert.equal(c.segments.length,0);
    return {valid:false,noEfficiency:true,request:[q.tHotK,q.tColdK]};
  }
  assert.equal(q.cycleValid,1);assert.equal(c.segments.length,4);
  const n=q.molesN,R=8.31446261815324,r=q.compressionRatioV2OverV1,C=q.tColdK,H=q.tHotK,rp=q.rectPressureRatio;
  const expectedWork=type==='carnot'?n*R*(H-C)*Math.log(r):n*R*C*(rp-1)*(r-1);
  const expectedMax=type==='carnot'?H:C*rp*r;
  near(q.minTemperatureK,C,1e-8,'min T');near(q.maxTemperatureK,expectedMax,1e-8,'max T');
  near(q.sumWJ,expectedWork,1e-8,'cycle work');near(q.sumQJ,q.sumWJ,1e-8,'cycle Q=W');near(q.sumDuJ,0,1e-10,'cycle dU');
  near(q.carnotEfficiencyPct,100*(1-C/expectedMax),1e-8,'temperature bound');
  c.segments.forEach((seg,i)=>{
    near(seg.qJ-seg.wJ,seg.duJ,1e-8,'segment first law');
    const first=seg.points[0],last=seg.points.at(-1),next=c.segments[(i+1)%4].points[0];
    near(last.vL,next.vL,1e-8,'closed segment V');near(last.pKPa,next.pKPa,1e-8,'closed segment p');
    near(seg.duJ,1.5*(last.vL*last.pKPa-first.vL*first.pKPa),1e-8,'monatomic segment dU from endpoints');
    if(type==='carnot'){
      const exponent=i%2===0?1:5/3,norm=first.pKPa*first.vL**exponent;
      for(const p of seg.points)near(p.pKPa*p.vL**exponent,norm,Math.max(1,norm)*1e-10,'entire reversible PV curve');
    }
  });
  if(type==='carnot')near(q.efficiencyPct,100*(1-C/H),1e-8,'Carnot efficiency');
  else assert.ok(q.efficiencyPct<q.carnotEfficiencyPct);
  return {valid:true,W:q.sumWJ,Q:q.sumQJ,dU:q.sumDuJ,eta:q.efficiencyPct,minK:q.minTemperatureK,maxK:q.maxTemperatureK,segments:c.segments.length};
}
function handleWorld(tHotK, tColdK, validMapping = tHotK > tColdK) {
  if (validMapping) return { x: -1.85 + (tHotK - 400) / 500 * 1.6, y: -1.66 };
  return { x: -1.5 + 3 * tHotK / 1000, y: 0.54 };
}

async function witness(row){const {model,key,measurement}=row,ctx=await browser.newContext({offline,locale:'zh-CN',viewport:{width:W,height:H},deviceScaleFactor:1,hasTouch:false,serviceWorkers:'block'}),p=await ctx.newPage(),q={model,key,status:'HOLD',errors:[],images:[]};p.setDefaultTimeout(13000);p.on('pageerror',e=>q.errors.push(e.message));p.on('request',req=>{if(/^https?:/.test(req.url())&&(offline||!req.url().startsWith(server.origin+'/')))q.errors.push('unexpected HTTP:'+req.url());});const b=x=>p.getByTestId(x),cv=b(offline?'sf-canvas':'simulation-canvas');const shot=async role=>{const name=key+'-'+role+'.png',buf=await p.screenshot({path:out+'/'+name,timeout:18000});const meta={name,sha256:sha(buf),bytes:buf.length,role};rep.images.push(meta);q.images.push(meta)};const state=()=>cv.evaluate((el,k)=>{if(!k)return null;const a=JSON.parse(el.dataset[k]||'null');return a&&{t:a.t,mode:a.mode||a.template||a.scenario||null};},measurement);
async function surface(role){const res=await cv.evaluate(el=>{const y=el.getBoundingClientRect(),dx=el.width,dy=el.height,t=document.createElement('canvas');t.width=96;t.height=56;const ct=t.getContext('2d',{willReadFrequently:true});ct.drawImage(el,0,0,t.width,t.height);const ar=ct.getImageData(0,0,t.width,t.height).data;const cols=new Set();let opaque=0;for(let i=0;i<ar.length;i+=4){cols.add((ar[i]<<16)|(ar[i+1]<<8)|ar[i+2]);if(ar[i+3]>64)opaque++;}return {x:y.x,y:y.y,w:y.width,h:y.height,width:dx,height:dy,viewport:[innerWidth,innerHeight],dpr:devicePixelRatio,colors:cols.size,opaque};});assert.deepEqual(res.viewport,[W,H]);assert.equal(res.dpr,1);assert.ok(res.w>240&&res.h>175&&res.x>=-1&&res.y>=-1&&res.x+res.w<=W+1&&res.y+res.h<=H+1,role+' owner surface '+JSON.stringify(res));assert.ok(res.colors>8&&res.opaque>0,role+' actual native scene must contain independent drawn marks rather than only a canvas rectangle: '+JSON.stringify(res));return res;}
const stable=()=>p.evaluate(async()=>{await document.fonts.ready;await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));});try{
 await p.goto(server.origin+'/PhysForge/?model='+model+'&preset='+key);await p.waitForFunction(m=>document.querySelector('[data-testid=app-shell]')?.dataset.modelId===m,model);if(!await b('preset-select').isVisible())await b('rail-btn-parameters').click();assert.equal(await b('preset-select').inputValue(),key);
 await cv.waitFor({state:'visible'});await p.waitForFunction(()=>JSON.parse(document.querySelector('[data-testid=simulation-canvas]')?.dataset.thermalRendered||'null')?.t===0);
 if(theme==='projector'){if(!await b('btn-theme').isVisible())await b('btn-tools-menu').click();await b('btn-theme').click();if(await b('tools-menu').isVisible())await b('btn-tools-menu').click();await p.waitForFunction(()=>document.documentElement.dataset.theme==='projector');}
 const settle=async()=>{await stable();await p.evaluate(async()=>{await document.fonts.ready;for(let i=0;i<7;i++)await new Promise(requestAnimationFrame);});};await settle();q.theme=theme;q.initial=await state();q.studio=await surface('studio');
 const raw=()=>cv.evaluate(e=>JSON.parse(e.dataset.thermalRendered));const initial=await raw();q.initial=initial;
 const kind=state=>state.mode==='cycle-rect-pv'?'rect':state.tHotK>state.tColdK?'carnot':'invalid';
 assert.equal(kind(initial),key==='carnot-crossed-reservoirs'?'invalid':key==='carnot-ideal-cycle'?'carnot':'rect');
 if(kind(initial)==='invalid')assert.equal(initial.tHotK,400);
 const solve=state=>{const v=staticOracle(state,kind(state));
  if(kind(state)==='rect'){
    const n=state.molesN,r=state.compressionRatioV2OverV1,g=state.rectPressureRatio,C=state.tColdK;
    const Qin=n*8.31446261815324*C*(1.5*(g-1)+2.5*g*(r-1));near(v.eta,100*v.W/Qin,1e-8,'rectangular engine efficiency from independent ideal-gas heat capacities');
  }return v;
 };
 q.oracle=solve(initial);await shot(theme+'-studio');
 const pixels=sha(await cv.screenshot());await p.waitForTimeout(370);assert.deepEqual(initial,await raw());assert.equal(sha(await cv.screenshot()),pixels);
 assert.ok(await b('btn-play-pause').isDisabled()&&await b('btn-step').isDisabled()&&await p.getByRole('combobox',{name:'播放倍速',exact:true}).isDisabled());
 const group=b('direct-scalar-'+(kind(initial)==='rect'?'rect':'carnot')+'-cycle-scalars');assert.ok(await group.isVisible());q.contact=await group.boundingBox();
 q.under=await group.evaluate(async h=>{const l=h.getBoundingClientRect(),e=document.querySelector('[data-testid="simulation-canvas"]'),r=e.getBoundingClientRect(),selected=document.elementFromPoint(l.x+l.width/2,l.y+l.height/2);return {clickable:selected===h||h.contains(selected),bounds:[l.x,l.y,l.width,l.height],canvas:[r.x,r.y,r.width,r.height]}});assert.ok(q.under.clickable);
 q.revisions=[];
 if(kind(initial)==='rect'){
  await group.click();const inp=b('direct-scalar-value-molesN');await inp.waitFor({state:'visible'});q.editor=await inp.boundingBox();const target=initial.molesN===1.5?2:1.5;
  await inp.fill(String(target));await inp.locator('xpath=ancestor::form').getByRole('button',{name:'应用',exact:true}).click();
  await p.waitForFunction(x=>JSON.parse(document.querySelector('[data-testid="simulation-canvas"]').dataset.thermalRendered).molesN===x,target);await settle();
  const updated=await raw(),sol=solve(updated);near(sol.W,q.oracle.W*target/initial.molesN,1e-8,'work proportional to amount');near(sol.eta,q.oracle.eta,1e-8,'efficiency cancels n');
  q.revisions.push({kind:'owner local amount',target,sol,updated});await shot(theme+'-edited');
 }else{
  const sequence=kind(initial)==='invalid'?[450,500]:[700];
  for(const target of sequence){
   const st=await raw();const [vp,d,box]=await cv.evaluate(e=>{const b=e.getBoundingClientRect();return [JSON.parse(e.dataset.thermalDirectViewport),JSON.parse(e.dataset.thermalDirectTargets),[b.x,b.y]]});const a=d.handles.find(h=>h.id==='carnot-t-hot');
   assert.ok(a&&d.time===0&&!d.playing&&!d.scrub&&!d.masked);const wp=handleWorld(target,st.tColdK,st.tHotK>st.tColdK),ppm=.24*Math.min(vp.width,vp.height)*vp.scale;const from=[box[0]+a.screen.x,box[1]+a.screen.y],to=[box[0]+vp.width*.45+vp.offsetX+wp.x*ppm,box[1]+vp.height*.5+vp.offsetY-wp.y*ppm];
   assert.ok(await p.evaluate(x=>document.elementFromPoint(...x)?.dataset.testid==='simulation-canvas',from),'real reservoir control occluded');
   await p.mouse.move(...from);await p.waitForFunction(()=>document.querySelector('[data-testid=simulation-canvas]').style.cursor==='pointer');await p.mouse.down();await p.mouse.move(...to);await p.mouse.up();
   await p.waitForFunction(x=>JSON.parse(document.querySelector('[data-testid=simulation-canvas]').dataset.thermalRendered).tHotK===x,target);await settle();const updated=await raw();const sol=solve(updated);
   if(target===450)assert.ok(!sol.valid&&sol.noEfficiency);if(target===500)near(sol.eta,10,1e-8,'valid boundary at 500/450');
   q.revisions.push({kind:'reservoir handle',target,from,to,sol,updated});await shot(theme+'-to-'+target);
  }
 }
 await b('btn-reset').click();await settle();const held=await raw();assert.equal(held.t,0);assert.equal(held.outerTime,0);q.afterReset=solve(held);assert.deepEqual(q.afterReset,q.revisions.at(-1).sol,'ordinary reset keeps chosen physical inputs');
 await p.reload();await p.waitForFunction(k=>JSON.parse(document.querySelector('[data-testid=simulation-canvas]')?.dataset.thermalRendered||'null')?.mode===k,initial.mode);await settle();const rebound=await raw();assert.deepEqual(rebound,initial,'explicit URL must restore original classroom state');q.reloaded=true;
 assert.deepEqual(q.errors,[]);q.status='PRESENTED_AND_RESTORED_SCIENCE';
 }catch(e){q.failure=String(e.stack||e);await shot(theme+'-HOLD').catch(()=>{})}finally{await ctx.close();rep.rows.push(q);fs.writeFileSync(out+'/report.json',JSON.stringify(rep,null,2))}}
try{for(const key of keys)for(theme of ['chalkboard','projector'])await witness({model,key,measurement:'thermalRendered'});assert.ok(rep.rows.length===8&&rep.rows.every(x=>!x.failure),'hold studio input or physical differences');}finally{await browser.close();await new Promise(ok=>server.server.close(ok));}