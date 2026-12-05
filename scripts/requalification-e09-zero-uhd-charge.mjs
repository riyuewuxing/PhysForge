import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {startDistServer} from './visual-audit.mjs';

const product=process.env.PHYSFORGE_ZERO_MODEL,fixture=process.env.PHYSFORGE_ZERO_UHD_FIXTURE;
const out=process.env.PHYSFORGE_ZERO_UHD_OUT,previous=process.env.PHYSFORGE_ZERO_UHD_BEFORE;
const name='3840-actual-zero-generated-ninth.png',model='em-lc-rlc-oscillation',preset='lc-zero-excitation';
const oldPngSha='bf0441c828c99075e12190e5611e7ea87f1ddaf6fdb0dfa810b9e2cf5e7027f1';
const sha=b=>createHash('sha256').update(b).digest('hex');
const fresh={product,fixture,run:process.env.GITHUB_RUN_ID,errors:[],net:[],before:{},after:{}};
function painter(){
 const p=CanvasRenderingContext2D.prototype,draws=new WeakMap(),gradients=new WeakMap(),tag='__e09PathLines';
 const main=c=>['simulation-canvas','sf-canvas'].includes(c.canvas?.dataset?.testid);
 const plot=c=>Boolean(c.canvas?.closest('[data-testid=uplot-container],[data-testid=sf-uplot]'));
 const rec=c=>{let d=draws.get(c.canvas);if(!d){d={path:[],labels:[],rects:[],fills:[],traces:[],ticks:[],arcs:[]};draws.set(c.canvas,d);}return d;};
 const css=(c,x,y)=>{const m=c.getTransform(),b=c.canvas.getBoundingClientRect();return {x:(m.a*x+m.c*y+m.e)*b.width/c.canvas.width,y:(m.b*x+m.d*y+m.f)*b.height/c.canvas.height};};
 const f=p.fillRect,clear=p.clearRect,g=p.createLinearGradient,stop=CanvasGradient.prototype.addColorStop;
 const reset=(c,x,y,w,h)=>{if(x===0&&y===0&&w>=c.canvas.width-1&&h>=c.canvas.height-1){
  const d=rec(c);d.path=[];d.labels=[];d.rects=[];d.fills=[];d.traces=[];d.ticks=[];d.arcs=[];
 }};
 p.clearRect=function(x,y,w,h){if(main(this)||plot(this))reset(this,x,y,w,h);return clear.apply(this,arguments);};
 p.fillRect=function(x,y,w,h){if(main(this)||plot(this))reset(this,x,y,w,h);
  if(main(this)&&typeof this.fillStyle==='object'&&gradients.has(this.fillStyle)&&w>2&&h>.15)
   rec(this).fills.push({a:css(this,x,y),b:css(this,x+w,y+h),color:gradients.get(this.fillStyle)});
  return f.apply(this,arguments);};
 p.createLinearGradient=function(){const q=g.apply(this,arguments);gradients.set(q,'');return q;};
 CanvasGradient.prototype.addColorStop=function(o,c){if(o===0&&gradients.has(this))gradients.set(this,c);return stop.apply(this,arguments);};
 const rect=p.strokeRect;p.strokeRect=function(x,y,w,h){if(main(this))rec(this).rects.push({a:css(this,x,y),b:css(this,x+w,y+h),color:this.strokeStyle});return rect.apply(this,arguments);};
 const ft=p.fillText;p.fillText=function(s,x,y,maxWidth){
  if(main(this)||plot(this)){
   const m=this.measureText(String(s)),factor=maxWidth>0?Math.min(1,maxWidth/Math.max(1,m.width)):1,a=css(this,x-m.actualBoundingBoxLeft*factor,y-m.actualBoundingBoxAscent),b=css(this,x+m.actualBoundingBoxRight*factor,y+m.actualBoundingBoxDescent);
   const v={s:String(s),x,y,at:css(this,x,y),left:a.x,right:b.x,top:a.y,bottom:b.y,font:this.font,color:this.fillStyle,factor,maxWidth:maxWidth??null};
   (main(this)?rec(this).labels:rec(this).ticks).push(v);
  }return ft.apply(this,arguments);
 };
 const begin=p.beginPath;p.beginPath=function(){if(main(this))rec(this).path=[];return begin.apply(this,arguments);};
 for(const k of ['moveTo','lineTo']){
  const base=p[k];p[k]=function(x,y){if(main(this))rec(this).path.push(css(this,x,y));return base.apply(this,arguments);};
 }
 const arc0=p.arc;p.arc=function(x,y,r,sa,ea){
  if(main(this)&&Math.abs(ea-sa)>6){const a=css(this,x,y),b=css(this,x+r,y);rec(this).arcs.push({center:a,r:Math.abs(b.x-a.x),stroke:this.strokeStyle});}
  return arc0.apply(this,arguments);
 };
 const Path=window.Path2D;
 class RecordedPath extends Path{
  constructor(...args){super(...args);this[tag]=args[0]?.[tag]?.slice()??[];}
  moveTo(x,y){this[tag]?.push([x,y]);return super.moveTo(x,y);}
  lineTo(x,y){this[tag]?.push([x,y]);return super.lineTo(x,y);}
 }
 window.Path2D=RecordedPath;
 const stroke=p.stroke;p.stroke=function(q){
  if(main(this)){
   const d=rec(this);if(d.path.length===2||d.path.length===41||d.path.length===81||(d.path.length>=171&&d.path.length<=174))d.traces.push({color:this.strokeStyle,kind:d.path.length,points:d.path.slice()});
  }
  if(plot(this)&&q?.[tag]?.length>=8)rec(this).traces.push({color:this.strokeStyle,points:q[tag].map(([x,y])=>css(this,x,y))});
  return stroke.apply(this,arguments);
 };
 window.__lcFreeProof={read(id){
  const c=document.querySelector('[data-testid="'+id+'"]'),b=c.getBoundingClientRect(),d=draws.get(c)??{};
  const overlays=['right-control-panel','floating-scope-dock','fullscreen-formula','fullscreen-title','fullscreen-controls','story-hud'].flatMap(id=>{
   const r=document.querySelector('[data-testid="'+id+'"]')?.getBoundingClientRect();return r&&r.width&&r.height?[{id,left:r.left-b.left,right:r.right-b.left,top:r.top-b.top,bottom:r.bottom-b.top}]:[];
  });
  const z=document.querySelector('[data-testid="'+(id==='sf-canvas'?'sf-uplot':'uplot-container')+'"] canvas'),sc=z&&draws.get(z);
  return {state:JSON.parse(c.dataset.lcRendered),view:JSON.parse(c.dataset.lcView??'null'),canvas:{x:b.x,y:b.y,width:b.width,height:b.height,back:[c.width,c.height]},
   labels:d.labels?.slice(-40)??[],rects:d.rects?.slice(-28)??[],fills:d.fills?.slice(-18)??[],traces:d.traces?.slice(-90)??[],arcs:d.arcs?.slice(-24)??[],overlays,
   plot:sc?{ticks:sc.ticks.slice(-50),traces:sc.traces.slice(-18)}:null};
 }};
}

function dims(d){
 const v=d.view,k=.24*Math.min(v.width,v.height)*v.scale,px=.45*v.width+v.offsetX,py=.5*v.height+v.offsetY;
 return {k,map:(x,y)=>({x:px+x*k,y:py-y*k})};
}



const css=p=>p.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);});
const held=p=>p.evaluate(k=>window.__lcFreeProof.read(k),'simulation-canvas');
function ann(d){
 const normal=l=>({s:l.s,font:l.font,at:l.at,ink:[l.left,l.top,l.right,l.bottom],factor:l.factor,maxWidth:l.maxWidth});
 const q=d.labels.filter(x=>x.s==='q=0.000 C');
 assert.equal(q.length,1);
 return {q:normal(q[0]),other:d.labels.filter(x=>x!==q[0]).map(normal)};
}
fs.mkdirSync(out,{recursive:true});
let browser,server,p,error;
try{
 assert.equal(execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),fixture);
 const old=JSON.parse(fs.readFileSync(path.join(previous,'report.json'),'utf8'));
 assert.equal(old.product,fixture);
 const b=old.views['3840'].story.actual;
 const original=fs.readFileSync(path.join(previous,name));assert.equal(sha(original),oldPngSha);
 fs.writeFileSync(path.join(out,'00-original-root-uhd-nineteen.png'),original);
 fresh.before={sha:oldPngSha,view:b.view,state:b.state,ink:ann(b),caption:old.views['3840'].story.caption};
 assert.equal(fresh.before.ink.q.font,'19px sans-serif');assert.equal(b.view.height,1968);
 const app=await startDistServer();server=app.server;
 fresh.distIndex=sha(fs.readFileSync('apps/web/dist/index.html'));
 browser=await chromium.launch({headless:true});fresh.browser=browser.version();
 const c=await browser.newContext({viewport:{width:3840,height:2160},deviceScaleFactor:1,locale:'zh-CN',serviceWorkers:'block'});
 await c.addInitScript(painter);p=await c.newPage();p.setDefaultTimeout(12000);
 p.on('pageerror',e=>fresh.errors.push(e.message));p.on('request',r=>{if(/^https?:/.test(r.url())&&!r.url().startsWith(app.origin+'/'))fresh.net.push(r.url());});
 await p.goto(app.origin+'/PhysForge/?model='+model+'&preset='+preset,{waitUntil:'domcontentloaded'});
 await p.waitForFunction(k=>document.querySelector('[data-testid=app-shell]')?.dataset.modelId===k,model);
 const which=p.getByTestId('preset-select');if(await which.inputValue()!==preset)await which.selectOption(preset);
 await css(p);
 const val=p.getByTestId('btn-toggle-formula-values');if(await val.getAttribute('aria-pressed')!=='true')await val.click();
 const full=p.getByTestId('btn-fullscreen-speech');if(!(await full.isVisible()))await p.getByTestId('btn-tools-menu').click();
 await full.click();await p.getByTestId('btn-exit-fullscreen-speech').waitFor();
 await p.getByTestId('btn-toggle-story').click();
 await p.getByTestId('story-hud').getByRole('button',{name:/第\s*9\s*镜/}).click();
 await p.getByTestId('story-progress').filter({hasText:'9/9'}).waitFor();await css(p);
 const after=await held(p),now=ann(after),next=await p.screenshot({path:path.join(out,'01-actual-uhd-story9-zero-charge-twenty.png')});
 fresh.after={view:after.view,state:after.state,canvas:after.canvas,ink:now,
  png:'01-actual-uhd-story9-zero-charge-twenty.png',sha:sha(next),overlays:after.overlays,caption:await p.getByTestId('story-caption').innerText()};
 assert.equal(fresh.after.caption,fresh.before.caption);
 assert.deepEqual(after.view,b.view);assert.deepEqual(after.state,b.state);
 assert.equal(after.canvas.width,3840);assert.equal(after.canvas.height,1968);assert.equal(after.view.automatic,true);assert.equal(after.view.stockStory,true);
 assert.equal(after.state.t,0);assert.equal(after.state.currentI,0);assert.equal(after.state.chargeQ,0);assert.ok(!('measuredPeriod'in after.state));
 assert.equal(now.q.font,'20px sans-serif');assert.equal(now.q.factor,1);
 assert.deepEqual(now.q.at,fresh.before.ink.q.at);assert.equal(now.q.maxWidth,fresh.before.ink.q.maxWidth);
 assert.ok(now.q.ink[3]-now.q.ink[1]>=18,'real 20px q annotation has at least 18px of ink');
 assert.deepEqual(now.other,fresh.before.ink.other,'every other genuine native label location, font and glyph extent must remain byte-equal');
 const box={left:now.q.ink[0],top:now.q.ink[1],right:now.q.ink[2],bottom:now.q.ink[3]};
 const ix=(a,b)=>Math.min(a.right,b.right)>Math.max(a.left,b.left)&&Math.min(a.bottom,b.bottom)>Math.max(a.top,b.top);
 assert.deepEqual(after.overlays.filter(x=>ix(x,box)),[]);
 assert.deepEqual(fresh.errors,[]);assert.deepEqual(fresh.net,[]);
 await c.close();
}catch(e){
 error=e;fresh.failure=String(e.stack??e);
 if(p&&!p.isClosed())await p.screenshot({path:path.join(out,'stopped-native-story9.png')}).catch(()=>{});
}finally{
 if(browser)await browser.close().catch(()=>{});if(server)await new Promise(r=>server.close(r));
 fresh.status=error?'ACTUAL_RED_RETENTION':'EXACT_UHD_NINTH_CHARGE_ONLY_PASS';
 fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(fresh,null,2)+'\n');
 if(error){console.error(error);process.exitCode=1;}
}
