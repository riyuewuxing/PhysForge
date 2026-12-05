import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { launchBrowser,selectPreset,startDistServer } from './visual-audit.mjs';
const out='artifacts/requalification-e08-classroom-type',dist='apps/web/dist';
const source=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim();
const digest=b=>createHash('sha256').update(b).digest('hex');
const build=process.argv.includes('--preflight')?null:JSON.parse(fs.readFileSync(dist+'/t02-build-provenance.json','utf8'));
if(!build)assert.ok(!process.env.GITHUB_ACTIONS,'preflight is not release evidence');
else{
 const walk=d=>fs.readdirSync(d,{withFileTypes:true}).sort((a,b)=>a.name<b.name?-1:a.name>b.name?1:0).flatMap(e=>{
  const f=path.join(d,e.name);return e.isDirectory()?walk(f):e.name==='t02-build-provenance.json'?[]:[[path.relative(dist,f),digest(fs.readFileSync(f))]];
 });
 assert.equal(build.source,source);assert.equal(build.distSha256,digest(JSON.stringify(walk(dist))));
 assert.equal(build.indexSha256,digest(fs.readFileSync(dist+'/index.html')));
}
fs.mkdirSync(out,{recursive:true});
const {server,origin}=await startDistServer();
const hashes={},samples=[],notices=[],errors=[];
const cases=[
 ['grid-10x-reference',[[1280,720],[1920,1080],[2560,1440],[3840,2160]]],
 ['primary-resistor-parallel-users',[[1280,720],[1920,1080],[2560,1440],[3840,2160]]],
 ['grid-infeasible-request',[[1920,1080],[3840,2160]]],
 ['grid-zero-power',[[1920,1080]]],['multi-tap-open-load',[[1920,1080]]],
 ['multi-tap-dual-secondary',[[1920,1080]]],['high-voltage-10x-vs-20x',[[1920,1080]]]
];
const anchor=['理想多副线圈','恒送端功率'];
let browser;
try{
 browser=await launchBrowser();
 const page=await browser.newPage({viewport:{width:1920,height:1080},locale:'zh-CN',serviceWorkers:'block'});
 await page.addInitScript(()=>{
  const c=CanvasRenderingContext2D.prototype,f=c.fillRect,t=c.fillText;
  c.fillRect=function(x,y,w,h){
   if(this.canvas.dataset.testid==='simulation-canvas'&&x===0&&y===0&&Math.abs(w*this.getTransform().a-this.canvas.width)<2&&Math.abs(h*this.getTransform().d-this.canvas.height)<2)window.pfE08Frame=[];
   return f.call(this,x,y,w,h);
  };
  c.fillText=function(title,x,y,...rest){
   if(this.canvas.dataset.testid==='simulation-canvas'){
    const a=this.measureText(title),m=this.getTransform(),q=this.canvas.getBoundingClientRect(),sx=q.width/this.canvas.width,sy=q.height/this.canvas.height;
    const scale=rest.length&&a.width>rest[0]?rest[0]/a.width:1;
    (window.pfE08Frame??=[]).push({text:String(title),font:this.font,px:parseFloat(this.font.match(/[\d.]+px/)?.[0]),color:String(this.fillStyle),
     x:(m.a*x+m.e)*sx,y:(m.d*y+m.f)*sy,l:(m.a*(x-a.actualBoundingBoxLeft*scale)+m.e)*sx,r:(m.a*(x+a.actualBoundingBoxRight*scale)+m.e)*sx,
     u:(m.d*(y-a.actualBoundingBoxAscent)+m.f)*sy,b:(m.d*(y+a.actualBoundingBoxDescent)+m.f)*sy});
   }
   return t.call(this,title,x,y,...rest);
  };
 });
 page.on('pageerror',e=>errors.push(e.message));
 page.on('request',r=>{if(/^https?:/.test(r.url())&&!r.url().startsWith(origin+'/'))errors.push(r.url());});
 await page.goto(origin+'/PhysForge/?model=em-transformer-grid');
 await page.waitForFunction(()=>document.querySelector('[data-testid=app-shell]')?.dataset.modelId==='em-transformer-grid');
 const canvas=page.getByTestId('simulation-canvas'),menu=page.getByTestId('btn-tools-menu');
 const settle=()=>page.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);});
 const read=async()=>JSON.parse(await canvas.getAttribute('data-transformer-rendered'));
 const theme=async target=>{
  if((await page.locator('html').getAttribute('data-theme'))===target)return;
  if(!await page.getByTestId('tools-menu').isVisible())await menu.click();
  await page.getByTestId('btn-theme').click();
  await page.waitForFunction(target=>document.documentElement.dataset.theme===target,target);
  if(await page.getByTestId('tools-menu').isVisible())await menu.click();
  await settle();
 };
 const snap=async(id,w,h,mode,paper,physical)=>{
  await settle();
  const report=await page.evaluate(()=>{
   const c=document.querySelector('[data-testid=simulation-canvas]'),b=c.getBoundingClientRect();
   const boxes=Array.from(document.querySelectorAll('[data-testid=fullscreen-title],[data-testid=fullscreen-formula],[data-testid=fullscreen-controls],[data-testid=right-control-panel]')).filter(n=>n.getClientRects().length).map(n=>{const r=n.getBoundingClientRect();return {id:n.dataset.testid,l:r.left-b.left,r:r.right-b.left,u:r.top-b.top,b:r.bottom-b.top};});
   return {draw:window.pfE08Frame??[],boxes,canvas:[b.width,b.height],view:JSON.parse(c.dataset.transformerView)};
  });
  assert.deepEqual(await read(),physical);
  const pos=report.draw.findIndex(a=>anchor.some(x=>a.text.startsWith(x)));assert.ok(pos>=0,id+' canvas heading absent');
  const own=report.draw.slice(pos).filter(x=>x.text&&!/^\d+$/.test(x.text));
  const required=own.filter(x=>/^(理想多副|恒送端功率|U[₀₁₂₃送受]=|[PI][发₁₂线]=|无无源受端|请求 |未建立工作点|电源 )/.test(x.text));
  const head=report.draw[pos];
  assert.ok(required.length>=4,id+' some essential labels missing');
  if(w>=3840){
   assert.ok(head.px>=30,id+' UHD heading '+head.px);
   assert.ok(required.every(x=>x.px>=21),id+' UHD primary labels too small');
  }else if(w===1920)assert.ok(head.px>=16,id+' 1080p heading '+head.px);
  else if(w===1280)assert.ok(head.px<=14,id+' compact appearance changed');
  const overlaps=(a,b)=>Math.min(a.r,b.r)-Math.max(a.l,b.l)>2&&Math.min(a.b,b.b)-Math.max(a.u,b.u)>2;
  const issues=[];
  for(const a of required){
   if(a.l<-1||a.u<-1||a.r>report.canvas[0]+1||a.b>report.canvas[1]+1)issues.push([a.text,'outside canvas']);
   for(const b of report.boxes)if(overlaps(a,b))issues.push([a.text,b.id]);
   for(const b of own)if(a!==b&&a.text!==b.text&&overlaps(a,b))issues.push([a.text,b.text]);
  }
  const key=[id,w,mode,paper].join('-');
  const name=key+'.png';hashes[name]=digest(await page.screenshot({path:out+'/'+name}));
  samples.push({id,w,h,mode,paper,physical,heading:head.px,required,own,boxes:report.boxes,view:report.view,name,issues});
  if(issues.length)notices.push({key,issues});
 };
 for(const [id,sizes] of cases){
  await selectPreset(page,id,true);await settle();const physical=await read();
  for(const [w,h] of sizes){
   await page.setViewportSize({width:w,height:h});
   await snap(id,w,h,'bench','chalkboard',physical);
   await page.getByTestId('btn-fullscreen-speech').click();
   await snap(id,w,h,'full','chalkboard',physical);
   await page.getByTestId('btn-exit-fullscreen-speech').click();await settle();
   if(w===3840){
    await theme('projector');await page.getByTestId('btn-fullscreen-speech').click();
    await snap(id,w,h,'full','projector',physical);
    await page.getByTestId('btn-exit-fullscreen-speech').click();await theme('chalkboard');
   }
  }
 }
 assert.deepEqual(errors,[]);
 fs.writeFileSync(out+'/report.json',JSON.stringify({source,build,preflight:!build,samples,hashes,notices,errors},null,2)+'\n');
 assert.deepEqual(notices,[]);
}finally{await browser?.close();await new Promise(resolve=>server.close(resolve));}
