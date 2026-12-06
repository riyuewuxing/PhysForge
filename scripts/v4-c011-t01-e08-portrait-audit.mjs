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
          paints.set(c, { texts: [], arrows: [], structures: [], pendingPill: null, panelBox:null, strokeCount: 0, fillCount: 0 });
        }
        const p = paints.get(c);
        if (p) {
          const q=paths.get(this);
          if (op === 'stroke'){
            p.strokeCount += 1;
            const col=String(this.strokeStyle).toLowerCase();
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
  window.pfE08Peek = () => {
    const c = document.querySelector('[data-testid=simulation-canvas]');
    if (!c || !c.dataset.transformerRendered || !paints.has(c)) return null;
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
      state: JSON.parse(c.dataset.transformerRendered),
      view: JSON.parse(c.dataset.transformerView),
      auto: c.dataset.transformerAutoFit,
      paint: p,
      overlays,
      css: [b.width, b.height],
      viewport: [innerWidth, innerHeight],
      theme: document.documentElement.dataset.theme,
      wallMs: performance.now()
    };
  };
};

const out='artifacts/c011-t01-e08-portrait';
fs.mkdirSync(out,{recursive:true});
const hash=b=>createHash('sha256').update(b).digest('hex');
const source=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim();
const report={source,run:process.env.GITHUB_RUN_ID,rows:[],errors:[],outside:[],status:'NOT_SIGNED'};
const presets=['primary-resistor-parallel-users','high-voltage-10x-vs-20x','multi-tap-dual-secondary','grid-10x-reference','grid-infeasible-request','grid-zero-power','multi-tap-open-load'];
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
   const peek=()=>page.evaluate(()=>window.pfE08Peek());
   await page.goto(origin+'/PhysForge/?model=em-transformer-grid');
   await page.waitForFunction(()=>!!window.pfE08Peek());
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
      if(!title.trim())row.issues.push('missing title');
      if([0,2,6].includes(i)){
       for(const expected of ['理想多副线圈','原边','副边 2','副边 3','功率账本','拖动滑轨'])if(!texts.some(q=>q.t.includes(expected)))row.issues.push('missing teaching text '+expected);
      }else{
       for(const expected of ['恒送端功率','发电机','升压变压器','输电线','受端','拖动滑轨'])if(!texts.some(q=>q.t.includes(expected)))row.issues.push('missing topology '+expected);
      }
      // Require actual painted group order, not merely nonintersecting ink.
      if([0,2,6].includes(i)){
        const order=['原边','U₀=','I₁=','副边 2','U₂=','I₂=','N=','副边 3','U₃=','I₃=','功率账本','P₀=','P₂=','I₁²R₀=','基准：'];
        const group=order.map(prefix=>texts.find(q=>q.t.startsWith(prefix)));
        if(group.some(q=>!q))row.issues.push('missing semantic group member');
        else for(let k=1;k<group.length;k++)if(group[k].u-group[k-1].b<2)row.issues.push('semantic group order/clearance '+order[k-1]+' / '+order[k]);
        for(const q of texts)if(!q.font.includes('13px')&&!q.font.includes('15px'))row.issues.push('unexpected reduced type '+q.t+' '+q.font);
      }
      if(p.state.t!==0)row.issues.push('steady analytic model unexpectedly advanced time');
      const overlap=(a,b)=>Math.min(a.r,b.r)-Math.max(a.l,b.l)>2&&Math.min(a.b,b.b)-Math.max(a.u,b.u)>2;
      for(const q of texts){
       if(q.l< -1||q.u< -1||q.r>p.css[0]+1||q.b>p.css[1]+1)row.issues.push('clip '+q.t);
       for(const o of p.overlays)if(overlap(q,o))row.issues.push('overlay '+q.t+' '+o.id);
      }
      for(let k=0;k<texts.length;k++)for(let j=k+1;j<texts.length;j++)if(overlap(texts[k],texts[j]))row.issues.push('text overlap '+texts[k].t+' / '+texts[j].t);
      if(JSON.stringify(p.state)!==JSON.stringify(initial))row.issues.push('paused physical state changed');
      if(p.css[0]<360)row.issues.push('canvas lane is not full-width');
      const formula=p.overlays.find(o=>o.id==='fullscreen-formula');
      if(!formula||formula.u<p.css[1]-2)row.issues.push('formula not docked below actual canvas');
      report.rows.push(row);
      console.log('E08_PORTRAIT_ROW',JSON.stringify({theme,preset:presets[i],mode,issues:row.issues,view:p.view,css:p.css}));
     };
     await snap('direct');
     await page.getByTestId('btn-toggle-story').click();await page.getByTestId('story-hud').waitFor();
     for(let k=0;k<i;k++){await page.getByTestId('btn-story-next').click();await page.waitForFunction(n=>document.querySelector('[data-testid="story-progress"]')?.textContent?.trim()===n,k+2+'/7');}
     await settle();await snap('story');
     await page.getByTestId('btn-toggle-story').click();await page.getByTestId('btn-exit-fullscreen-speech').click();await settle();
    }catch(e){report.errors.push(theme+'/'+presets[i]+': '+String(e));break;}
   }
  }finally{await context.close();}
 }
 report.status=report.rows.length===28&&!report.errors.length&&!report.outside.length&&!report.rows.some(r=>r.issues.length)?'PASS_SCOPED_E08_PHONE':'FAIL';
}finally{fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(report,null,2));await browser?.close();await new Promise(resolve=>server.close(resolve));}
if(report.status!=='PASS_SCOPED_E08_PHONE')process.exitCode=1;
