import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {launchBrowser,selectPreset,startDistServer} from '../../../scripts/visual-audit.mjs';
const root='apps/web/dist',mode=process.argv[2],out='artifacts/chat02-t03-atomic-'+mode;
const hash=b=>createHash('sha256').update(b).digest('hex'),git=(...a)=>execFileSync('git',a,{encoding:'utf8'}).trim(),source=git('rev-parse','HEAD');
const build=JSON.parse(fs.readFileSync(root+'/t02-build-provenance.json'));
assert.equal(build.source,source);
const walk=d=>fs.readdirSync(d,{withFileTypes:true}).sort((a,b)=>a.name<b.name?-1:a.name>b.name?1:0).flatMap(e=>{const p=path.join(d,e.name);return e.isDirectory()?walk(p):e.name==='t02-build-provenance.json'?[]:[[path.relative(root,p),hash(fs.readFileSync(p))]];});
assert.equal(build.distSha256,hash(JSON.stringify(walk(root))));assert.equal(build.indexSha256,hash(fs.readFileSync(root+'/index.html')));
const sizes={phone:[390,844],compact:[1024,571],hd:[1280,720],fhd:[1920,1080],qhd:[2560,1440],uhd:[3840,2160]};
const [width,height]=sizes[mode];fs.mkdirSync(out,{recursive:true});
const groups={
 'modern-photoelectric-compton':['photoelectric-sodium-violet','photoelectric-red-below-cutoff','photoelectric-shutter-closed','photoelectric-same-frequency-bright','photoelectric-high-energy-stopped','compton-molybdenum-90deg','compton-forward-zero','compton-backscatter','compton-short-xray'],
 'modern-rutherford-bohr':['rutherford-gold-foil-scatter','bohr-balmer-ensemble-vs-single','bohr-photon-vs-electron-excitation'],
 'stse-tokamak-magnetic-mirror':['mirror-trapped-bounce','mirror-loss-cone-escape','tokamak-helical-confinement']
};
function install(){
 const proto=CanvasRenderingContext2D.prototype,frames=new WeakMap(),arcs=new WeakMap();
 const fill=proto.fillRect,text=proto.fillText,arc=proto.arc;
 proto.arc=function(x,y,r,...a){const c=this.canvas,p=arcs.get(c),m=this.getTransform();if(p&&this.strokeStyle==='#ffffff'&&['#92400e','#fbbf24'].includes(this.fillStyle)){const b=c.getBoundingClientRect();p.push({x:(m.a*x+m.c*y+m.e)*b.width/c.width,y:(m.b*x+m.d*y+m.f)*b.height/c.height,r:(r+this.lineWidth/2)*Math.abs(m.a)*b.width/c.width});}return arc.call(this,x,y,r,...a)};
 proto.fillRect=function(x,y,w,h,...a){const c=this.canvas,t=this.getTransform();if(c.dataset.testid==='simulation-canvas'&&x===0&&y===0&&Math.abs(w*t.a-c.width)<3&&Math.abs(h*t.d-c.height)<3){frames.set(c,[]);arcs.set(c,[]);}return fill.call(this,x,y,w,h,...a)};
 proto.fillText=function(t,x,y,...a){const c=this.canvas,p=frames.get(c),m=this.getTransform();if(p){const b=c.getBoundingClientRect(),q=this.measureText(t),shrink=Number.isFinite(a[0])?Math.min(1,a[0]/Math.max(q.width,1e-9)):1,map=(x,y)=>[(m.a*x+m.c*y+m.e)*b.width/c.width,(m.b*x+m.d*y+m.f)*b.height/c.height];const l=map(x-q.actualBoundingBoxLeft*shrink,y-q.actualBoundingBoxAscent),r=map(x+q.actualBoundingBoxRight*shrink,y+q.actualBoundingBoxDescent);p.push({text:String(t),font:this.font,left:l[0],top:l[1],right:r[0],bottom:r[1]})}return text.call(this,t,x,y,...a)};
 window.__chat02Read=()=>{
   const stage=document.querySelector('[data-testid=three-stage-container]'),cv=document.querySelector('[data-testid=simulation-canvas]'),e=stage?.getClientRects().length?stage:cv;
   if(!e)return null;const r=e.getBoundingClientRect();
   const raw=e.dataset.quantumRendered||e.dataset.atomicRendered||e.dataset.s01Rendered||e.getAttribute('data-s01-rendered');
   const view=e.dataset.quantumView||e.dataset.atomicView;
   const bounds=e.getAttribute('data-s01-screen-bounds');
   const masks=['fullscreen-title','fullscreen-formula','fullscreen-controls','story-hud','stage-tool-dock','right-control-panel','floating-scope-dock','mirror-loss-cone','s01-torus-status'].flatMap(id=>{const x=document.querySelector('[data-testid='+id+']');if(!x||!x.getClientRects().length||getComputedStyle(x).visibility==='hidden')return [];const q=x.getBoundingClientRect();return q.width&&q.height?[{id,left:q.left-r.left,right:q.right-r.left,top:q.top-r.top,bottom:q.bottom-r.top}]:[]});
   return raw?{state:JSON.parse(raw),view:view?JSON.parse(view):null,bounds:bounds?JSON.parse(bounds):null,canvas:{width:r.width,height:r.height},texts:e===cv?(frames.get(cv)||[]):[],sampleArcs:e===cv?(arcs.get(cv)||[]):[],masks,stage:e.dataset.testid}:null;
 };
}
const report={source,build,mode,rows:[],errors:[],external:[],status:'RUNNING'};
const site=await startDistServer(),browser=await launchBrowser();
const settle=p=>p.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame)});
const read=p=>p.evaluate(()=>window.__chat02Read());
const overlap=(a,b,pad=1)=>a.left<b.right-pad&&a.right>b.left+pad&&a.top<b.bottom-pad&&a.bottom>b.top+pad;
const clock=s=>s?.outerTime??s?.t;
const ready=p=>p.waitForFunction(()=>{const f=window.__chat02Read?.();return f?.state&&Number.isFinite(f.state.outerTime??f.state.t)&&f.canvas.width>0&&f.canvas.height>0;},{},{timeout:15000});
const theme=async(p,t)=>{if(await p.locator('html').getAttribute('data-theme')===t)return;await p.getByTestId('btn-tools-menu').click();await p.getByTestId('btn-theme').click();await p.waitForFunction(t=>document.documentElement.dataset.theme===t,t);if(await p.getByTestId('tools-menu').isVisible())await p.getByTestId('btn-tools-menu').click();};
async function photo(p,row,tag,expected){
 await ready(p);await settle(p);const f=await read(p),file=row.model+'--'+row.preset+'--'+tag+'.png';
 const rec={tag,file,sha256:hash(await p.screenshot({path:out+'/'+file,animations:'disabled'})),issues:[],frame:f};row.captures.push(rec);
 if(!f){rec.issues.push('no same-frame model state');return;}
 if(expected&&JSON.stringify(f.state)!==JSON.stringify(expected))rec.issues.push('physical state changed during layout/theme transition');
 const texts=f.texts.filter(t=>t.right-t.left>1&&t.bottom-t.top>1);
 if(f.stage==='simulation-canvas'&&row.model!=='stse-tokamak-magnetic-mirror'&&texts.length<10)rec.issues.push('missing actual glyph probe');
 for(const t of texts){
  if(t.left< -1||t.right>f.canvas.width+1||t.top< -1||t.bottom>f.canvas.height+1)rec.issues.push({type:'glyph-clip',text:t.text});
  for(const m of f.masks)if(overlap(t,m))rec.issues.push({type:'glyph-mask',text:t.text,mask:m.id});
 }
 for(let i=0;i<texts.length;i++)for(let j=i+1;j<texts.length;j++)if(overlap(texts[i],texts[j]))rec.issues.push({type:'glyph-pair',a:texts[i].text,b:texts[j].text});
 if(row.model==='modern-photoelectric-compton'&&f.state.mode==='photoelectric'){
  const samples=f.sampleArcs; if(samples.length!==1)rec.issues.push({type:'sample-marker-probe',count:samples.length});
  for(const a of samples)for(const t of texts.filter(t=>['-7','-3','0','3','6'].includes(t.text))){
    const dx=Math.max(t.left-a.x,0,a.x-t.right),dy=Math.max(t.top-a.y,0,a.y-t.bottom);
    if(Math.hypot(dx,dy)<a.r)rec.issues.push({type:'sample-tick-overlap',label:t.text,arc:a,box:t});
  }
 }
 if(row.model==='modern-rutherford-bohr'&&f.state.mode==='rutherford'&&f.canvas.width<=500&&f.canvas.height>=300&&f.canvas.height>=f.canvas.width*.85){
  const match=(prefix)=>texts.find(t=>t.text.startsWith(prefix)),center=t=>(t.left+t.right)/2;
  const left=['K =','b =','解析 θ','远区数值 θ','解析 r','数值最近点'].map(match);
  const right=['核尺度经过','当前 r','库仑力','相对能量漂移','演示 '].map(match);
  for(const list of [left,right]){
    if(list.some(t=>!t))rec.issues.push('missing ordered ledger value');
    else for(let i=1;i<list.length;i++)if(list[i].top<=list[i-1].bottom+1||Math.abs(center(list[i])-center(list[0]))>6)rec.issues.push({type:'ledger-order',a:list[i-1],b:list[i]});
  }
 }
 if(f.bounds){const b=f.bounds;if(!b.visible||b.left< -1||b.top< -1||b.right>f.canvas.width+1||b.bottom>f.canvas.height+1)rec.issues.push({type:'primary-clip',b});for(const m of f.masks)if(overlap(b,m,2))rec.issues.push({type:'primary-mask-bbox-review',mask:m.id});}
}
async function open(p,model,preset){
 await p.goto(site.origin+'/PhysForge/?model='+model,{waitUntil:'networkidle'});
 await p.waitForFunction(m=>document.querySelector('[data-testid=app-shell]')?.dataset.modelId===m,model);
 if(!await p.getByTestId('preset-select').count())await p.getByTestId('rail-btn-parameters').click();
 await selectPreset(p,preset,true);
 await p.waitForFunction(()=>{const s=window.__chat02Read?.()?.state;return s&&(s.outerTime??s.t)===0;});
 await settle(p);
}
async function hide(p){if(await p.getByTestId('btn-close-parameter-panel').isVisible())await p.getByTestId('btn-close-parameter-panel').click();await settle(p);}
async function classroom(p){await p.getByTestId('btn-fullscreen-speech').click();await p.getByTestId('fullscreen-controls').waitFor();}
async function exit(p){await p.getByTestId('btn-exit-fullscreen-speech').click();await settle(p);}
function context(){return browser.newContext({viewport:{width,height},deviceScaleFactor:mode==='phone'?2:1,locale:'zh-CN',serviceWorkers:'block'});}
async function run(model,preset,task){
 const row={model,preset,captures:[],errors:[],status:'HOLD'};report.rows.push(row);
 const ctx=await context();await ctx.addInitScript(install);const p=await ctx.newPage();p.setDefaultTimeout(10000);
 p.on('pageerror',e=>report.errors.push({model,preset,message:e.message}));p.on('request',r=>{if(/^https?:/.test(r.url())&&!r.url().startsWith(site.origin+'/'))report.external.push(r.url());});
 try{await task(p,row);if(row.captures.length&&row.captures.every(x=>!x.issues.length))row.status='PASS_SCOPED';}
 catch(e){row.errors.push(String(e.stack??e));await photo(p,row,'HOLD').catch(()=>{});}
 finally{await ctx.close();fs.writeFileSync(out+'/report.json',JSON.stringify(report));}
}
try{
 for(const [model,ids] of Object.entries(groups).filter(([m])=>m!=='stse-tokamak-magnetic-mirror')){
  for(const preset of ids)await run(model,preset,async(p,row)=>{
   await open(p,model,preset);await hide(p);await ready(p);const first=(await read(p)).state;assert.equal(clock(first),0);
   for(const th of ['chalkboard','projector']){
    await theme(p,th);await photo(p,row,th+'-workbench',first);await classroom(p);await photo(p,row,th+'-classroom',first);
    if(model==='stse-tokamak-magnetic-mirror'){
     const toggle=p.getByTestId('btn-view-3d-fullscreen');await toggle.click();await ready(p);await settle(p);
     await photo(p,row,th+'-alternate',null);const s=(await read(p))?.state;assert.equal(clock(s),0,'3D switch changed time');await toggle.click();
    }
    await exit(p);
   }
  });
  if(model==='stse-tokamak-magnetic-mirror')continue; // custom dynamic deck requires separate event-based checks
  await run(model,'stock-story',async(p,row)=>{
   await open(p,model,ids[0]);const menu=p.getByTestId('preset-select'),options=await menu.locator('option').evaluateAll(es=>es.filter(e=>e.value).map(e=>e.value));assert.deepEqual([...options].sort(),[...ids].sort());
   const expected={};for(const id of options){await selectPreset(p,id,true);await settle(p);expected[id]=(await read(p)).state;}
   await hide(p);
   for(const th of ['chalkboard','projector']){
    await theme(p,th);await classroom(p);await p.getByTestId('btn-toggle-story').click();const hud=p.getByTestId('story-hud'),beats=hud.getByRole('button',{name:/第 \d+ 镜：/});
    await p.getByTestId('story-progress').waitFor();await beats.first().waitFor();assert.equal(await beats.count(),options.length);
    for(let i=0;i<options.length;i++){
      const id=options[i];await beats.nth(i).click();
      await p.waitForFunction(({i,n,s})=>document.querySelector('[data-testid=story-progress]')?.textContent===(i+1)+'/'+n&&JSON.stringify(window.__chat02Read?.()?.state)===JSON.stringify(s),{i,n:options.length,s:expected[id]});
      await photo(p,row,th+'-beat-'+id,expected[id]);assert.ok((await p.getByTestId('story-caption').textContent())?.trim());
    }
    await beats.first().click();await p.waitForFunction(s=>JSON.stringify(window.__chat02Read?.()?.state)===JSON.stringify(s),expected[options[0]]);await p.getByTestId('btn-toggle-story').click();await hud.waitFor({state:'hidden'});await exit(p);
   }
  });
 }
 report.status=report.rows.every(r=>r.status==='PASS_SCOPED')&&!report.errors.length&&!report.external.length?'PASS_SCOPED':'HOLD';
 assert.equal(report.status,'PASS_SCOPED','actual risk-matrix review holds; see report');
}finally{await browser.close();await new Promise(r=>site.server.close(r));fs.writeFileSync(out+'/report.json',JSON.stringify(report));}
