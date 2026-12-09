import assert from 'node:assert/strict';import fs from 'node:fs';import path from 'node:path';import {pathToFileURL} from 'node:url';import {spawnSync} from 'node:child_process';import {createHash} from 'node:crypto';import {launchBrowser,startDistServer} from './visual-audit.mjs';
const h=b=>createHash('sha256').update(b).digest('hex'),lane=Number(process.argv[2]),groups=JSON.parse(fs.readFileSync('scripts/astra-p01-ordinary-safe-stocks.json','utf8'))[lane];assert.ok(Array.isArray(groups)&&groups.length);
const approved=new Set(['builder-circuit-mna','em-electrostatic-field','em-capacitor-millikan','em-transformer-grid','wave-2d-ripple-fdtd','optics-wave-interference','em-lc-rlc-oscillation','em-wireframe-rotation','builder-optics-ray','wave-vibration-coupling','em-3d-magnetic-fields','em-eddy-vortex-field','em-ac-generator-rms']);assert.ok(groups.every(g=>approved.has(g.model)));
const out=path.resolve('artifacts/p01-ordinary-'+lane);fs.mkdirSync(out,{recursive:true});
const r={product:process.env.P01_PRODUCT,harness:process.env.GITHUB_SHA,run:process.env.GITHUB_RUN_ID,lane,denominator:groups.reduce((s,g)=>s+g.presets.length,0),status:'HOLD',rows:[],exports:[]};const save=()=>fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(r,null,2)+'\n');
const settle=p=>p.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);});
async function select(p,offline,g,key){
 if(!offline){
  const sel=p.getByTestId('preset-select');await sel.locator('option[value="'+key+'"]').waitFor({state:'attached'});
  await sel.selectOption(key);assert.equal(await sel.inputValue(),key);
 }else{
  const panel=p.getByTestId('sf-parameter-panel'),trigger=p.getByTestId('sf-toggle-parameters');
  if(!await panel.isVisible())await trigger.click();
  const opt=panel.locator('select[aria-label="课堂预设"]');
  if(await opt.count()){
   await opt.selectOption(key);assert.equal(await opt.inputValue(),key);
  }else{
   const b=panel.locator('button[data-preset-id="'+key+'"]');await b.click();assert.equal(await b.getAttribute('aria-pressed'),'true');
  }
 }
 await settle(p);
}
async function audit(p,offline,g,key,row){
 const screenshot=async flag=>{const n=g.model+'--'+key+'--'+row.host+'--'+flag+'.png',b=await p.screenshot({path:path.join(out,n)});row.screenshots.push({file:n,bytes:b.length,sha256:h(b)});};
 const bounds=el=>{const b=el.getBoundingClientRect();return [b.x,b.y,b.width,b.height];};
 const surface=await p.evaluate(()=>[...document.querySelectorAll('canvas')].map(c=>({id:c.dataset.testid??c.parentElement?.dataset.testid??'',w:c.clientWidth,h:c.clientHeight,pxW:c.width,pxH:c.height})).filter(c=>c.w>100&&c.h>80));
 assert.ok(surface.length,'visible real rendering surface not found');row.surface=surface;
 const params=()=>p.evaluate(offline=>[...document.querySelectorAll(offline?'#sf-parameter-panel [data-testid^="sf-param-"]':'[id^="param-"]')].filter(e=>e instanceof HTMLInputElement||e instanceof HTMLSelectElement).map(e=>[offline?e.dataset.testid:e.id,e.type==='checkbox'?String(e.checked):e.value]).sort((a,b)=>a[0].localeCompare(b[0])),offline);
 const state=await params();row.parameterFieldCount=state.length;row.nativeParameterStateSha256=h(Buffer.from(JSON.stringify(state)));
 const own=await p.locator('button[data-testid^="direct-scalar-"][aria-controls]').evaluateAll(es=>es.filter(el=>{const b=el.getBoundingClientRect();return b.width>0&&b.height>0&&getComputedStyle(el).visibility!=='hidden';}).map(el=>{const b=el.getBoundingClientRect(),cx=b.x+b.width/2,cy=b.y+b.height/2;return {id:el.dataset.testid,text:el.textContent?.trim(),rect:[b.x,b.y,b.width,b.height],centerHit:document.elementFromPoint(cx,cy)?.closest('button')===el};}));
 row.closedOwners=own;
 await screenshot('stock');
 if(!own.length){row.interaction='NO_VISIBLE_SCALAR_CHIP_AT_THIS_STOCK_INITIAL_PRESENTATION';return;}
 const target=own.find(v=>v.centerHit);assert.ok(target,'none of the painted/native owners can receive a real center click');
 const owner=p.getByTestId(target.id),popid=await owner.getAttribute('aria-controls');await owner.click();const pop=p.locator('[id='+JSON.stringify(popid)+']');await pop.waitFor({state:'visible'});
 const ctrls=pop.locator('input:not([type=hidden]),select');await ctrls.first().waitFor({state:'visible'});const fields=[];
 for(let i=0;i<await ctrls.count();i++){const fld=ctrls.nth(i);await fld.scrollIntoViewIfNeeded();
 const q=await fld.evaluate(el=>{const b=el.getBoundingClientRect();return {testid:el.dataset.testid,value:el.type==='checkbox'?el.checked:el.value,label:el.labels?.[0]?.textContent?.trim()??el.getAttribute('aria-label')??'',nativeCenterHit:document.elementFromPoint(b.x+b.width/2,b.y+b.height/2)===el,width:b.width,height:b.height};});
 fields.push(q);
 }
 row.editor={type:target.id,fields};assert.ok(fields.some(x=>x.nativeCenterHit),'actual native editor cannot receive a center hit');
 const usable=fields.findIndex(f=>f.nativeCenterHit);const f=ctrls.nth(usable);await f.focus();await f.press('Escape');await pop.waitFor({state:'hidden'});await settle(p);
 const after=await params();assert.deepEqual(after,state,'a read-only native Open/Escape changed inspector parameter values');row.interaction='NATIVE_OWNER_OPEN_ESCAPED_WITHOUT_PARAMETER_CHANGE';
}
async function main(){
 const site=await startDistServer(),browser=await launchBrowser();r.browser=browser.version();
 try{
 for(const g of groups){
  const html=path.join(out,g.model+'.html'),e=spawnSync(process.execPath,['apps/singlefile-exporter/export.mjs','--model',g.model,'--preset',g.presets[0],'--out',html],{encoding:'utf8',timeout:180000,maxBuffer:10*1024*1024});
  assert.ok(!e.error&&e.status===0,String(e.error||e.stderr||e.stdout).slice(-1800));const bytes=fs.readFileSync(html);assert.ok(bytes.length<2500000);r.exports.push({model:g.model,startingPreset:g.presets[0],file:path.basename(html),bytes:bytes.length,sha256:h(bytes)});
  for(const off of [false,true]){
   const c=await browser.newContext({viewport:{width:1440,height:900},deviceScaleFactor:1,offline:off,serviceWorkers:'block',locale:'zh-CN'}),p=await c.newPage();p.setDefaultTimeout(6000);
   let current=null;const unexpected=[];const onerr=e=>{(current?current.errors:unexpected).push(String(e));};p.on('pageerror',e=>onerr(e.message));p.on('request',q=>{if(/^https?:/.test(q.url())&&(off||!q.url().startsWith(site.origin+'/')))onerr(q.url());});
   try{
    await p.goto(off?pathToFileURL(html).href:site.origin+'/PhysForge/?model='+g.model+'&preset='+g.presets[0]);
    if(!off)await p.waitForFunction(m=>document.querySelector('[data-testid=app-shell]')?.dataset.modelId===m,g.model);else assert.equal(await p.getByTestId('singlefile-shell').getAttribute('data-model-id'),g.model);
    for(const key of g.presets){
     const row={model:g.model,preset:key,host:off?'file':'web',status:'HOLD',errors:[...unexpected],screenshots:[]};current=row;r.rows.push(row);
     try{await select(p,off,g,key);await audit(p,off,g,key,row);assert.deepEqual(row.errors,[]);row.status=row.interaction.startsWith('NATIVE_OWNER')?'PASS_SELECTION_AND_NATIVE_OWNER':'PASS_SELECTION_ONLY';}
     catch(e){row.error=String(e.stack||e);const n=g.model+'--'+key+'--'+row.host+'--HOLD.png';const b=await p.screenshot({path:path.join(out,n)}).catch(()=>null);if(b)row.screenshots.push({file:n,bytes:b.length,sha256:h(b)});await p.keyboard.press('Escape').catch(()=>{});}
     save();current=null;
    }
   }finally{await c.close();}
  }
 }
 }finally{await browser.close();await new Promise(ok=>site.server.close(ok));}
 const rows=r.rows;const actual=new Set(rows.map(x=>x.model+'/'+x.preset+'/'+x.host));assert.equal(actual.size,r.denominator*2);assert.equal(rows.length,r.denominator*2);
 r.summary={total:rows.length,pass:rows.filter(x=>x.status.startsWith('PASS_')).length,withNativeOwner:rows.filter(x=>x.interaction?.startsWith('NATIVE_OWNER')).length,noVisibleOwner:rows.filter(x=>x.interaction?.startsWith('NO_VISIBLE')).length,holds:rows.filter(x=>!x.status.startsWith('PASS_')).map(x=>[x.model,x.preset,x.host,x.error])};
 r.status=r.summary.pass===r.summary.total?'PASS_STOCK_SWITCH_AND_APPLICABLE_NATIVE_OWNER':'HOLD';save();console.log(JSON.stringify(r.summary));if(r.status==='HOLD')process.exitCode=1;
}main().catch(e=>{r.fatal=String(e.stack||e);save();console.error(e);process.exitCode=1;});