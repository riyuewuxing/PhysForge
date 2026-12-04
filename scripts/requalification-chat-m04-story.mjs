import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {startDistServer,launchBrowser,selectPreset} from './visual-audit.mjs';

const dist='apps/web/dist',out='artifacts/chat-m04-story';
fs.mkdirSync(out,{recursive:true});
const hash=b=>createHash('sha256').update(b).digest('hex');
const source=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),build=JSON.parse(fs.readFileSync(dist+'/t02-build-provenance.json','utf8'));
assert.equal(build.source,process.env.PHYSFORGE_STORY_BASE);
const changed=execFileSync('git',['diff','--name-only',build.source,source],{encoding:'utf8'}).trim().split('\n').filter(Boolean);
assert.ok(changed.every(p=>p.startsWith('docs/')||p==='CHAT_SESSION_HANDOFF.md'||p==='scripts/requalification-chat-m04-story.mjs'||p==='.github/workflows/v4-chat-m04-story.yml'),'runtime source differs '+changed);
const walk=p=>fs.readdirSync(p,{withFileTypes:true}).sort((a,b)=>a.name<b.name?-1:a.name>b.name?1:0).flatMap(e=>{
 const f=path.join(p,e.name);return e.isDirectory()?walk(f):e.name==='t02-build-provenance.json'?[]:[[path.relative(dist,f),hash(fs.readFileSync(f))]];
});
assert.equal(hash(JSON.stringify(walk(dist))),build.distSha256);assert.equal(hash(fs.readFileSync(dist+'/index.html')),build.indexSha256);
const presets=[
 {id:'flat-throw-onto-37deg',mode:'incline-flat',v:6,a:0,T:2*6*Math.tan(37*Math.PI/180)/9.8,landed:1},
 {id:'semicircle-trough-hit',mode:'semicircle-trough',v:4,a:0,T:.7108892396092402,landed:1},
 {id:'oblique-safety-envelope',mode:'safety-envelope',v:8,a:55,T:1.207840819656846,landed:1},
 {id:'oblique-escape-rim',mode:'semicircle-trough',v:8,a:60,T:.5,landed:0}
];
const report={source,build,changed,cases:[],errors:[],outside:[],status:'NOT_SIGNED'};
const near=(a,b,tol,msg)=>assert.ok(Number.isFinite(a)&&Math.abs(a-b)<=tol,msg+' '+JSON.stringify({a,b,tol}));
const {server,origin}=await startDistServer();let browser,context;
try{
 browser=await launchBrowser();report.browser=browser.version();
 for(const cfg of [{width:1280,height:720,dpr:1},{width:1024,height:576,dpr:2}]){
   context=await browser.newContext({viewport:{width:cfg.width,height:cfg.height},deviceScaleFactor:cfg.dpr,locale:'zh-CN',serviceWorkers:'block'});
   await context.addInitScript(()=>{
     const proto=CanvasRenderingContext2D.prototype,frames=new WeakMap();
     for(const op of ['fillRect','clearRect','fillText']){
       const orig=proto[op];proto[op]=function(...a){
         if(this.canvas.dataset.testid==='simulation-canvas'){
           const c=this.canvas,m=this.getTransform(),b=c.getBoundingClientRect(),sx=b.width/c.width,sy=b.height/c.height;
           if(op!=='fillText'&&a[0]===0&&a[1]===0&&Math.abs(a[2]*m.a-c.width)<2&&Math.abs(a[3]*m.d-c.height)<2)frames.set(c,[]);
           if(op==='fillText'&&frames.has(c)){
             const [t,x,y]=a,mt=this.measureText(t),px=(xx,yy)=>(m.a*xx+m.c*yy+m.e)*sx,py=(xx,yy)=>(m.b*xx+m.d*yy+m.f)*sy;
             frames.get(c).push({text:String(t),font:this.font,l:px(x-mt.actualBoundingBoxLeft,y),r:px(x+mt.actualBoundingBoxRight,y),u:py(x,y-mt.actualBoundingBoxAscent),b:py(x,y+mt.actualBoundingBoxDescent)});
           }
         }
         return orig.apply(this,a);
       }
     }
     window.pfStoryPeek=()=>{
       const c=document.querySelector('[data-testid=simulation-canvas]');if(!c?.dataset.projectileRendered)return null;
       const b=c.getBoundingClientRect();
       const overlays=['fullscreen-title','fullscreen-formula','fullscreen-controls','story-hud'].map(id=>{const n=document.querySelector('[data-testid='+id+']'),r=n?.getBoundingClientRect();return r?{id,l:r.left-b.left,r:r.right-b.left,u:r.top-b.top,b:r.bottom-b.top}:null}).filter(Boolean);
       return {state:JSON.parse(c.dataset.projectileRendered),view:JSON.parse(c.dataset.projectileViewport),texts:frames.get(c)||[],overlays,css:[b.width,b.height],story:document.querySelector('[data-testid=story-progress]')?.textContent,caption:document.querySelector('[data-testid=story-caption]')?.textContent};
     };
   });
   const page=await context.newPage();page.on('pageerror',e=>report.errors.push(e.message));page.on('request',r=>{if(/^https?:/.test(r.url())&&!r.url().startsWith(origin+'/'))report.outside.push(r.url())});
   const settle=()=>page.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);});
   const peek=()=>page.evaluate(()=>window.pfStoryPeek());
   const take=async(name)=>{
     await settle();const q=await peek();assert.ok(q&&q.texts.length>=2,'missing actual canvas paint');
     const file=name+'.png',sha256=hash(await page.screenshot({path:path.join(out,file)}));
     const overlap=(a,b)=>Math.min(a.r,b.r)-Math.max(a.l,b.l)>2&&Math.min(a.b,b.b)-Math.max(a.u,b.u)>2;
     const issues=[];
     for(const [i,a] of q.texts.entries()){
       if(a.l<-.5||a.u<-.5||a.r>q.css[0]+.5||a.b>q.css[1]+.5)issues.push(['CLIP',a.text]);
       for(const o of q.overlays)if(overlap(a,o))issues.push(['OVERLAY',a.text,o.id]);
       for(const b of q.texts.slice(i+1))if(overlap(a,b))issues.push(['TEXT',a.text,b.text]);
     }
     return {...q,file,sha256,issues};
   };
   await page.goto(origin+'/PhysForge/?model=mech-projectile-coupling');await page.getByTestId('preset-select').waitFor();await selectPreset(page,presets[0].id,true);
   await page.getByTestId('btn-fullscreen-speech').click();await page.getByTestId('btn-toggle-story').click();await page.getByTestId('story-hud').waitFor();
   const control=page.getByTestId('fullscreen-controls'),play=control.getByTestId('btn-play-pause');
   for(const [i,p] of presets.entries()){
     if(i)await page.getByTestId('btn-story-next').click();
     await page.waitForFunction(({i,p})=>{const q=window.pfStoryPeek();return q?.story===(i+1)+'/4'&&q.state.mode===p.mode&&q.state.t===0&&Math.abs(q.state.speed-p.v)<1e-8}, {i,p});
     const tag=cfg.width+'-'+p.id;
     const c={cfg,p,initial:await take(tag+'-initial'),status:'OPEN'};report.cases.push(c);
     near(c.initial.state.vx,p.v*Math.cos(p.a*Math.PI/180),1e-8,'story vx');
     near(c.initial.state.vy,p.v*Math.sin(p.a*Math.PI/180),1e-8,'story vy');
     assert.ok(c.initial.caption&&c.initial.caption.length>4);
     await play.click();await page.waitForFunction(()=>window.pfStoryPeek()?.state.terminal===1,null,{timeout:10000});
     c.terminal=await take(tag+'-terminal');near(c.terminal.state.t,p.T,1e-7,'story event time');
     assert.equal(c.terminal.state.landed,p.landed);assert.equal(await play.isDisabled(),true);
     await page.waitForTimeout(100);assert.deepEqual((await peek()).state,c.terminal.state,'story terminal moved');
     c.status='ACTUAL_STORY_STATE_PASS_VISUAL_PENDING';
   }
   assert.equal(await page.getByTestId('btn-story-next').isDisabled(),true);
   await page.getByTestId('btn-story-prev').click();await page.waitForFunction(()=>window.pfStoryPeek()?.story==='3/4'&&window.pfStoryPeek()?.state.t===0);
   report.cases.at(-1).back=await take(cfg.width+'-back-to-safety');
   await page.getByTestId('btn-toggle-story').click();await settle();assert.equal(await page.getByTestId('story-hud').count(),0);
   await page.getByTestId('btn-exit-fullscreen-speech').click();await settle();assert.equal(await page.getByTestId('fullscreen-controls').count(),0);
   await context.close();context=null;
 }
 assert.equal(report.cases.length,8);assert.deepEqual(report.errors,[]);assert.deepEqual(report.outside,[]);
 // Keep genuine obstruction findings as evidence, never silently discard.
 const issues=report.cases.flatMap(c=>[c.initial,c.terminal,c.back].filter(Boolean).flatMap(x=>x.issues.map(a=>({file:x.file,issue:a}))));
 report.issues=issues;assert.deepEqual(issues,[],'actual Story labels overlap or clip');
 report.status='STORY_CONTROL_AND_TEXT_BOUNDS_PASS_NOT_STRICT';
}finally{
 fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(report,null,2)+'\n');
 await context?.close();await browser?.close();await new Promise(r=>server.close(r));
}
