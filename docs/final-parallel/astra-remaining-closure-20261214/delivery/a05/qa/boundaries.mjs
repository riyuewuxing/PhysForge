// MIT. Public runner. Synthetic lessons only, actual browser no external origin.
import fs from 'node:fs';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {startSubpathServer,launchBrowser,basePrefix,isAllowedRequest} from '../../../../astra-final-closure-20261213/delivery/a04/qa/server.mjs';
const {PF_UI_PRODUCT:product,PF_ART_SOURCE:build,GITHUB_SHA:runner,PF_HOST:host,PF_LANE:lane,PF_MM_PHASE:phase}=process.env;
const out='artifacts/'+phase+'-'+host+'-'+lane;
fs.mkdirSync(out,{recursive:true});
const report={product,build,runner,host,phase,lane,rows:[]}, save=()=>fs.writeFileSync(out+'/report.json',JSON.stringify(report,null,2));
const {server,origin}=await startSubpathServer(),browser=process.env.PF_BROWSER==='chromium'?await launchBrowser():await (await import('playwright'))[process.env.PF_BROWSER].launch({headless:false});
assert.equal(process.env.GITHUB_REF_NAME,'cloud/v4-astra-remaining-closure-a05-20261214');
report.engine=process.env.PF_BROWSER;
const scope=JSON.parse(fs.readFileSync(new URL('../../../../astra-final-closure-20261213/delivery/a04/qa/scope.json',import.meta.url)));
const pause=async p=>{await p.waitForTimeout(300);await p.evaluate(()=>document.fonts.ready.then(()=>true));};
const sha=b=>createHash('sha256').update(b).digest('hex');
const thermal='thermo-cycles-kinetic-md',grid='em-transformer-grid';
const keys=m=>scope.allowed.filter(q=>q.id.startsWith(m+'/')&&q.profile.startsWith('FULL_')).map(q=>q.id);
const shots=(await import('node:path')).default;
const newtrial=async(key,width,height,touch,fn)=>{
 const [model,preset]=key.split('/');
 const approval=scope.allowed.find(v=>v.id===key);
 assert.ok(approval?.profile.startsWith('FULL_'),key);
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
  if(!touch){await tools('btn-theme');await p.waitForFunction(()=>document.documentElement.dataset.theme==='projector');}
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
 return {raw,boundary,stage,controls,plates,covered,gross:area(raw)/whole,clipped:area(stage)/whole,net:(area(stage)-covered)/whole,
  controlsOnly:(area(stage)-mergeArea(plates.filter(([k])=>!k.startsWith('direct-scalar-'))))/whole,
  inkHash:cv.toDataURL('image/png').slice(-180),buffer:[cv.width,cv.height],preset:shell.dataset.activePreset,theme:document.documentElement.dataset.theme,fullscreen:!!document.fullscreenElement,
  values:[...document.querySelectorAll('[data-testid=right-control-panel] :is(input,select)')].map(e=>[e.dataset.testid||e.id,e.type,e.value,e.checked??null]),
  overflow:[document.documentElement.scrollWidth-W,document.documentElement.scrollHeight-H],broken:document.querySelectorAll('.katex-error').length};
}
const ctrl=(f,id)=>f.controls.find(([k])=>k===id)?.[1];
const steps=async({p,row,visible,tap,use,tools,shot,model,preset,width,height,touch})=>{
 const base=phase==='baseline';
 const cold=await shot('open');
 assert.equal(cold.preset,preset);
 const testGroups=async label=>{
   const btns=p.locator('[data-scalar-group]>button').filter({visible:true});
   const boxes=await btns.evaluateAll(els=>els.map(el=>{
     const b=el.getBoundingClientRect(),x=b.left+b.width/2,y=b.top+b.height/2;
     return {id:el.dataset.testid,box:[b.x,b.y,b.width,b.height],hit:el.contains(document.elementFromPoint(x,y))};
   }));
   (row.groups??={})[label]=boxes;
   if(!boxes.length)return;
   assert.ok(boxes.every(b=>b.hit),JSON.stringify(boxes));
   for(let i=0;i<boxes.length;i++){
    const button=btns.nth(i);
    await use(button);
    const editor=p.locator('[data-testid^=direct-scalar-value-]').filter({visible:true}).first();await editor.waitFor();
    const current=await editor.getAttribute('name');
    const submit=editor.locator('xpath=ancestor::form').locator('button[type=submit]');
    await submit.scrollIntoViewIfNeeded();
    const ok=await submit.evaluate(el=>{const b=el.getBoundingClientRect();return el.contains(document.elementFromPoint(b.left+b.width/2,b.top+b.height/2))});
    assert.ok(ok,boxes[i].id+' '+current+' submit occluded');
    if(label==='stage'&&lane==='cross'){
     // Some native fullscreen implementations consume Escape before DOM keydown.
     // Measure rather than suppress the browser. A delivered Escape must always close the editor.
     if(i===0){
      assert.equal(await p.evaluate(()=>!!document.fullscreenElement),true);
      await p.evaluate(()=>{window.__esc=[];document.addEventListener('keydown',e=>{if(e.key==='Escape')window.__esc.push([e.target?.dataset?.testid,e.isTrusted])},true);});
      await editor.press('Escape');await p.waitForTimeout(750);
      row.nativeEsc=await p.evaluate(()=>({keys:window.__esc,screen:!!document.fullscreenElement,shell:document.querySelector('[data-testid=app-shell]').dataset.presentationSurface,
        expanded:[...document.querySelectorAll('[data-scalar-group]>button[aria-expanded=true]')].map(b=>b.dataset.testid)}));
      console.log(row.key,JSON.stringify(row.nativeEsc));
      await shot('native-escape');
      if(row.nativeEsc.keys.length){assert.ok(row.nativeEsc.keys[0][1]);await editor.waitFor({state:'hidden'});}
      else assert.equal(row.nativeEsc.screen,false,'no browser or application action for Escape');
      if(!row.nativeEsc.screen){
       if(await editor.isVisible()){await editor.press('Escape');await editor.waitFor({state:'hidden'});}
       await tap('btn-fullscreen-speech');await p.waitForFunction(()=>!!document.fullscreenElement);await pause(p);
      }
     }else{await use(button);await editor.waitFor({state:'hidden'});}
    }else {await editor.press('Escape');await editor.waitFor({state:'hidden'});}
   }
  };
 if(model===grid){
  if(width>=1000)await testGroups('workbench');
  await tap('btn-fullscreen-speech');await p.waitForFunction(()=>!!document.fullscreenElement);
  const panel=visible('fullscreen-formula');
  await panel.waitFor();await pause(p);
  const values=p.getByTestId('stage-formula-values');
  const inspect=()=>panel.evaluate(el=>{
   const v=el.querySelector('[data-testid=stage-formula-values]');
   const dims=x=>x?[x.scrollTop,x.clientHeight,x.scrollHeight,x.clientWidth,x.scrollWidth]:null;
   const ledger=el.querySelector('[data-readout-id=grid-power]');
   const last=ledger?.lastElementChild||v?.lastElementChild;
   return {outer:dims(el),inner:dims(v),authored:ledger?.dataset.sourceSubstitutedLatex,
    lines:[...el.querySelectorAll('[data-testid=stage-formula-values] .pf-katex-row')].map(r=>[r.querySelector('.katex-html')?.textContent,r.scrollWidth,r.clientWidth,r.dataset.referenceFormulaFont]),
    lastBottom:last?.getBoundingClientRect().bottom,cardBottom:el.getBoundingClientRect().bottom};
  });
  row.entry=await inspect();
  const session=touch?await p.context().newCDPSession(p):null;
  const down=async element=>{
   const b=await element.boundingBox(),x=Math.round(b.x+Math.min(10,b.width*.1)),y=Math.round(Math.min(height-6,b.y+b.height*.84));
   if(touch){
    const send=(type,touchPoints)=>session.send('Input.dispatchTouchEvent',{type,touchPoints});
    await send('touchStart',[{x,y}]);
    for(let j=1;j<=8;j++){await send('touchMove',[{x,y:y-j*Math.floor(Math.min(y-10,Math.max(140,b.height*.75))/8)}]);await p.waitForTimeout(23)}
    await send('touchEnd',[]);
   }else{await p.mouse.move(x,y);await p.mouse.wheel(0,Math.ceil(b.height+800));}
   await pause(p);
  };
  for(const [el,part] of [[panel,'outer'],[values,'inner']])for(let i=0;i<5;i++){
   const size=(await inspect())[part];if(!size||size[2]-size[1]-size[0]<2)break;await down(el);
  }
  row.after=await inspect();await shot('values');
  if(width>=1000)await testGroups('stage');
  if(!base){
   const a=row.after;
   assert.ok(a.lines.length);
   assert.ok(a.lines.every(([s,w,c])=>w<=c+1),JSON.stringify(a.lines));
   assert.ok(!a.inner||a.inner[2]<=a.inner[1]+1,'nested vertical overflow');
   assert.ok(a.lastBottom<=Math.min(height,a.cardBottom)+2);
   if(['grid-zero-power','grid-10x-reference','high-voltage-10x-vs-20x'].includes(preset)){
    assert.ok(a.authored?.includes('P_r+'));
    assert.ok(a.lines.at(-1)[0].endsWith('W'));
   }
   await tap('btn-stage-readouts');await values.waitFor({state:'detached'});
   await tap('btn-stage-readouts');await values.waitFor();
  }
  await tap('btn-exit-fullscreen-speech');await p.waitForFunction(()=>!document.fullscreenElement);return;
 }
 if(model!==thermal||base)return;
 if(lane==='sizes'){
   if(width===768&&ctrl(cold,'btn-expand-oscilloscope')){
    const a=ctrl(cold,'stage-tool-dock'),b=ctrl(cold,'btn-expand-oscilloscope');
    assert.ok(a[0]+a[2]<b[0]);
    await tap('btn-expand-oscilloscope');
    const expanded=await shot('scope');
    const scale=ctrl(expanded,'floating-scope-dock');
    assert.ok(scale&&scale[1]+scale[3]<a[1]);
    await tap('btn-toggle-oscilloscope');
   }
   await testGroups('compact');return;
 }
 assert.ok(ctrl(cold,'right-control-panel'));
 if(width>=768&&width<=1023&&row.approval==='FULL_ADVANCE'){
   // App.tsx workbenchInstrumentConflict: tablet MD alternates these two banks.
   assert.ok(!ctrl(cold,'floating-scope-dock')&&ctrl(cold,'btn-expand-oscilloscope'));
   await tap('btn-expand-oscilloscope');await visible('floating-scope-dock').waitFor();
   const alt=await shot('tablet-scope');
   assert.ok(!ctrl(alt,'right-control-panel')&&ctrl(alt,'floating-scope-dock'));
   await tools('btn-tools-parameter-panel');await visible('right-control-panel').waitFor();
   const again=await shot('tablet-inspector',false);
   assert.ok(!ctrl(again,'floating-scope-dock'));assert.deepEqual(again.values,cold.values);
  }else assert.equal(!!ctrl(cold,'floating-scope-dock'),row.approval==='FULL_ADVANCE');
 await tools('btn-tools-parameter-panel');await p.getByTestId('right-control-panel').waitFor({state:'hidden'});
 const closed=await shot('closed',false);
 assert.ok(closed.raw[2]>cold.raw[2]);assert.equal(closed.values.length,0);
 await tap('btn-fullscreen-speech');await p.waitForFunction(()=>!!document.fullscreenElement);
 await shot('speech');
 await tap('btn-exit-fullscreen-speech');await p.waitForFunction(()=>!document.fullscreenElement);
 await visible('topbar').waitFor();
 if(!await visible('right-control-panel').isVisible())await tools('btn-tools-parameter-panel');
 await visible('right-control-panel').waitFor();
 const after=await shot('restored',false);
 assert.deepEqual(after.values,cold.values);assert.deepEqual(after.raw,cold.raw);
 const btn=p.locator('[data-scalar-group]>button').filter({visible:true}).first();await btn.waitFor();
 await use(btn);
 const editor=p.locator('#pf-thermal-direct-editor-dock input[type=number]').first();await editor.waitFor();
 const key=await editor.getAttribute('name');
 const before=Number(await editor.inputValue()),newValue=await editor.evaluate(e=>{
    const v=Number(e.value),step=Number(e.step)||1;
    return String(Number((v+step<=Number(e.max)?v+step:v-step).toFixed(6)));
 });
 if(preset==='md-400-pollen'||preset==='carnot-ideal-cycle')await shot('editor');
 const close=visible('btn-close-parameter-panel');
 const canClose=await close.evaluate(el=>{const b=el.getBoundingClientRect();return el.contains(document.elementFromPoint(b.left+b.width/2,b.top+b.height/2))});
 assert.ok(canClose,'local editor hides inspector dismiss');
 await editor.fill(newValue);
 await use(editor.locator('xpath=ancestor::form').locator('button[type=submit]'));
 await editor.waitFor({state:'hidden'});
 await pause(p);await use(btn);await editor.waitFor();
 const readback=Number(await editor.inputValue());row.direct={key,before,requested:Number(newValue),readback};
 assert.equal(readback,Number(newValue));assert.notEqual(readback,before);
 await editor.press('Escape');await editor.waitFor({state:'hidden'});
 const slider=p.locator('[data-testid=right-control-panel] input[type=range]').first();
 await slider.scrollIntoViewIfNeeded();
 const val=await slider.inputValue(),plot=visible('simulation-canvas');
 const identity=async()=>sha(await plot.evaluate(c=>c.toDataURL()));
 const h=await identity(), box=await slider.boundingBox();
 const x=box.x+box.width*(Number(val)>(Number(await slider.getAttribute('max'))+Number(await slider.getAttribute('min')))/2 ? .28 : .75),y=box.y+box.height*.5;
 if(touch)await p.touchscreen.tap(x,y);else {await p.mouse.move(box.x+.50*box.width,y);await p.mouse.down();await p.mouse.move(x,y,{steps:4});await p.mouse.up();}
 await pause(p);
 row.slider={name:await slider.getAttribute('data-testid'),before:val,after:await slider.inputValue(),plotBefore:h,plotAfter:await identity()};
 assert.notEqual(row.slider.after,val);assert.notEqual(row.slider.plotAfter,h);
 if(row.approval==='FULL_ADVANCE'){
  const time=()=>visible('topbar').locator('.tabular-nums').first().textContent();
  const start=await time();await tap('btn-play-pause');await pause(p);const end=await time();await tap('btn-play-pause');row.clock={start,end};assert.notEqual(start,end);
  assert.notEqual(await identity(),row.slider.plotAfter);
 }
};
try{
 report.browser=browser.version();
 if(lane==='desktop'){
   const hot=['builder-circuit-mna/divider-lamp-measurement'];
   for(const [w,h] of [[1280,720],[1733,864],[1920,1080],[2560,1440],[3840,2160]]) for(const key of hot) {
    await newtrial(key,w,h,false,async({row,shot})=>{
     const frame=await shot('open',w===1733||w===3840);
     assert.ok(frame.net>0&&frame.net<=frame.clipped+1e-6&&frame.clipped<=frame.gross+1e-6);
     for(const [k,v] of [['left-catalog-rail',52],['right-control-panel',200],['stage-tool-dock',176],['floating-scope-dock',369]]){
       const b=ctrl(frame,k);
       if(k==='stage-tool-dock'&&key.startsWith('builder-circuit-mna/')){
         // Reference MISSION §23 explicitly treats the electrical component bank separately.
         const bank=ctrl(frame,'b2-component-toolbar'),inspector=ctrl(frame,'right-control-panel');
         assert.ok(b&&bank&&inspector&&b[0]<=bank[0]&&b[0]+b[2]>=bank[0]+bank[2]&&b[0]+b[2]<inspector[0]);
         assert.ok(b[2]/w>=176/1024-.003&&b[2]>bank[2]+.07*w);
       }else if(b)assert.ok(Math.abs(b[2]/w-v/1024)<.003,k+': '+b[2]+' at '+w);
     }
    });
   }
 }else if(lane==='cross'||lane==='short'){
   const [w,h]=lane==='short'?[1000,500]:[1024,571];
   for(const key of lane==='short'?[thermal+'/md-400-pollen']:[grid+'/high-voltage-10x-vs-20x',grid+'/multi-tap-dual-secondary'])await newtrial(key,w,h,false,steps);
 }else throw Error(lane);
}finally{await finish()}
assert.ok(report.rows.length);
console.log(JSON.stringify(report.rows.map(r=>[r.key,r.width,r.status,r.images[0]?.raw,r.images[0]?.net,r.direct,r.after?.lines?.at(-1)])));
assert.ok(report.rows.every(q=>q.status==='CHECKED'));
