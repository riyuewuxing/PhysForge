import fs from 'node:fs';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {startDistServer,launchBrowser} from './visual-audit.mjs';
const out='artifacts/w02-refraction-profile-wide',r={source:execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),cases:[],errors:[]};
fs.mkdirSync(out,{recursive:true});let b,s;
try{
 s=await startDistServer();b=await launchBrowser();
 const ctx=await b.newContext({viewport:{width:1024,height:650},locale:'zh-CN',deviceScaleFactor:1});
 await ctx.addInitScript(()=>{
  const p=CanvasRenderingContext2D.prototype,M=new WeakMap(),scope=c=>c.canvas?.dataset.testid==='simulation-canvas';
  const get=c=>{if(!M.has(c.canvas))M.set(c.canvas,{});return M.get(c.canvas);};
  function P(c,x,y){const m=c.getTransform(),r=c.canvas.getBoundingClientRect();return [(m.a*x+m.c*y+m.e)*r.width/c.canvas.width,(m.b*x+m.d*y+m.f)*r.height/c.canvas.height];}
  for(const m of ['fillRect','clearRect']){const f=p[m];p[m]=function(x,y,w,h){if(scope(this)&&x===0&&y===0&&w>=this.canvas.clientWidth-1&&h>=this.canvas.clientHeight-1)M.set(this.canvas,{});return f.apply(this,arguments);};}
  const di=p.drawImage;p.drawImage=function(x,...a){if(scope(this)&&x?.width===200&&x?.height===150&&a.length===4)get(this).raster=[P(this,a[0],a[1]),P(this,a[0]+a[2],a[1]+a[3])];return di.apply(this,arguments);};
  const start=p.beginPath;p.beginPath=function(){if(scope(this))get(this).pending=[];return start.apply(this,arguments);};
  for(const n of ['moveTo','lineTo']){const f=p[n];p[n]=function(x,y){if(scope(this))get(this).pending?.push(P(this,x,y));return f.apply(this,arguments);};}
  const stroke=p.stroke;p.stroke=function(){if(scope(this)&&get(this).pending?.length===118)get(this).profile=get(this).pending;return stroke.apply(this,arguments);};
  const tx=p.fillText;p.fillText=function(text,x,y){if(scope(this)&&/^(二维波动池|200 × 150|介质|驱动线|接收屏|屏幕均方|峰值|y\/m)/.test(text)){
   const a=get(this);(a.labels??=[]).push([text,this.font,P(this,x,y)]);
  }return tx.apply(this,arguments);};
  window.__proof=()=>{const e=document.querySelector('[data-testid=simulation-canvas]');return {actual:JSON.parse(e.dataset.rippleRendered),paint:M.get(e)};};
 });
 const pg=await ctx.newPage();const id=k=>pg.getByTestId(k);pg.on('pageerror',e=>r.errors.push(e.message));
 const flush=()=>pg.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);});
 await pg.goto(s.origin+'/PhysForge/?model=wave-2d-ripple-fdtd');await id('preset-select').selectOption('fdtd-refraction-snell');
 const top=id('topbar-transport');await top.getByLabel('播放倍速',{exact:true}).selectOption('2');
 await id('btn-fullscreen-speech').click();await id('btn-toggle-story').click();await id('story-hud').getByRole('button',{name:/第 4 镜/}).click();await flush();
 const play=id('fullscreen-controls').getByTestId('btn-play-pause');await play.click();
 await pg.waitForFunction(()=>window.__proof().actual.fieldTime>=16.6,undefined,{timeout:45000});await play.click();await flush();
 const capture=async(name,need)=>{
  const {actual:a,paint:p}=await pg.evaluate(()=>window.__proof());const scatter=[];
  assert.equal(a.refractiveIndexN,1.75);assert.ok(a.screenAverageSamples>160);
  const [[x0,y0],[x1,y1]]=p.raster,ppm=(x1-x0)/10;assert.ok(Math.abs(y1-y0-7.5*ppm)<.05);
  const wanted=a.screenIntensity.slice(16,134),max=Math.max(...wanted);
  for(const [k,[x,y]] of p.profile.entries()){
   const ex=x1+ppm*(.38+2.07*wanted[k]/max),ey=y0+(16+k+.5)*.05*ppm;
   scatter.push(Math.max(Math.abs(x-ex),Math.abs(y-ey)));
  }
  const labels=p.labels.map(x=>[x[0],Number(x[1].match(/([0-9.]+)px/)?.[1])]);
  if(name.startsWith('01-')){const y=p.labels.find(x=>x[0]==='y/m'),peak=p.labels.find(x=>x[0].startsWith('峰值'));assert.ok(y&&peak);const inkSeparation=peak[2][1]-y[2][1];r.compactUnitPeakActualGap=inkSeparation;assert.ok(inkSeparation>16);}
  const photo=name+'.png';const buf=await pg.screenshot({path:out+'/'+photo});
  r.cases.push({name,t:a.fieldTime,labels,points:scatter.length,error:Math.max(...scatter),sha256:createHash('sha256').update(buf).digest('hex')});
  assert.equal(scatter.length,118);assert.ok(Math.max(...scatter)<.4);
  assert.ok(labels.length>=6&&Math.min(...labels.map(x=>x[1]))>=need);
 };
 await capture('01-native-1024-generated-story-after-real-screen',11);
 const form=id('stage-formula-values'),value=form.locator('[data-readout-id="refraction"]'),old=await form.evaluate(el=>el.scrollTop),bnd=await form.boundingBox();
 const before=await value.boundingBox();await pg.mouse.move(bnd.x+bnd.width/2,bnd.y+bnd.height*.6);await pg.mouse.wheel(0,305);
 await pg.waitForFunction(n=>document.querySelector('[data-testid="stage-formula-values"]').scrollTop>n,old,{timeout:5000});await flush();
 const after=await value.boundingBox();
 r.formulaScroll={old,after:await form.evaluate(el=>el.scrollTop),rawValue:await value.locator('annotation').innerText().catch(()=>''),before,afterBox:after,viewport:bnd};
 assert.ok(after.y>=bnd.y-1&&after.y+after.height<=bnd.y+bnd.height+1);
 await pg.screenshot({path:out+'/02-true-scrolled-compact-formula.png'});
 await id('btn-exit-fullscreen-speech').click();await id('topbar').waitFor();
 for(const [width,height,px] of []){
  await pg.setViewportSize({width,height});
  await id('btn-fullscreen-speech').click();await id('fullscreen-controls').waitFor();await flush();
  await capture(width+'-direct-current-finite-profile',px);
  await id('btn-exit-fullscreen-speech').click();await id('topbar').waitFor();await flush();
 }
 await ctx.close();assert.deepEqual(r.errors,[]);
}catch(e){r.error=String(e.stack??e);process.exitCode=1;}
finally{await b?.close();if(s)await new Promise(x=>s.server.close(x));fs.writeFileSync(out+'/report.json',JSON.stringify(r,null,2));}
