// MIT. Public runner. Synthetic lessons only, actual browser no external origin.
import fs from 'node:fs';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {startSubpathServer,launchBrowser,basePrefix,isAllowedRequest} from '../../../../astra-final-closure-20261213/delivery/a04/qa/server.mjs';
const {PF_UI_PRODUCT:product,PF_ART_SOURCE:build,GITHUB_SHA:runner,PF_HOST:host,PF_LANE:lane,PF_MM_PHASE:phase}=process.env;
const out='artifacts/'+phase+'-'+host+'-'+lane;
fs.mkdirSync(out,{recursive:true});
const report={product,build,runner,host,phase,lane,rows:[]}, save=()=>fs.writeFileSync(out+'/report.json',JSON.stringify(report,null,2));
const {server,origin}=await startSubpathServer(),browser=await launchBrowser();
const scope=JSON.parse(fs.readFileSync(new URL('../../../../astra-final-closure-20261213/delivery/a04/qa/scope.json',import.meta.url)));
const pause=async p=>{await p.waitForTimeout(300);await p.evaluate(()=>document.fonts.ready.then(()=>true));};
const sha=b=>createHash('sha256').update(b).digest('hex');
const thermal='thermo-cycles-kinetic-md',grid='em-transformer-grid';
const keys=m=>scope.allowed.filter(q=>q.id.startsWith(m+'/')&&q.profile.startsWith('FULL_')).map(q=>q.id);
const shots=(await import('node:path')).default;
const newtrial=async(key,width,height,touch,fn)=>{
 const [model,preset]=key.split('/');
 const approval=scope.allowed.find(v=>v.id===key);
 assert.ok(approval&&scope.allowed.length===225&&approval.id===key,key);
 const row={key,width,height,touch,approval:approval.profile,errors:[],outside:[],images:[]};report.rows.push(row);
 const ctx=await browser.newContext({viewport:{width,height},hasTouch:touch,deviceScaleFactor:1,locale:'zh-CN',serviceWorkers:'block'});
 try {
  const p=await ctx.newPage();p.setDefaultTimeout(9000);
  p.on('pageerror',e=>row.errors.push(e.message));
  await p.route('**/*',r=>{if(isAllowedRequest(r.request().url(),origin))return r.continue();row.outside.push('denied');return r.abort()});
  const visible=name=>p.getByTestId(name).filter({visible:true}).first();
  const use=el=>touch?el.tap():el.click();
  const tap=name=>use(visible(name));
  const tools=async name=>{if(!await visible(name).isVisible())await tap('btn-tools-menu');await tap(name);if(await visible('tools-menu').isVisible())await tap('btn-tools-menu')};
  await p.goto(origin+basePrefix+'?model='+model+'&preset='+preset);
  await p.locator('[data-testid=app-shell][data-model-id="'+model+'"][data-active-preset="'+preset+'"]').waitFor();
  assert.equal(await p.evaluate(()=>[...document.scripts].map(n=>n.src).filter(Boolean).map(u=>new URL(u).pathname).find(x=>x.includes('/assets/index-'))),process.env.PF_SHELL_EXPECTED_ENTRY);
  // No interaction here. Restricted and passive entries get only an ordinary first frame.
  const shot=async(label,keep=true)=>{
   await pause(p);
   const cv=await visible('three-stage-container').isVisible()?visible('three-stage-container').locator('canvas').first():visible('simulation-canvas');
   const data=await cv.evaluate(visibleStage);
   const file=report.rows.length+'-'+width+'-'+label+'.png',bytes=keep?await p.screenshot({path:shots.join(out,file)}):null;
   row.images.push({label,...data,...bytes&&{file,sha256:sha(bytes)}});
   assert.equal(data.broken,0);assert.deepEqual(data.overflow,[0,0]);
   return data;
  };
  await fn({p,row,visible,tap,use,tools,shot,model,preset,width,height,touch});
  assert.deepEqual(row.errors,[]);assert.deepEqual(row.outside,[]);
  row.status='CHECKED';
 }catch(e){row.status='FAILED';row.error=String(e.stack).slice(0,1500);console.error(row.key,row.width,row.error)}
 finally{save();await ctx.close()}
};
const finish=async()=>{save();await browser.close();await new Promise(r=>server.close(r))};
function visibleStage(cv){
 const shell=document.querySelector('[data-testid=app-shell]'),W=innerWidth,H=innerHeight;
 const box=el=>{if(!el||!el.getClientRects().length)return null;const b=el.getBoundingClientRect();return [b.left,b.top,b.width,b.height]};
 const get=id=>document.querySelector('[data-testid="'+id+'"]');
 const raw=box(cv),clip=box(get('stage-canvas-box'));
 const intersection=(a,b)=>{
  const x=Math.max(a[0],b[0]),y=Math.max(a[1],b[1]);
  return [x,y,Math.max(0,Math.min(a[0]+a[2],b[0]+b[2])-x),Math.max(0,Math.min(a[1]+a[3],b[1]+b[3])-y)];
 };
 const area=b=>b[2]*b[3],whole=W*H;
 const inner=get('stage-canvas-box'),boundary=[clip[0]+inner.clientLeft,clip[1]+inner.clientTop,inner.clientWidth,inner.clientHeight];
 let stage=intersection(intersection(raw,boundary),[0,0,W,H]);
 const fixed=['topbar','topbar-transport','left-catalog-rail','right-control-panel','stage-tool-dock','b2-component-toolbar',
   'floating-scope-dock','btn-expand-oscilloscope','fullscreen-formula','fullscreen-controls','fullscreen-title','e10-legend-stack','three-axis-widget','three-vector-legend','e10-focus-legend'];
 const candidates=fixed.map(k=>[k,box(get(k))]);
 for(const el of document.querySelectorAll('[data-scalar-group]>button,[data-scalar-group]>div,[data-testid=three-stage-container] .pf-floating-glass'))candidates.push([el.dataset.testid||el.id||el.parentElement.dataset.scalarGroup||'plate',box(el)]);
 const controls=candidates.filter(q=>q[1]&&area(q[1])>0);
 const plates=controls.map(([k,b])=>[k,intersection(b,stage)]).filter(q=>area(q[1])>0);
 const mergeArea=arr=>{
  const xs=[...new Set(arr.flatMap(([k,b])=>[b[0],b[0]+b[2]]))].sort((a,b)=>a-b);
  let sum=0;
  for(let i=1;i<xs.length;i++){
   const left=xs[i-1],right=xs[i];
   const ys=arr.filter(([k,b])=>b[0]<right&&b[0]+b[2]>left).map(([k,b])=>[b[1],b[1]+b[3]]).sort((a,b)=>a[0]-b[0]);
   let end=-Infinity;
   for(const [t,b] of ys){sum+=Math.max(0,b-Math.max(end,t))*(right-left);end=Math.max(end,b);}
  }
  return sum;
 };
 const covered=mergeArea(plates);
 // Keep v1 as a comparison column; additionally include independent control
 // surfaces missed by the old finite selector list. Interactive data labels
 // are not invisible whitespace. Physical axes in the source canvas remain content.
 const extra=[];
 const frame=get('presentation-stage-area');
 if(frame)for(const e of frame.querySelectorAll('button,select,input,summary,textarea,.pf-floating-glass,[data-testid$="-overlay"],[data-testid$="-legend"],[data-testid$="-status"],[data-testid$="-readout"],[data-testid$="-caption"],[data-testid$="-plot"],[data-testid$="-cone"],[data-testid$="-chart"]')){
   if(!e.checkVisibility({visibilityProperty:true,opacityProperty:true}))continue;
   const rect=box(e);
   if(!rect)continue;
   const b=intersection(rect,stage);
   if(area(b)===0||plates.some(([,v])=>b[0]>=v[0]&&b[1]>=v[1]&&b[0]+b[2]<=v[0]+v[2]&&b[1]+b[3]<=v[1]+v[3]))continue;
   extra.push([e.dataset.testid||e.tagName,b]);
 }
 const all=mergeArea([...plates,...extra]);
 const strict=(area(stage)-all)/whole;
 const hit=e=>{const b=e.getBoundingClientRect(),el=document.elementFromPoint(b.x+b.width/2,b.y+b.height/2);return e.contains(el)};
 const wanted=[...document.querySelectorAll('[data-scalar-group]>button,[data-testid^=e10-frame-][aria-pressed],[data-testid$="-spatial-pick"],[data-testid="topbar-actions"]>button,[data-testid="left-catalog-rail"]>div>button,[data-testid="topbar-transport"]>button,[data-testid="btn-close-parameter-panel"]')].filter(e=>e.getClientRects().length&&e.checkVisibility()&&!e.disabled);
 const missed=wanted.filter(e=>!hit(e)).map(e=>[e.dataset.testid||e.innerText,box(e),document.elementFromPoint(e.getBoundingClientRect().left+e.offsetWidth/2,e.getBoundingClientRect().top+e.offsetHeight/2)?.closest('[data-testid]')?.dataset.testid]);
 const headings=[...document.querySelectorAll('[data-testid=topbar]>*')].filter(e=>e.checkVisibility()&&e.getClientRects().length).map(box);
 const headerCollisions=headings.flatMap((b,i)=>headings.slice(i+1).filter(e=>area(intersection(b,e))>1).map(e=>[b,e]));
 const checkNames=['btn-play-pause','btn-step','btn-reset'];
 const transport=checkNames.map(k=>[k,get(k)?.disabled,box(get(k))]);
 const rail=box(get('left-catalog-rail')),inspector=box(get('right-control-panel')),time=box(get('topbar-transport')),dock=box(get('stage-tool-dock')),scope=box(get('floating-scope-dock'));
 const drift=[];
 for(const [k,b,v] of [['rail',rail,52],['inspector',inspector,200],['transport',time,208],['dock',dock,176],['scope',scope,369]]){
    if(k==='dock'&&get('b2-component-toolbar'))continue;
    if(b&&Math.abs(b[2]/W-v/1024)>.003)drift.push([k,b[2],W*v/1024]);
    if(k==='dock'&&b&&Math.abs(b[3]-68*Math.min(W/1024,H/571))>3)drift.push(['dock h',b[3],68*Math.min(W/1024,H/571)]);
 }
 const ink=[...document.querySelectorAll('[data-testid=right-control-panel] .katex-error')].length;
 const controlsLayout={wanted:wanted.length,missed,headerCollisions,drift,ink,transport};
 
 return {raw,boundary,stage,controls,plates,covered,extra,strict,controlsLayout,gross:area(raw)/whole,clipped:area(stage)/whole,net:(area(stage)-covered)/whole,
  controlsOnly:(area(stage)-mergeArea(plates.filter(([k])=>!k.startsWith('direct-scalar-'))))/whole,
  inkHash:cv.toDataURL('image/png').slice(-180),buffer:[cv.width,cv.height],preset:shell.dataset.activePreset,theme:document.documentElement.dataset.theme,fullscreen:!!document.fullscreenElement,
  values:[...document.querySelectorAll('[data-testid=right-control-panel] :is(input,select)')].map(e=>[e.dataset.testid||e.id,e.type,e.value,e.checked??null]),
  overflow:[document.documentElement.scrollWidth-W,document.documentElement.scrollHeight-H],broken:document.querySelectorAll('.katex-error').length};
}
const pending=new Set([20,22,23,21,36,38,37,43,44,42,53,45,46,48,49,50,52,51,87,91,92,90,85,89,88,86,125,126,123,124]);
const selected=scope.allowed.filter((q,i)=>i%3===Number(lane.split('-')[1]));
assert.equal(selected.length,75);
report.browser=browser.version();
const probe=async({p,row,shot,visible,use})=>{
 const subject=scope.allowed.find(q=>q.id===row.key);
 row.line=subject.line;row.review=pending.has(subject.line);
 const retain=row.review||[47,224,225,226,227,228,229,230].includes(row.line);
 const frame=await shot('initial',retain);
 assert.equal(frame.preset,subject.preset);
 assert.ok(frame.strict>0&&frame.strict<=frame.net+1e-7&&frame.net<=frame.clipped+1e-7);
 const meta=frame.controlsLayout;
 if(!retain&&(meta.missed.length||meta.headerCollisions.length||meta.drift.length))await shot('evidence',true);
 if(!row.review)return;
 assert.ok(subject.profile.startsWith('FULL_'));
 const snap=async()=>{
   const canvas=await visible('three-stage-container').isVisible()?visible('three-stage-container').locator('canvas').first():visible('simulation-canvas');
   return {clock:await visible('topbar').locator('.tabular-nums').first().textContent(),image:sha(await canvas.screenshot()),play:await visible('btn-play-pause').isEnabled(),step:await visible('btn-step').isEnabled()};
 };
 row.open=await snap();
 if(subject.profile==='FULL_FROZEN'){
   assert.equal(row.open.play,false);assert.equal(row.open.step,false);
 }else{
   await use(visible('btn-step'));await pause(p);row.step=await snap();
   await use(visible('btn-play-pause'));await p.waitForTimeout(600);await use(visible('btn-play-pause'));await pause(p);row.motion=await snap();
   assert.notEqual(row.motion.clock,row.open.clock);assert.notEqual(row.motion.image,row.open.image);
   await use(visible('btn-reset'));await pause(p);row.reset=await snap();assert.equal(row.reset.clock,row.open.clock);
 }
 await use(visible('btn-fullscreen-speech'));
 await p.waitForFunction(()=>document.fullscreenElement&&document.querySelector('[data-testid=app-shell]')?.dataset.appMode==='stage');
 await pause(p);row.presentation=await p.evaluate(()=>({w:innerWidth,h:innerHeight,formula:!!document.querySelector('[data-testid=fullscreen-formula]')?.getClientRects().length,panel:!!document.querySelector('[data-testid=fullscreen-controls]')?.getClientRects().length,errors:document.querySelectorAll('.katex-error').length}));
 await p.keyboard.press('Escape');
 await p.waitForFunction(()=>!document.fullscreenElement&&document.querySelector('[data-testid=app-shell]')?.dataset.appMode==='studio');
 await pause(p);row.returned=await snap();assert.equal(row.open.clock,row.returned.clock);
};
try{
 for(const item of selected)await newtrial(item.id,1024,571,item.line%2===0,probe);
}finally{await finish()}
for(const r of report.rows){
 const f=r.images[0],cl=f?.controlsLayout;
 console.log('PF_ROW '+JSON.stringify([r.line,r.status,r.key,r.approval,f?.net,f?.strict,cl?.missed,cl?.drift,cl?.headerCollisions.length,f?.extra.map(a=>a[0]),f?.sha256,r.motion?.clock,r.returned?.clock,r.error?.slice(0,210)]))
}
assert.equal(report.rows.length,75);assert.ok(report.rows.every(r=>r.status==='CHECKED'));