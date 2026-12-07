import fs from 'node:fs';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {launchBrowser,startDistServer,selectPreset} from '../../../scripts/visual-audit.mjs';

const source=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim();
const product=process.env.PF_TAIL_PRODUCT??'6927379f0779a70ae9bc485c8b55741b120f7818';
assert.equal(source,process.env.GITHUB_SHA);
assert.ok(!fs.existsSync('simulations/stse-em-launch-regen-brake'));
const previous=JSON.parse(fs.readFileSync('docs/final-parallel/integration/session2011-t03-receipt.json','utf8'));
const ledger=fs.readFileSync('docs/final-parallel/integration/candidate-evidence-ledger.tsv','utf8').trim().split('\n').slice(1).map(s=>s.split('\t'));
const authorized=new Set(ledger.filter(r=>r[9]==='INTEGRATED_SOURCE_PENDING_RUNTIME_AND_FINAL_GATES').map(r=>r[1]+'/'+r[2]));
const all=previous.visual.keys;
assert.equal(all.length,80);assert.equal(new Set(all).size,80);assert.equal(authorized.size,256);
assert.ok(all.every(k=>authorized.has(k)));
const shards=4,shard=Number(process.env.PF_CAPTURE_SHARD);
assert.ok(Number.isInteger(shard)&&shard>=0&&shard<shards);
// R13 retry: only failed E01 tube scroll keys and all affected safe model
// presets, including any previously formal key affected by the scoped product.
const retryModels=new Set(['builder-custom-ode-lab','mech-collision-recoil','em-3d-magnetic-fields','stse-tokamak-magnetic-mirror','exp-electrical-error-lab']);
const retryKeys=[...authorized].filter(k=>retryModels.has(k.split('/')[0])||k.startsWith('em-electrostatic-field/deflection-')).sort();
assert.ok(retryKeys.length>14&&retryKeys.every(k=>authorized.has(k)));
const queue=process.env.PF_TAIL_RETRY==='1'?retryKeys:all;
const keys=queue.filter((_,i)=>i%shards===shard);
const viewport={width:1024,height:571},out='artifacts/final-tail-readouts';
fs.mkdirSync(out,{recursive:true});
const hash=b=>createHash('sha256').update(b).digest('hex');
const report={source,product,scope:process.env.PF_TAIL_RETRY==='1'?'AFFECTED_STAGE_READOUT_RETRY_NOT_STRICT_SIGNOFF':'EXACT_80_CANDIDATE_STAGE_READOUT_WHEEL_AND_B1_GLYPH_CLEARANCE_NOT_STRICT_SIGNOFF',viewport,shard,expected:keys,rows:[]};
const save=()=>fs.writeFileSync(out+'/report.json',JSON.stringify(report,null,2));
const {server,origin}=await startDistServer(),browser=await launchBrowser();
const selector='.pf-katex-row,.pf-live-formula-markup';
const settle=async page=>page.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);});
const panelSelector='[data-testid="fullscreen-formula"]';

// Actual box visibility, including all scroll/clipping ancestors. Mark the
// scroll chain without changing styling or scroll offsets. Wheel input is the
// only means of moving the formula viewport.
async function inspect(page,index){
 return page.evaluate(({index,selector,panelSelector})=>{
  const card=document.querySelector(panelSelector);
  const row=card?.querySelectorAll(selector)[index];
  if(!row||!card)throw Error('missing formula row');
  // A prior row's inner scroller must never shadow a new token for a
  // different owner. Rebuild the exact current chain before each wheel.
  card.removeAttribute('data-pf-tail-scroll');
  for(const stale of card.querySelectorAll('[data-pf-tail-scroll]'))stale.removeAttribute('data-pf-tail-scroll');
  const ink=row.querySelector('.katex-html')??row;
  const b=ink.getBoundingClientRect();
  const clip={left:0,top:0,right:innerWidth,bottom:innerHeight};
  const scrollers=[];
  for(let e=ink;e instanceof HTMLElement;e=e.parentElement){
   const s=getComputedStyle(e),r=e.getBoundingClientRect();
   const clipX=/auto|scroll|hidden|clip/.test(s.overflowX),clipY=/auto|scroll|hidden|clip/.test(s.overflowY);
   const rect={left:r.left+e.clientLeft,top:r.top+e.clientTop,right:r.left+e.clientLeft+e.clientWidth,bottom:r.top+e.clientTop+e.clientHeight};
   if(clipX){clip.left=Math.max(clip.left,rect.left);clip.right=Math.min(clip.right,rect.right);}
   if(clipY){clip.top=Math.max(clip.top,rect.top);clip.bottom=Math.min(clip.bottom,rect.bottom);}
   if(/auto|scroll/.test(s.overflowY)&&e.scrollHeight>e.clientHeight+1){
    const token='pf-tail-scroll-'+scrollers.length;
    e.dataset.pfTailScroll=token;
    scrollers.push({token,scrollTop:e.scrollTop,max:e.scrollHeight-e.clientHeight,rect});
   }
   if(e===card)break;
  }
  const left=Math.max(b.left,clip.left),right=Math.min(b.right,clip.right);
  const top=Math.max(b.top,clip.top),bottom=Math.min(b.bottom,clip.bottom);
  const hit=(right-left>1&&bottom-top>1)?document.elementFromPoint((left+right)/2,(top+bottom)/2):null;
  return {box:{left:b.left,right:b.right,top:b.top,bottom:b.bottom,width:b.width,height:b.height},clip,
   visibleHeight:Math.max(0,bottom-top),hit:Boolean(hit&&row.contains(hit)),
   topReach:b.top>=clip.top-1&&b.top<clip.bottom-1,
   bottomReach:b.bottom<=clip.bottom+1&&b.bottom>clip.top+1,
   horizontal:b.left>=clip.left-1&&b.right<=clip.right+1,scrollers,
   text:(row.closest('[data-readout-id]')?.getAttribute('data-readout-id')??row.getAttribute('data-testid')??row.textContent??'').slice(0,120)};
 },{index,selector,panelSelector});
}
async function wheelScroller(page,token,delta){
 const point=await page.evaluate(token=>{
  const e=document.querySelector('[data-pf-tail-scroll="'+token+'"]');if(!e)return null;
  const r=e.getBoundingClientRect();let l=r.left+e.clientLeft,t=r.top+e.clientTop,rr=l+e.clientWidth,bb=t+e.clientHeight;
  for(let a=e.parentElement;a instanceof HTMLElement;a=a.parentElement){
   const s=getComputedStyle(a),b=a.getBoundingClientRect();
   if(/auto|scroll|hidden|clip/.test(s.overflowX)){l=Math.max(l,b.left+a.clientLeft);rr=Math.min(rr,b.left+a.clientLeft+a.clientWidth);}
   if(/auto|scroll|hidden|clip/.test(s.overflowY)){t=Math.max(t,b.top+a.clientTop);bb=Math.min(bb,b.top+a.clientTop+a.clientHeight);}
  }
  l=Math.max(l,0);t=Math.max(t,0);rr=Math.min(rr,innerWidth);bb=Math.min(bb,innerHeight);
  if(rr-l<2||bb-t<2)return null;
  // Find a real hit whose nearest vertical scroll owner is exactly this element.
  for(const fx of [.025,.975,.5,.15,.85])for(const fy of [.5,.15,.85]){
   const x=l+(rr-l)*fx,y=t+(bb-t)*fy;let hit=document.elementFromPoint(x,y);
   while(hit instanceof HTMLElement){
    const st=getComputedStyle(hit);
    if(/auto|scroll/.test(st.overflowY)&&hit.scrollHeight>hit.clientHeight+1)break;
    hit=hit.parentElement;
   }
   if(hit===e)return {x,y,before:e.scrollTop};
  }
  return null;
 },token);
 if(!point)return {moved:false,reason:'no actual pointer hit for scroll owner'};
 await page.mouse.move(point.x,point.y);
 await page.mouse.wheel(0,Math.trunc(delta));
 await page.waitForTimeout(90);
 await settle(page);
 const after=await page.evaluate(token=>document.querySelector('[data-pf-tail-scroll="'+token+'"]')?.scrollTop,token);
 return {moved:typeof after==='number'&&Math.abs(after-point.before)>.25,before:point.before,after,delta:Math.trunc(delta)};
}
async function reach(page,index,edge){
 const wheels=[];
 for(let attempt=0;attempt<18;attempt++){
  const s=await inspect(page,index);
  if(s.horizontal&&s.hit&&(edge==='top'?s.topReach:s.bottomReach))return {pass:true,attempts:attempt,wheels,state:s};
  // Outer first: expose the nested container itself; then bring the actual
  // row edge into that container's own clip with real mouse-wheel events.
  const edgeY=edge==='top'?s.box.top:s.box.bottom;
  const chain=[...s.scrollers].reverse();
  let progress=false;
  for(const owner of chain){
   const r=owner.rect;
   let desired=0;
   if(edgeY<r.top+3)desired=edgeY-r.top-4;
   else if(edgeY>r.bottom-3)desired=edgeY-r.bottom+4;
   if(Math.abs(desired)<1)continue;
   if((desired<0&&owner.scrollTop<=.5)||(desired>0&&owner.scrollTop>=owner.max-.5))continue;
   const action=await wheelScroller(page,owner.token,Math.sign(desired)*Math.max(18,Math.min(450,Math.abs(desired))));
   wheels.push({token:owner.token,...action});if(action.moved){progress=true;break;}
  }
  if(!progress)return {pass:false,attempts:attempt,wheels,state:await inspect(page,index)};
 }
 return {pass:false,attempts:18,wheels,state:await inspect(page,index)};
}
async function shot(page,row,tag){
 await settle(page);
 const name=row.model+'--'+row.preset+'--'+tag+'.png';
 const b=await page.screenshot({path:out+'/'+name,timeout:8000});
 row.files.push({tag,name,sha256:hash(b)});
}
async function b1Check(page){
 const data=await page.getByTestId('simulation-canvas').evaluate(e=>JSON.parse(e.dataset.b1FieldHud??'null'));
 assert.ok(data&&data.hud&&Array.isArray(data.glyphs),'B1 actual paint metadata missing');
 const {hud,glyphs}=data;
 assert.ok(glyphs.length>0,'no actual field glyphs');
 const intersects=(a,b)=>a.left<b.right&&a.right>b.left&&a.top<b.bottom&&a.bottom>b.top;
 assert.equal(glyphs.filter(g=>intersects(hud,g)).length,0,'background glyph crosses actual HUD');
 return {hud,count:glyphs.length};
}
try{
 for(const key of keys){
  const [model,preset]=key.split('/');const row={model,preset,status:'NOT_RUN',errors:[],external:[],files:[],formulas:[],b1:[]};report.rows.push(row);
  const ctx=await browser.newContext({viewport,locale:'zh-CN',deviceScaleFactor:1,serviceWorkers:'block'});
  const page=await ctx.newPage();page.setDefaultTimeout(12000);
  page.on('pageerror',e=>row.errors.push(e.message));
  page.on('console',m=>{if(m.type()==='error')row.errors.push(m.text())});
  page.on('response',r=>{if(r.status()>=400)row.errors.push(r.status()+' '+r.url())});
  page.on('request',r=>{if(/^https?:/.test(r.url())&&new URL(r.url()).origin!==new URL(origin).origin)row.external.push(r.url())});
  try{
   await page.goto(origin+'/PhysForge/?model='+model+'&preset='+preset,{waitUntil:'domcontentloaded'});
   await page.waitForFunction(id=>document.querySelector('[data-testid="app-shell"]')?.dataset.modelId===id,model);
   if(!await page.getByTestId('right-control-panel').isVisible())await page.getByTestId('rail-btn-parameters').click();
   await selectPreset(page,preset,true);assert.equal(await page.getByTestId('preset-select').inputValue(),preset);
   if(model==='builder-composite-em-field'){await settle(page);row.b1.push({mode:'studio',...await b1Check(page)});}
   if(await page.getByTestId('btn-close-parameter-panel').isVisible())await page.getByTestId('btn-close-parameter-panel').click();
   await page.getByTestId('btn-fullscreen-speech').click();
   await page.getByTestId('btn-exit-fullscreen-speech').waitFor({state:'visible'});
   const card=page.getByTestId('fullscreen-formula');
   await card.waitFor({state:'visible'});
   const detail=page.getByTestId('e10-formula-detail');
   if(await detail.isVisible()&&!await detail.evaluate(e=>e.open))await detail.locator('summary').click();
   const values=page.getByTestId('btn-stage-readouts');
   if(await values.isVisible()&&await values.getAttribute('aria-expanded')==='false')await values.click();
   // Wait for actual KaTeX markup and stable visible row inventory, rather than
   // sampling the Suspense fallback before the live formula has mounted.
   await page.waitForFunction(({panelSelector,selector})=>[...document.querySelectorAll(panelSelector+' '+selector.split(',').join(','+panelSelector+' '))].some(e=>e.querySelector('.katex-html')&&e.getBoundingClientRect().height>0),{panelSelector,selector});
   await settle(page);await page.waitForTimeout(300);await settle(page);
   const rows=card.locator(selector);
   const n=await rows.count();assert.ok(n>0,'no actual formula rows');row.expectedRows=n;
   if(model==='builder-composite-em-field'){
    row.b1.push({mode:'stage',...await b1Check(page)});await shot(page,row,'b1-stage');
   }
   for(let i=0;i<n;i++){
    const top=await reach(page,i,'top'),bottom=await reach(page,i,'bottom');
    row.formulas.push({index:i,pass:top.pass&&bottom.pass,top,bottom});
   }
   assert.equal(await rows.count(),n,'formula inventory changed during scroll');
   row.reflowSources=await card.evaluate(root=>{
    const normalize=source=>source.replace(/\\(?:begin|end)\{(?:aligned|gathered)\}/g,'').replace(/\\allowbreak\s*/g,'').replace(/\\\\/g,'').replace(/&/g,'').replace(/\\text\{([^{}]*)\}/g,'$1').replace(/\s+/g,'');
    const candidates=[...root.querySelectorAll('[data-formula-id][data-source-latex],[data-readout-id][data-source-substituted-latex]')];
    return candidates.map(e=>{
     const source=e.getAttribute('data-readout-id')?e.getAttribute('data-source-substituted-latex'):e.getAttribute('data-source-latex');
     const annotations=[...e.querySelectorAll('.pf-katex-row annotation[encoding="application/x-tex"]')].map(a=>a.textContent??'');
     return {id:e.getAttribute('data-readout-id')??e.getAttribute('data-formula-id'),source,annotations,equal:normalize(source??'')===normalize(annotations.join(''))};
    });
   });
   assert.ok(row.reflowSources.every(x=>x.equal),'presentation reflow altered authored TeX tokens');
   const failed=row.formulas.filter(x=>!x.pass);
   if(row.formulas.some(x=>x.top.wheels.length||x.bottom.wheels.length)||failed.length)await shot(page,row,'readout-tail');
   assert.equal(await card.locator('.katex-error').count(),0);
   assert.deepEqual(row.errors,[]);assert.deepEqual(row.external,[]);
   assert.equal(failed.length,0,'unreachable or clipped formula rows');
   row.status='PASS';
  }catch(e){row.status='FAIL';row.errors.push(String(e));try{await shot(page,row,'failure')}catch{}}
  finally{await ctx.close();save();console.log(JSON.stringify({model,preset,status:row.status,rows:row.formulas.length,failed:row.formulas.filter(x=>!x.pass).map(x=>x.index),errors:row.errors}));}
 }
}finally{await browser.close();await new Promise(r=>server.close(r));save();}
assert.equal(report.rows.length,keys.length);
assert.ok(report.rows.every(r=>r.status==='PASS'),'readout reachability / B1 glyph failures');
