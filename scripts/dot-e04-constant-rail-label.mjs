import fs from 'node:fs';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {launchBrowser,startDistServer} from './visual-audit.mjs';
const out='artifacts/e04-force-label-rail-clearance',model='em-induction-double-rod',stock='double-rod-constant-force';
fs.mkdirSync(out,{recursive:true});
const report={source:execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),cases:[],errors:[],status:'HOLD'};
const settle=p=>p.evaluate(async()=>{await document.fonts.ready;for(let i=0;i<4;i++)await new Promise(requestAnimationFrame)});
function observe(){
 const P=CanvasRenderingContext2D.prototype,F=P.fillText,A=P.arc,C=P.clearRect,R=P.fillRect;
 const yes=c=>c?.dataset.testid==='simulation-canvas';
 P.clearRect=function(...args){if(yes(this.canvas))this.canvas.__ink={force:[],marks:[]};return C.apply(this,args)};
 P.fillRect=function(x,y,w,h){if(yes(this.canvas)&&x===0&&y===0&&w*this.getTransform().a>=this.canvas.width-2&&h*this.getTransform().d>=this.canvas.height-2)this.canvas.__ink={force:[],marks:[]};return R.apply(this,arguments)};
 P.arc=function(x,y,r){
  if(yes(this.canvas)&&this.canvas.__ink&&this.fillStyle==='#4ade80'){const M=this.getTransform();this.canvas.__ink.marks.push({x:x*M.a+M.e,y:y*M.d+M.f,r});}return A.apply(this,arguments);
 };
 P.fillText=function(t,x,y){
  if(yes(this.canvas)&&this.canvas.__ink&&String(t).startsWith('F外=')){const M=this.getTransform(),b=this.measureText(t);this.canvas.__ink.force.push({t,font:this.font,left:(x-b.actualBoundingBoxLeft)*M.a+M.e,right:(x+b.actualBoundingBoxRight)*M.a+M.e,top:(y-b.actualBoundingBoxAscent)*M.d+M.f,bottom:(y+b.actualBoundingBoxDescent)*M.d+M.f});}
  return F.apply(this,arguments);
 };
}
const read=p=>p.getByTestId('simulation-canvas').evaluate(c=>{
 const box=c.getBoundingClientRect(),s=JSON.parse(c.dataset.inductionRendered),v=JSON.parse(c.dataset.inductionView);
 return {s,v,ink:c.__ink,box:{left:box.left,top:box.top,width:box.width,height:box.height},rail:((v.height*.5+v.offsetY)-.24*Math.min(v.width,v.height)*v.scale*s.railWidth/2)*c.height/v.height};
});
const pic=async(p,f)=>{const b=await p.screenshot({path:out+'/'+f+'.png'});return {f,sha:createHash('sha256').update(b).digest('hex')};};
let server,browser,p;
try{
 if(process.env.GITHUB_SHA)assert.equal(report.source,process.env.GITHUB_SHA);
 const srv=await startDistServer();server=srv.server;browser=await launchBrowser();
 for(const [w,h] of [[1280,720],[3840,2160]]){
  p=await browser.newPage({viewport:{width:w,height:h},deviceScaleFactor:1,locale:'zh-CN',serviceWorkers:'block'});
  p.on('pageerror',e=>report.errors.push(e.message));await p.addInitScript(observe);
  await p.goto(srv.origin+'/PhysForge/?model='+model);
  await p.getByTestId('preset-select').selectOption(stock);
  const play=p.getByTestId('topbar-transport').getByTestId('btn-play-pause');
  await play.click();
  await p.waitForFunction(()=>JSON.parse(document.querySelector('[data-testid=simulation-canvas]')?.dataset.inductionRendered||'null')?.t>=2.75,{},{timeout:20000});
  await play.click();await settle(p);
  await p.getByTestId('btn-fullscreen-speech').click();await settle(p);
  const d=await read(p);const r={w,h,idle:d};report.cases.push(r);
  r.idlePng=await pic(p,w+'-held-idle-label-over-rail');
  const ink=d.ink.force.find(x=>x.t==='F外=6.0N');
  assert.ok(ink&&d.rail-ink.bottom>=9,JSON.stringify({ink,rail:d.rail}));
  const point=d.ink.marks.at(-1);assert.ok(point);
  await p.mouse.move(d.box.left+point.x,d.box.top+point.y);await settle(p);
  r.hover=await read(p);r.hoverPng=await pic(p,w+'-held-real-hover-label-over-rail');
  const hInk=r.hover.ink.force.at(-1);
  assert.ok(hInk&&r.hover.rail-hInk.bottom>=9,JSON.stringify({hInk,rail:r.hover.rail}));
  assert.deepEqual(r.hover.s,d.s);
  await p.close();p=null;
 }
 assert.deepEqual(report.errors,[]);report.status='PASS_NATIVE_CONST_FORCE_IDLE_AND_HOVER_RAIL_CLEARANCE';
}catch(e){report.error=String(e.stack??e);process.exitCode=1;try{await pic(p,'retained-hold');}catch{}}
finally{fs.writeFileSync(out+'/report.json',JSON.stringify(report,null,2)+'\n');await browser?.close();if(server)await new Promise(r=>server.close(r));}
