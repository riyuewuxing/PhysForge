import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {launchBrowser,selectPreset,startDistServer} from '../../../scripts/visual-audit.mjs';
const root='apps/web/dist',mode=process.argv[2],out='artifacts/chat02-t03-story-'+mode;
const hash=b=>createHash('sha256').update(b).digest('hex'),git=(...a)=>execFileSync('git',a,{encoding:'utf8'}).trim(),source=git('rev-parse','HEAD');
const build=JSON.parse(fs.readFileSync(root+'/t02-build-provenance.json'));
assert.equal(build.source,'5404fff08edc57075b889bf98ecd0a73b82f3cdc');
assert.equal(build.distSha256,'54ae533b68d68b407db51d2fe1fc2b844120cefe4b63edee642319bef6afd5d4');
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
 const proto=CanvasRenderingContext2D.prototype,frames=new WeakMap();
 const fill=proto.fillRect,text=proto.fillText;
 proto.fillRect=function(x,y,w,h,...a){const c=this.canvas,t=this.getTransform();if(c.dataset.testid==='simulation-canvas'&&x===0&&y===0&&Math.abs(w*t.a-c.width)<3&&Math.abs(h*t.d-c.height)<3)frames.set(c,[]);return fill.call(this,x,y,w,h,...a)};
 proto.fillText=function(t,x,y,...a){const c=this.canvas,p=frames.get(c),m=this.getTransform();if(p){const b=c.getBoundingClientRect(),q=this.measureText(t),shrink=Number.isFinite(a[0])?Math.min(1,a[0]/Math.max(q.width,1e-9)):1,map=(x,y)=>[(m.a*x+m.c*y+m.e)*b.width/c.width,(m.b*x+m.d*y+m.f)*b.height/c.height];const l=map(x-q.actualBoundingBoxLeft*shrink,y-q.actualBoundingBoxAscent),r=map(x+q.actualBoundingBoxRight*shrink,y+q.actualBoundingBoxDescent);p.push({text:String(t),font:this.font,left:l[0],top:l[1],right:r[0],bottom:r[1]})}return text.call(this,t,x,y,...a)};
 window.__chat02Read=()=>{
   const stage=document.querySelector('[data-testid=three-stage-container]'),cv=document.querySelector('[data-testid=simulation-canvas]'),e=stage?.getClientRects().length?stage:cv;
   if(!e)return null;const r=e.getBoundingClientRect();
   const raw=e.dataset.quantumRendered||e.dataset.atomicRendered||e.dataset.s01Rendered||e.getAttribute('data-s01-rendered')||(e===cv&&e.dataset.s01Time!==undefined?JSON.stringify({t:Number(e.dataset.s01Time),flatTimeOnly:true}):null);
   const view=e.dataset.quantumView||e.dataset.atomicView;
   const bounds=e.getAttribute('data-s01-screen-bounds');
   const masks=['fullscreen-title','fullscreen-formula','fullscreen-controls','story-hud','stage-tool-dock','right-control-panel','floating-scope-dock','mirror-loss-cone','s01-torus-status'].flatMap(id=>{const x=document.querySelector('[data-testid='+id+']');if(!x||!x.getClientRects().length||getComputedStyle(x).visibility==='hidden')return [];const q=x.getBoundingClientRect();return q.width&&q.height?[{id,left:q.left-r.left,right:q.right-r.left,top:q.top-r.top,bottom:q.bottom-r.top}]:[]});
   return raw?{state:JSON.parse(raw),view:view?JSON.parse(view):null,bounds:bounds?JSON.parse(bounds):null,canvas:{width:r.width,height:r.height},texts:e===cv?(frames.get(cv)||[]):[],masks,stage:e.dataset.testid}:null;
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
 if(expected&&(f.state.flatTimeOnly?f.state.t!==clock(expected):JSON.stringify(f.state)!==JSON.stringify(expected)))rec.issues.push('physical state changed during layout/theme transition');
 const texts=f.texts.filter(t=>t.right-t.left>1&&t.bottom-t.top>1);
 if(f.stage==='simulation-canvas'&&row.model!=='stse-tokamak-magnetic-mirror'&&texts.length<10)rec.issues.push('missing actual glyph probe');
 for(const t of texts){
  if(t.left< -1||t.right>f.canvas.width+1||t.top< -1||t.bottom>f.canvas.height+1)rec.issues.push({type:'glyph-clip',text:t.text});
  for(const m of f.masks)if(overlap(t,m))rec.issues.push({type:'glyph-mask',text:t.text,mask:m.id});
 }
 for(let i=0;i<texts.length;i++)for(let j=i+1;j<texts.length;j++)if(overlap(texts[i],texts[j]))rec.issues.push({type:'glyph-pair',a:texts[i].text,b:texts[j].text});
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
 const model='stse-tokamak-magnetic-mirror';
 for(const th of ['chalkboard','projector'])await run(model,'authored-story-'+th,async(p,row)=>{
   await open(p,model,groups[model][0]);await hide(p);await theme(p,th);await classroom(p);
   await p.getByTestId('btn-toggle-story').click();
   const hud=p.getByTestId('story-hud'),beats=hud.getByRole('button',{name:/第 \d+ 镜：/}),play=p.getByTestId('fullscreen-controls').getByTestId('btn-play-pause');
   await hud.waitFor();await beats.first().waitFor();assert.equal(await beats.count(),3);
   for(let i=0;i<3;i++){
     await beats.nth(i).click();
     await p.waitForFunction(i=>document.querySelector('[data-testid=story-progress]')?.textContent===(i+1)+'/3',i);
     if(i<2){
       await p.getByTestId('story-freeze-badge').waitFor({timeout:30000});
       await p.waitForFunction(()=>document.querySelector('[data-testid=fullscreen-controls] [data-testid=btn-play-pause]')?.getAttribute('aria-label')==='运行');
       const f=(await read(p)).state;assert.equal(f.mode,'magnetic-mirror');
       if(i===0){assert.equal(f.reflectionCount,1);assert.ok(!f.escaped);assert.ok(Math.abs(f.lastReflection.time-1.19564781)<.005);}
       else{assert.ok(f.escaped);assert.equal(f.reflectionCount,0);assert.ok(Math.abs(f.escapeEvent.time-.8483333391240708)<.005);}
       await photo(p,row,'beat-'+i+'-event',f);
     }else{
       await p.waitForFunction(()=>{const f=window.__chat02Read?.()?.state;return f?.mode==='tokamak'&&f.t>=5;},null,{timeout:30000});
       if(await play.getAttribute('aria-label')==='暂停')await play.click();
       await settle(p);const f=(await read(p)).state;assert.ok(!f.escaped);assert.ok(f.muDev<.05);assert.ok(f.trailLength>30);await photo(p,row,'beat-'+i+'-finite',f);
     }
     assert.ok((await p.getByTestId('story-caption').textContent())?.trim());
   }
   await p.getByTestId('btn-toggle-story').click();await hud.waitFor({state:'hidden'});
   await exit(p);await p.getByTestId('topbar').getByTestId('btn-reset').click();
   await p.waitForFunction(()=>window.__chat02Read?.()?.state?.t===0);
   await photo(p,row,'exit-reset',(await read(p)).state);
 });
 report.status=report.rows.every(r=>r.status==='PASS_SCOPED')&&!report.errors.length&&!report.external.length?'PASS_SCOPED':'HOLD';
 assert.equal(report.status,'PASS_SCOPED','actual authored event Story holds; see report');
}finally{await browser.close();await new Promise(r=>site.server.close(r));fs.writeFileSync(out+'/report.json',JSON.stringify(report));}
