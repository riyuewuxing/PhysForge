import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { launchBrowser, startDistServer } from './visual-audit.mjs';

const out=process.env.PHYSFORGE_FBD_OUT??'artifacts/requalification-e04-battery-fbd-label';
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
    const c=CanvasRenderingContext2D.prototype, origText=c.fillText, origClear=c.clearRect, origRect=c.fillRect;
    const is=d=>d.canvas?.dataset.testid==='simulation-canvas';
    window.__witness={labels:[],rects:[],events:[]};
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
    c.fillText=function(text,x,y,...a){
      if(is(this)&&/^(v =|F安)/.test(text)){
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
        canvas:[canvas.width,canvas.height],labels:window.__witness.labels,rects:window.__witness.rects};
    });
    const dest=path.join(out,name+'.png'), png=await page.screenshot({path:dest});
    report.originals[name]={file:name+'.png',sha256:sha(png),bytes:png.length,...values};
    return values;
  };
  await page.goto(origin+'/PhysForge/?model=em-induction-double-rod');
  await page.getByTestId('preset-select').selectOption('single-rod-battery-drive');
  await page.waitForFunction(()=>JSON.parse(document.querySelector('[data-testid=simulation-canvas]')?.dataset.inductionRendered||'null')?.current===3);
  await page.getByTestId('btn-reset-view').click();
  assert.equal(await page.locator('html').getAttribute('data-theme'),'chalkboard');
  const step=page.getByTestId('btn-step');
  for(let k=1;k<=57;k++){
    await step.click();
    await page.waitForFunction(n=>Math.abs((JSON.parse(document.querySelector('[data-testid=simulation-canvas]')?.dataset.inductionRendered||'null')?.t??-1)-n/60)<1e-9,k);
  }
  report.state=await phys();report.camera=await view();
  assert.ok(Math.abs(report.state.t-.95)<1e-9);assert.ok(Math.abs(report.state.v1-.845612436075686)<1e-9);
  assert.equal(await page.getByTestId('btn-play-pause').getAttribute('aria-label'),'运行');
  const detail=page.locator('[data-testid=right-control-panel] details');
  if(!await detail.evaluate(d=>d.open))await detail.locator('summary').click();
  const layer=page.getByLabel('安培力与外力矢量',{exact:true});
  assert.equal(await layer.isChecked(),true);
  const toggle=async()=>{await page.getByTestId('btn-tools-menu').click();await page.getByTestId('btn-auto-fbd').click();await page.getByTestId('btn-tools-menu').click();};
  const native=await snapshot('01-native-only');
  await toggle(); const coexist=await snapshot('02-native-and-auto');
  await layer.uncheck(); const fbd=await snapshot('03-fallback');
  await toggle(); const hidden=await snapshot('04-no-force');
  await layer.check(); const restored=await snapshot('05-native-restored');
  assert.deepEqual(await phys(),report.state);
  assert.deepEqual(await view(),report.camera);
  assert.equal(coexist.raw,native.raw);assert.equal(restored.raw,native.raw);assert.notEqual(fbd.raw,hidden.raw);
  const velocity=fbd.labels.find(l=>/^v =/.test(l.text));
  const force=fbd.labels.filter(l=>/^F安/.test(l.text));
  assert.ok(velocity);assert.equal(force.length,1);
  assert.equal(force[0].text,'F安₁ = 3.55 N');
  assert.deepEqual(velocity,hidden.labels.find(l=>/^v =/.test(l.text)));
  assert.equal(fbd.rects.length,1);
  assert.equal(hidden.rects.length,0);
  assert.ok(hidden.cyan>120,'real native velocity text must carry appreciable cyan ink');
  if(expectClear)assert.equal(fbd.cyan,hidden.cyan,'shared fallback must not cover one cyan label pixel');
  const b=fbd.rects[0], v=velocity.box;
  const clearance=Math.max(v.left-b.right,b.left-v.right,v.top-b.bottom,b.top-v.bottom);
  report.clearanceCSS=clearance;
  assert.ok(expectClear?clearance>=3:clearance<0,{velocity,force,plate:b,clearance});
  report.events=await page.evaluate(()=>window.__witness.events);
  assert.equal(report.events.filter(([id,trusted])=>id==='btn-step'&&trusted).length,57);
  assert.ok(report.events.filter(([id,trusted])=>id==='btn-auto-fbd'&&trusted).length===2);
  assert.equal(report.errors.length,0);assert.equal(report.external.length,0);
  report.status=expectClear?'PASS_E04_BATTERY_COMPACT_FALLBACK_LABEL_ONLY':'AUTHENTIC_OLD_LABEL_OVERLAP';
} catch(e) {report.error=e.stack; throw e}
finally {
  fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(report,null,2)+'\n');
  if(browser)await browser.close();
  await new Promise(resolve=>server.close(resolve));
}
