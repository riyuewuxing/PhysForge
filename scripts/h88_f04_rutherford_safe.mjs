import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import {execFileSync} from 'node:child_process';
import {chromium} from 'playwright';
const head=process.env.SOURCE_HEAD,role=process.env.SOURCE_ROLE;
if(!head||!['parent','candidate'].includes(role)||execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim()!==head)throw Error('incorrect checkout');
const out=path.resolve('evidence/h88-f04-rutherford-safe');fs.mkdirSync(out,{recursive:true});
const dist=path.resolve('apps/web/dist');
const mime={'.html':'text/html','.js':'application/javascript','.css':'text/css','.json':'application/json','.svg':'image/svg+xml','.woff':'font/woff','.woff2':'font/woff2','.ttf':'font/ttf','.png':'image/png','.wasm':'application/wasm'};
const server=http.createServer((req,res)=>{
 const u=new URL(req.url,'http://127.0.0.1');
 if(u.pathname==='/favicon.ico'){res.writeHead(204).end();return;}
 const f=path.resolve(dist,decodeURIComponent(u.pathname.replace(/^\/PhysForge\//,'').replace(/^\/+/,''))||'index.html');
 if(!f.startsWith(dist+path.sep)||!fs.existsSync(f)||!fs.statSync(f).isFile()){res.writeHead(404).end();return;}
 res.writeHead(200,{'content-type':mime[path.extname(f)]??'application/octet-stream'});fs.createReadStream(f).pipe(res);
});
const report={head,role,cases:[],errors:[],external:[]};
function install(){
 const proto=CanvasRenderingContext2D.prototype;
 const isTarget=c=>c.canvas.dataset.testid==='simulation-canvas';
 const state=window.__f04Probe={circle:null,labels:[],seq:0};
 const rect=proto.fillRect,arc=proto.arc,fill=proto.fillText;
 proto.fillRect=function(x,y,w,h){
   const result=Reflect.apply(rect,this,[x,y,w,h]);
   const d=this.getTransform().a;
   if(isTarget(this)&&x===0&&y===0&&Math.abs(w*d-this.canvas.width)<2&&Math.abs(h*d-this.canvas.height)<2){state.circle=null;state.labels=[];state.seq++;}
   return result;
 };
 proto.arc=function(x,y,r,...args){
   const result=Reflect.apply(arc,this,[x,y,r,...args]);
   if(isTarget(this)&&r>20&&(!state.circle||r>state.circle.r))state.circle={x,y,r};
   return result;
 };
 proto.fillText=function(value,x,y,...args){
   const result=Reflect.apply(fill,this,[value,x,y,...args]);
   if(isTarget(this)){
     const m=this.measureText(String(value));
     state.labels.push({text:String(value),x,y,font:this.font,left:x-m.actualBoundingBoxLeft,right:x+m.actualBoundingBoxRight,top:y-m.actualBoundingBoxAscent,bottom:y+m.actualBoundingBoxDescent});
   }
   return result;
 };
}
const read=()=>{
 const canvas=document.querySelector('[data-testid="simulation-canvas"]'),b=canvas.getBoundingClientRect();
 const box=e=>{if(!e)return null;const q=e.getBoundingClientRect();return {left:q.left-b.left,right:q.right-b.left,top:q.top-b.top,bottom:q.bottom-b.top,width:q.width,height:q.height};};
 const state=window.__f04Probe;
 const c=state.circle;
 const labels=state.labels.filter(l=>/固定重靶核|RK45 轨迹|绘图标尺|独立数值|不含核反冲|^b=|^0$/.test(l.text));
 return {circle:c,labels,allLabels:state.labels,seq:state.seq,canvas:{width:b.width,height:b.height},panel:box(document.querySelector('[data-testid="right-control-panel"]')),dock:box(document.querySelector('[data-testid="floating-scope-dock"]')),physical:JSON.parse(canvas.dataset.atomicRendered||'null')};
};
const overlap=(a,b)=>!!a&&!!b&&a.left<b.right&&a.right>b.left&&a.top<b.bottom&&a.bottom>b.top;
function geometry(s){
 const c=s.circle,caption=s.labels.find(l=>l.text.startsWith('绘图标尺')),legend=s.labels.find(l=>l.text.includes('RK45 轨迹')),title=s.labels.find(l=>l.text.includes('固定重靶核'));
 if(!c||!caption||!legend||!title)throw Error('missing actual geometry '+JSON.stringify(s.labels));
 const circle={left:c.x-c.r,right:c.x+c.r,top:c.y-c.r,bottom:c.y+c.r};
 const ledger=s.allLabels.filter(l=>/独立数值|不含核反冲|解析 θ|远区数值|当前 r/.test(l.text));
 const tick=s.labels.find(l=>l.text==='0'),handle=s.labels.find(l=>/^b=/.test(l.text));
 return {circle,caption,legend,title,ledger,
   circleDockOverlap:overlap(circle,s.dock),
   captionDockOverlap:overlap(caption,s.dock),
   legendCircleGap:circle.top-legend.bottom,
   titleLegendGap:legend.top-title.bottom,
   circlePanelOverlap:overlap(circle,s.panel),
   captionPanelOverlap:overlap(caption,s.panel),
   ledgerPanelOverlap:ledger.some(l=>overlap(l,s.panel)),
   tickHandleOverlap:overlap(tick,handle),tick,handle,
   captionDockGap:s.dock?s.dock.top-caption.bottom:null,
   circleDockGap:s.dock?s.dock.top-circle.bottom:null,
   panelGap:s.panel?Math.min(s.panel.left-circle.right,s.panel.left-caption.right,...ledger.map(l=>s.panel.left-l.right)):null};
}
const check=g=>{
 if(role==='candidate'&&(g.circleDockOverlap||g.captionDockOverlap||g.circlePanelOverlap||g.captionPanelOverlap||g.ledgerPanelOverlap||g.legendCircleGap<3||g.titleLegendGap<2||g.tickHandleOverlap))throw Error('candidate occlusion '+JSON.stringify(g));
};
let browser;
try{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port+'/';
 browser=await chromium.launch({headless:true});
 for(const [width,height] of [[1024,768],[1280,720],[1440,900]])for(const dpr of [1,2]){
  const ctx=await browser.newContext({viewport:{width,height},deviceScaleFactor:dpr,serviceWorkers:'block'});await ctx.addInitScript(install);
  const page=await ctx.newPage();page.setDefaultTimeout(12000);
  page.on('pageerror',e=>report.errors.push(String(e)));page.on('console',m=>{if(m.type()==='error')report.errors.push(m.text())});
  page.on('request',r=>{if(/^https?:/.test(r.url())&&!r.url().startsWith(origin))report.external.push(r.url())});
  const prefix=width+'-'+dpr;
  try{
   await page.goto(origin+'PhysForge/?model=modern-rutherford-bohr&preset=rutherford-gold-foil-scatter',{waitUntil:'networkidle'});
   const sync=async(expected)=>{
    await page.waitForFunction(expected=>{
      const a=JSON.parse(document.querySelector('[data-testid="simulation-canvas"]')?.dataset.atomicRendered||'null'),p=window.__f04Probe;
      return !!a&&Object.entries(expected).every(([k,v])=>a[k]===v)&&p.circle&&p.labels.some(l=>l.text.startsWith('绘图标尺'));
    },expected);
    await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
    const s=await page.evaluate(read),g=geometry(s);return {state:s,geometry:g};
   };
   const initial=await sync({mode:'rutherford',t:0,impactParamFm:25});check(initial.geometry);
   await page.screenshot({path:path.join(out,prefix+'-initial.png')});
   await page.getByTestId('param-slider-impactParamFm').fill('0');
   const headOn=await sync({mode:'rutherford',t:0,impactParamFm:0});check(headOn.geometry);
   const play=page.locator('[data-testid="topbar"] [data-testid="btn-play-pause"]');await play.click();
   const terminal=await sync({mode:'rutherford',t:3,outerTime:3,impactParamFm:0});check(terminal.geometry);
   await page.screenshot({path:path.join(out,prefix+'-terminal.png')});
   const reset=page.getByTestId('btn-reset-view');
   // Real wheel zoom has camera ownership even after new renders and dock changes.
   const b=await page.getByTestId('simulation-canvas').boundingBox();await page.mouse.move(b.x+120,b.y+90);
   await page.mouse.wheel(0,-110);await page.waitForFunction(r=>window.__f04Probe.circle?.r>r+1,terminal.state.circle.r);
   const manual=await page.evaluate(read);
   await page.mouse.move(b.x+130,b.y+90);await page.waitForTimeout(100);
   const retained=await page.evaluate(read);
   if(JSON.stringify(manual.circle)!==JSON.stringify(retained.circle))throw Error('manual wheel lost ownership');
   await reset.click();await page.waitForFunction(r=>Math.abs(window.__f04Probe.circle?.r-r)<1,terminal.state.circle.r);
   const restored=await sync({mode:'rutherford',t:3,outerTime:3,impactParamFm:0});check(restored.geometry);
   // Same fixed terminal physical state after visual operations.
   if(JSON.stringify(terminal.state.physical)!==JSON.stringify(restored.state.physical))throw Error('camera changed physical state');
   // Direct mode selection must not retain the Rutherford fit in Bohr.
   await page.locator('#param-mode').selectOption('bohr');
   await page.waitForFunction(()=>JSON.parse(document.querySelector('[data-testid="simulation-canvas"]')?.dataset.atomicRendered||'null')?.mode==='bohr');
   await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
   const bohr=await page.evaluate(read);
   await page.screenshot({path:path.join(out,prefix+'-bohr.png')});
   report.cases.push({width,height,dpr,initial,headOn,terminal,manual,retained,restored,bohr});
  }catch(e){report.errors.push(prefix+': '+String(e));await page.screenshot({path:path.join(out,prefix+'-error.png')}).catch(()=>{});}
  finally{await ctx.close();}
 }
}finally{await browser?.close();server.close();fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(report,null,2))}
console.log(JSON.stringify(report.cases.map(c=>({width:c.width,dpr:c.dpr,initial:c.initial.geometry,terminal:c.terminal.geometry}))));
if(report.cases.length!==6||report.errors.length||report.external.length)throw Error(JSON.stringify({cases:report.cases.length,errors:report.errors,external:report.external}));
