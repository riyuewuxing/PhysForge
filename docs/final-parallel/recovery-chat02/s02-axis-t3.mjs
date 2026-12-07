import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {launchBrowser,selectPreset,startDistServer} from '../../../scripts/visual-audit.mjs';
const model='stse-em-devices-suite',out='artifacts/recovery-chat02-t3-s02-axis';
const ids=['cyclotron-classic-vs-rel','hall-electron-vs-hole','mhd-peak-power','velocity-selector-spectrometer','cyclotron-gap-classroom','flowmeter-open-circuit'];
const story=[['s02-particle-devices',4],['s02-field-sensors',1],['s02-field-sensors',3],['s02-particle-devices',1],['s02-particle-devices',3],['s02-field-sensors',4]];
const sizes={phone:[390,844],compact:[1024,571],hd:[1280,720],fhd:[1920,1080],qhd:[2560,1440],uhd:[3840,2160]};
const size=process.argv[2]??'compact';assert.ok(sizes[size]);
const selection=process.argv[3]??'all';assert.ok(['all','cyclotron-only'].includes(selection));
const selectedIds=selection==='all'?ids:ids.filter(id=>id.startsWith('cyclotron-'));
const source=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),hash=b=>createHash('sha256').update(b).digest('hex');
assert.equal(source,process.env.GITHUB_SHA);assert.equal(fs.existsSync('simulations/stse-em-launch-regen-brake'),false);
const build=JSON.parse(fs.readFileSync('apps/web/dist/t02-build-provenance.json'));assert.equal(build.source,source);
const output=out+'-'+size;fs.mkdirSync(output,{recursive:true});
const report={source,build,size,rows:[],external:[],errors:[],status:'HOLD'};
const save=()=>fs.writeFileSync(output+'/report.json',JSON.stringify(report,null,2));
const {server,origin}=await startDistServer(),browser=await launchBrowser();
const settle=page=>page.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);});
const overlap=(a,b)=>a.left<b.right-2&&a.right>b.left+2&&a.top<b.bottom-2&&a.bottom>b.top+2;
function inspect(){
 const s=document.querySelector('[data-testid=three-stage-container]'),c=s?.querySelector('canvas'),r=c?.getBoundingClientRect();
 if(!s||!r)return null;
 const local=e=>{const b=e.getBoundingClientRect();return {left:b.left-r.left,right:b.right-r.left,top:b.top-r.top,bottom:b.bottom-r.top};};
 const visible=e=>e&&e.getClientRects().length&&getComputedStyle(e).visibility==='visible';
 const caption=s.querySelector('[data-testid=s02-spatial-readout]');
 const overlays=['fullscreen-title','fullscreen-formula','fullscreen-controls','story-hud','floating-scope-dock','right-control-panel','three-axis-widget'].flatMap(id=>{const e=document.querySelector('[data-testid='+id+']');return visible(e)?[{id,...local(e)}]:[]});
 const labels=[...s.querySelectorAll('[data-device-label]')].filter(visible).map(e=>({name:e.dataset.deviceLabel,...local(e)}));
 const picker=document.querySelector('[data-testid=story-deck-select]');
 const color=e=>{const f=getComputedStyle(e);return {fg:f.color,bg:f.backgroundColor};};
 return {view:JSON.parse(s.dataset.s02SpatialBounds||'null'),axis:s.querySelector('[data-magnetic-axis-widget]')?.getAttribute('data-axis-orientation'),caption:caption&&{...local(caption),text:caption.textContent,scrollWidth:caption.scrollWidth,width:caption.clientWidth,fontSize:parseFloat(getComputedStyle(caption).fontSize)},overlays,labels,picker:visible(picker)?color(picker):null,morph:Number(s.dataset.morphT),size:{w:r.width,h:r.height},state:{...s.dataset}};
}
const contrast=({fg,bg})=>{const lum=x=>x.match(/\d+(?:\.\d+)?/g).slice(0,3).map(Number).map(v=>v/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4).reduce((a,v,i)=>a+v*[.2126,.7152,.0722][i],0);const a=lum(fg),b=lum(bg);return (Math.max(a,b)+.05)/(Math.min(a,b)+.05);};
try{
 for(const [i,id] of ids.entries()){
 if(!selectedIds.includes(id))continue;
 const row={id,captures:[],issues:[],status:'HOLD'};report.rows.push(row);
 const [width,height]=sizes[size],ctx=await browser.newContext({viewport:{width,height},locale:'zh-CN',serviceWorkers:'block'}),page=await ctx.newPage();page.setDefaultTimeout(15000);
 page.on('pageerror',e=>report.errors.push({id,message:e.message}));page.on('request',r=>{if(/^https?:/.test(r.url())&&new URL(r.url()).origin!==new URL(origin).origin)report.external.push(r.url());});
 const toggle=page.getByTestId('btn-view-3d-fullscreen'),stage=page.getByTestId('three-stage-container');
 const shot=async(tag,checkSpatial=true)=>{
  await settle(page);
  if(checkSpatial)await page.waitForFunction(()=>{const s=document.querySelector('[data-testid=three-stage-container]');const v=JSON.parse(s?.dataset.s02SpatialBounds||'null');return v?.bounds&&v.automatic&&!v.animating&&Number(s.dataset.morphT)===0;},null,{timeout:12000});
  const frame=await page.evaluate(inspect),name=id+'-'+tag+'.png',buf=await page.screenshot({path:path.join(output,name)});const issues=[];
  if(checkSpatial){
   const {view,caption,overlays,labels,size}=frame,b=view.bounds;
   if(!b.visible||b.left<0||b.right>size.w+1||b.top<0||b.bottom>size.h+1)issues.push({type:'mesh-clip',b,size});
   if(!frame.axis||frame.axis.split(';').length!==3)issues.push({type:'physical-axis-missing'});
   if(width>=3840&&caption.fontSize<20)issues.push({type:'uhd-caption-size',px:caption.fontSize});
   if(caption){if(overlap(b,caption))issues.push({type:'mesh-caption',b,caption});if(caption.scrollWidth>caption.width+2)issues.push({type:'caption-overflow',caption});for(const o of overlays)if(overlap(caption,o))issues.push({type:'caption-overlay',o});}
   for(const o of overlays)if(overlap(b,o))issues.push({type:'mesh-overlay',o,b});
   for(const l of labels){if(l.left< -1||l.right>size.w+1||l.top< -1||l.bottom>size.h+1)issues.push({type:'label-clip',l});if(caption&&overlap(l,caption))issues.push({type:'label-caption',l});for(const o of overlays)if(overlap(l,o))issues.push({type:'label-overlay',l,o});}
  }
  const title=await page.evaluate(()=>{
    const t=document.querySelector('[data-testid=fullscreen-title]'),a=document.querySelector('[data-testid=presentation-stage-area]'),f=document.querySelector('[data-testid=fullscreen-formula]');
    if(!t||!a||!t.firstElementChild)return null;
    const c=t.firstElementChild,s=getComputedStyle(c),r=t.getBoundingClientRect(),q=c.getBoundingClientRect();
    const lineHeight=Number.parseFloat(s.lineHeight)||Number.parseFloat(s.fontSize)*1.2;
    return {text:c.textContent,width:r.width,areaWidth:a.clientWidth,lines:q.height/lineHeight,docked:f?.dataset.layout==='docked'&&!t.classList.contains('absolute')};
  });
  if(size==='phone'&&tag.endsWith('-direct')&&id.startsWith('cyclotron-')&&(!title?.docked||title.width<title.areaWidth*.65||title.lines>2.1))issues.push({type:'cyclotron-docked-title-excess-wrap',title});
  const picker=await page.getByTestId('story-deck-select').count()?await page.getByTestId('story-deck-select').evaluate(e=>({fg:getComputedStyle(e).color,bg:getComputedStyle(e).backgroundColor})):null;
  if(tag.startsWith('projector')&&picker&&contrast(picker)<4.5)issues.push({type:'picker-contrast',picker,ratio:contrast(picker)});
  row.captures.push({tag,name,sha256:hash(buf),frame,title,picker,issues});row.issues.push(...issues.map(x=>({tag,...x})));save();
 };
 try{
  await page.goto(origin+'/PhysForge/?model='+model+'&preset='+id,{waitUntil:'networkidle'});
  await page.waitForFunction(m=>document.querySelector('[data-testid=app-shell]')?.dataset.modelId===m,model);
  if(!await page.getByTestId('btn-close-parameter-panel').isVisible())await page.getByTestId('rail-btn-parameters').click();
  await selectPreset(page,id,true);if(await page.getByTestId('btn-close-parameter-panel').isVisible())await page.getByTestId('btn-close-parameter-panel').click();
  for(const t of ['chalkboard','projector']){
   if(await page.locator('html').getAttribute('data-theme')!==t){await page.getByTestId('btn-tools-menu').click();await page.getByTestId('btn-theme').click();await page.waitForFunction(t=>document.documentElement.dataset.theme===t,t);if(await page.getByTestId('tools-menu').isVisible())await page.getByTestId('btn-tools-menu').click();}
   await page.getByTestId('btn-fullscreen-speech').click();await toggle.waitFor();
   if((await toggle.textContent()).includes('3D 空间'))await toggle.click();
   await stage.waitFor();await shot(t+'-direct');
   if(size==='hd'&&t==='chalkboard'){
    const before=await page.evaluate(inspect),c=stage.locator('canvas').first(),r=await c.boundingBox(),x=r.x+r.width*.48,y=r.y+r.height*.43;
    await page.mouse.move(x,y);await page.mouse.down();await page.mouse.move(x+45,y+18,{steps:6});await page.mouse.up();
    await page.waitForFunction(a=>{const s=document.querySelector('[data-testid=three-stage-container]');const v=JSON.parse(s?.dataset.s02SpatialBounds||'null');return v&&!v.automatic&&s.querySelector('[data-magnetic-axis-widget]')?.getAttribute('data-axis-orientation')!==a;},before.axis,{timeout:10000});
    await settle(page);const after=await page.evaluate(inspect);row.manualOrbit={beforeAxis:before.axis,afterAxis:after.axis,automatic:after.view.automatic};await shot(t+'-manual-orbit',false);
   }
   await toggle.click();await stage.waitFor({state:'detached',timeout:15000});
   await page.getByTestId('btn-toggle-story').click();const picker=page.getByTestId('story-deck-select');await picker.selectOption(story[i][0]);const beats=page.getByTestId('story-hud').getByRole('button',{name:/第 \d+ 镜：/});await beats.nth(story[i][1]).click();await page.waitForFunction(n=>document.querySelector('[data-testid=story-progress]')?.textContent===n,(story[i][1]+1)+'/5');
   await settle(page);await shot(t+'-story',id==='cyclotron-gap-classroom');
   // Every formula row must be reachable by real user scrolling.
   if(await page.getByTestId('fullscreen-formula').isVisible()){
    const panel=page.getByTestId('fullscreen-formula');const before=await panel.evaluate(e=>({top:e.scrollTop,max:e.scrollHeight-e.clientHeight}));
    if(before.max>2){await panel.hover();await page.mouse.wheel(0,Math.max(100,before.max+100));await page.waitForTimeout(160);const after=await panel.evaluate(e=>e.scrollTop);if(after<before.max-3)row.issues.push({tag:t+'-story',type:'formula-scroll-inaccessible',before,after});await shot(t+'-story-scroll',false);}
   }
   await page.getByTestId('btn-toggle-story').click();await page.getByTestId('story-hud').waitFor({state:'hidden'});await page.getByTestId('btn-exit-fullscreen-speech').click();
   // Stock selection is restored explicitly because authored Story can edit parameters.
   if(!await page.getByTestId('btn-close-parameter-panel').isVisible())await page.getByTestId('rail-btn-parameters').click();
   await selectPreset(page,id,true);if(await page.getByTestId('btn-close-parameter-panel').isVisible())await page.getByTestId('btn-close-parameter-panel').click();
  }
  row.status=row.issues.length?'HOLD_OBSERVED':'CAPTURED_REVIEW_PENDING';
 }catch(e){row.error=String(e.stack??e);await shot('HOLD',false).catch(()=>{});if(report.errors.length)throw new Error('Page exception: '+JSON.stringify(report.errors));}finally{await ctx.close();save();}
 }
 report.status=report.rows.length===selectedIds.length&&report.rows.every(r=>r.status==='CAPTURED_REVIEW_PENDING')&&!report.external.length&&!report.errors.length?'CAPTURED_REVIEW_PENDING':'HOLD';assert.equal(report.status,'CAPTURED_REVIEW_PENDING');
}finally{await browser.close();await new Promise(r=>server.close(r));save();}
