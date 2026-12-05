// Verify the educational abstract geometric-sequence chart only.
// No time dynamics, reactor operation, hardware or safety claims.
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {launchBrowser,startDistServer} from './visual-audit.mjs';
const product='250881b6034759bd0b79103b64f2e0add2023111',root='apps/web/dist',out='artifacts/c009-t03-n03-static-chart';
const hash=b=>createHash('sha256').update(b).digest('hex'),git=(...args)=>execFileSync('git',args,{encoding:'utf8'}).trim();
const source=git('rev-parse','HEAD'),build=JSON.parse(fs.readFileSync(root+'/t02-build-provenance.json'));
assert.equal(git('merge-base',source,product),product);
assert.ok(git('diff','--name-only',product,source).split('\n').filter(Boolean).every(p=>['scripts/requalification-c009-n03-static-chart.mjs','.github/workflows/v4-c009-t03-n03-static-chart.yml'].includes(p)));
const walk=dir=>fs.readdirSync(dir,{withFileTypes:true}).sort((a,b)=>a.name<b.name?-1:a.name>b.name?1:0).flatMap(e=>{const p=path.join(dir,e.name);return e.isDirectory()?walk(p):e.name==='t02-build-provenance.json'?[]:[[path.relative(root,p),hash(fs.readFileSync(p))]];});
assert.equal(build.source,product);assert.equal(build.distSha256,'8cff0df8ffe2cc50fe417d7fb68a309469fe797a0707117afbc7bdb334855597');assert.equal(hash(JSON.stringify(walk(root))),build.distSha256);assert.equal(hash(fs.readFileSync(root+'/index.html')),build.indexSha256);
function installProbe(){
 const proto=CanvasRenderingContext2D.prototype,frames=new WeakMap();
 const active=c=>c.canvas.dataset.testid==='simulation-canvas';
 const p=(c,x,y)=>{const t=c.getTransform();return{x:t.a*x+t.c*y+t.e,y:t.b*x+t.d*y+t.f};};
 const fill=proto.fillRect,text=proto.fillText;
 proto.fillRect=function(x,y,w,h){
   if(active(this)){
     const a=p(this,x,y),b=p(this,x+w,y+h);
     if(x===0&&y===0&&Math.abs(b.x-a.x-this.canvas.width)<2&&Math.abs(b.y-a.y-this.canvas.height)<2)frames.set(this.canvas,{bars:[],labels:[]});
     const color=String(this.fillStyle).toLowerCase();
     if(frames.has(this.canvas)&&['#ef4444','#38bdf8','#4ade80','#b91c1c','#0369a1','#15803d'].includes(color))frames.get(this.canvas).bars.push({x:a.x,y:a.y,width:b.x-a.x,height:b.y-a.y,color});
   }
   return fill.apply(this,arguments);
 };
 proto.fillText=function(s,x,y){
   if(active(this)&&frames.has(this.canvas)&&(/^(G[0-8]|抽象代际期望)/.test(String(s)))){
     const a=p(this,x,y),m=this.measureText(s),b=p(this,x-m.actualBoundingBoxLeft,y-m.actualBoundingBoxAscent),q=p(this,x+m.actualBoundingBoxRight,y+m.actualBoundingBoxDescent);
     frames.get(this.canvas).labels.push({text:String(s),x:a.x,top:b.y,bottom:q.y,left:b.x,right:q.x});
   }
   return text.apply(this,arguments);
 };
 window.__pfStaticChart=()=>{const canvas=document.querySelector('[data-testid="simulation-canvas"]'),state=JSON.parse(canvas?.dataset.nuclearRendered??'null');return state&&frames.has(canvas)?{state,...frames.get(canvas)}:null;};
}
fs.mkdirSync(out,{recursive:true});
const report={source,product,build,preset:'chain-fission-control-rod',scope:'Abstract dimensionless expectation sequence, not a time-domain simulation or physical operating model.',observations:[],errors:[],external:[]};
const {origin,server}=await startDistServer();let browser;
const near=(a,b,tol,label)=>assert.ok(Number.isFinite(a)&&Math.abs(a-b)<=tol,label+' actual='+a+' expected='+b);
try{
 browser=await launchBrowser();report.browser=browser.version();
 const page=await browser.newPage({viewport:{width:1920,height:1080},deviceScaleFactor:1,locale:'zh-CN',serviceWorkers:'block'});
 page.setDefaultTimeout(15000);page.on('pageerror',e=>report.errors.push(String(e)));
 await page.route('**/*',route=>{const url=route.request().url();if(/^https?:/.test(url)&&!url.startsWith(origin+'/')){report.external.push(url);return route.abort();}return route.continue();});
 await page.addInitScript(installProbe);
 await page.goto(origin+'/PhysForge/?model=modern-nuclear-recoil-decay&preset=chain-fission-control-rod',{waitUntil:'domcontentloaded'});
 await page.waitForFunction(()=>document.querySelector('[data-testid="preset-select"]')?.value==='chain-fission-control-rod');
 const panel=page.getByTestId('right-control-panel'),control=panel.getByTestId('param-slider-kEffectiveRaw');
 if(!await control.isVisible())await control.locator('xpath=ancestor::details[1]/summary').click();
 await control.scrollIntoViewIfNeeded();
 const play=page.getByTestId('topbar').getByTestId('btn-play-pause');
 assert.ok(await play.isDisabled(),'static chart must not offer fake playback');
 const capture=async(value,phase)=>{
   const h=await page.waitForFunction(value=>{const s=window.__pfStaticChart?.();return s&&s.state.mode==='chain-fission'&&Math.abs(s.state.kEffectiveRaw-value)<1e-8&&s.bars.length===9?s:null;},value);
   let s;try{s=await h.jsonValue();}finally{await h.dispose();}
   const {state,bars,labels}=s,k=state.kEff;
   assert.equal(state.outerTime,0);assert.equal(state.t,0);
   near(await control.evaluate(e=>e.valueAsNumber),value,1e-8,'abstract coefficient slider');
   near(k,value*(1-state.controlRodAbsorption),1e-10,'abstract expectation coefficient');
   const expectedRegime=k>1.02?'期望增长':k<.98?'期望下降':'期望近似不变';
   assert.ok(labels.some(l=>l.text==='抽象代际期望（非时间仿真） → '+expectedRegime),'painted static regime mismatch');
   const base=bars[0].height;assert.ok(base>0);
   for(let i=0;i<9;i++){
     near(bars[i].height/base,k**i,1e-7,'native bar height ratio G'+i);
     near(bars[i].y+bars[i].height,bars[0].y+base,1e-6,'common bar baseline');
     const l=labels.find(l=>l.text==='G'+i);assert.ok(l,'missing generation caption G'+i);
     assert.ok(l.top>=bars[i].y+bars[i].height+2,'label hits bar '+i);
     near(l.x,bars[i].x+bars[i].width/2,1e-6,'centered generation label');
   }
   assert.ok(await play.isDisabled());
   await page.waitForTimeout(180);
   const after=await page.evaluate(()=>window.__pfStaticChart());
   assert.deepEqual(after.state,state,'static chart changed with time');
   const file=phase+'.png',bytes=await page.screenshot({path:path.join(out,file),animations:'disabled'});
   report.observations.push({phase,k,expectedRegime,sample:s,file,sha256:hash(bytes)});
 };
 await capture(2.2,'initial');
 for(let i=0;i<4;i++)await control.press('ArrowLeft');
 await capture(1.8,'declining-abstract');
 for(let i=0;i<8;i++)await control.press('ArrowRight');
 await capture(2.6,'growing-abstract');
 for(let i=0;i<4;i++)await control.press('ArrowLeft');
 await capture(2.2,'restored');
 assert.equal(report.observations[0].expectedRegime,'期望近似不变');
 assert.equal(report.observations[1].expectedRegime,'期望下降');
 assert.equal(report.observations[2].expectedRegime,'期望增长');
 assert.equal(report.observations[3].k,report.observations[0].k);
 assert.deepEqual(report.errors,[]);assert.deepEqual(report.external,[]);
 report.status='FOCUSED_BROWSER_PASS';await page.close();
}catch(e){report.status='FAIL';report.errors.push(e.stack??String(e));}
finally{
 if(browser)await browser.close();await new Promise(resolve=>server.close(resolve));
 fs.writeFileSync(out+'/report.json',JSON.stringify(report,null,2)+'\n');
 console.log(report.status,report.errors.join('\n'));if(report.status!=='FOCUSED_BROWSER_PASS')process.exitCode=1;
}
