import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import fs from 'node:fs';import path from 'node:path';import { createHash } from 'node:crypto';
const origin='http://127.0.0.1:4173',base='/PhysForge/',out='evidence/gold';fs.mkdirSync(out,{recursive:true});
const cases={E04:['em-induction-double-rod','single-rod-battery-drive','01_workbench_em'],B3:['builder-optics-ray','tir-water-air','02_optics_clean'],B2:['builder-circuit-mna','divider-lamp-measurement','03_circuit_mna'],E10:['em-3d-magnetic-fields','finite-solenoid-3d','04_fullscreen_3d']};
const hash=b=>createHash('sha256').update(b).digest('hex'), browser=await chromium.launch({channel:'chrome',headless:true});
const report={product:process.env.PF_PRODUCT,runner:process.env.GITHUB_SHA,entry:process.env.PF_ENTRY,viewport:[1024,571],dpr:1,browser:browser.version(),rows:[],formalGold:0};
const save=()=>fs.writeFileSync(out+'/result.json',JSON.stringify(report,null,2)+'\n');
for(const [id,[model,preset,stem]] of Object.entries(cases).filter(([k])=>k==='E10')){
 const row={id,model,preset,reference:stem+'.png',rendered:false,network:[],errors:[],inputActions:[],drawings:[]};report.rows.push(row);
 const ctx=await browser.newContext({viewport:{width:1024,height:571},deviceScaleFactor:1,locale:'zh-CN',serviceWorkers:'block'}),pg=await ctx.newPage();
 const t=n=>pg.getByTestId(n);pg.setDefaultTimeout(7500);
 try{
  await ctx.route('**/*',req=>{const u=new URL(req.request().url());if((['https:','http:'].includes(u.protocol)&&u.origin!==origin)||u.pathname.includes('stse-em-launch-regen-brake')){row.network.push(u.origin+u.pathname);return req.abort()}return req.continue()});
  pg.on('pageerror',e=>row.errors.push(e.message));
  await pg.goto(origin+base+'?model='+model+'&preset='+preset,{waitUntil:'networkidle'});
  await pg.waitForFunction(m=>document.querySelector('[data-testid=app-shell]')?.dataset.modelId===m,model);
  const panel=t('right-control-panel');if(!await panel.isVisible())await t('rail-btn-parameters').click();
  assert.equal(await t('preset-select').inputValue(),preset);
  assert.equal(new URL(await pg.locator('script[type="module"][src]').first().getAttribute('src'),pg.url()).pathname,report.entry);
  if(id==='B2'){
   for(const [key,v] of [['internalR',1.5],['sliderR',10.5]]){
    const sl=t('param-slider-'+key),start=Number(await sl.inputValue()),step=Number(await sl.getAttribute('step'));
    const n=(v-start)/step;assert.ok(Math.abs(n-Math.round(n))<1e-7&&Math.abs(n)<=10);
    for(let j=0;j<Math.abs(Math.round(n));j++)await sl.press(n>0?'ArrowRight':'ArrowLeft');
    assert.equal(Number(await sl.inputValue()),v);row.inputActions.push({key,start,actual:v,step});
   }
  }
  if(id==='B3'){
   const sum=panel.locator('summary').filter({hasText:'更多参数与图层'}).first(), check=panel.getByRole('checkbox',{name:/连续扫描入射角/});
   if(!await check.isVisible())await sum.click();
   assert.ok(await check.isChecked(),'stock sweep expected on');await check.uncheck();assert.ok(!await check.isChecked());
   row.inputActions.push({key:'animateSweep',start:true,actual:false,why:'Reference is fixed at 35 deg with transmitted ray at t=1.42; auto sweep is a different physical state.'});
   if(await sum.evaluate(n=>n.parentElement.open))await sum.click();
   await panel.hover();await pg.mouse.wheel(0,-1600);await t('topbar').hover();
   assert.equal(Number(await t('param-slider-incidentAngleDeg').inputValue()),35);
  }
  const getTime=async()=>Number((await t('topbar-transport').evaluate(e=>e.previousElementSibling?.textContent)).match(/t\s*=\s*([\d.]+)\s*s/)?.[1]);
  // Use the actual step button, not DOM writes or a wall-time sleep. Rendering can be slow; physics time must not differ.
  const target=1.42;let n=0,last=await getTime();assert.ok(Number.isFinite(last));
  if(id!=='E10'){
   const step=t('topbar').getByTestId('btn-step');assert.ok(await step.isEnabled());const ts=[last];
   while(last<target-.005&&n<400){
    await step.click();
    await pg.waitForFunction(last=>{const s=document.querySelector('[data-testid=topbar-transport]')?.previousElementSibling?.textContent??'';return Number(s.match(/t\s*=\s*([\d.]+)\s*s/)?.[1])>last},last,{timeout:3000});
    last=await getTime();ts.push(last);n++;
   }
   row.clock={reference:target,measured:last,nativeSteps:n,trace:ts};assert.ok(Math.abs(last-target)<=.005,'not same displayed physical time: '+last);
  }else{
   await pg.waitForFunction(()=>!!document.querySelector('[data-testid=three-stage-container]')?.getAttribute('data-magnetic-rendered'));
   await t('btn-fullscreen-speech').click();await t('btn-exit-fullscreen-speech').waitFor({state:'visible'});
   row.clock={reference:null,nativeTime:last,note:'Reference has no labelled physical time. Only independently matched camera/layers may be compared; no same-time science claim.'};
  }
  if(id==='B3'){
   const read=await panel.textContent(), R=Number(read.match(/反射率\s*R\s*([\d.]+)%/)?.[1])/100,T=Number(read.match(/透射率\s*T\s*([\d.]+)%/)?.[1])/100;
   const i=35*Math.PI/180,r=Math.asin(1.5*Math.sin(i)),ci=Math.cos(i),cr=Math.cos(r);
   const expected=((1.5*ci-cr)**2/(1.5*ci+cr)**2+(ci-1.5*cr)**2/(ci+1.5*cr)**2)/2;
   assert.ok(Math.abs(R-expected)<.0006&&Math.abs(T-(1-expected))<.0006&&Math.abs(R+T-1)<.0001,JSON.stringify({R,T,expected,read}));
   row.physics={inputDeg:35,refractedDeg:r*180/Math.PI,R,T,fresnelR:expected,originalContradiction:'reference shaft geometry vs angle labels is a separate decision'};
  }
  if(id==='E04')row.actualReadings=await pg.getByTestId('simulation-canvas').evaluate(e=>JSON.parse(e.dataset.inductionRendered||'null'));
  if(id==='B2')row.actualReadings=await pg.getByTestId('simulation-canvas').evaluate(e=>Object.fromEntries(Object.entries(e.dataset).filter(([k,v])=>/circuit|lamp|mna/i.test(k)).map(([k,v])=>{try{return [k,JSON.parse(v)]}catch{return [k,v]}})));
  const grab=async(tag)=>{
    await pg.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame)});
    const img=await pg.screenshot({path:out+'/'+id+'-'+tag+'.png'});
    const geometry=await pg.evaluate(()=>Object.fromEntries(['topbar','left-catalog-rail','right-control-panel','formula-card','floating-scope-dock','fullscreen-formula','fullscreen-controls','three-stage-container','simulation-canvas'].map(id=>{const n=document.querySelector('[data-testid="'+id+'"]');if(!n||!n.checkVisibility())return [id,null];const r=n.getBoundingClientRect(),s=getComputedStyle(n);return [id,{box:[r.x,r.y,r.width,r.height],font:s.fontFamily,size:s.fontSize,background:s.backgroundColor,radius:s.borderRadius}]})));
    row.drawings.push({tag,file:id+'-'+tag+'.png',sha256:hash(img),geometry});
  };
  if(id==='E10'){await t('e10-frame-body').click();await pg.waitForFunction(()=>JSON.parse(document.querySelector('[data-testid=three-stage-container]')?.dataset.e10SolenoidBounds||'{}').mode==='body');await grab('body');row.camera=await t('three-stage-container').evaluate(e=>JSON.parse(e.dataset.e10SolenoidBounds));row.scene=await t('three-stage-container').evaluate(e=>JSON.parse(e.dataset.magneticRendered||'null'));assert.ok(row.camera.fitOverlaps===0&&row.camera.bodySamples===960&&row.camera.samples>=4900);const baseline=row.scene;
    await t('e10-frame-domain').click();await pg.waitForFunction(()=>JSON.parse(document.querySelector('[data-testid=three-stage-container]')?.dataset.e10SolenoidBounds||'{}').mode==='domain');await grab('domain');row.domain=await t('three-stage-container').evaluate(e=>JSON.parse(e.dataset.e10SolenoidBounds));assert.equal(row.domain.fitSamples,row.domain.samples);assert.equal(row.domain.samples,row.camera.samples);const alt=await t('three-stage-container').evaluate(e=>JSON.parse(e.dataset.magneticRendered||'null'));assert.deepEqual(alt,baseline,'teacher camera may not change any rendered physics');}
  else await grab('matched');
  row.originalSha256=hash(fs.readFileSync('docs/ui-benchmark/'+stem+'.png'));
  row.panelReadouts=await pg.locator('[data-testid=right-control-panel]').allTextContents();assert.deepEqual(row.errors,[]);assert.deepEqual(row.network,[]);row.rendered=true;
 }catch(e){row.error=String(e?.stack??e);try{await pg.screenshot({path:out+'/'+id+'-failed.png'})}catch{}}
 finally{await ctx.close();save()}
}
await browser.close();assert.ok(report.rows.every(r=>r.rendered), JSON.stringify(report.rows.filter(r=>!r.rendered).map(r=>[r.id,r.error])));
