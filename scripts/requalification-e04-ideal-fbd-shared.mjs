import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { launchBrowser, startDistServer } from './visual-audit.mjs';

const out=process.env.PHYSFORGE_FBD_OUT??'artifacts/e04-ideal-fbd-shared';
const expectClear=process.env.PHYSFORGE_FBD_EXPECT!=='overlap';
const sha=buf=>createHash('sha256').update(buf).digest('hex');
fs.mkdirSync(out,{recursive:true});
const source=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim();
const report={source,expectClear,originals:{},errors:[],external:[],events:[]};
const {server,origin}=await startDistServer();
let browser;
try {
  browser=await launchBrowser();
  report.browser=browser.version();
  const page=await browser.newPage({viewport:{width:1280,height:720},deviceScaleFactor:1,locale:'zh-CN',serviceWorkers:'block'});
  page.on('pageerror',e=>report.errors.push(e.message));
  page.on('request',r=>{if(/^https?:/.test(r.url())&&!r.url().startsWith(origin+'/'))report.external.push(r.url());});
  await page.addInitScript(()=>{
    const c=CanvasRenderingContext2D.prototype, origText=c.fillText, origClear=c.clearRect, origRect=c.fillRect, origArc=c.arc;
    const is=d=>d.canvas?.dataset.testid==='simulation-canvas';
    window.__witness={labels:[],rects:[],events:[],handle:null};
    document.addEventListener('click',e=>{const id=e.target.closest('[data-testid]')?.dataset.testid;if(id)window.__witness.events.push([id,e.isTrusted]);},true);
    c.clearRect=function(...a){if(is(this)){window.__witness.labels=[];window.__witness.rects=[];}return origClear.apply(this,a);};
    c.fillRect=function(x,y,w,h){
      if(is(this)){
        const t=this.getTransform();
        if(x===0&&y===0&&w*t.a>=this.canvas.width-2&&h*t.d>=this.canvas.height-2){
          window.__witness.labels=[];window.__witness.rects=[];
        }else if(h===17&&this.font.includes('ui-monospace')){
          window.__witness.rects.push({left:x,top:y,right:x+w,bottom:y+h});
        }
      }
      return origRect.call(this,x,y,w,h);
    };
    c.arc=function(x,y,r,...a){
      if(is(this)&&[7,9].includes(r)&&this.fillStyle==='#4ade80'){
        const b=this.canvas.getBoundingClientRect();window.__witness.handle={x:x+b.left,y:y+b.top};
      }
      return origArc.call(this,x,y,r,...a);
    };
    c.fillText=function(text,x,y,...a){
      if(is(this)&&/^(v =|F安|F外)/.test(text)){
        const m=this.measureText(text);
        window.__witness.labels.push({text,font:this.font,x,y,fill:this.fillStyle,
          box:{left:x-m.actualBoundingBoxLeft,right:x+m.actualBoundingBoxRight,top:y-m.actualBoundingBoxAscent,bottom:y+m.actualBoundingBoxDescent}});
      }
      return origText.call(this,text,x,y,...a);
    };
  });
  const canvas=page.getByTestId('simulation-canvas');
  const settle=()=>page.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);});
  const phys=async()=>JSON.parse(await canvas.getAttribute('data-induction-rendered')||'null');
  const view=async()=>JSON.parse(await canvas.getAttribute('data-induction-view')||'null');
  const snapshot=async(name)=>{
    await settle();
    const values=await page.evaluate(async()=>{
      const canvas=document.querySelector('[data-testid="simulation-canvas"]'),ctx=canvas.getContext('2d');
      const raw=ctx.getImageData(0,0,canvas.width,canvas.height).data;
      const hash=await crypto.subtle.digest('SHA-256',raw);
      const label=window.__witness.labels.find(v=>/^v =/.test(v.text));
      let cyan=0;
      if(label)for(let y=Math.ceil(label.box.top);y<Math.floor(label.box.bottom);y++)for(let x=Math.ceil(label.box.left);x<Math.floor(label.box.right);x++){
        const i=(y*canvas.width+x)*4,[r,g,b]=[raw[i],raw[i+1],raw[i+2]];
        if(g>140&&b>160&&g>1.2*r&&b>1.2*r)cyan++;
      }
      return {cyan,raw:Array.from(new Uint8Array(hash),x=>x.toString(16).padStart(2,'0')).join(''),
        canvas:[canvas.width,canvas.height],labels:window.__witness.labels,rects:window.__witness.rects,handle:window.__witness.handle};
    });
    const dest=path.join(out,name+'.png'), png=await page.screenshot({path:dest});
    report.originals[name]={file:name+'.png',sha256:sha(png),bytes:png.length,...values};
    return values;
  };
  await page.goto(origin+'/PhysForge/?model=em-induction-double-rod');
  await page.getByTestId('preset-select').selectOption('single-rod-ideal-cap-constant-force');
  await page.waitForFunction(()=>JSON.parse(document.querySelector('[data-testid=simulation-canvas]')?.dataset.inductionRendered||'null')?.current===1);
  await page.getByTestId('btn-reset-view').click();
  assert.equal(await page.locator('html').getAttribute('data-theme'),'chalkboard');
  const step=page.getByTestId('btn-step');
  for(let k=1;k<=39;k++){
    await step.click();
    await page.waitForFunction(n=>Math.abs((JSON.parse(document.querySelector('[data-testid=simulation-canvas]')?.dataset.inductionRendered||'null')?.t??-1)-n/60)<1e-9,k);
  }
  report.state=await phys();report.camera=await view();
  assert.ok(Math.abs(report.state.t-.65)<1e-9);assert.ok(Math.abs(report.state.v1-1.30)<1e-9);
  assert.equal(await page.getByTestId('btn-play-pause').getAttribute('aria-label'),'运行');
  const detail=page.locator('[data-testid=right-control-panel] details');
  if(!await detail.evaluate(d=>d.open))await detail.locator('summary').click();
  const layer=page.getByLabel('安培力与外力矢量',{exact:true});
  assert.equal(await layer.isChecked(),true);
  const toggle=async()=>{await page.getByTestId('btn-tools-menu').click();await page.getByTestId('btn-auto-fbd').click();await page.getByTestId('btn-tools-menu').click();};
  const native=await snapshot('01-native-only');
  await toggle(); const coexist=await snapshot('02-native-and-auto');
  await layer.uncheck(); const fbd=await snapshot('03-fallback');
  assert.ok(fbd.handle,'find the real painted force handle');
  await page.mouse.move(fbd.handle.x,fbd.handle.y);
  const hovered=await snapshot('03b-fallback-actual-force-hover');
  const h=hovered.labels.find(l=>l.text==='F外=4.0N');
  assert.ok(h&&h.y!==fbd.labels.find(l=>l.text==='F外=4.0N')?.y,'actual handle is hovered');
  assert.deepEqual(hovered.rects,fbd.rects,'the two actual generic backing plates must not reflow on hover');
  await toggle(); const hidden=await snapshot('04-no-force');
  await layer.check(); const restored=await snapshot('05-native-restored');
  assert.deepEqual(await phys(),report.state);
  assert.deepEqual(await view(),report.camera);
  assert.equal(coexist.raw,native.raw);assert.equal(restored.raw,native.raw);assert.notEqual(fbd.raw,hidden.raw);
  const velocity=fbd.labels.find(l=>/^v =/.test(l.text));
  const force=fbd.labels.filter(l=>/^F安₁ =|^F外 =/.test(l.text));
  const greenHandle=fbd.labels.find(l=>l.text==='F外=4.0N');
  assert.ok(velocity);assert.ok(greenHandle);assert.equal(force.length,2);
  assert.deepEqual(force.map(f=>f.text).sort(),['F外 = 4.00 N','F安₁ = 2.00 N'].sort());
  assert.deepEqual(velocity,hidden.labels.find(l=>/^v =/.test(l.text)));
  assert.equal(fbd.rects.length,2);
  assert.equal(hidden.rects.length,0);
  assert.ok(hidden.cyan>120,'real native velocity text must carry appreciable cyan ink');
  if(expectClear)assert.equal(fbd.cyan,hidden.cyan,'shared fallback must not cover one cyan label pixel');
  const gap=(a,b)=>Math.max(a.left-b.right,b.left-a.right,a.top-b.bottom,b.top-a.bottom);
  const clearance=Math.min(...fbd.rects.map(p=>gap(p,velocity.box)));
  report.clearanceCSS=clearance;
  report.gaps={plates:gap(...fbd.rects),nativeExternal:Math.min(...fbd.rects.map(p=>gap(p,greenHandle.box))),hoveredExternal:Math.min(...hovered.rects.map(p=>gap(p,h.box)))};
  assert.ok(expectClear?clearance>=3:clearance<0,JSON.stringify({velocity,force,plates:fbd.rects,clearance}));
  if(expectClear)assert.ok(report.gaps.plates>=3&&report.gaps.nativeExternal>=3&&report.gaps.hoveredExternal>=3,JSON.stringify(report.gaps));
  report.events=await page.evaluate(()=>window.__witness.events);
  assert.equal(report.events.filter(([id,trusted])=>id==='btn-step'&&trusted).length,39);
  assert.ok(report.events.filter(([id,trusted])=>id==='btn-auto-fbd'&&trusted).length===2);
  assert.equal(report.errors.length,0);assert.equal(report.external.length,0);
  report.status=expectClear?'PASS_E04_IDEAL_FORCE_FALLBACK_CAPTIONS_ONLY':'AUTHENTIC_OLD_LABEL_OVERLAP';
} catch(e) {report.error=e.stack; throw e}
finally {
  fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(report,null,2)+'\n');
  if(browser)await browser.close();
  await new Promise(resolve=>server.close(resolve));
}
