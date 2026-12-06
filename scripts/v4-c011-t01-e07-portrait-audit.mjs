import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { startDistServer, launchBrowser, selectPreset } from './visual-audit.mjs';

const installPaint = () => {
  const proto = CanvasRenderingContext2D.prototype;
  const paints = new WeakMap(), paths = new WeakMap();
  const isCanvas = c => c?.dataset?.testid === 'simulation-canvas';
  // Record the actual canvas paths, not an engine reconstruction. The pill
  // background has a rounded rectangle path; arrow shafts have one line and
  // arrowheads one triangle. All coordinates are CSS-local.
  const vectorColors=new Set(['#0369a1','#166534','#9d174d','#38bdf8','#4ade80','#f472b6']);
  for(const op of ['beginPath','moveTo','lineTo','quadraticCurveTo','arc','ellipse','rect','roundRect','bezierCurveTo','closePath']){
    const original=proto[op];
    if(typeof original!=='function')continue;
    proto[op]=function(...a){
      if(isCanvas(this.canvas)){
        if(op==='beginPath')paths.set(this,{points:[],curved:false,moves:0});
        else{
          const q=paths.get(this);
          if(q){
            const m=this.getTransform(),b=this.canvas.getBoundingClientRect(),sx=b.width/this.canvas.width,sy=b.height/this.canvas.height;
            const add=(x,y)=>q.points.push([(m.a*x+m.c*y+m.e)*sx,(m.b*x+m.d*y+m.f)*sy]);
            if(op==='moveTo'){q.moves++;add(a[0],a[1]);}
            else if(op==='lineTo')add(a[0],a[1]);
            else if(op==='quadraticCurveTo'){q.curved=true;add(a[0],a[1]);add(a[2],a[3]);}
            else if(op==='roundRect'){q.curved=true;q.roundRect=true;add(a[0],a[1]);add(a[0]+a[2],a[1]+a[3]);}
            else if(op==='closePath')q.closed=true;
            else q.curved=true;
          }
        }
      }
      return original.apply(this,a);
    };
  }
  for (const op of ['fillRect', 'stroke', 'fill', 'fillText']) {
    const original = proto[op];
    proto[op] = function (...a) {
      if (isCanvas(this.canvas)) {
        const c = this.canvas;
        const m = this.getTransform();
        const b = c.getBoundingClientRect();
        const sx = b.width / c.width;
        const sy = b.height / c.height;
        const point = (x, y) => [(m.a * x + m.c * y + m.e) * sx, (m.b * x + m.d * y + m.f) * sy];
        const box = ps => ({
          l: Math.min(...ps.map(p => p[0])),
          r: Math.max(...ps.map(p => p[0])),
          u: Math.min(...ps.map(p => p[1])),
          b: Math.max(...ps.map(p => p[1]))
        });
        if (op === 'fillRect' && a[0] === 0 && a[1] === 0 && Math.abs(a[2] * m.a - c.width) < 2 && Math.abs(a[3] * m.d - c.height) < 2) {
          paints.set(c, { texts: [], arrows: [], structures: [], pendingPill: null, panelBox:null, waveStrokes:[], strokeCount: 0, fillCount: 0 });
        }
        const p = paints.get(c);
        if (p) {
          const q=paths.get(this);
          if (op === 'stroke'){
            p.strokeCount += 1;
            const col=String(this.strokeStyle).toLowerCase();
            if(q&&!q.curved&&q.moves===1&&q.points.length>=2&&new Set(['#0369a1','#38bdf8','#be123c','#f472b6','#475569','#94a3b8','#92400e','#fbbf24','#f59e0b','#fde68a','#78350f']).has(col)){
              p.waveStrokes.push({color:col,points:q.closed?[...q.points,q.points[0]]:q.points.slice(),pad:this.lineWidth*Math.hypot(m.a,m.b)*sx/2});
            }
            if(q&&!q.curved&&q.moves===1&&q.points.length>=2&&(['#334155','#cbd5e1'].includes(col)||(q.points.length>2&&vectorColors.has(col)))){
              p.structures.push({points:q.closed?[...q.points,q.points[0]]:q.points.slice(),pad:Math.max(1,this.lineWidth*Math.hypot(m.a,m.b)*sx/2),kind:'structure'});
            }
            if(q&&!q.curved&&q.moves===1&&q.points.length===2&&vectorColors.has(col)){
              p.arrows.push({points:q.points.slice(),pad:Math.max(1,this.lineWidth*Math.hypot(m.a,m.b)*sx/2),kind:'shaft'});
            }
          }
          if (op === 'fill'){
            p.fillCount += 1;
            const color=String(this.fillStyle).replace(/\s/g,'').toLowerCase();
            if(q?.roundRect&&q.points.length===2&&['rgba(241,245,249,0.72)','rgba(15,23,42,0.52)'].includes(color))p.panelBox=box(q.points);
            p.pendingPill=q&&q.curved&&q.points.length>=8&&['rgba(248,250,252,0.88)','rgba(15,23,42,0.84)'].includes(color)?box(q.points):null;
            if(q&&!q.curved&&q.moves===1&&q.points.length===3&&vectorColors.has(color))p.arrows.push({points:q.points.slice(),pad:0,kind:'head'});
          }
          if (op === 'fillText') {
            const [t, x, y] = a;
            const mt = this.measureText(t);
            const leftOff = this.textAlign === 'center' ? mt.actualBoundingBoxLeft || mt.width / 2 : this.textAlign === 'right' ? mt.width : mt.actualBoundingBoxLeft;
            const rightOff = this.textAlign === 'center' ? mt.actualBoundingBoxRight || mt.width / 2 : this.textAlign === 'right' ? 0 : mt.actualBoundingBoxRight || mt.width;
            const asc = mt.actualBoundingBoxAscent || 10;
            const desc = mt.actualBoundingBoxDescent || 4;
            p.texts.push({
              t: String(t),
              font: this.font,
              pill:p.pendingPill,
              ...box([
                point(x - leftOff, y - asc),
                point(x + rightOff, y - asc),
                point(x - leftOff, y + desc),
                point(x + rightOff, y + desc)
              ])
            });
            p.pendingPill=null;
          }
        }
      }
      return original.apply(this, a);
    };
  }
  window.pfE07Peek = () => {
    const c = document.querySelector('[data-testid=simulation-canvas]');
    if (!c || !c.dataset.generatorRendered || !paints.has(c)) return null;
    const b = c.getBoundingClientRect();
    const p = paints.get(c);
    const overlays = Array.from(
      document.querySelectorAll('[data-testid=fullscreen-title],[data-testid=fullscreen-formula],[data-testid=fullscreen-controls],[data-testid=right-control-panel],[data-testid=floating-scope-dock],[data-testid=story-hud]')
    )
      .filter(n => n.getClientRects().length)
      .map(n => {
        const q = n.getBoundingClientRect();
        return { id: n.dataset.testid, l: q.left - b.left, r: q.right - b.left, u: q.top - b.top, b: q.bottom - b.top };
      });
    return {
      state: JSON.parse(c.dataset.generatorRendered),
      view: JSON.parse(c.dataset.generatorView),
      auto: c.dataset.generatorAutoFit,
      paint: p,
      overlays,
      css: [b.width, b.height],
      viewport: [innerWidth, innerHeight],
      theme: document.documentElement.dataset.theme,
      wallMs: performance.now()
    };
  };
};

const out='artifacts/c011-t01-e07-portrait';
fs.mkdirSync(out,{recursive:true});
const hash=b=>createHash('sha256').update(b).digest('hex');
const source=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim();
const report={source,run:process.env.GITHUB_RUN_ID,rows:[],errors:[],outside:[],status:'NOT_SIGNED'};
const presets=['sine-ac-neutral-plane','half-wave-rectifier-rms','duty-square-wave-rms','dc-ac-superposition','full-wave-rectifier-rms','sawtooth-wave-rms'];
const {server,origin}=await startDistServer();
let browser;
try{
 browser=await launchBrowser();
 report.browser=browser.version();
 for(const theme of ['chalkboard','projector']){
  const context=await browser.newContext({viewport:{width:390,height:844},deviceScaleFactor:2,locale:'zh-CN',serviceWorkers:'block'});
  try{
   await context.addInitScript(installPaint);
   const page=await context.newPage();
   page.on('pageerror',e=>report.errors.push(e.message));
   page.on('request',req=>{if(/^https?:/.test(req.url())&&!req.url().startsWith(origin+'/'))report.outside.push(req.url());});
   const settle=()=>page.evaluate(async()=>{await document.fonts.ready;for(let i=0;i<5;i++)await new Promise(requestAnimationFrame);});
   const peek=()=>page.evaluate(()=>window.pfE07Peek());
   await page.goto(origin+'/PhysForge/?model=em-ac-generator-rms');
   await page.waitForFunction(()=>!!window.pfE07Peek());
   if(await page.locator('html').getAttribute('data-theme')!==theme){
    await page.getByTestId('btn-tools-menu').click();await page.getByTestId('btn-theme').click();
    await page.waitForFunction(t=>document.documentElement.dataset.theme===t,theme);
    if(await page.getByTestId('tools-menu').isVisible())await page.getByTestId('btn-tools-menu').click();
   }
   for(let i=0;i<presets.length;i++){
    try{
     const sel=page.getByTestId('preset-select');
     if(!await sel.isVisible()){await page.getByTestId('btn-tools-menu').click();await page.getByTestId('btn-tools-parameter-panel').click();}
     await sel.selectOption(presets[i]);await settle();
     const initial=(await peek()).state;
     assert.equal(initial.t,0);
     if(await page.getByTestId('btn-close-parameter-panel').isVisible())await page.getByTestId('btn-close-parameter-panel').click();
     await page.getByTestId('btn-fullscreen-speech').click();await settle();
     const snap=async mode=>{
      const p=await peek();
      assert.ok(p&&p.paint.texts.length>0);
      const file=theme+'-'+presets[i]+'-'+mode+'.png';
      const row={theme,preset:presets[i],mode,file,sha256:hash(await page.screenshot({path:path.join(out,file)})),...p,issues:[]};
      const title=await page.getByTestId('fullscreen-title').innerText();
      row.title=title;
      const texts=p.paint.texts;
      for(const expected of ['Urms=','Pavg=','t/T'])if(!texts.some(q=>q.t.includes(expected)))row.issues.push('missing teaching text '+expected);
      if(!title.trim())row.issues.push('missing title');
      if([0,1,4].includes(i)&&!texts.some(q=>q.t.includes('源 e =')))row.issues.push('missing physical source voltage');
      const overlap=(a,b)=>Math.min(a.r,b.r)-Math.max(a.l,b.l)>2&&Math.min(a.b,b.b)-Math.max(a.u,b.u)>2;
      for(const q of texts){
       if(q.l< -1||q.u< -1||q.r>p.css[0]+1||q.b>p.css[1]+1)row.issues.push('clip '+q.t);
       for(const o of p.overlays)if(overlap(q,o))row.issues.push('overlay '+q.t+' '+o.id);
      }
      for(let k=0;k<texts.length;k++)for(let j=k+1;j<texts.length;j++)if(overlap(texts[k],texts[j]))row.issues.push('text overlap '+texts[k].t+' / '+texts[j].t);
      // Clip actual recorded line segments against glyph ink boxes, not
      // the bounding boxes of a complete curve. Magnet N/S letters are
      // deliberately inside their own pole faces, not chart annotations.
      const hits=(a,b,q,pad)=>{
        const dx=b[0]-a[0],dy=b[1]-a[1];let lo=0,hi=1;
        for(const [v,w] of [[-dx,a[0]-q.l+pad],[dx,q.r+pad-a[0]],[-dy,a[1]-q.u+pad],[dy,q.b+pad-a[1]]]){
          if(Math.abs(v)<1e-10){if(w<0)return false;continue;}
          const k=w/v;if(v<0)lo=Math.max(lo,k);else hi=Math.min(hi,k);
          if(lo>hi)return false;
        }
        return true;
      };
      if(!p.paint.waveStrokes?.length)row.issues.push('missing real wave strokes');
      else for(const q of texts.filter(q=>!['N','S'].includes(q.t))){
        const hit=p.paint.waveStrokes.find(s=>s.points.slice(1).some((b,k)=>hits(s.points[k],b,q,s.pad)));
        if(hit)row.issues.push('actual stroke crosses teaching glyph '+q.t+' '+hit.color);
      }
      if(JSON.stringify(p.state)!==JSON.stringify(initial))row.issues.push('paused physical state changed');
      if(p.css[0]<360)row.issues.push('canvas lane is not full-width');
      const formula=p.overlays.find(o=>o.id==='fullscreen-formula');
      if(!formula||formula.u<p.css[1]-2)row.issues.push('formula not docked below actual canvas');
      report.rows.push(row);
      console.log('E07_PORTRAIT_ROW',JSON.stringify({theme,preset:presets[i],mode,issues:row.issues,view:p.view,css:p.css}));
     };
     await snap('direct');
     await page.getByTestId('btn-toggle-story').click();await page.getByTestId('story-hud').waitFor();
     for(let k=0;k<i;k++){await page.getByTestId('btn-story-next').click();await page.waitForFunction(n=>document.querySelector('[data-testid="story-progress"]')?.textContent?.trim()===n,k+2+'/6');}
     await settle();await snap('story');
     await page.getByTestId('btn-toggle-story').click();await page.getByTestId('btn-exit-fullscreen-speech').click();await settle();
    }catch(e){report.errors.push(theme+'/'+presets[i]+': '+String(e));break;}
   }
  }finally{await context.close();}
 }
 report.status=report.rows.length===24&&!report.errors.length&&!report.outside.length&&!report.rows.some(r=>r.issues.length)?'PASS_SCOPED_E07_PHONE':'FAIL';
}finally{fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(report,null,2));await browser?.close();await new Promise(resolve=>server.close(resolve));}
if(report.status!=='PASS_SCOPED_E07_PHONE')process.exitCode=1;
