import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {chromium} from 'playwright';

const out='artifacts/w02-single-slit-caption';
const old=process.env.PHYSFORGE_W02_ORIGINAL_FILE;
const candidate=path.join(out,'single-slit-new.html');
const product=process.env.PHYSFORGE_W02_CAPTION_PRODUCT;
const source=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim();
const hash=b=>createHash('sha256').update(b).digest('hex');
const beforeSha='5b719dcc703230606511f3bba84f0d04cbaa47d94c9427c064454f72af761aa6';
const r={scope:'cold real file-origin old/new; stock only, adjacent double slit static exact negative, no playback or late-window rerun',
 source,product,archive15886401434:beforeSha,files:{},result:{},errors:[],network:[],holds:[]};
fs.mkdirSync(out,{recursive:true});
let browser;
const valid=s=>s.stepsRun===0&&s.fieldTime===0&&s.outerTime===0&&s.screenAverageSamples===0;
function watch(){
 const p=CanvasRenderingContext2D.prototype, trace=new WeakMap();
 const ours=c=>c.canvas?.dataset?.testid==='sf-canvas';
 const rec=c=>{let s=trace.get(c.canvas);if(!s){s={labels:[],rects:[],bitmap:null,ramp:[]};trace.set(c.canvas,s);}return s;};
 const cfont=p.fillText, cdraw=p.drawImage, cRect=p.strokeRect, cfill=p.fillRect, cclear=p.clearRect;
 const pos=(ctx,x,y)=>{const q=ctx.getTransform(),c=ctx.canvas,b=c.getBoundingClientRect();
  return {x:(q.a*x+q.c*y+q.e)*b.width/c.width,y:(q.b*x+q.d*y+q.f)*b.height/c.height};};
 const clear=(ctx,x,y,w,h)=>{if(ours(ctx)&&x===0&&y===0&&w>=ctx.canvas.width-1&&h>=ctx.canvas.height-1){const v=rec(ctx);v.labels=[];v.rects=[];v.bitmap=null;v.ramp=[];}};
 p.clearRect=function(x,y,w,h){clear(this,x,y,w,h);return cclear.apply(this,arguments);};
 p.fillRect=function(x,y,w,h){clear(this,x,y,w,h);if(ours(this)&&w>1&&w<5&&h>3&&h<20)rec(this).ramp.push({a:pos(this,x,y),b:pos(this,x+w,y+h),color:this.fillStyle});return cfill.apply(this,arguments);};
 p.strokeRect=function(x,y,w,h){if(ours(this))rec(this).rects.push({a:pos(this,x,y),b:pos(this,x+w,y+h),color:this.strokeStyle});return cRect.apply(this,arguments);};
 p.fillText=function(s,x,y){
  if(ours(this)){
   const m=this.measureText(String(s)),a=pos(this,x-m.actualBoundingBoxLeft,y-m.actualBoundingBoxAscent),b=pos(this,x+m.actualBoundingBoxRight,y+m.actualBoundingBoxDescent);
   rec(this).labels.push({s:String(s),left:a.x,right:b.x,top:a.y,bottom:b.y,font:this.font,color:this.fillStyle});
  }
  return cfont.apply(this,arguments);
 };
 p.drawImage=function(img,x,y,w,h){if(ours(this)&&arguments.length===5&&img.width===200&&img.height===150)rec(this).bitmap={img,a:pos(this,x,y),b:pos(this,x+w,y+h)};return cdraw.apply(this,arguments);};
 window.__w02Header=()=>{
  const el=document.querySelector('[data-testid=sf-canvas]'), t=trace.get(el),bb=el.getBoundingClientRect();
  const ctx=el.getContext('2d'),data=ctx.getImageData(0,0,el.width,el.height).data;
  function encode(b){let out='';for(let i=0;i<b.length;i+=32768)out+=String.fromCharCode(...b.subarray(i,i+32768));return btoa(out);}
  const bit=t.bitmap;
  return {state:JSON.parse(el.dataset.rippleRendered),view:JSON.parse(el.dataset.rippleView),labels:t.labels,rects:t.rects,ramp:t.ramp,
   bitmap:{a:bit.a,b:bit.b,rgba:encode(bit.img.getContext('2d').getImageData(0,0,200,150).data)},
   canvas:{x:bb.x,y:bb.y,w:bb.width,h:bb.height,wBack:el.width,hBack:el.height},
   png:el.toDataURL().split(',')[1],rgba:encode(data)};
 };
}
async function photograph(browser,input,key,mode){
 const ctx=await browser.newContext({viewport:{width:1280,height:720},deviceScaleFactor:1,offline:true,locale:'zh-CN',serviceWorkers:'block'});
 const p=await ctx.newPage();p.setDefaultTimeout(12000);
 await ctx.addInitScript(watch);
 p.on('pageerror',e=>r.errors.push(key+': '+e.message));p.on('request',req=>{if(/^https?:/.test(req.url()))r.network.push(key+': '+req.url());});
 try{
  await p.goto(pathToFileURL(path.resolve(input)).href);
  if(mode==='double-slit')await p.locator('[data-preset-id="fdtd-double-slit-interference"]').click();
  await p.waitForFunction(mode=>{const s=JSON.parse(document.querySelector('canvas[data-testid=sf-canvas]')?.dataset.rippleRendered??'null');return s?.mode===mode&&s.fieldTime===0;},mode);
  await p.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);});
  const d=await p.evaluate(()=>window.__w02Header());assert.ok(valid(d.state),'never run a solver in this caption-only case');
  const file=key+'.png',img=await p.screenshot({path:path.join(out,file)});
  const rawFile=key+'-direct-canvas.png',raw=Buffer.from(d.png,'base64');fs.writeFileSync(path.join(out,rawFile),raw);
  delete d.png;
  const rgba=Buffer.from(d.rgba,'base64');delete d.rgba;
  d.bitmap.rgbaSha256=hash(Buffer.from(d.bitmap.rgba,'base64'));delete d.bitmap.rgba;
  d.rgbaSha256=hash(rgba);
  r.files[file]={sha256:hash(img),bytes:img.length,meaning:'native unmodified viewport original'};
  r.files[rawFile]={sha256:hash(raw),bytes:raw.length,meaning:'uncomposited HTMLCanvasElement PNG'};
  r.result[key]=d;return {d,rgba};
 }finally{await ctx.close();}
}
const box=l=>[l.left,l.top,l.right,l.bottom],gate=(a,b)=>Math.min(a[2],b[2])>Math.max(a[0],b[0])&&Math.min(a[3],b[3])>Math.max(a[1],b[1]);
function physical(d){
 const p=(d.bitmap.b.x-d.bitmap.a.x)/10;
 const x=d.bitmap.a.x+(d.state.wallI+.5)*.05*p;
 const walls=d.rects.filter(o=>Math.abs((o.a.x+o.b.x)/2-x)<.6&&Math.abs((o.b.x-o.a.x)/p-.15)<.02);
 const caption=d.labels.find(o=>o.s.startsWith('200 × 150 网格 ·'));
 const title=d.labels.find(o=>/^二维波动池 ·/.test(o.s));
 assert.ok(caption&&title);
 assert.equal(walls.length,d.state.geometry.blockedRuns.length);
 const wall=walls[0],physicalWall=[wall.a.x,wall.a.y,wall.b.x,wall.b.y];
 return {caption,title,physicalWall,wallCollision:gate(box(caption),physicalWall),captionTankGap:d.bitmap.a.y-caption.bottom};
}
function diff(A,B,c,allowed=[]){
 assert.equal(A.length,B.length);
 const sx=c.wBack/c.w,sy=c.hBack/c.h;
 let n=0,unsafe=0,rect=[c.wBack,c.hBack,0,0];
 for(let i=0;i<A.length;i+=4){
  if(A[i]===B[i]&&A[i+1]===B[i+1]&&A[i+2]===B[i+2]&&A[i+3]===B[i+3])continue;
  const x=(i/4)%c.wBack,y=Math.floor(i/(4*c.wBack));n++;
  rect=[Math.min(x,rect[0]),Math.min(y,rect[1]),Math.max(x+1,rect[2]),Math.max(y+1,rect[3])];
  if(!allowed.some(o=>x/sx>=o[0]-2&&x/sx<=o[2]+2&&y/sy>=o[1]-2&&y/sy<=o[3]+2))unsafe++;
 }
 return {changed:n,outsideTargetInk:unsafe,bounds:n?rect:null};
}
try{
 assert.match(product??'',/^[a-f0-9]{40}$/);
 const older=fs.readFileSync(old),fresh=fs.readFileSync(candidate);
 assert.equal(hash(older),beforeSha,'must use exact prior accepted W02 standalone bytes');
 r.html={older:{sha256:hash(older),bytes:older.length},candidate:{sha256:hash(fresh),bytes:fresh.length}};
 browser=await chromium.launch({headless:true});r.browser=browser.version();
 const A=await photograph(browser,old,'01-stock-t0-preimage','single-slit'),B=await photograph(browser,candidate,'02-stock-t0-candidate','single-slit');
 const left=physical(A.d),right=physical(B.d);
 assert.deepEqual(A.d.state,B.d.state);assert.deepEqual(A.d.view,B.d.view);assert.deepEqual(A.d.canvas,B.d.canvas);
 assert.deepEqual(A.d.bitmap,B.d.bitmap);assert.deepEqual(A.d.rects,B.d.rects);assert.deepEqual(A.d.ramp,B.d.ramp);
 assert.deepEqual(A.d.labels.filter(l=>l!==left.caption),B.d.labels.filter(l=>l!==right.caption),'other labels/colorbar anchors stay exact');
 assert.equal(left.caption.s,right.caption.s);assert.equal(left.caption.font,right.caption.font);
 const compare=diff(A.rgba,B.rgba,B.d.canvas,[box(left.caption),box(right.caption)]);
 r.result.stock={left,right,compare,completePhysicalDataAndExactRasterPalette:true};
 if(!left.wallCollision||right.wallCollision||right.captionTankGap<4||gate(box(right.caption),box(right.title))||compare.changed<=20||compare.outsideTargetInk!==0){
  r.holds.push({variant:'stock t0 shown caption',left,right,compare});
 }
 const M=await photograph(browser,old,'03-adjacent-double-t0-preimage','double-slit');
 const N=await photograph(browser,candidate,'04-adjacent-double-t0-candidate','double-slit');
 const negative=diff(M.rgba,N.rgba,N.d.canvas);
 r.result.adjacent={negative,mode:'double-slit t0 unchanged non-target'};
 assert.deepEqual(M.d.state,N.d.state);assert.deepEqual(M.d.view,N.d.view);assert.deepEqual(M.d.bitmap,N.d.bitmap);
 assert.deepEqual(M.d.labels,N.d.labels);assert.deepEqual(M.d.ramp,N.d.ramp);assert.equal(negative.changed,0);
 assert.deepEqual(r.errors,[]);assert.deepEqual(r.network,[]);
 r.status=r.holds.length?'HOLD_NATIVE_ORIGINAL':'PAUSED_NATIVE_MODEL_LOCAL_HEADER_ASSERTED_PENDING_RAW_REVIEW';
}catch(e){r.status='RED_INSPECT';r.failure=String(e.stack??e);process.exitCode=1;}
finally{
 if(browser)await browser.close().catch(()=>{});
 fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(r,null,2)+'\n');
 console.log(JSON.stringify({status:r.status,holds:r.holds,stock:r.result.stock,adjacent:r.result.adjacent,failure:r.failure}));
}
if(r.holds.length)process.exitCode=1;
