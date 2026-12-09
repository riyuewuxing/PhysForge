// U4 actual browser matrix. This is a geometry/render evidence screen, not
// physical or formal acceptance. The inventory excludes the held mixed module.
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {launchBrowser,startDistServer,selectPreset} from './visual-audit.mjs';
const inv=JSON.parse(fs.readFileSync('docs/final-parallel/ui-reference-chat/U4_REFERENCE_INVENTORY.json','utf8'));
assert.equal(inv.keys.length,256);assert.equal(new Set(inv.keys.map(k=>k.model)).size,42);
assert.equal(new Set(inv.keys.map(k=>k.model+'::'+k.preset)).size,256);
assert.ok(!inv.keys.some(k=>k.model==='stse-em-launch-regen-brake'));
// Only ten already authorized passive classroom initial states. No clicks, playback, keys,
// edits, mode switches, presentation changes, menu actions or hidden loads are commanded.
const keys=[["M10","astro-orbital-mechanics","binary-lagrange-roche"],["B1","builder-composite-em-field","misconception-lorentz-work"],["C03","comp-relativity-quantum-tunneling","minkowski-lorentz-twins"],["M04","mech-projectile-coupling","flat-throw-onto-37deg"],["N03","modern-nuclear-recoil-decay","half-life-mc-ensemble"],["N01","modern-photoelectric-compton","photoelectric-sodium-violet"],["N02","modern-rutherford-bohr","bohr-balmer-ensemble-vs-single"],["S02","stse-em-devices-suite","hall-electron-vs-hole"],["S04","stse-gravity-assist-rendezvous","rendezvous-prograde-paradox"],["S01","stse-tokamak-magnetic-mirror","mirror-trapped-bounce"]].map(([id,model,preset])=>({id,model,preset}));const sz=Number(process.env.PF_UI_SIZE);assert.ok([0,1,2,3].includes(sz));const shard=0,wide=false,pilot=false;
const entry=process.env.PF_SHELL_EXPECTED_ENTRY,product=process.env.PF_UI_PRODUCT;
assert.ok(entry&&product);
const out=path.resolve('artifacts/p03-passive-four-'+sz);fs.mkdirSync(out,{recursive:true});
const report={source:process.env.GITHUB_SHA,product,entry,pilot,wide,shard,scope:'INITIAL_PAUSED_PASSIVE_WORKBENCH_ONLY_NO_INPUT_NO_OTHER_MODES',rows:[],errors:[]};
const sha=b=>createHash('sha256').update(b).digest('hex');
const {server,origin}=await startDistServer(),browser=await launchBrowser();
const [width,height]=[[1280,720],[1920,1080],[2560,1440],[3840,2160]][sz],u=Math.min(width/1024,height/571);
try{
 for(const k of keys)for(const theme of ['chalkboard']){
  const row={...k,theme,width,height,issues:[],errors:[],external:[],states:[]};report.rows.push(row);
  const ctx=await browser.newContext({viewport:{width,height},locale:'zh-CN',deviceScaleFactor:1,serviceWorkers:'block'}),p=await ctx.newPage();
  p.setDefaultTimeout(15000);
  p.on('pageerror',e=>row.errors.push(e.message));
  p.on('request',r=>{if(/^https?:/.test(r.url())&&new URL(r.url()).origin!==new URL(origin).origin)row.external.push(r.url());});
  p.on('response',r=>{if(r.status()>=400)row.errors.push(r.status()+' '+r.url());});
  const settle=()=>p.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);});
  const ready=async()=>{
   await p.waitForFunction(model=>{
    const visible=n=>n&&n.checkVisibility({visibilityProperty:true,contentVisibilityAuto:true})&&n.getBoundingClientRect().width>2&&n.getBoundingClientRect().height>2;
    const three=document.querySelector('[data-testid="three-stage-container"]');
    if(visible(three?.querySelector('canvas')))return model!=='em-3d-magnetic-fields'||!!three.getAttribute('data-magnetic-rendered');
    const c=document.querySelector('[data-testid="simulation-canvas"]');
    if(!visible(c)||!c.width||!c.height)return false;
    const ctx=c.getContext('2d');if(!ctx)return false;
    const d=ctx.getImageData(0,0,c.width,c.height).data;
    const colors=new Set();for(let i=0;i<d.length;i+=4*113){if(d[i+3])colors.add((d[i]<<16)|(d[i+1]<<8)|d[i+2]);if(colors.size>8)return true;}
    return false;
   },k.model,{timeout:20000});
   await settle();
  };
  const capture=async mode=>{
   await ready();
   const state={mode,issues:[]};row.states.push(state);
   state.geometry=await p.evaluate(()=>{
    const el=id=>document.querySelector('[data-testid="'+id+'"]');
    const box=e=>{if(!e||!e.checkVisibility({visibilityProperty:true,contentVisibilityAuto:true}))return null;const r=e.getBoundingClientRect();if(!r.width||!r.height)return null;return {x:r.x,y:r.y,w:r.width,h:r.height,ratio:r.width/innerWidth};};
    const ids=['left-catalog-rail','right-control-panel','topbar-transport','stage-tool-dock','floating-scope-dock','b2-component-toolbar','fullscreen-title','fullscreen-formula','fullscreen-controls'];
    const boxes=Object.fromEntries(ids.map(id=>[id,box(el(id))]));
    const hit=id=>{const e=el(id),b=box(e);if(!b)return null;const n=document.elementFromPoint(b.x+b.w/2,b.y+b.h/2);return {...b,hit:n===e||e.contains(n)};};
    const ruler=el('btn-tool-ruler'),scope=el('floating-scope-dock');
    const canvas=box(el('three-stage-container')?.querySelector('canvas'))??box(el('simulation-canvas'));
    return {boxes,canvas,toolRow:box(ruler?.parentElement),scopeParent:scope?.offsetParent?.clientWidth??null,hits:Object.fromEntries(['btn-tool-ruler','btn-tool-protractor','btn-reset-view','btn-exit-fullscreen-speech'].map(id=>[id,hit(id)])),entry:[...document.scripts].map(e=>e.src).find(s=>/\/assets\/index-[^/]+\.js$/.test(s)),formulaErrors:document.querySelectorAll('.katex-error').length,mode:el('app-shell')?.dataset.appMode,renderMarkers:[...document.querySelectorAll('[data-testid="simulation-canvas"],[data-testid="three-stage-container"]')].map(n=>Object.keys(n.dataset).filter(k=>/render|bounds/i.test(k)))};
   });
   const g=state.geometry,b=g.boxes,issue=s=>state.issues.push(s),ratio=(id,want)=>{if(!b[id]||Math.abs(b[id].ratio-want)>.003)issue(id+' ratio '+b[id]?.ratio+' expected '+want);};
   if(!g.entry||new URL(g.entry).pathname!==entry)issue('served identity mismatch');
   if(!g.canvas)issue('no painted canvas');
   if(g.formulaErrors)issue('KaTeX parse errors '+g.formulaErrors);
   if(mode==='studio'){
    ratio('left-catalog-rail',52/1024);ratio('right-control-panel',200/1024);ratio('topbar-transport',208/1024);
    const circuit=!!b['b2-component-toolbar'];
    if(!g.toolRow)issue('missing tool row');
    else{if(circuit?g.toolRow.ratio<176/1024-.003:Math.abs(g.toolRow.ratio-176/1024)>.003)issue('tool width');if(Math.abs(g.toolRow.h-68*u)>3)issue('tool height');}
    if(b['floating-scope-dock'])ratio('floating-scope-dock',circuit?Math.min(369*width/1024,g.scopeParent-200*width/1024-4*16*u-280*u)/width:369/1024);
    for(const id of ['btn-tool-ruler','btn-tool-protractor','btn-reset-view'])if(!g.hits[id]?.hit||g.hits[id].h<48*u-2)issue(id+' blocked/undersized');
    const overlap=(a,b)=>a&&b&&Math.min(a.x+a.w,b.x+b.w)-Math.max(a.x,b.x)>2&&Math.min(a.y+a.h,b.y+b.h)-Math.max(a.y,b.y)>2;
    for(const [a,c] of [['stage-tool-dock','floating-scope-dock'],['right-control-panel','floating-scope-dock'],['stage-tool-dock','right-control-panel']])if(overlap(b[a],b[c]))issue(a+' overlaps '+c);
   }else if(!g.hits['btn-exit-fullscreen-speech']?.hit)issue('fullscreen exit blocked');
   for(const [id,q] of Object.entries(b))if(q&&(q.x<-2||q.y<-2||q.x+q.w>width+2||q.y+q.h>height+2))issue(id+' outside viewport');
   const file=k.model+'--'+k.preset+'--'+theme+'--'+mode+'.png';
   const png=await p.screenshot({path:path.join(out,file)});state.screenshot={file,sha256:sha(png)};
  };
  try{
   await p.goto(origin+'/PhysForge/?model='+encodeURIComponent(k.model)+'&preset='+encodeURIComponent(k.preset),{waitUntil:'domcontentloaded'});
   await p.waitForFunction(m=>document.querySelector('[data-testid=app-shell]')?.dataset.modelId===m,k.model);
   await p.getByTestId('preset-select').waitFor({state:'visible'});
   await p.waitForFunction(w=>document.querySelector('[data-testid="preset-select"]')?.value===w,k.preset);assert.equal(await p.getByTestId('preset-select').inputValue(),k.preset);
   const button=p.getByTestId('btn-play-pause');assert.equal(await button.getAttribute('aria-label'),'运行');assert.equal(await p.locator('html').getAttribute('data-theme'),theme);
   await capture('studio');assert.equal(await button.getAttribute('aria-label'),'运行');assert.equal(await p.getByTestId('preset-select').inputValue(),k.preset);row.noInputs=true;
  }catch(e){row.errors.push(String(e));try{const file=k.model+'--'+k.preset+'--'+theme+'--failure.png';const png=await p.screenshot({path:path.join(out,file)});row.failure={file,sha256:sha(png)}}catch{}}
  finally{await ctx.close();}
  console.log(k.model,k.preset,theme,row.states.map(s=>s.mode+':'+s.issues.length).join(','),row.errors.length);
  fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(report,null,2)+'\n');
 }
}catch(e){report.errors.push(String(e));}
finally{await browser.close();await new Promise(r=>server.close(r));report.status=report.errors.length||report.rows.length!==keys.length||report.rows.some(r=>r.errors.length||r.external.length||r.issues.length||!r.noInputs||r.states.length!==1||r.states.some(s=>s.issues.length))?'FAIL':'PASS_SCREEN';fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(report,null,2)+'\n');if(report.status==='FAIL')process.exitCode=1;}
