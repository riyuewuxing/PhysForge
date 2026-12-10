import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {spawnSync} from 'node:child_process';
import {pathToFileURL} from 'node:url';
import {launchBrowser,startDistServer} from '../../../../scripts/visual-audit.mjs';
const ROOT=path.resolve('artifacts/p01-x02'),MODEL='exp-electrical-error-lab';
const spec={'emf-voltmeter-across-source':'emf-inner-outer','half-bias-rg-bias':'half-bias-rg','bulb-divider-vs-limit':'bulb-iv-curve','caliper-micrometer-drill':'caliper-micrometer'};
const h=b=>createHash('sha256').update(b).digest('hex');
const report={source:process.env.P01_VERIFIED_BUILD_SHA,validationSource:process.env.GITHUB_SHA,product:process.env.P01_X02_PRODUCT,run:process.env.GITHUB_RUN_ID,status:'HOLD',exports:[],rows:[]};
fs.mkdirSync(ROOT,{recursive:true});const save=()=>fs.writeFileSync(path.join(ROOT,'report.json'),JSON.stringify(report,null,2)+'\n');
const near=(a,b,t=1e-8)=>assert.ok(Number.isFinite(a)&&Number.isFinite(b)&&Math.abs(a-b)<=t*Math.max(1,Math.abs(b)),JSON.stringify({actual:a,expected:b,tolerance:t}));
function canvasProbe(){
  const proto=CanvasRenderingContext2D.prototype,frames=new WeakMap(),fill=proto.fillRect,write=proto.fillText;
  const target=c=>['simulation-canvas','sf-canvas'].includes(c.canvas.dataset.testid);
  proto.fillRect=function(...args){
    if(target(this)&&args[0]===0&&args[1]===0){
      const t=this.getTransform();
      if(t.b===0&&t.c===0&&Math.abs(t.e)<1&&Math.abs(t.f)<1&&args[2]*t.a>=this.canvas.width-1&&args[3]*t.d>=this.canvas.height-1)frames.set(this,[]);
    }
    return Reflect.apply(fill,this,args);
  };
  proto.fillText=function(...args){
    if(target(this)){
      const m=this.getTransform(),metrics=this.measureText(String(args[0])),list=frames.get(this)??[];
      frames.set(this,list);
      if(list.length<600&&metrics.width>0){
        const scale=Math.min(1,Number.isFinite(args[3])?args[3]/Math.max(1,metrics.width):1);
        list.push({text:String(args[0]),font:this.font,color:this.fillStyle,
          left:(args[1]-metrics.actualBoundingBoxLeft*scale)*m.a+m.e,
          right:(args[1]+metrics.actualBoundingBoxRight*scale)*m.a+m.e,
          top:(args[2]-metrics.actualBoundingBoxAscent)*m.d+m.f,
          bottom:(args[2]+metrics.actualBoundingBoxDescent)*m.d+m.f});
      }
    }
    return Reflect.apply(write,this,args);
  };
  window.p04CanvasInk=(el)=>{
    const r=el.getBoundingClientRect(),sx=r.width/el.width,sy=r.height/el.height;
    return (frames.get(el.getContext('2d'))??[]).map(x=>({...x,left:r.left+x.left*sx,right:r.left+x.right*sx,
      top:r.top+x.top*sy,bottom:r.top+x.bottom*sy,fontPx:Number(x.font.match(/([0-9.]+)px/)?.[1]??0)}));
  };
}
const testId=(page,id)=>page.getByTestId(id);
const marker=(page,id='simulation-canvas')=>testId(page,id).evaluate((el,key)=>JSON.parse(el.dataset[key]??'null'), 'electricalErrorRendered');
const settle=page=>page.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);});
async function choose(page,id){
  const select=testId(page,'preset-select');
  if(!await select.isVisible()){
    await testId(page,'btn-tools-menu').click();
    await testId(page,'btn-tools-parameter-panel').click();
  }
  await select.selectOption(id);
  const expectedMode={'emf-voltmeter-across-source':'emf-inner-outer','half-bias-rg-bias':'half-bias-rg','bulb-divider-vs-limit':'bulb-iv-curve','caliper-micrometer-drill':'caliper-micrometer'}[id];
  await page.waitForFunction((mode)=>JSON.parse(document.querySelector('[data-testid="simulation-canvas"]')?.dataset.electricalErrorRendered??'null')?.mode===mode,expectedMode);
  await settle(page);
  assert.equal(await select.inputValue(),id);
}
async function setControl(page,key,value,offline=false){
  if(!offline&&!await testId(page,'preset-select').isVisible()){
    await testId(page,'btn-tools-menu').click();
    await testId(page,'btn-tools-parameter-panel').click();
  }
  const control=offline?testId(page,'sf-param-'+key):page.locator('#param-'+key);
  if(!offline){
    const details=control.locator('xpath=ancestor::details[1]');
    if(await details.count()&&!await details.evaluate(el=>el.open))await details.locator('summary').click();
    await control.waitFor({state:'visible'});
  }
  if(typeof value==='number'){
    await control.fill(String(value));
    near(Number(await control.inputValue()),value);
  }else{
    await control.selectOption(value);
    assert.equal(await control.inputValue(),value);
  }
  await settle(page);
}
function checkEmf(s){
  assert.ok(s.emf.uiCurve.length>1);
  const outer=s.emfWiring==='voltmeter-across-source';
  near(s.emf.eFittedV,outer?s.E*s.rV/(s.rV+s.r):s.E);
  near(s.emf.rFittedOhm,outer?s.r*s.rV/(s.r+s.rV):s.r+s.rA);
  for(const {voltageV:U,currentA:I} of s.emf.uiCurve)near(U,outer?s.E-s.r*(I+U/s.rV):s.E-(s.r+s.rA)*I);
  return {wiring:s.emfWiring,true:[s.E,s.r],measured:[s.emf.eFittedV,s.emf.rFittedOhm],curvePoints:s.emf.uiCurve.length};
}
function checkHalf(s){
  const {rgMeasuredOhm:rg,rSeriesR1Ohm:r1,rgTrueOhm:r0}=s.half;
  near(rg,r0*r1/(r0+r1));
  assert.ok(rg<r0);
  return {r1Ohm:r1,rgTrueOhm:r0,rgMeasuredOhm:rg,biasRelativeError:s.half.biasRelativeErr};
}
function checkBulb(s){
  const {voltageV:U,currentA:I,tap}=s.bulb;
  near(I,.14*U*(U+1e-6)**(-.38),1e-7);
  if(s.bulbWiring==='voltage-divider')near((s.E-U)/((1-tap)*s.R)-U/(tap*s.R),I,1e-6);
  else near(s.E-U,I*(1-tap)*s.R,1e-6);
  return {wiring:s.bulbWiring,voltageV:U,currentA:I,powerW:U*I,curveSamples:s.bulbCurve.length};
}
function xcheck(s){
  if(s.mode==='emf-inner-outer') return checkEmf(s);
  if(s.mode==='half-bias-rg') return checkHalf(s);
  if(s.mode==='bulb-iv-curve') return checkBulb(s);
  const umV=Math.round(s.targetV*1000),umM=Math.round(s.targetM*1000),ticksV=Math.floor((umV*s.N+500)/1000),ticksM=Math.floor((umM+5)/10);
  const a=s.instrument; near(a.vernierReadoutMm,ticksV/s.N); near(a.microReadoutMm,ticksM/100); assert.equal(a.vernierMainMm,Math.floor(ticksV/s.N)); assert.equal(a.vernierCoincidentIndex,ticksV%s.N); assert.equal(a.microFixedHalfMmCount,Math.floor(ticksM/50)); assert.equal(a.microThimbleDiv,ticksM%50);near(a.vernierQuantErrorMm,Math.abs(s.targetV-ticksV/s.N));near(a.microQuantErrorMm,Math.abs(s.targetM-ticksM/100));
  return {targetMm:[s.targetV,s.targetM],tick:[ticksV,ticksM],N:s.N,readout:[a.vernierReadoutMm,a.microReadoutMm],indices:[a.vernierCoincidentIndex,a.microThimbleDiv]};
}
async function main(){
 const site=await startDistServer(),browser=await launchBrowser();report.browser=browser.version();
 try{
 for(const [preset,mode] of Object.entries(spec)){
  const html=path.join(ROOT,preset+'.html'),l=spawnSync(process.execPath,['apps/singlefile-exporter/export.mjs','--model',MODEL,'--preset',preset,'--out',html],{encoding:'utf8',timeout:180000,maxBuffer:8*1024*1024});
  assert.ok(l.status===0&&!l.error,String(l.error||l.stderr||l.stdout).slice(-2000));const b=fs.readFileSync(html);assert.ok(b.length<2500000);report.exports.push({file:path.basename(html),bytes:b.length,sha256:h(b)});
  for(const offline of [false,true]){
   const host=offline?'file':'web',id=offline?'sf-canvas':'simulation-canvas',row={preset,host,status:'HOLD',observations:[],nativeTransitions:[],screenshots:[],errors:[]};report.rows.push(row);
   const c=await browser.newContext({viewport:{width:1440,height:900},deviceScaleFactor:1,offline,serviceWorkers:'block',locale:'zh-CN'}),p=await c.newPage();p.setDefaultTimeout(8000);await p.addInitScript(canvasProbe);
   p.on('pageerror',e=>row.errors.push(e.message));p.on('request',q=>{if(/^https?:/.test(q.url())&&(offline||!q.url().startsWith(site.origin+'/')))row.errors.push(q.url())});
   const shot=async t=>{await settle(p);let file=preset+'-'+host+'-'+t+'.png';let b=await p.screenshot({path:path.join(ROOT,file)});row.screenshots.push({file,bytes:b.length,sha256:h(b)});};
   try{
    await p.goto(offline?pathToFileURL(html).href:site.origin+'/PhysForge/?model='+MODEL+'&preset='+preset);if(!offline){await p.waitForFunction(m=>document.querySelector('[data-testid=app-shell]')?.dataset.modelId===m,MODEL);await choose(p,preset);}
    await p.waitForFunction(({id,mode})=>JSON.parse(document.querySelector('[data-testid="'+id+'"]')?.dataset.electricalErrorRendered||'null')?.mode===mode,{id,mode});await settle(p);
    const read=()=>marker(p,id),start=await read();assert.equal(start.t,0);row.observations.push(xcheck(start));await shot('authored');
    if(mode==='emf-inner-outer'){
      const ink=await p.getByTestId(id).evaluate(el=>window.p04CanvasInk(el).map(v=>v.text));
      assert.ok(ink.includes('模拟拟合')&&!ink.includes('实测拟合'),'actual source-curve caption cannot call synthetic data a real measurement: '+ink.join('|')); row.legend=ink.filter(t=>['理想参照','模拟拟合','MNA 测点'].includes(t));
    }
    if(mode==='caliper-micrometer'){
      if(offline&&await p.getByTestId('sf-toggle-parameters').getAttribute('aria-expanded')!=='true')await p.getByTestId('sf-toggle-parameters').click();
      const controls=(k,v)=>setControl(p,k,v,offline);
      for(const [N,mmV,mmM] of [[10,.149,.144],[10,.15,.145],[10,.151,.146],[20,.075,.235],[50,.29,.495],[50,23.46,5.73]]){
        await controls('vernierDivisions',String(N));await controls('targetVernierMm',mmV);await controls('targetMicrometerMm',mmM);
        await p.waitForFunction(({id,N,mmV,mmM})=>{const d=JSON.parse(document.querySelector('[data-testid="'+id+'"]')?.dataset.electricalErrorRendered||'null');return d?.N===N&&Math.abs(d.targetV-mmV)<1e-10&&Math.abs(d.targetM-mmM)<1e-10;},{id,N,mmV,mmM});const ss=await read();assert.equal(ss.t,0);const outcome=xcheck(ss);row.nativeTransitions.push(outcome);if(mmV===.15||mmV===.29)await shot('half-division-'+N);
      }
    }
    // These four classroom experiments have an algebraic equilibrium at held controls.
    // Check actual Play/Pause and several rendered frames without inventing a trajectory.
    const play=p.getByTestId(offline?'sf-play-pause':'btn-play-pause').first();await play.click();
    await p.waitForFunction(id=>JSON.parse(document.querySelector('[data-testid="'+id+'"]')?.dataset.electricalErrorRendered||'null')?.t>0.05,id);
    const samples=await p.getByTestId(id).evaluate(async el=>{const a=[];for(let i=0;i<8;i++){await new Promise(requestAnimationFrame);const d=JSON.parse(el.dataset.electricalErrorRendered);a.push(d);}return a;});
    await play.click();await settle(p);const paused=await read();await settle(p);assert.equal((await read()).t,paused.t);
    assert.ok(samples.at(-1).t>samples[0].t,'real visible clock progressed');let t=-1;const ref=JSON.stringify(row.observations[0]);for(const v of samples){assert.ok(v.t>=t);t=v.t;assert.equal(JSON.stringify(xcheck(v)),ref,'algebraic classroom readings drifted');}
    row.heldClock=samples.map(v=>v.t);row.paused=paused.t;assert.deepEqual(row.errors,[]);row.status='PASS_MODEL_LOCAL';
   }catch(e){row.error=String(e.stack||e);await shot('HOLD').catch(()=>{});}finally{await c.close();save();}
  }
 }
 }finally{await browser.close();await new Promise(r=>site.server.close(r));}
 report.status=report.rows.length===8&&report.rows.every(r=>r.status==='PASS_MODEL_LOCAL')?'PASS_MODEL_LOCAL':'HOLD';save();
 console.log(JSON.stringify(report.rows.map(({preset,host,status,error,nativeTransitions})=>({preset,host,status,error,nativeTransitions}))));if(report.status!=='PASS_MODEL_LOCAL')process.exitCode=1;
}
main().catch(e=>{report.fatal=String(e.stack||e);save();console.error(e);process.exitCode=1;});
