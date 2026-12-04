import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {launchBrowser,startDistServer} from './visual-audit.mjs';

const from='6b3b4af47cce44e7e1a666091aa71152a02e7bfd';
const expect={sha:'0138517b7b56f0e43537a478fbe4b51b87ebc1c9575e65109cef12e5b739f5bc',files:646,index:'df0337152fc02e74bb4bef1709b8ecc5f244ffd78c0a952f2ea36bc19bb68923'};
const dist=path.resolve('apps/web/dist'), out=path.resolve('artifacts/v4-m01-catchup-complete-motion-r3');
const dir=path.join(out,'raster'); fs.mkdirSync(dir,{recursive:true});
const json=(n,a)=>fs.writeFileSync(path.join(out,n),JSON.stringify(a,null,2)+'\n');
const sha=b=>createHash('sha256').update(b).digest('hex');
const git=(...a)=>execFileSync('git',a,{encoding:'utf8'}).trim();
const W=1280,H=720, meet=4+4*Math.SQRT2;
const audit={head:git('rev-parse','HEAD'), provenProduct:from, run:process.env.GITHUB_RUN_ID, stock:'catchup-acceleration', viewport:[W,H,1], expectedDist:expect, status:'RUNNING', pageErrors:[], external:[]};
const save=()=>json('report.json',audit);
function jpgSize(b){
 for(let o=2;o+9<b.length;){
  assert.equal(b[o++],255);
  while(b[o]===255)o++;
  const k=b[o++];
  if(k>=192&&k<=207&&![196,200,204].includes(k))return [b.readUInt16BE(o+5),b.readUInt16BE(o+3)];
  const n=b.readUInt16BE(o);if(n<2)break;o+=n;
 }throw Error('unreadable raw Chrome JPEG');
}
const pos=s=>{
 const {v,c}=s,R=Math.max(104,s.state.xA,s.state.xB),lane=R*.085;
 const ppm=.24*Math.min(v.width,v.height)*v.scale,m=Math.max(1,Math.min(3,v.width/1280,v.height/720));
 const w=Math.max(24*m,Math.min(44*m,104*.065*ppm));
 const x0=c.left+.45*v.width+v.offsetX,y0=c.top+.5*v.height+v.offsetY;
 return [[x0+s.state.xA*ppm,y0-lane*ppm,w],[x0+s.state.xB*ppm,y0+lane*ppm,w]];
};
let browser,server,p,context, cdp;
const frames=[],pending=new Set();
try{
 assert.equal(git('diff','--name-only',from,'HEAD','--','apps','packages','simulations'),'','same product, only dedicated proof files');
 audit.stage=git('rev-parse','HEAD:apps/web/src/components/SimulationStage.tsx');audit.model=git('rev-parse','HEAD:simulations/mech-kinematics-chase/plugin.ts');
 const walk=d=>fs.readdirSync(d,{withFileTypes:true}).sort((a,b)=>a.name<b.name?-1:a.name>b.name?1:0).flatMap(q=>{
  const f=path.join(d,q.name);return q.isDirectory()?walk(f):[[path.relative(dist,f),sha(fs.readFileSync(f))]];
 });
 const ls=walk(dist);audit.dist={sha:sha(JSON.stringify(ls)),files:ls.length,index:sha(fs.readFileSync(path.join(dist,'index.html')))};
 save();assert.deepEqual(audit.dist,expect,'full reproducible R2 product asset digest, not merely approximate');
 const h=await startDistServer();server=h.server;
 browser=await launchBrowser();audit.browser=browser.version();
 context=await browser.newContext({viewport:{width:W,height:H},screen:{width:W,height:H},deviceScaleFactor:1,locale:'zh-CN',serviceWorkers:'block'});
 p=await context.newPage();p.setDefaultTimeout(14000);
 p.on('pageerror',e=>audit.pageErrors.push(e.message));
 p.on('request',q=>{const u=q.url();if(/^https?:/.test(u)&&!u.startsWith(h.origin+'/'))audit.external.push(u);});
 const bg=await browser.newBrowserCDPSession();
 cdp=await context.newCDPSession(p);
 try{
  const t=await cdp.send('Target.getTargetInfo');
  const window=await bg.send('Browser.getWindowForTarget',{targetId:t.targetInfo.targetId});
  await bg.send('Browser.setWindowBounds',{windowId:window.windowId,bounds:{windowState:'normal',width:1440,height:900}});
  audit.window=await bg.send('Browser.getWindowBounds',{windowId:window.windowId});
 }catch(e){audit.windowSignal=String(e);}
 await bg.detach();
 await p.setViewportSize({width:W,height:H});await p.bringToFront();
 await p.addInitScript(()=>{
  window.__ui=[];
  for(const k of ['pointerdown','click','change'])document.addEventListener(k,e=>{
    const x=e.target.closest('[data-testid],button,select');if(x)window.__ui.push([k,x.getAttribute('data-testid')??x.getAttribute('aria-label'),e.isTrusted,x.value??null]);
  },true);
 });
 await p.goto(h.origin+'/PhysForge/?model=mech-kinematics-chase',{waitUntil:'domcontentloaded'});
 const get=async()=>p.getByTestId('simulation-canvas').evaluate(el=>JSON.parse(el.dataset.chaseRendered??'null'));
 await p.waitForFunction(()=>document.querySelector('[data-testid=app-shell]')?.dataset.modelId==='mech-kinematics-chase');
 await p.getByTestId('preset-select').selectOption('catchup-acceleration');
 await p.waitForFunction(()=>{
  const s=JSON.parse(document.querySelector('[data-testid=simulation-canvas]')?.dataset.chaseRendered??'null');
  return s?.t===0&&s.xB===16&&s.aA===2&&s.vB===8;
 });
 await p.evaluate(async()=>{await document.fonts.ready;return new Promise(requestAnimationFrame);});
 const top=p.getByTestId('topbar-transport');await top.getByLabel('播放倍速',{exact:true}).selectOption('2');
 const play=top.getByTestId('btn-play-pause');
 audit.cssViewport=await p.evaluate(()=>[innerWidth,innerHeight,devicePixelRatio]);assert.deepEqual(audit.cssViewport,[W,H,1]);
 // The failing R2 capture shared the main window with a 900x440 print tab.
 // The only tab here remains the real 1280x720 Workbench. No print window is used.
 cdp.on('Page.screencastFrame',e=>{
  const ack=cdp.send('Page.screencastFrameAck',{sessionId:e.sessionId}).catch(()=>null);
  pending.add(ack);ack.finally(()=>pending.delete(ack));
  const b=Buffer.from(e.data,'base64'),file=String(frames.length).padStart(3,'0')+'.jpg';
  fs.writeFileSync(path.join(dir,file),b);
  frames.push({file,sha:sha(b),bytes:b.length,at:e.metadata.timestamp,size:jpgSize(b)});
 });
 await play.click();
 await p.waitForFunction(()=>JSON.parse(document.querySelector('[data-testid=simulation-canvas]')?.dataset.chaseRendered??'null')?.t>=9.03);
 await cdp.send('Page.startScreencast',{format:'jpeg',quality:74,maxWidth:W,maxHeight:H,everyNthFrame:2});
 let states=[];
 try{
  states=await p.evaluate(()=>new Promise((ok,fail)=>{
   const samples=[];let last=0;const deadline=performance.now()+5500;
   const onFrame=ms=>{
    const el=document.querySelector('[data-testid=simulation-canvas]');
    const state=JSON.parse(el?.dataset.chaseRendered??'null'),v=JSON.parse(el?.dataset.chaseViewport??'null');
    if(state&&v&&state.t>last){
     const r=el.getBoundingClientRect();
     samples.push({state,v,c:{left:r.left,top:r.top,width:r.width,height:r.height},wall:performance.timeOrigin+ms});
     last=state.t;
    }
    if(last>=11.28)ok(samples);
    else if(ms>deadline)fail(Error('true physical motion failed to reach tail '+last));
    else requestAnimationFrame(onFrame);
   };requestAnimationFrame(onFrame);
  }));
 }finally{
  await cdp.send('Page.stopScreencast').catch(()=>null);await Promise.allSettled([...pending]);await cdp.detach();cdp=null;
  json('raw-frame-index.json',frames);json('raf-states.json',states);
 }
 await play.click();audit.held=await get();audit.input=await p.evaluate(()=>window.__ui);
 const still=await p.screenshot({path:path.join(out,'true-held-both-1280x720.png')});
 audit.heldPng={sha:sha(still),bytes:still.length};
 audit.lengths={frames:frames.length,raf:states.length,unique:new Set(frames.map(a=>a.sha)).size};
 audit.t=[states[0]?.state.t,states.at(-1)?.state.t];audit.wall=[frames[0]?.at,frames.at(-1)?.at];
 audit.rasterSizes=[...new Set(frames.map(a=>a.size.join('x')))];audit.maxGap=Math.max(0,...frames.slice(1).map((f,i)=>f.at-frames[i].at));
 save();
 assert.ok(states.length>=45&&audit.t[0]<meet&&audit.t[1]>=11.27);
 assert.ok(frames.length>=25&&audit.lengths.unique===frames.length&&audit.maxGap<=.11);
 assert.deepEqual(audit.rasterSizes,['1280x720'],'no shortened x/y native clip');
 assert.equal(audit.input.filter(x=>x[0]==='click'&&x[1]==='btn-play-pause'&&x[2]===true).length,2);
 let err=0;const old=states.filter(a=>a.state.t<meet).at(-1)?.state,newer=states.find(a=>a.state.t>=meet)?.state;
 for(const {state:q} of states){
  const t=q.t,d=16+8*t-t*t;
  const E={xA:t*t,xB:16+8*t,vA:2*t,vB:8,deltaX:d,deltaV:2*t-8,gap:Math.abs(d),minGap:Math.max(0,Math.min(16,d))};
  for(const k in E)err=Math.max(err,Math.abs(q[k]-E[k]));
  assert.equal(q.meetCount,+(t>=meet));assert.equal(q.coVelocityCount,1);assert.ok(!q.aStopped&&!q.bStopped);
 }
 audit.meet={t:meet,before:[old.t,old.deltaX],after:[newer.t,newer.deltaX]};audit.maxOracle=err;assert.ok(err<1e-9);
 const args=frames.map((a,i)=>{
  const list=states.map(s=>[Math.abs(a.at*1000-s.wall),s]).sort((x,y)=>x[0]-y[0]).slice(0,3);
  return {i,file:a.file,img:fs.readFileSync(path.join(dir,a.file)).toString('base64'),timeResidual:list[0][0],checks:list.map(([d,s])=>({d,t:s.state.t,pos:pos(s)}))};
 });
 // Independently decode the original compositor JPEGs, not backing/store pixels or re-rendered scenes.
 const marks=await p.evaluate(async items=>{
  const canvas=new OffscreenCanvas(1280,720),ctx=canvas.getContext('2d',{willReadFrequently:true}),result=[];
  for(const {i,file,img,timeResidual,checks} of items){
   const picture=new Image();picture.src='data:image/jpeg;base64,'+img;await picture.decode();ctx.drawImage(picture,0,0);
   const n=checks.map(k=>k.pos.map(([x,y,w],j)=>{
    const r=Math.ceil(w*.39)+4; const rect={x:Math.max(0,Math.round(x-r)),y:Math.max(0,Math.round(y-r)),w:Math.ceil(2*r)+1,h:Math.ceil(2*r)+1};
    if(rect.x+rect.w>1280||rect.y+rect.h>720)return 0;
    const buf=ctx.getImageData(rect.x,rect.y,rect.w,rect.h).data;let v=0;
    for(let p=0;p<buf.length;p+=4){
     const R=buf[p],G=buf[p+1],B=buf[p+2];
     if(j===0?(B>130&&G>125&&G>R+37&&B>R+45):(R>145&&B>115&&R>G+35&&B>G+17))v++;
    }return v;
   }));
   const k=n.map((pair,k)=>[Math.min(...pair),k]).sort((a,b)=>b[0]-a[0])[0][1];
   result.push({i,file,timeResidual,localNeighbor:checks[k].d,t:checks[k].t,positions:checks[k].pos,cyan:n[k][0],pink:n[k][1]});
  }return result;
 },args);
 json('raw-frame-body-ink.json',marks);
 audit.bodyInk={minA:Math.min(...marks.map(q=>q.cyan)),minB:Math.min(...marks.map(q=>q.pink)),
   maxNearMs:Math.max(...marks.map(q=>q.timeResidual)),every:marks.every(q=>q.cyan>=55&&q.pink>=55)};
 save();assert.ok(audit.bodyInk.every,'both distinct body colors in all actual complete native frames');
 assert.deepEqual(audit.pageErrors,[]);assert.deepEqual(audit.external,[]);
 audit.status='RAW_BOTH_BODIES_PENDING_INDEPENDENT_VISUAL';
}catch(e){
 audit.status='FAILED_OR_PARTIAL';audit.error=String(e.stack??e);console.error(audit.error);process.exitCode=1;
 if(p)await p.screenshot({path:path.join(out,'exact-first-fail.png')}).catch(()=>null);
}finally{
 save();await context?.close();await browser?.close();if(server)await new Promise(r=>server.close(r));
 console.log(JSON.stringify({status:audit.status,dist:audit.dist,ratios:audit.lengths,ink:audit.bodyInk}));
}