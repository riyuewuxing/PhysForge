import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createHash} from 'node:crypto';
import {launchBrowser,startDistServer} from '../../../../scripts/visual-audit.mjs';
const sha=t=>createHash('sha256').update(t).digest('hex');
const base=process.env.PF_BASE,prefix=base==='pages'?'/PhysForge/':'/',out='evidence/teaching-recorder-'+base;
assert.ok(['root','pages'].includes(base));fs.mkdirSync(out,{recursive:true});
const matrix=[[390,844],[1024,571],[1280,720],[1440,900],[1729,863],[1920,1080],[2560,1440],[3840,2160]];
const report={product:process.env.PF_PRODUCT,source:process.env.GITHUB_SHA,base,manifest:sha(fs.readFileSync('evidence/bound-files.txt')),rows:[]};
const save=()=>fs.writeFileSync(out+'/report.json',JSON.stringify(report,null,2));
const site=await startDistServer(),browser=await launchBrowser();
async function one([W,H],palette,key){
 const ctx=await browser.newContext({locale:'zh-CN',viewport:{width:W,height:H},deviceScaleFactor:1,acceptDownloads:true,serviceWorkers:'block'});
 const p=await ctx.newPage(),g=t=>p.getByTestId(t),button=g('btn-recording-oil-transport'),toggle=g('btn-toggle-webm-record');
 const token=[key,W,palette].join('-'),row={key,width:W,height:H,palette,images:[],status:'HOLD',errors:[],points:[]};
 const measure=async(tag)=>{
  const x=await button.boundingBox(),s=await toggle.boundingBox(),visible=await button.evaluate(el=>{const r=el.getBoundingClientRect(),z=document.elementFromPoint(r.left+r.width/2,r.top+r.height/2);return {hit:z===el||el.contains(z),horizontal:el.scrollWidth-el.clientWidth,opacity:getComputedStyle(el).opacity}});
  assert.ok(x&&s);row.points.push({tag,x,s,...visible});
  for(const box of [x,s])assert.ok(box.x>=0&&box.y>=0&&box.x+box.width<=W+.5&&box.y+box.height<=H+.5,'record controls outside viewport');
  const line=x.x>=s.x+s.width+3;
  assert.ok(line?Math.abs(x.y+x.height/2-s.y-s.height/2)<.51:x.y>=s.y+s.height+3,'button alignment and separation');
  assert.ok(visible.hit&&visible.horizontal<=1&&visible.opacity==='1','native accessible oil control');
  const bytes=await p.screenshot(),file=token+'-'+tag+'.png';fs.writeFileSync(out+'/'+file,bytes);row.images.push({file,bytes:bytes.length,sha256:sha(bytes)});
 };
 p.setDefaultTimeout(13500);p.on('pageerror',e=>row.errors.push(e.message));p.on('request',u=>{if(/^https?:/.test(u.url())&&!u.url().startsWith(site.origin+'/'))row.errors.push('external HTTP')});
 try{
  const model='em-capacitor-millikan';
  await p.goto(site.origin+prefix+'?model='+model+'&preset='+key);await p.waitForFunction(m=>document.querySelector('[data-testid=app-shell]')?.dataset.modelId===m,model);
  const cv=g('simulation-canvas'),state=()=>cv.evaluate(el=>JSON.parse(el.dataset.capacitorRendered));
  await p.waitForFunction(()=>document.querySelector('[data-testid=simulation-canvas]')?.dataset.capacitorRendered);
  if(palette==='projector'){
   if(!await g('btn-theme').isVisible())await g('btn-tools-menu').click();await g('btn-theme').click();
   if(await g('tools-menu').isVisible())await g('btn-tools-menu').click();
   await p.waitForFunction(()=>document.documentElement.dataset.theme==='projector');
  }
  const moving=key!=='millikan-oil-drop-balance',rate=p.locator('select[aria-label*="倍速"],select[aria-label*="速度"]').first();
  const initial=await state();assert.equal(initial.t,0);assert.ok(initial.oilDropEnabled);assert.equal(initial.voltageV,key==='millikan-free-fall'?0:moving?400:200);
  if(await rate.isVisible()){await rate.selectOption('0.1');row.rate=await rate.inputValue();assert.equal(row.rate,'0.1');}
  if(await g('btn-export-studio').isVisible())await g('btn-export-studio').click();else{await g('btn-tools-menu').click();await g('btn-export-studio-menu').click()}
  await g('tab-export-media').click();await p.evaluate(()=>document.fonts.ready);assert.equal(await button.count(),0);await toggle.click();
  await button.waitFor({state:'visible'});await button.scrollIntoViewIfNeeded();assert.equal(await button.textContent(),'播放油滴');
  await measure('armed');await p.waitForTimeout(360);assert.deepEqual(await state(),initial,'Record alone must not advance the physics');
  if(moving){
   await button.click();await p.waitForFunction(()=>document.querySelector('[data-testid=btn-recording-oil-transport]')?.disabled===true);
   row.contact=await state();assert.equal(row.contact.dropContact,key==='millikan-free-fall'?-1:1);
   assert.ok(Math.abs(row.contact.t-Math.sqrt(.02/9.8))<1e-10);assert.equal(await button.textContent(),'油滴已触板');await measure('stop');
  }else{
   await button.click();await p.waitForFunction(()=>JSON.parse(document.querySelector('[data-testid=simulation-canvas]').dataset.capacitorRendered).t>.02);
   await measure('run');assert.equal(await button.textContent(),'暂停油滴');await button.click();await p.waitForTimeout(150);row.paused=await state();
   await p.waitForTimeout(150);assert.deepEqual(await state(),row.paused);assert.ok(row.paused.t>0&&row.paused.dropHeightMm===10&&row.paused.dropVyMmS===0&&!row.paused.terminal);
   assert.equal(await button.textContent(),'播放油滴');await measure('paused');
  }
  await p.waitForTimeout(400);
  const [download]=await Promise.all([p.waitForEvent('download'),toggle.click()]);const name=token+'.webm';await download.saveAs(out+'/'+name);const bytes=fs.readFileSync(out+'/'+name);
  assert.equal(bytes.subarray(0,4).toString('hex'),'1a45dfa3');row.video={file:name,bytes:bytes.length,sha256:sha(bytes)};assert.equal(await button.count(),0);assert.deepEqual(row.errors,[]);row.status='OK';
 }catch(e){row.error=String(e.stack||e);await p.screenshot({path:out+'/'+token+'-HOLD.png'}).catch(()=>{});}
 finally{report.rows.push(row);save();await ctx.close();}
}
try{
 for(const wh of matrix){
  const W=wh[0],palette=base==='pages'?'projector':'chalkboard',key=W===1440?'millikan-free-fall':W===1729?'millikan-oil-drop-balance':'millikan-rise-contact';
  await one(wh,palette,key);if(W===1440)await one(wh,palette,'millikan-rise-contact');
 }
 assert.equal(report.rows.length,9);assert.ok(report.rows.every(t=>t.status==='OK'),JSON.stringify(report.rows.filter(t=>t.error).map(t=>[t.width,t.error])));
}finally{save();await browser.close();await new Promise(r=>site.server.close(r));}
