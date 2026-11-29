import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import {execFileSync} from 'node:child_process';
import {chromium} from 'playwright';
const head=process.env.SOURCE_HEAD,role=process.env.SOURCE_ROLE;
if(!head||!['parent','candidate'].includes(role)||execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim()!==head)throw Error('incorrect checkout');
const out=path.resolve('evidence/h88-f04-drag-matrix');fs.mkdirSync(out,{recursive:true});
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
 const p=CanvasRenderingContext2D.prototype,arc=p.arc,fill=p.fillText,rect=p.fillRect;
 const state=window.__dragProbe={circle:null,handle:null,pending:null,frame:0};
 const target=c=>c.canvas.dataset.testid==='simulation-canvas';
 p.fillRect=function(x,y,w,h){
   const res=Reflect.apply(rect,this,[x,y,w,h]),t=this.getTransform();
   if(target(this)&&x===0&&y===0&&Math.abs(w*t.a-this.canvas.width)<2&&Math.abs(h*t.d-this.canvas.height)<2){
     state.circle=null;state.handle=null;state.pending=null;state.frame++;
   }
   return res;
 };
 p.arc=function(x,y,r,...rest){
   const res=Reflect.apply(arc,this,[x,y,r,...rest]);
   if(target(this)){
     const t=this.getTransform(),q={x:t.a*x+t.c*y+t.e,y:t.b*x+t.d*y+t.f,r:Math.hypot(t.a,t.b)*r};
     if(r>20&&(!state.circle||q.r>state.circle.r))state.circle=q;
     if((r===7||r===9)&&this.fillStyle==='#38bdf8'&&this.strokeStyle==='#ffffff'&&this.lineWidth===2)state.pending=q;
   }
   return res;
 };
 p.fillText=function(v,x,y,...rest){
   const res=Reflect.apply(fill,this,[v,x,y,...rest]);
   if(target(this)&&state.pending&&/^b=-?\d+ fm$/.test(String(v))){
     state.handle={...state.pending,label:String(v)};state.pending=null;
   }
   return res;
 };
}
function inspect(){
 const c=document.querySelector('[data-testid="simulation-canvas"]'),s=window.__dragProbe;
 if(!c||!s?.handle||!s?.circle)return null;
 const rect=c.getBoundingClientRect(),sx=rect.width/c.width,sy=rect.height/c.height;
 const x=rect.left+s.handle.x*sx,y=rect.top+s.handle.y*sy;
 const state=JSON.parse(c.dataset.atomicRendered||'null');
 return {physical:state,handle:{x,y,label:s.handle.label,exposed:document.elementFromPoint(x,y)===c},
   ppm:s.circle.r*sy/1.37,cursor:c.style.cursor,frame:s.frame,ui:document.querySelector('[data-testid="param-value-impactParamFm"]')?.textContent,
   bounds:{left:rect.left,right:rect.right,top:rect.top,bottom:rect.bottom}};
}
const assert=(ok,msg)=>{if(!ok)throw Error(msg)};
let browser;
try{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port+'/';
 browser=await chromium.launch({headless:true});
 for(const [width,height] of [[1024,768],[1280,720],[1440,900]])for(const dpr of [1,2]){
  const ctx=await browser.newContext({viewport:{width,height},deviceScaleFactor:dpr,serviceWorkers:'block'});await ctx.addInitScript(install);
  const page=await ctx.newPage();page.setDefaultTimeout(10000);
  page.on('pageerror',e=>report.errors.push(String(e)));page.on('console',m=>{if(m.type()==='error')report.errors.push(m.text())});
  page.on('request',r=>{if(/^https?:/.test(r.url())&&!r.url().startsWith(origin))report.external.push(r.url())});
  const prefix=width+'-'+dpr,caseReport={width,height,dpr,drags:[]};
  try{
   await page.goto(origin+'PhysForge/?model=modern-rutherford-bohr&preset=rutherford-gold-foil-scatter',{waitUntil:'networkidle'});
   const sync=async b=>{
    await page.waitForFunction(b=>{
      const c=document.querySelector('[data-testid="simulation-canvas"]'),a=JSON.parse(c?.dataset.atomicRendered||'null'),h=window.__dragProbe?.handle;
      return a?.mode==='rutherford'&&a.t===0&&a.impactParamFm===b&&h?.label==='b='+b+' fm'&&Number.parseFloat(document.querySelector('[data-testid="param-value-impactParamFm"]')?.textContent)===b;
    },b);
    await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
    return await page.evaluate(inspect);
   };
   await sync(25);
   for(const [start,delta] of [[25,20],[-25,-20],[0,20],[75,10],[-75,-10]]){
    await page.getByTestId('param-slider-impactParamFm').fill(String(start));
    const before=await sync(start),expected=Math.max(-80,Math.min(80,start+delta));
    assert(before?.handle.exposed&&before.ppm>0,'painted handle occluded or invalid: '+JSON.stringify(before));
    const x=before.handle.x,y=before.handle.y,endY=y-delta/65*before.ppm;
    assert(endY>before.bounds.top&&endY<before.bounds.bottom,'drag endpoint outside canvas');
    await page.screenshot({path:path.join(out,prefix+'-'+start+'-before.png')});
    await page.mouse.move(x,y);
    const hover=await page.evaluate(inspect);
    assert(hover?.cursor==='pointer','painted handle failed hit test: '+JSON.stringify(hover));
    await page.mouse.down();await page.mouse.move(x,endY,{steps:12});await page.mouse.up();
    const after=await sync(expected);
    assert(after.handle.exposed,'new handle occluded');
    assert(after.physical.alphaEnergyMev===before.physical.alphaEnergyMev&&after.physical.targetZ===before.physical.targetZ,'drag changed unrelated parameters');
    assert(after.physical.analyticalAngleDeg<before.physical.analyticalAngleDeg,'absolute impact parameter grew but scattering angle did not decrease');
    assert(after.physical.minDistanceFm>before.physical.minDistanceFm,'closest distance did not grow');
    assert(Math.abs(after.physical.rutherfordAngleDeg-after.physical.analyticalAngleDeg)<1e-5,'numeric and analytic scattering angle mismatch');
    assert(after.physical.energyDriftRel<1e-7,'energy drift');
    await page.screenshot({path:path.join(out,prefix+'-'+start+'-after.png')});
    caseReport.drags.push({start,delta,expected,before,after});
    await page.mouse.move(before.bounds.left+8,before.bounds.top+8);
   }
   report.cases.push(caseReport);
  }catch(e){report.errors.push(prefix+': '+String(e));report.cases.push(caseReport);await page.screenshot({path:path.join(out,prefix+'-error.png')}).catch(()=>{});}
  finally{await ctx.close();}
 }
}finally{await browser?.close();server.close();fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(report,null,2))}
console.log(JSON.stringify({head,cases:report.cases.map(c=>({width:c.width,dpr:c.dpr,drags:c.drags.map(d=>({start:d.start,expected:d.expected,actual:d.after.physical.impactParamFm,angle:d.after.physical.analyticalAngleDeg}))})),errors:report.errors,external:report.external}));
if(report.cases.length!==6||report.cases.some(c=>c.drags.length!==5)||report.errors.length||report.external.length)throw Error('F04 drag matrix failed');
