import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import {execFileSync} from 'node:child_process';
import {chromium} from 'playwright';
const head=process.env.SOURCE_HEAD,role=process.env.SOURCE_ROLE;
if(!head||!['parent','candidate'].includes(role)||execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim()!==head)throw Error('incorrect checkout');
const out=path.resolve('evidence/h88-f05-recoil-legend');fs.mkdirSync(out,{recursive:true});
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
 const P=CanvasRenderingContext2D.prototype,target=c=>c.canvas.dataset.testid==='simulation-canvas',state=window.__f05Probe={paths:[],labels:[],path:[],seq:0};
 const rect=P.fillRect,begin=P.beginPath,move=P.moveTo,line=P.lineTo,stroke=P.stroke,fill=P.fillText;
 P.fillRect=function(x,y,w,h){const r=Reflect.apply(rect,this,[x,y,w,h]),d=this.getTransform().a;
  if(target(this)&&x===0&&y===0&&Math.abs(w*d-this.canvas.width)<2&&Math.abs(h*d-this.canvas.height)<2){state.paths=[];state.labels=[];state.path=[];state.seq++;}return r;};
 P.beginPath=function(...args){const r=Reflect.apply(begin,this,args);if(target(this))state.path=[];return r;};
 P.moveTo=function(x,y){const r=Reflect.apply(move,this,[x,y]);if(target(this))state.path.push({x,y,move:true});return r;};
 P.lineTo=function(x,y){const r=Reflect.apply(line,this,[x,y]);if(target(this))state.path.push({x,y});return r;};
 P.stroke=function(...args){const r=Reflect.apply(stroke,this,args);if(target(this)&&state.path.length>50&&['#38bdf8','#f59e0b','#0369a1','#b45309'].includes(this.strokeStyle))state.paths.push({color:this.strokeStyle,width:this.lineWidth,dash:this.getLineDash(),points:state.path.slice()});return r;};
 P.fillText=function(value,x,y,...args){const r=Reflect.apply(fill,this,[value,x,y,...args]);if(target(this)){const m=this.measureText(String(value));state.labels.push({text:String(value),left:x-m.actualBoundingBoxLeft,right:x+m.actualBoundingBoxRight,top:y-m.actualBoundingBoxAscent,bottom:y+m.actualBoundingBoxDescent,x,y,font:this.font});}return r;};
}
const snap=()=>{
 const c=document.querySelector('[data-testid="simulation-canvas"]'),b=c.getBoundingClientRect(),panel=document.querySelector('[data-testid="right-control-panel"]')?.getBoundingClientRect(),state=window.__f05Probe;
 return {paths:state.paths,labels:state.labels,legend:state.labels.find(l=>l.text.includes('实线：出射粒子；虚线：反冲子核')),physical:JSON.parse(c.dataset.nuclearRendered||'null'),canvas:{width:b.width,height:b.height},panel:panel?{left:panel.left-b.left,right:panel.right-b.left,top:panel.top-b.top,bottom:panel.bottom-b.top}:null};
};
const overlap=(a,b)=>!!a&&!!b&&a.left<b.right&&a.right>b.left&&a.top<b.bottom&&a.bottom>b.top;
// Liang-Barsky clip test for a real stroke segment against a measured glyph box.
function intersects(a,b,r,pad){
 const x=b.x-a.x,y=b.y-a.y,p=[-x,x,-y,y],q=[a.x-r.left+pad,r.right+pad-a.x,a.y-r.top+pad,r.bottom+pad-a.y];let u=0,v=1;
 for(let i=0;i<4;i++){if(p[i]===0){if(q[i]<0)return false;continue;}const t=q[i]/p[i];if(p[i]<0)u=Math.max(u,t);else v=Math.min(v,t);if(u>v)return false;}return true;
}
function measure(s){
 if(!s.legend||s.paths.length<2)throw Error('missing real tracks or legend');
 const intersections=s.paths.reduce((n,path)=>n+path.points.slice(1).filter((p,i)=>!p.move&&intersects(path.points[i],p,s.legend,path.width/2+1)).length,0);
 const bottom=Math.max(...s.paths.flatMap(p=>p.points.map(q=>q.y+p.width/2)));
 const gap=s.legend.top-bottom;
 const within=s.legend.left>=0&&s.legend.right<=s.canvas.width&&s.legend.top>=0&&s.legend.bottom<=s.canvas.height&&!overlap(s.legend,s.panel);
 const otherLabels=s.labels.filter(l=>l!==s.legend&&!l.text.includes('实线：出射粒子；虚线：反冲子核')).filter(l=>overlap(l,s.legend)).map(l=>l.text);
 if(role==='candidate'&&(intersections||gap<3||!within||otherLabels.length))throw Error('recoil legend still intersects '+JSON.stringify({intersections,gap,within,otherLabels}));
 return {intersections,gap,within,otherLabels,pathCount:s.paths.length};
}
const svgProbe=()=>{
 const svg=document.querySelector('[data-testid="svg-preview-box"] svg');
 const texts=[...svg.querySelectorAll('text')],legend=texts.find(t=>t.textContent.includes('实线：出射粒子；虚线：反冲子核')),footer=texts.find(t=>/B=0：无有限曲率半径|同一比例的轨迹截段/.test(t.textContent));
 const rect=e=>{const r=e.getBBox();return {left:r.x,right:r.x+r.width,top:r.y,bottom:r.y+r.height};};
 const lines=[...svg.querySelectorAll('polyline')].filter(e=>e.points.numberOfItems>50);
 return {legend:rect(legend),footer:rect(footer),tracks:lines.map(e=>({width:Number(e.getAttribute('stroke-width')),points:Array.from({length:e.points.numberOfItems},(_,i)=>{const p=e.points.getItem(i);return {x:p.x,y:p.y};})})),view:{width:svg.viewBox.baseVal.width,height:svg.viewBox.baseVal.height}};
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
  try{
   await page.goto(origin+'PhysForge/?model=modern-nuclear-recoil-decay&preset=cloud-chamber-alpha-external',{waitUntil:'networkidle'});
   for(const [kind,preset,b] of [['alpha','cloud-chamber-alpha-external',1.2],['beta-minus','cloud-chamber-beta-internal',.4]]){
    await page.getByTestId('preset-select').selectOption(preset);
    for(const B of [b,-b,0]){
     const key=[width,dpr,kind,B].join('-');
     await page.getByTestId('param-slider-magneticFieldT').fill(String(B));
     await page.waitForFunction(({kind,B})=>{const s=JSON.parse(document.querySelector('[data-testid="simulation-canvas"]')?.dataset.nuclearRendered||'null'),p=window.__f05Probe;return s?.mode==='cloud-chamber-recoil'&&s.decayKind===kind&&s.magneticFieldT===B&&s.t===0&&p.paths.length>=2&&p.labels.some(l=>l.text.includes('实线：出射粒子；虚线：反冲子核'));},{kind,B});
     await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
     const state=await page.evaluate(snap),geometry=measure(state);let svg=null;
     await page.screenshot({path:path.join(out,key+'.png')});
     if(width===1440&&dpr===1){
      await page.getByTestId('btn-export-studio').click();
      const preview=page.getByTestId('svg-preview-box');await preview.waitFor({state:'visible'});
      await page.locator('[data-testid="svg-preview-box"] svg text').first().waitFor({state:'visible'});
      svg=await page.evaluate(svgProbe);
      const bottom=Math.max(...svg.tracks.flatMap(p=>p.points.map(q=>q.y+p.width/2))),gap=svg.legend.top-bottom,footerGap=svg.footer.top-svg.legend.bottom;
      const intersections=svg.tracks.reduce((n,path)=>n+path.points.slice(1).filter((p,i)=>intersects(path.points[i],p,svg.legend,path.width/2+1)).length,0);
      svg.metrics={gap,footerGap,intersections};
      if(role==='candidate'&&(svg.tracks.length<2||gap<2||footerGap<2||intersections||svg.footer.bottom>svg.view.height||svg.legend.left<0||svg.legend.right>svg.view.width))throw Error('SVG label reservation failed '+JSON.stringify(svg.metrics));
      await preview.screenshot({path:path.join(out,key+'-svg.png')});
      await page.getByTestId('btn-close-export-studio').click();
     }
     report.cases.push({key,width,height,dpr,kind,B,state,geometry,svg});
    }
   }
  }catch(e){report.errors.push(width+'-'+dpr+': '+String(e));await page.screenshot({path:path.join(out,width+'-'+dpr+'-error.png')}).catch(()=>{});}
  finally{await ctx.close();}
 }
}finally{await browser?.close();server.close();fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(report,null,2))}
console.log(JSON.stringify(report.cases.map(c=>({key:c.key,...c.geometry,svg:c.svg?.metrics}))));
if(report.cases.length!==36||report.errors.length||report.external.length)throw Error(JSON.stringify({cases:report.cases.length,errors:report.errors,external:report.external}));
