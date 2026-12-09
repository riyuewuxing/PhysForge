// Bounded E03 presentation replay. Only three shipped classroom t=0 displays.
// Browser input is restricted to camera pan, wheel-zoom and double-click reset.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { launchBrowser, startDistServer } from './visual-audit.mjs';

const viewport = {width:390,height:844};
const out = 'artifacts/e03-compact-replay';
const model = 'em-ac-field-oscilloscope';
const screenLabel = '准静态双轴示波屏 · R=6 cm';
const cases = [
  { preset:'crt-plate-contact', beamStatus:3, beamOn:0, label:'Y 板触板 · 断光' },
  { preset:'crt-screen-miss', beamStatus:0, beamOn:1, label:'真实命中' },
  { preset:'crt-no-acceleration', beamStatus:1, beamOn:0, label:'未加速 · 无电子束' },
];
const required = new Set([screenLabel,...cases.map(c=>c.label)]);
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const stateSha = state => sha(JSON.stringify(state));
const diff = (before,after) => ['scale','offsetX','offsetY'].map(k=>after[k]-before[k]);
const closeView = (a,b) => diff(a,b).every(x=>Number.isFinite(x)&&Math.abs(x)<1e-7);
const root = process.env.GITHUB_SHA;
assert.match(root ?? '',/^[a-f0-9]{40}$/m,'public runner source SHA required');
fs.mkdirSync(out,{recursive:true});
const report = {
  source:root, productBase:'7c15d83a0d898798d590fa0aa914c2d84d22672d', runId:process.env.GITHUB_RUN_ID,
  scope:'fixed classroom initial states only; no altered model input, no time advance or T/4, no release gate',
  viewport, dpr:1, rows:[], images:{}, html:{}, paintGateFailures:[],
};
const server = await startDistServer(), browser = await launchBrowser();

try {
  report.browserVersion = browser.version();
  for(const host of ['web','file']){
    const offline = host==='file';
    const canvasId = offline?'sf-canvas':'simulation-canvas';
    for(const spec of cases) {
      const key = host+'-'+spec.preset;
      const row = {host,preset:spec.preset, expectedLabel:spec.label, gestures:[], consoleErrors:[], requests:[], images:[]};
      report.rows.push(row);
      const context = await browser.newContext({
        viewport,deviceScaleFactor:1,locale:'zh-CN',offline,serviceWorkers:'block',
      });
      try {
        // Forward all calls to the native method. Record only this Canvas's expected text calls.
        await context.addInitScript(({ texts,canvasId })=>{
          const matching = new Set(texts);
          const last = Object.create(null), p = CanvasRenderingContext2D.prototype;
          const original = p.fillText;
          window.pfE03ReplayLabelCalls=last;
          p.fillText=function(text,x,y,...rest){
            const value=original.call(this,text,x,y,...rest);
            if(this.canvas.dataset.testid!==canvasId||!matching.has(text))return value;
            const m=this.measureText(text),t=this.getTransform();
            const l=x-m.actualBoundingBoxLeft, r=x+m.actualBoundingBoxRight;
            const a=y-m.actualBoundingBoxAscent,b=y+m.actualBoundingBoxDescent;
            const xy=[new DOMPoint(l,a),new DOMPoint(r,a),new DOMPoint(l,b),new DOMPoint(r,b)].map(q=>t.transformPoint(q));
            last[text]={left:Math.min(...xy.map(q=>q.x)),right:Math.max(...xy.map(q=>q.x)),
              top:Math.min(...xy.map(q=>q.y)),bottom:Math.max(...xy.map(q=>q.y)),
              fill:this.fillStyle, font:this.font, alpha:this.globalAlpha};
            return value;
          };
        },{texts:[...required],canvasId});
        const page=await context.newPage();
        page.setDefaultTimeout(12000);
        page.on('pageerror',e=>row.consoleErrors.push(e.message));
        page.on('console',m=>{if(m.type()==='error')row.consoleErrors.push(m.text());});
        page.on('request',q=>{
          if(/^https?:/.test(q.url()) && (offline||!q.url().startsWith(server.origin+'/')))
            row.requests.push(q.url());
        });
        const fixture = 'artifacts/e03-compact-fixtures/'+spec.preset+'.html';
        if(offline){
          const bytes=fs.readFileSync(fixture);
          report.html[spec.preset]={sha256:sha(bytes),bytes:bytes.length};
        }
        const target=offline?pathToFileURL(path.resolve(fixture)).href:
          server.origin+'/PhysForge/?model='+encodeURIComponent(model)+'&preset='+encodeURIComponent(spec.preset);
        await page.goto(target,{waitUntil:'domcontentloaded'});
        if(offline){
          const selected=page.locator('[data-preset-id="'+spec.preset+'"]');
          await page.waitForFunction(id=>document.querySelector('[data-preset-id="'+id+'"]')?.getAttribute('aria-pressed')==='true',spec.preset);
          assert.equal(await selected.getAttribute('aria-pressed'),'true');
          assert.equal(new URL(page.url()).protocol,'file:');
        } else {
          await page.waitForFunction(id=>document.querySelector('[data-testid="app-shell"]')?.dataset.modelId===id,model);
          assert.equal(new URL(page.url()).searchParams.get('preset'),spec.preset);
          const close=page.getByTestId('btn-close-parameter-panel');
          if(await close.isVisible().catch(()=>false))await close.click();
        }
        const canvas=page.getByTestId(canvasId);
        await canvas.scrollIntoViewIfNeeded();
        await page.waitForFunction(id=>{
          try{
            const n=document.querySelector('[data-testid="'+id+'"]');
            const s=JSON.parse(n?.dataset.acRendered||'null');
            return s?.t===0&&s?.mode==='oscilloscope-lissajous'&&!!n?.dataset.acView;
          }catch{return false;}
        },canvasId);
        await page.evaluate(async()=>{await document.fonts.ready;await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));});
        const inputs=['periodT','uAccelV','uXMaxV','uYMaxV','freqRatioYOverX','phaseDeltaDeg'];
        const snap = async () => {
          const c=await canvas.evaluate(n=>{
            const r=n.getBoundingClientRect();
            return {rendered:JSON.parse(n.dataset.acRendered??'null'),view:JSON.parse(n.dataset.acView??'null'),
              rect:{x:r.x,y:r.y,width:r.width,height:r.height}};
          });
          c.inputs={};
          for(const k of inputs){
            const el=page.getByTestId((offline?'sf-param-':'param-slider-')+k);
            const value=await el.count()?Number(await el.inputValue()):c.rendered[k];
            if(Number.isFinite(value))c.inputs[k]=value;
          }
          return c;
        };
        const paint = async () => await canvas.evaluate((n,labels)=>{
          const ctx=n.getContext('2d');
          const w=n.width,h=n.height,r=n.getBoundingClientRect();
          const data=ctx.getImageData(0,0,w,h).data;
          let screenGreenPixels=0, illuminatedCenterInk=0;
          const read=(x,y)=>4*(y*w+x);
          const view=JSON.parse(n.dataset.acView);
          const cx=.45*r.width+view.offsetX,cy=.5*r.height+view.offsetY;
          const rx=w/r.width,ry=h/r.height;
          // Classify actual Canvas ink, not a DOM element count. Check outline and center separately.
          for(let y=0;y<h;y++)for(let x=0;x<w;x++){
            const i=read(x,y),a=data[i+3],R=data[i],G=data[i+1],B=data[i+2];
            if(a>=160&&G>=145&&G>R+45&&G>B+38)screenGreenPixels++;
            if(a>=160&&R>=180&&G>=110&&B<110&&R>G+20&&Math.abs(x/rx-cx)<=9&&Math.abs(y/ry-cy)<=9)
              illuminatedCenterInk++;
          }
          const samples=labels.map(text=>{
            const b=window.pfE03ReplayLabelCalls?.[text];
            if(!b)return {text,present:false};
            const fill=/^#([0-9a-f]{6})$/i.exec(b.fill);
            const rgb=fill?[0,2,4].map(i=>parseInt(fill[1].slice(i,i+2),16)):null;
            let sameInk=0;
            for(let y=Math.max(0,Math.floor(b.top));y<Math.min(h,Math.ceil(b.bottom));y++)
              for(let x=Math.max(0,Math.floor(b.left));x<Math.min(w,Math.ceil(b.right));x++){
                const i=read(x,y);
                if(rgb&&data[i+3]>=128&&rgb.every((v,k)=>Math.abs(v-data[i+k])<=52))sameInk++;
              }
            const box={left:r.x+b.left/rx,right:r.x+b.right/rx,top:r.y+b.top/ry,bottom:r.y+b.bottom/ry};
            return {text,present:true,box,sameInk,font:b.font,fill:b.fill, alpha:b.alpha,
              withinViewport:box.left>=0&&box.right<=innerWidth&&box.top>=0&&box.bottom<=innerHeight,
              withinCanvas:b.left>=0&&b.right<=w&&b.top>=0&&b.bottom<=h};
          });
          return {screenGreenPixels,illuminatedCenterInk,labels:samples,canvasPixels:{w,h}};
        },[screenLabel,spec.label]);
        const picture=async phase=>{
          const file=key+'-'+phase+'.png';
          const png=await page.screenshot({path:path.join(out,file)});
          assert.equal(png.readUInt32BE(16),viewport.width);
          assert.equal(png.readUInt32BE(20),viewport.height);
          report.images[file]={sha256:sha(png),bytes:png.length};
          row.images.push(file);
        };
        const initial=await snap();
        await picture('initial');
        row.initialPaint=await paint();
        assert.equal(initial.rendered.t,0);
        assert.equal(initial.rendered.beamStatus,spec.beamStatus);
        assert.equal(initial.rendered.beamOn,spec.beamOn);
        row.initial={t:0,beamStatus:initial.rendered.beamStatus,beamOn:initial.rendered.beamOn,
          stateSha256:stateSha(initial.rendered),inputsSha256:stateSha(initial.inputs),view:initial.view,rect:initial.rect};
        const unchanged=(frame,action)=>{
          assert.deepEqual(frame.rendered,initial.rendered,action+' changed the model state');
          assert.deepEqual(frame.inputs,initial.inputs,action+' changed classroom inputs');
          assert.equal(frame.rendered.t,0);
        };
        const x=initial.rect.x+22,y=initial.rect.y+32;
        const hit=async (px,py)=>page.evaluate(([a,b,id])=>document.elementFromPoint(a,b)?.getAttribute('data-testid')===id,[px,py,canvasId]);
        assert.ok(x>=0&&y>=0&&x+70<viewport.width&&y+60<viewport.height);
        assert.ok(await hit(x,y),'pan origin is not exposed Canvas');
        await page.mouse.move(x,y);await page.mouse.down();
        await page.mouse.move(x+58,y+34,{steps:4});await page.mouse.up();
        await page.waitForTimeout(100);
        const panned=await snap();unchanged(panned,'pan');
        assert.ok(Math.hypot(...diff(initial.view,panned.view).slice(1))>1,'camera did not pan');
        row.gestures.push({action:'pan',cameraDelta:diff(initial.view,panned.view),t:0});
        await picture('panned');
        assert.ok(await hit(x+70,y+60),'zoom origin is not exposed Canvas');
        await page.mouse.move(x+70,y+60);await page.mouse.wheel(0,-100);
        await page.waitForTimeout(100);
        const zoomed=await snap();unchanged(zoomed,'zoom');
        assert.ok(zoomed.view.scale>panned.view.scale,'camera scale did not increase');
        row.gestures.push({action:'wheel-zoom',cameraDelta:diff(panned.view,zoomed.view),t:0});
        await picture('zoomed');
        await page.mouse.dblclick(x+70,y+60);
        await page.waitForTimeout(100);
        const reset=await snap();unchanged(reset,'reset');
        assert.ok(closeView(initial.view,reset.view),'double-click did not restore the initial camera');
        row.gestures.push({action:'double-click-reset',cameraDelta:diff(initial.view,reset.view),t:0});
        await picture('reset');
        row.resetPaint=await paint();
        assert.deepEqual(row.consoleErrors,[]);
        assert.deepEqual(row.requests,[]);
        row.camera='PASS_VIEW_ONLY';
        for(const [phase,p] of [['initial',row.initialPaint],['reset',row.resetPaint]]){
          const labels=p.labels.every(l=>l.present&&l.sameInk>=12&&l.withinCanvas&&l.withinViewport);
          if(!labels||p.screenGreenPixels<80||(spec.beamOn ? p.illuminatedCenterInk<10 : p.illuminatedCenterInk>0)){
            report.paintGateFailures.push(key+':'+phase);
          }
        }
      } catch(err) {
        row.error=err?.message??String(err);
        row.camera='HOLD';
      } finally {
        await context.close();
        console.log(JSON.stringify({host,row:spec.preset,camera:row.camera,initial:row.initialPaint,reset:row.resetPaint,error:row.error}));
      }
    }
  }
} finally {
  await browser.close();
  await new Promise(resolve=>server.server.close(resolve));
}
for(const spec of cases){
  const [a,b]=report.rows.filter(row=>row.preset===spec.preset);
  if(a?.initial?.stateSha256!==b?.initial?.stateSha256)report.paintGateFailures.push(spec.preset+':cross-origin-state');
}
report.result=report.rows.length===6&&report.rows.every(row=>row.camera==='PASS_VIEW_ONLY')&&report.paintGateFailures.length===0?
  'PASS_CAMERA_AND_CANVAS_PAINT_CHECKS_PENDING_ORIGINAL_INSPECTION':'HOLD';
fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(report,null,2)+'\n');
if(report.result==='HOLD')process.exitCode=1;
