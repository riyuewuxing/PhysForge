import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import {execFileSync} from 'node:child_process';
import {chromium} from 'playwright';
const head=process.env.SOURCE_HEAD,role=process.env.SOURCE_ROLE;
if(!head||!['parent','candidate'].includes(role)||execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim()!==head)throw Error('incorrect checkout');
const out=path.resolve('evidence/h88-m06-fixed-time-label');fs.mkdirSync(out,{recursive:true});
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
 const state=window.__flightProbe={arcs:[],texts:[],strokes:[],rounds:[],frame:0};
 const target=c=>c.canvas.dataset.testid==='simulation-canvas';
 p.fillRect=function(x,y,w,h){
   const res=Reflect.apply(rect,this,[x,y,w,h]),t=this.getTransform();
   if(target(this)&&x===0&&y===0&&Math.abs(w*t.a-this.canvas.width)<2&&Math.abs(h*t.d-this.canvas.height)<2){
     state.arcs=[];state.texts=[];state.strokes=[];state.rounds=[];state.frame++;
   }
   return res;
 };
 const begin=p.beginPath,move=p.moveTo,line=p.lineTo,stroke=p.stroke,round=p.roundRect;
 let pending=[],last=null;
 const pt=(c,x,y)=>{const t=c.getTransform();return {x:t.a*x+t.c*y+t.e,y:t.b*x+t.d*y+t.f}};
 p.beginPath=function(...a){const r=Reflect.apply(begin,this,a);if(target(this)){pending=[];last=null;}return r};
 p.moveTo=function(x,y){const r=Reflect.apply(move,this,[x,y]);if(target(this))last=pt(this,x,y);return r};
 p.lineTo=function(x,y){const r=Reflect.apply(line,this,[x,y]);if(target(this)){const q=pt(this,x,y);if(last)pending.push([last,q]);last=q;}return r};
 p.stroke=function(...a){const r=Reflect.apply(stroke,this,a);if(target(this)&&['#fbbf24','#4ade80','#38bdf8','#94a3b8'].includes(this.strokeStyle)){state.strokes.push(...pending.map(([a,b])=>({a,b,color:this.strokeStyle,width:this.lineWidth*Math.abs(this.getTransform().a)})));}return r};
 p.roundRect=function(x,y,w,h,...a){const r=Reflect.apply(round,this,[x,y,w,h,...a]);if(target(this)){state.rounds.push({a:pt(this,x,y),b:pt(this,x+w,y+h)});}return r};
 p.arc=function(x,y,r,...rest){
   const res=Reflect.apply(arc,this,[x,y,r,...rest]);
   if(target(this)){
     const t=this.getTransform(),q={x:t.a*x+t.c*y+t.e,y:t.b*x+t.d*y+t.f,r:Math.hypot(t.a,t.b)*r,stroke:this.strokeStyle,fill:this.fillStyle};
     if(q.stroke==='#cbd5e1'||q.stroke==='#fbbf24'||q.fill==='#f472b6')state.arcs.push(q);
   }
   return res;
 };
 p.fillText=function(v,x,y,...rest){
   const res=Reflect.apply(fill,this,[v,x,y,...rest]);
   if(target(this)){
     const t=this.getTransform();
     const m=this.measureText(String(v));state.texts.push({value:String(v),x:t.a*x+t.c*y+t.e,y:t.b*x+t.d*y+t.f,width:m.width*Math.abs(t.a),height:(m.actualBoundingBoxAscent+m.actualBoundingBoxDescent)*Math.abs(t.d)});
   }
   return res;
 };
}
function inspect(){
 const c=document.querySelector('[data-testid="simulation-canvas"]'),s=window.__flightProbe;
 const d=JSON.parse(c?.dataset.verticalRendered||'null'),v=JSON.parse(c?.dataset.verticalViewport||'null');
 if(!c||!d||!v||!s)return null;
 const rect=c.getBoundingClientRect(),sx=rect.width/c.width,sy=rect.height/c.height;
 const ppm=.24*Math.min(v.width,v.height)*v.scale,ox=.45*v.width+v.offsetX,oy=.5*v.height+v.offsetY;
 const project=(x,y)=>({x:ox+x*ppm,y:oy-y*ppm});
 const exposed=(x,y)=>document.elementFromPoint(rect.left+x,rect.top+y)===c;
 const convert=q=>({...q,x:q.x*sx,y:q.y*sy,r:q.r*sx,exposed:exposed(q.x*sx,q.y*sy)});
 const ball=project(d.x,d.y),release=project(.8,1.6*Math.cos(Math.PI/6)),track=project(0,0);
 const byColor=(color,position)=>s.arcs.filter(a=>a.stroke===color||a.fill===color).map(convert).sort((a,b)=>Math.hypot(a.x-position.x,a.y-position.y)-Math.hypot(b.x-position.x,b.y-position.y))[0]||null;
 const panel=document.querySelector('[data-testid="right-control-panel"]')?.getBoundingClientRect();
 const dock=document.querySelector('[data-testid="floating-scope-dock"]')?.getBoundingClientRect();
 const safe={left:30,right:panel&&panel.width>0?panel.left-rect.left-16:v.width-26,top:28,bottom:dock&&dock.height>0?dock.top-rect.top-14:v.height-76};
 const fullWidth=Math.max(1.6,d.x)-Math.min(-1.6,d.x)+2*.85*1.6;
 const fullHeight=Math.max(1.6,d.y)-Math.min(0,d.y)+2*.85*1.6;
 const globalPpm=.88*Math.min((safe.right-safe.left)/fullWidth,(safe.bottom-safe.top)/fullHeight);
 const marker=s.texts.find(t=>t.value.includes('局部视野：脱轨点在画面外'));
 const toCss=p=>({x:p.x*sx,y:p.y*sy});
 const mark=marker?{...marker,...toCss(marker),width:marker.width*sx,height:marker.height*sy,exposed:exposed(marker.x*sx,marker.y*sy)}:null;
 if(mark){
   const pill=s.rounds.map(q=>({a:toCss(q.a),b:toCss(q.b)})).find(q=>Math.abs((q.a.x+q.b.x)/2-mark.x)<1&&Math.abs((q.a.y+q.b.y)/2-mark.y)<1&&q.b.x-q.a.x>=mark.width+14);
   mark.pill=pill||null;
   const r=pill?{left:pill.a.x,right:pill.b.x,top:pill.a.y,bottom:pill.b.y}:{left:mark.x-mark.width/2,right:mark.x+mark.width/2,top:mark.y-mark.height/2,bottom:mark.y+mark.height/2};
   mark.box=r;
   // Exact segment/rectangle clipping, including half the stroke width.
   const hits=(a,b,pad)=>{
      let lo=0,hi=1;const dx=b.x-a.x,dy=b.y-a.y;
      for(const [p,q] of [[-dx,a.x-r.left+pad],[dx,r.right+pad-a.x],[-dy,a.y-r.top+pad],[dy,r.bottom+pad-a.y]]){
        if(p===0){if(q<0)return false;continue;}
        const t=q/p;if(p<0)lo=Math.max(lo,t);else hi=Math.min(hi,t);
        if(lo>hi)return false;
      }
      return true;
   };
   mark.crossings=s.strokes.filter(q=>hits(toCss(q.a),toCss(q.b),q.width*sx/2+1)).length;
   mark.cornersExposed=[[r.left+1,r.top+1],[r.right-1,r.top+1],[r.left+1,r.bottom-1],[r.right-1,r.bottom-1]].every(([x,y])=>exposed(x,y));
 }
 return {physical:d,viewport:v,ppm,safe,globalPpm,auto:c.dataset.verticalAutoFit,frame:s.frame,
  ball:{...ball,exposed:exposed(ball.x,ball.y),paint:byColor('#f472b6',ball)},
  release:{...release,exposed:exposed(release.x,release.y),paint:byColor('#fbbf24',release)},
  track:{...track,exposed:exposed(track.x,track.y),paint:byColor('#cbd5e1',track)},
  marker:mark,
  text:s.texts.slice(-24).map(t=>t.value)};
}
const assert=(ok,msg)=>{if(!ok)throw Error(msg)};
function physics(r){
 const d=r.physical,t=d.t;
 assert(d.derailed===1&&Math.abs(d.normalForceN)<1e-10,'released reaction');
 assert(Math.abs(d.x-(.8+5*Math.cos(Math.PI/6)*t))<2e-6,'ballistic x');
 assert(Math.abs(d.y-(1.6*Math.cos(Math.PI/6)-2.5*t-4.9*t*t))<2e-6,'ballistic y');
 assert(Math.abs(d.vx-5*Math.cos(Math.PI/6))<2e-6&&Math.abs(d.vy+2.5+9.8*t)<2e-6,'ballistic velocity');
 assert(r.ball.paint&&Math.hypot(r.ball.paint.x-r.ball.x,r.ball.paint.y-r.ball.y)<2,'actual painted ball differs');
 assert(r.ball.exposed&&r.ppm>15&&r.auto==='true','late ball not exposed or useful scale lost: '+JSON.stringify(r));
}
let browser;
try{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port+'/';
 browser=await chromium.launch({headless:true});
 for(const [width,height] of [[1024,768],[1280,720],[1440,900]])for(const dpr of [1,2]){
  const ctx=await browser.newContext({viewport:{width,height},deviceScaleFactor:dpr,serviceWorkers:'block'});await ctx.addInitScript(install);
  const page=await ctx.newPage();page.setDefaultTimeout(12000);
  page.on('pageerror',e=>report.errors.push(String(e)));page.on('console',m=>{if(m.type()==='error')report.errors.push(m.text())});
  page.on('request',r=>{if(/^https?:/.test(r.url())&&!r.url().startsWith(origin))report.external.push(r.url())});
  const prefix=width+'-'+dpr,caseReport={width,height,dpr};
  try{
   await page.goto(origin+'PhysForge/?model=mech-vertical-circular&preset=outer-launch-release',{waitUntil:'networkidle'});
   const canvas=page.getByTestId('simulation-canvas'),play=page.locator('[data-testid="topbar"] [data-testid="btn-play-pause"]');
   await page.waitForFunction(()=>{const d=JSON.parse(document.querySelector('[data-testid="simulation-canvas"]')?.dataset.verticalRendered||'null');return d?.derailed===1&&d.t===0});
   const expand=page.getByTestId('btn-expand-oscilloscope');if(await expand.isVisible())await expand.click();
   // Use deterministic UI single-step actions, not real-time pause sampling.
   // Each click must advance exactly 1/60 s and complete before the next.
   let completed=0;
   const runTo=async(n)=>{
    await page.evaluate(async ({start,end})=>{
      const c=document.querySelector('[data-testid="simulation-canvas"]'),button=document.querySelector('[data-testid="btn-step"]');
      if(!button)throw Error('step button absent');
      const time=()=>JSON.parse(c.dataset.verticalRendered||'null')?.t;
      for(let i=start+1;i<=end;i++){
        if(button.disabled)throw Error('step button disabled');
        button.click();
        const t0=performance.now();
        while(Math.abs(time()-i/60)>1e-9){
          if(performance.now()-t0>2000)throw Error('step '+i+' did not advance: '+time());
          await new Promise(r=>requestAnimationFrame(r));
        }
      }
    },{start:completed,end:n});
    completed=n;
    await page.waitForFunction(n=>{const d=JSON.parse(document.querySelector('[data-testid="simulation-canvas"]')?.dataset.verticalRendered||'null');return d&&Math.abs(d.t-n/60)<1e-9&&Math.abs(d.t-Number(document.querySelector('[data-testid="vertical-readouts"]')?.dataset.sampleTime))<1e-10;},n);
    await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
    return await page.evaluate(inspect);
   };
   const mid=await runTo(129);caseReport.mid=mid;physics(mid);
   await page.screenshot({path:path.join(out,prefix+'-mid.png')});
   if(role==='candidate'&&mid.globalPpm>=16.5){
    assert(mid.release.paint&&Math.hypot(mid.release.paint.x-mid.release.x,mid.release.paint.y-mid.release.y)<2&&mid.release.exposed,'full-fit release missing: '+JSON.stringify(mid));
    assert(mid.track.paint&&Math.hypot(mid.track.paint.x-mid.track.x,mid.track.paint.y-mid.track.y)<2&&mid.track.exposed,'full-fit track missing');
   }
   const late=await runTo(330);caseReport.late=late;physics(late);
   await page.screenshot({path:path.join(out,prefix+'-late.png')});
   if(role==='candidate'){
      assert(late.marker?.exposed&&late.marker.pill&&late.marker.cornersExposed&&!late.release.exposed,'local follow context pill missing or obscured: '+JSON.stringify(late));
      assert(late.marker.crossings===0,'actual physical stroke crosses caption: '+JSON.stringify(late.marker));
      if(mid.marker)assert(mid.marker.pill&&mid.marker.cornersExposed&&mid.marker.crossings===0,'mid caption occlusion: '+JSON.stringify(mid.marker));
   }
   const rect=await canvas.boundingBox();await page.mouse.move(rect.x+90,rect.y+120);await page.mouse.down();await page.mouse.move(rect.x+130,rect.y+145,{steps:4});await page.mouse.up();
   const pan=await page.evaluate(inspect);caseReport.pan=pan;assert(pan.auto==='false'&&Math.abs(pan.viewport.offsetX-late.viewport.offsetX-40)<.6&&Math.abs(pan.viewport.offsetY-late.viewport.offsetY-25)<.6,'manual pan ownership');
   await page.getByTestId('btn-reset-view').click();await page.waitForFunction(()=>document.querySelector('[data-testid="simulation-canvas"]')?.dataset.verticalAutoFit==='true');
   const reset=await page.evaluate(inspect);caseReport.reset=reset;physics(reset);assert(Math.abs(reset.physical.t-late.physical.t)<1e-10,'camera changed physics time');
  }catch(e){report.errors.push(prefix+': '+String(e));await page.screenshot({path:path.join(out,prefix+'-error.png')}).catch(()=>{});}
  finally{report.cases.push(caseReport);await ctx.close();}
 }
}finally{await browser?.close();server.close();fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(report,null,2))}
console.log(JSON.stringify({head,role,cases:report.cases.map(c=>({width:c.width,dpr:c.dpr,mid:c.mid&&{t:c.mid.physical.t,globalPpm:c.mid.globalPpm,release:c.mid.release.exposed,track:c.mid.track.exposed,ppm:c.mid.ppm},late:c.late&&{t:c.late.physical.t,ppm:c.late.ppm,marker:c.late.marker&&{crossings:c.late.marker.crossings,pill:!!c.late.marker.pill,cornersExposed:c.late.marker.cornersExposed}},pan:c.pan?.auto,reset:c.reset?.auto})),errors:report.errors,external:report.external}));
if(report.cases.length!==6||report.cases.some(c=>!c.reset)||report.errors.length||report.external.length)throw Error('M06 context matrix failed');
if(role==='candidate'&&!report.cases.filter(c=>c.width===1440).every(c=>c.mid.globalPpm>=16.5&&c.mid.release.exposed&&c.mid.track.exposed))throw Error('fixed-time full view not established at both DPRs');
