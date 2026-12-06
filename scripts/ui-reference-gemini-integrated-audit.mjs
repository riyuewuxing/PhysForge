import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { startDistServer, launchBrowser } from './visual-audit.mjs';

const BATCH_A_MODELS = [
  {
    "code": "M01",
    "id": "mech-kinematics-chase",
    "presets": [
      "brake-safe-margin",
      "catchup-acceleration",
      "both-braking-lock"
    ],
    "snapshot": "chaseRendered",
    "clock": "t"
  },
  {
    "code": "M10",
    "id": "astro-orbital-mechanics",
    "presets": [
      "kepler-ellipse-second-law",
      "hohmann-geo-transfer",
      "solar-escape-velocity",
      "binary-lagrange-roche"
    ],
    "snapshot": "m10Rendered",
    "clock": "tSim"
  },
  {
    "code": "M11",
    "id": "mech-shm-resonance",
    "presets": [
      "small-angle-pendulum-reference",
      "large-angle-nonisochronous",
      "damped-phase-spiral",
      "forced-resonance-peak",
      "zero-angle-equilibrium",
      "undamped-resonance"
    ],
    "snapshot": "shmRendered",
    "clock": "t"
  },
  {
    "code": "E02",
    "id": "em-capacitor-millikan",
    "presets": [
      "open-switch-distance-invariant",
      "closed-switch-const-u",
      "millikan-oil-drop-balance",
      "top-plate-grounded-potential",
      "millikan-free-fall",
      "millikan-rise-contact",
      "capacitor-reversed-polarity",
      "capacitor-reference-double-gap"
    ],
    "snapshot": "capacitorRendered",
    "clock": "t",
    "staticPresets": [
      "open-switch-distance-invariant",
      "closed-switch-const-u",
      "top-plate-grounded-potential",
      "capacitor-reversed-polarity",
      "capacitor-reference-double-gap"
    ]
  },
  {
    "code": "E09",
    "id": "em-lc-rlc-oscillation",
    "presets": [
      "lc-free-energy-exchange",
      "rlc-series-resonance-peak",
      "rlc-damped-decay",
      "rlc-critical-decay",
      "rlc-overdamped-decay",
      "rlc-detuned-driven",
      "lc-lossless-resonance",
      "lc-lossless-detuned",
      "lc-zero-excitation"
    ],
    "snapshot": "lcRendered",
    "clock": "t"
  },
  {
    "code": "S02",
    "id": "stse-em-devices-suite",
    "presets": [
      "cyclotron-classic-vs-rel",
      "hall-electron-vs-hole",
      "mhd-peak-power",
      "velocity-selector-spectrometer",
      "cyclotron-gap-classroom",
      "flowmeter-open-circuit"
    ],
    "snapshot": "deviceRendered",
    "clock": "demoTime"
  },
  {
    "code": "S04",
    "id": "stse-gravity-assist-rendezvous",
    "presets": [
      "slingshot-trailing-speedup",
      "slingshot-leading-braking",
      "rendezvous-prograde-paradox"
    ],
    "snapshot": "orbitCompareRendered",
    "clock": "outerTime"
  },
  {
    "code": "N03",
    "id": "modern-nuclear-recoil-decay",
    "presets": [
      "cloud-chamber-alpha-external",
      "cloud-chamber-beta-internal",
      "half-life-mc-ensemble",
      "chain-fission-control-rod"
    ],
    "snapshot": "nuclearRendered",
    "clock": "outerTime",
    "staticPresets": [
      "cloud-chamber-alpha-external",
      "cloud-chamber-beta-internal",
      "chain-fission-control-rod"
    ]
  }
];
const TARGET_MODELS = [
  ...BATCH_A_MODELS,
  { id: 'builder-custom-ode-lab', code: 'B5', presets: ['harmonic-undamped', 'nonlinear-duffing-expr', 'kepler-elliptical-orbit', 'lagrangian-driven-pendulum'], evolving: true },
  { id: 'comp-chaos-normal-coriolis', code: 'C02', presets: ['chaos-double-pendulum', 'coupled-normal-modes-beat', 'coriolis-rotating-disk'], evolving: true },
  { id: 'comp-relativity-quantum-tunneling', code: 'C03', presets: ['tdse-sub-barrier-tunneling', 'tdse-double-barrier-resonance', 'minkowski-lorentz-twins'], evolving: true },
  { id: 'exp-electrical-error-lab', code: 'X02', presets: ['emf-voltmeter-across-source', 'half-bias-rg-bias', 'bulb-divider-vs-limit', 'caliper-micrometer-drill'], evolving: false },
  { id: 'thermo-piston-gas-laws', code: 'T01', presets: ['cylinder-pin-detach','mercury-tube-inverted-spill','vacuum-pump-boyle-strokes','cylinder-cooling-hit-pin','mercury-spill-conserved','mercury-horizontal-reference','pump-injection-stages','pump-zero-stroke'], evolving: true },
  { id: 'thermo-cycles-kinetic-md', code: 'T02', presets: ['kinetic-md-300-maxwell','carnot-ideal-cycle','rect-pv-thermo-cycle','md-400-pollen','md-fast-sample','carnot-crossed-reservoirs','rect-pv-wide'], evolving: true }
];

const VIEWPORTS = [
  { tag: '1280x720', width: 1280, height: 720, dpr: 1, theme: 'chalkboard' },
  { tag: '2560x1440', width: 2560, height: 1440, dpr: 1, theme: 'chalkboard' },
  { tag: '1024x571', width: 1024, height: 571, dpr: 1, theme: 'chalkboard' },
  { tag: '1920x1080', width: 1920, height: 1080, dpr: 1, theme: 'chalkboard' },
  { tag: '3840x2160', width: 3840, height: 2160, dpr: 1, theme: 'chalkboard' },
  { tag: '390x844', width: 390, height: 844, dpr: 2, theme: 'chalkboard' },
  { tag: '1920x1080-projector', width: 1920, height: 1080, dpr: 1, theme: 'projector' }
];

const tagArg = process.argv.find((a) => a.startsWith('--tag='))?.split('=')[1] ?? 'baseline';
const modelFilter = process.argv.find((a) => a.startsWith('--models='))?.split('=')[1]?.split(',').filter(Boolean) ?? null;
const vpFilter = process.argv.find((a) => a.startsWith('--vp='))?.split('=')[1]?.split(',').filter(Boolean) ?? ['1024x571','1920x1080','3840x2160','390x844','1920x1080-projector'];
const fullPresets = process.argv.includes('--all-presets');
const explicitPresets=process.argv.find(a=>a.startsWith('--presets='))?.split('=')[1]?.split(',').filter(Boolean)??null;
assert.ok(!explicitPresets||!fullPresets,'select explicit or all presets, not both');

const outDir = path.resolve('artifacts/ui-reference-gemini-model-audit', tagArg);
fs.mkdirSync(outDir, { recursive: true });

const sourceSha = execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim();
const hash = (buf) => createHash('sha256').update(buf).digest('hex');
const git=(...args)=>execFileSync('git',args,{encoding:'utf8'}).trim();
let verifiedBuild=null;
if(process.env.GITHUB_ACTIONS==='true'){
  const root='apps/web/dist',build=JSON.parse(fs.readFileSync(root+'/t02-build-provenance.json','utf8'));
  const expected=process.env.PHYSFORGE_AUDIT_PRODUCT_SHA??sourceSha;
  assert.equal(build.source,expected,'wrong product source');
  if(expected!==sourceSha){
    assert.equal(git('merge-base',expected,sourceSha),expected);
    const allow=new Set(['scripts/ui-reference-gemini-integrated-audit.mjs','.github/workflows/v4-batch-a-camera-recheck.yml','.github/workflows/v4-c009-t02-s02-token-recheck.yml','.github/workflows/v4-c010-t04-standard-viewports.yml']);
    const diff=git('diff','--name-only',expected,sourceSha).split('\n').filter(Boolean);
    assert.ok(diff.every(p=>allow.has(p)),'replay contains non-harness changes: '+diff.join(','));
  }
  const walk=dir=>fs.readdirSync(dir,{withFileTypes:true}).sort((a,b)=>a.name<b.name?-1:a.name>b.name?1:0).flatMap(e=>{const p=path.join(dir,e.name);return e.isDirectory()?walk(p):e.name==='t02-build-provenance.json'?[]:[[path.relative(root,p),hash(fs.readFileSync(p))]];});
  assert.equal(build.distSha256,hash(JSON.stringify(walk(root))));
  assert.equal(build.indexSha256,hash(fs.readFileSync(root+'/index.html')));
  verifiedBuild=build;
}

const report = {
  tag: tagArg,
  sourceSha,
  verifiedBuild,
  capturedAt: new Date().toISOString(),
  note: 'Integrated candidate: enforce actual preset, theme, CSS/DPR coordinates and full inventory.',
  rows: [],
  errors: []
};

const writeReport = () => fs.writeFileSync(path.join(outDir, 'report.json'), JSON.stringify(report, null, 2));

// Observe the actual Canvas drawing commands in the browser, without
// adding production debug state or replacing the real renderer.
function installMhdPaintProbe(){
  const proto=CanvasRenderingContext2D.prototype;
  const active=c=>c.canvas instanceof HTMLCanvasElement&&c.canvas.dataset.testid==='simulation-canvas';
  const ink=new WeakMap(),paths=new WeakMap();
  window.__pfMhdPaint=ink;
  const frame=c=>ink.get(c.canvas);
  const wrap=(name,observe)=>{const original=proto[name];proto[name]=function(...args){observe(this,args);return original.apply(this,args);};};
  const point=(c,x,y)=>{const t=c.getTransform(),r=c.canvas.getBoundingClientRect();return {x:(t.a*x+t.c*y+t.e)*r.width/c.canvas.width,y:(t.b*x+t.d*y+t.f)*r.height/c.canvas.height};};
  wrap('fillRect',(c,[x,y,w,h])=>{
    if(!active(c)||x!==0||y!==0)return;
    const a=point(c,x,y),b=point(c,x+w,y+h),r=c.canvas.getBoundingClientRect();
    if(Math.abs(b.x-a.x-r.width)<2&&Math.abs(b.y-a.y-r.height)<2)ink.set(c.canvas,{labels:[],arrows:[]});
  });
  wrap('beginPath',c=>{if(active(c))paths.set(c,[]);});
  for(const op of ['moveTo','lineTo'])wrap(op,(c,[x,y])=>{if(active(c))paths.get(c)?.push(point(c,x,y));});
  wrap('stroke',c=>{
    if(!active(c)||!frame(c))return;
    const p=paths.get(c);
    if(!p||p.length!==5||Math.abs(p[0].y-p[1].y)>0.1||Math.abs(p[0].x-p[1].x)<10)return;
    const style=String(c.strokeStyle).toLowerCase();
    if(!['#4ade80','#166534'].includes(style))return;
    const t=c.getTransform(),r=c.canvas.getBoundingClientRect(),pad=c.lineWidth*t.a*r.width/c.canvas.width/2;
    frame(c).arrows.push({left:Math.min(...p.map(q=>q.x))-pad,right:Math.max(...p.map(q=>q.x))+pad,top:Math.min(...p.map(q=>q.y))-pad,bottom:Math.max(...p.map(q=>q.y))+pad,shaftY:p[0].y});
  });
  wrap('fillText',(c,[value,x,y,maxWidth])=>{
    if(!active(c)||!frame(c))return;
    const text=String(value);
    if(!/^(外负载 R|导电流体通道|上 |下 |U=V下−V上 · 负载端电压|I外)$/.test(text)&&!(/^(上 |下 )/.test(text)))return;
    const m=c.measureText(text),factor=Number.isFinite(maxWidth)?Math.min(1,maxWidth/m.width):1;
    const a=point(c,x-m.actualBoundingBoxLeft*factor,y-m.actualBoundingBoxAscent),b=point(c,x+m.actualBoundingBoxRight*factor,y+m.actualBoundingBoxDescent);
    frame(c).labels.push({text,left:a.x,right:b.x,top:a.y,bottom:b.y,font:c.font,baseline:point(c,x,y).y});
  });
}
function verifyMhdPaint(frame){
  const paint=frame.geom.mhdPaint;
  assert.ok(paint&&paint.labels.length>=6,'missing actual MHD Canvas paint evidence');
  const one=prefix=>{const rows=paint.labels.filter(x=>x.text.startsWith(prefix));assert.equal(rows.length,1,'expected one painted label '+prefix);return rows[0];};
  const labels=['外负载 R','导电流体通道','上 ','下 ','U=V下−V上 · 负载端电压','I外'].map(one);
  const gap=(a,b)=>Math.max(b.left-a.right,a.left-b.right,b.top-a.bottom,a.top-b.bottom);
  const pairs=[];
  for(let i=0;i<labels.length;i++)for(let j=i+1;j<labels.length;j++){
    const clearance=gap(labels[i],labels[j]);assert.ok(clearance>=1,'overlapping actual MHD label ink '+JSON.stringify([labels[i],labels[j],clearance]));
    pairs.push({a:labels[i].text,b:labels[j].text,clearance});
  }
  const load=labels[0],current=labels[5];
  const arrow=paint.arrows.find(a=>Math.abs(a.shaftY-current.baseline)<20&&a.right<current.right);
  assert.ok(arrow,'missing actual external-current arrow paint');
  // Arrowhead sits far to the side; compare the real shaft including its stroke
  // against the load name, not the unused bounding-box corners.
  assert.ok(load.top>=arrow.shaftY+2,'load label overlaps external-current shaft '+JSON.stringify({load,arrow}));
  for(const l of labels){assert.ok(l.left>=-1&&l.top>=-1&&l.right<=frame.geom.canvas.w+1&&l.bottom<=frame.geom.canvas.h+1,'MHD label outside canvas '+JSON.stringify(l));assert.ok(parseFloat(l.font.match(/([\d.]+)px/)?.[1]??0)>=11,'MHD label shrunk below readable stock font');}
  return {labels,pairs,arrow,loadShaftGap:load.top-arrow.shaftY};
}
function installNuclearPaintProbe(){
  const proto=CanvasRenderingContext2D.prototype,ink=new WeakMap();
  window.__pfNuclearPaint=ink;
  const active=c=>c.canvas instanceof HTMLCanvasElement&&c.canvas.dataset.testid==='simulation-canvas';
  const wrap=(name,observe)=>{const original=proto[name];proto[name]=function(...args){observe(this,args);return original.apply(this,args)}};
  const pt=(c,x,y)=>{const t=c.getTransform(),r=c.canvas.getBoundingClientRect();return{x:(t.a*x+t.c*y+t.e)*r.width/c.canvas.width,y:(t.b*x+t.d*y+t.f)*r.height/c.canvas.height}};
  wrap('fillRect',(c,[x,y,w,h])=>{if(!active(c)||x!==0||y!==0)return;const a=pt(c,x,y),b=pt(c,x+w,y+h),r=c.canvas.getBoundingClientRect();if(Math.abs(b.x-a.x-r.width)<2&&Math.abs(b.y-a.y-r.height)<2)ink.set(c.canvas,[])});
  wrap('fillText',(c,[value,x,y,maxWidth])=>{if(!active(c)||!ink.has(c.canvas))return;const text=String(value),m=c.measureText(text),factor=Number.isFinite(maxWidth)?Math.min(1,maxWidth/m.width):1;const a=pt(c,x-m.actualBoundingBoxLeft*factor,y-m.actualBoundingBoxAscent),b=pt(c,x+m.actualBoundingBoxRight*factor,y+m.actualBoundingBoxDescent);ink.get(c.canvas).push({text,left:a.x,right:b.x,top:a.y,bottom:b.y,size:parseFloat(c.font.match(/([\d.]+)px/)?.[1]??0),factor})});
}
function verifyNuclearPaint(frame,d){
  const all=frame.geom.nuclearPaint;
  assert.ok(all?.length,'no native N03 text paint');
  const mode=JSON.parse(frame.geom.dataset.nuclearRendered).mode;
  const selectors=mode==='half-life-mc'?[
    [/^N\(t\) = /,15],[/^绿：未衰变/,13],[/^样本 \/ 理论/,13],[/^N\/N₀$/,12],[/^t \/ s$/,12],[/^T₁\/₂=/,11]
  ]:mode==='cloud-chamber-recoil'?[
    [/^(α 二体理想化|β⁻ 端点理想化)/,15],[/^(数值拟合 R₁\/R₂|无有限圆半径)/,14],[/^实线：出射粒子/,13],[/^子核局部放大$/,14],[/^×.*（相对主图）$/,13],[/^B=/,11]
  ]:[[/^抽象代际期望/,15],[/^G\d+$/,13],[/^移除比例=/,11]];
  const mark=Math.max(1,Math.min(2.5,d.width/1000,d.height/600)),labels=[];
  for(const [pattern,base] of selectors){
    const matches=all.filter(q=>pattern.test(q.text));
    assert.ok(matches.length>0,'missing native N03 glyph '+pattern);
    for(const q of matches){assert.ok(q.size>=Math.round(base*mark)&&q.factor===1,'native N03 glyph reduced '+JSON.stringify({q,base,mark}));labels.push(q)}
  }
  if(mode==='cloud-chamber-recoil'&&labels.some(q=>/^数值拟合 R₁\/R₂/.test(q.text))){
    const ratio=labels.find(q=>/^数值拟合 R₁\/R₂/.test(q.text));
    if(!ratio.text.includes('（同一比例，轨迹截段）')){
      const note=all.filter(q=>q.text==='（同一比例，轨迹截段）');
      assert.equal(note.length,1,'wrapped radius note lost');
      assert.ok(note[0].size>=Math.round(14*mark)&&note[0].factor===1,'wrapped radius note reduced');
      labels.push(note[0]);
    }
  }
  if(mode==='half-life-mc'){
    const ticks=all.filter(q=>/^\d+(?:\.\d+)?$/.test(q.text)&&q.size>=Math.round(12*mark));
    assert.ok(ticks.length>=6,'six native axis labels missing');labels.push(...ticks);
  }
  const gap=(a,b)=>Math.max(b.left-a.right,a.left-b.right,b.top-a.bottom,a.top-b.bottom);
  const c=frame.geom.canvas,checked=[];
  for(const q of labels){assert.ok(q.left>=-1&&q.top>=-1&&q.right<=c.w+1&&q.bottom<=c.h+1,'native glyph clipped '+JSON.stringify(q));
    const screen={left:q.left+c.x,right:q.right+c.x,top:q.top+c.y,bottom:q.bottom+c.y};
    for(const m of frame.geom.masks){const b={left:m.x,right:m.right,top:m.y,bottom:m.bottom};assert.ok(gap(screen,b)>=-1,'native glyph under chrome '+JSON.stringify({q,id:m.id,gap:gap(screen,b)}))}
  }
  for(let i=0;i<labels.length;i++)for(let j=i+1;j<labels.length;j++){const clearance=gap(labels[i],labels[j]);assert.ok(clearance>=-1,'native N03 glyph overlap '+JSON.stringify({a:labels[i],b:labels[j],clearance}));checked.push(clearance)}
  return {mark,labels,minInkGap:Math.min(...checked)};
}
async function captureFrame(page, prefix, theme) {
  await page.waitForFunction(() => {
    const c = document.querySelector('[data-testid="simulation-canvas"]');
    return !!c && c.width > 0 && c.height > 0 && c.getBoundingClientRect().width > 0;
  }, { timeout: 15000 });
  await page.evaluate(async () => {
    await document.fonts.ready;
    await new Promise(requestAnimationFrame);
    await new Promise(requestAnimationFrame);
  });
  const geom = await page.evaluate(() => {
    const rect = (el) => {
      if (!el) return null;
      const r = el.getBoundingClientRect();
      const s = getComputedStyle(el);
      if (r.width <= 0 || r.height <= 0 || s.display === 'none' || s.visibility === 'hidden') return null;
      return { x: r.x, y: r.y, w: r.width, h: r.height, right: r.right, bottom: r.bottom };
    };
    const canvas = document.querySelector('[data-testid="simulation-canvas"]');
    const maskIds = [
      'topbar',
      'left-catalog-rail',
      'right-control-panel',
      'floating-scope-dock',
      'stage-tool-dock',
      'fullscreen-title',
      'fullscreen-formula',
      'fullscreen-controls'
    ];
    const masks = maskIds
      .map((id) => ({ id, ...rect(document.querySelector(`[data-testid="${id}"]`)) }))
      .filter((r) => r.w > 0);
    return {
      canvas: rect(canvas),
      backing: canvas ? { width: canvas.width, height: canvas.height } : null,
      dpr: window.devicePixelRatio,
      zoom: document.querySelector('[data-testid="viewport-zoom-badge"]')?.textContent ?? null,
      masks,
      dataset: canvas ? { ...canvas.dataset } : {},
      mhdPaint: canvas ? window.__pfMhdPaint?.get(canvas)??null : null,
      nuclearPaint: canvas ? window.__pfNuclearPaint?.get(canvas)??null : null
    };
  });
  assert.ok(geom.canvas, 'simulation-canvas missing');
  const fileName = `${prefix}.png`;
  const filePath = path.join(outDir, fileName);
  const bytes = await page.screenshot({ path: filePath, animations: 'disabled', timeout: 20000 });

  const metrics = await page.evaluate(async ({ pngBase64, geom, isProjector }) => {
    const raw = Uint8Array.from(atob(pngBase64), (c) => c.charCodeAt(0));
    const blob = new Blob([raw], { type: 'image/png' });
    const im = await createImageBitmap(blob);
    const scale = Math.min(1, 1280 / im.width);
    const cssScale=scale*geom.dpr;
    const c = document.createElement('canvas');
    c.width = Math.round(im.width * scale);
    c.height = Math.round(im.height * scale);
    const ctx = c.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(im, 0, 0, c.width, c.height);
    im.close();
    const pix = ctx.getImageData(0, 0, c.width, c.height).data;
    const histX = new Uint32Array(c.width);
    const histY = new Uint32Array(c.height);
    let fg = 0;
    let avail = 0;
    let minAvailX = c.width, maxAvailX = 0, minAvailY = c.height, maxAvailY = 0;
    const contains = (r, px, py, margin = 0) =>
      px >= r.x - margin && px < r.x + r.w + margin && py >= r.y - margin && py < r.y + r.h + margin;

    for (let y = 0; y < c.height; y++) {
      for (let x = 0; x < c.width; x++) {
        const px = (x + 0.5) / cssScale;
        const py = (y + 0.5) / cssScale;
        if (!contains(geom.canvas, px, py) || geom.masks.some((m) => contains(m, px, py, 2))) continue;
        avail++;
        if (x < minAvailX) minAvailX = x;
        if (x > maxAvailX) maxAvailX = x;
        if (y < minAvailY) minAvailY = y;
        if (y > maxAvailY) maxAvailY = y;
        const k = 4 * (y * c.width + x);
        const r = pix[k], g = pix[k + 1], b = pix[k + 2];
        const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
        const sat = Math.max(r, g, b) - Math.min(r, g, b);
        const isFg = isProjector
          ? (lum < 215 || sat >= 36)
          : (lum >= 66 || (sat >= 36 && Math.max(r, g, b) >= 65));
        if (!isFg) continue;
        fg++;
        histX[x]++;
        histY[y]++;
      }
    }
    if (!fg || !avail) return { fg, avail, empty: true };
    const quantile = (hist, f) => {
      let acc = 0;
      for (let i = 0; i < hist.length; i++) {
        acc += hist[i];
        if (acc >= fg * f) return i;
      }
      return hist.length - 1;
    };
    const x0 = quantile(histX, 0.02);
    const x1 = quantile(histX, 0.98);
    const y0 = quantile(histY, 0.02);
    const y1 = quantile(histY, 0.98);
    const availW = Math.max(1, maxAvailX - minAvailX + 1);
    const availH = Math.max(1, maxAvailY - minAvailY + 1);
    return {
      fg,
      avail,
      density: Number((fg / avail).toFixed(4)),
      availCss: {
        left: Number((minAvailX / cssScale).toFixed(1)),
        top: Number((minAvailY / cssScale).toFixed(1)),
        right: Number((maxAvailX / cssScale).toFixed(1)),
        bottom: Number((maxAvailY / cssScale).toFixed(1)),
        width: Number((availW / cssScale).toFixed(1)),
        height: Number((availH / cssScale).toFixed(1))
      },
      fgBboxCss: {
        left: Number((x0 / cssScale).toFixed(1)),
        top: Number((y0 / cssScale).toFixed(1)),
        right: Number((x1 / cssScale).toFixed(1)),
        bottom: Number((y1 / cssScale).toFixed(1)),
        width: Number(((x1 - x0 + 1) / cssScale).toFixed(1)),
        height: Number(((y1 - y0 + 1) / cssScale).toFixed(1))
      },
      occupancyX: Number(((x1 - x0 + 1) / availW).toFixed(4)),
      occupancyY: Number(((y1 - y0 + 1) / availH).toFixed(4)),
      occupancyArea: Number((((x1 - x0 + 1) * (y1 - y0 + 1)) / (availW * availH)).toFixed(4))
    };
  }, { pngBase64: bytes.toString('base64'), geom, isProjector: theme === 'projector' });

  return { file: fileName, sha256: hash(bytes), geom, metrics };
}

function verifyMeasuredLane(frame, model, automatic=true) {
  const d=JSON.parse(frame.geom.dataset.referenceLane??'null');
  assert.ok(d&&d.model===model, 'missing model-specific camera evidence');
  assert.equal(d.automatic,automatic);
  assert.ok(Number.isFinite(d.t)&&Number.isFinite(d.scale)&&d.scale>0);
  const {bounds:b,lane:l}=d;
  for(const k of ['left','right','top','bottom'])assert.ok(Number.isFinite(b[k])&&Number.isFinite(l[k]), `invalid ${k}`);
  assert.ok(l.right>l.left&&l.bottom>l.top,'invalid measured lane');
  if(automatic)assert.ok(b.left>=l.left-1&&b.right<=l.right+1&&b.top>=l.top-1&&b.bottom<=l.bottom+1,`model bounds outside measured lane: ${JSON.stringify(d)}`);
  return d;
}

// Exact model-specific rendered snapshots, not a sleep or UI timer proxy.
function verifyPendulumFraming(frame){
  const d=JSON.parse(frame.geom.dataset.pendulumFraming??'null');assert.ok(d&&d.automatic&&Number.isFinite(d.scale)&&d.scale>0,'M11 automatic direct pose absent');
  const {bounds:b,lane:l}=d;
  assert.ok(l.right-l.left>=220&&l.bottom-l.top>=160,'M11 lane cannot contain required teaching rig');
  assert.ok(b.left>=l.left-1&&b.right<=l.right+1&&b.top>=l.top-1&&b.bottom<=l.bottom+1,JSON.stringify(d));
  return d;
}
function verifyFiniteFraming(frame,key,automatic=true){
  const d=JSON.parse(frame.geom.dataset[key]??'null');
  assert.ok(d&&d.scale>0&&Number.isFinite(d.scale),'finite framing absent: '+key);
  assert.equal(d.automatic,automatic);
  const {bounds:b,lane:l}=d;
  if(automatic&&l.right-l.left>=(key==='deviceFraming'?150:160)&&l.bottom-l.top>=(key==='deviceFraming'?110:140)){
    assert.ok(b.left>=l.left-1&&b.right<=l.right+1&&b.top>=l.top-1&&b.bottom<=l.bottom+1,JSON.stringify(d));
    const used=Math.max((b.right-b.left)/(l.right-l.left),(b.bottom-b.top)/(l.bottom-l.top));
    assert.ok(used>=(key==='deviceFraming'?.56:.66),'finite diagram too small in measured lane '+used);
  }
  if(automatic&&key==='nuclearFraming')frame.nuclearGlyphs=verifyNuclearPaint(frame,d);
  return d;
}
function verifyDeviceTeachingInk(frame,d){
  const all=frame.geom.nuclearPaint;assert.ok(all?.length,'no actual device teaching ink');
  const mark=Math.max(1,Math.min(2.2,d.width/1200,d.height/680));
  // Readouts and field handles have known identities. Geometry/other label
  // overlap is still checked by the prior full MHD and lane gates.
  const summary=all.find(q=>/^(速度选择器 v_sel|质谱仪偏转半径|当前 K=|霍尔电压 U_H|磁流体发电机 · P_R|电磁流量计 · 开路测量)/.test(q.text));
  const detail=all.find(q=>q.text.startsWith('真实洛伦兹轨迹 · ')||q.text.includes(' 次过缝 · t=')||q.text.endsWith('示意慢放'));
  const handles=all.filter(q=>/^(B=\d|E=\d)/.test(q.text));
  assert.ok(summary&&detail&&handles.length,'missing native summary/detail/field handle ink '+JSON.stringify(all));
  assert.ok(summary.size>=Math.round(14*mark)&&detail.size>=Math.round(11.5*mark),'summary and detail fonts did not scale');
  for(const q of handles)assert.ok(q.size>=Math.round(11*mark),'field handle did not scale '+JSON.stringify(q));
  const labels=[summary,detail,...handles],c=frame.geom.canvas;
  const gap=(a,b)=>Math.max(b.left-a.right,a.left-b.right,b.top-a.bottom,a.top-b.bottom);
  for(const q of labels){
    assert.ok(q.left>=-1&&q.top>=-1&&q.right<=c.w+1&&q.bottom<=c.h+1,'device glyph clipped '+JSON.stringify(q));
    // Legacy compact readout fitting is unchanged. Larger text must be
    // genuinely painted at its selected size, not squeezed by maxWidth.
    if(d.width>=2000&&d.height>=1100)assert.ok(q.factor===1,'large-screen ink unexpectedly compressed '+JSON.stringify(q));
    const screen={left:q.left+c.x,right:q.right+c.x,top:q.top+c.y,bottom:q.bottom+c.y};
    for(const m of frame.geom.masks){const b={left:m.x,right:m.right,top:m.y,bottom:m.bottom};assert.ok(gap(screen,b)>=-1,'device teaching ink under chrome '+JSON.stringify({q,id:m.id,gap:gap(screen,b)}))}
  }
  let minGap=Infinity;
  for(let i=0;i<labels.length;i++)for(let j=i+1;j<labels.length;j++){const clearance=gap(labels[i],labels[j]);minGap=Math.min(minGap,clearance);assert.ok(clearance>=-1,'device teaching ink overlap '+JSON.stringify({a:labels[i],b:labels[j],clearance}))}
  return {mark,labels,minGap};
}
function verifyDeviceChrome(frame){
  const d=verifyFiniteFraming(frame,'deviceFraming');
  assert.ok(d.readout&&d.lane.right-d.lane.left>=150&&d.lane.bottom-d.lane.top>=110,'no usable device lane');
  const c=frame.geom.canvas,sx=d.width/c.w,sy=d.height/c.h;
  const obstructions=frame.geom.masks.filter(x=>['fullscreen-title','fullscreen-formula','fullscreen-controls'].includes(x.id)).map(x=>({
    id:x.id,left:(x.x-c.x)*sx,right:(x.right-c.x)*sx,top:(x.y-c.y)*sy,bottom:(x.bottom-c.y)*sy
  }));
  const readout={left:d.readout.left,right:d.readout.right,top:d.readout.top,bottom:d.lane.top};
  const disjoint=(a,b)=>a.right<=b.left-1||a.left>=b.right+1||a.bottom<=b.top-1||a.top>=b.bottom+1;
  for(const b of obstructions){
    assert.ok(disjoint(d.bounds,b),'device envelope intersects live chrome '+JSON.stringify({bounds:d.bounds,b}));
    assert.ok(disjoint(readout,b),'device readout intersects live chrome '+JSON.stringify({readout,b}));
  }
  return {framing:d,readout,obstructions};
}
function batchAFrame(frame,model){
  const d=JSON.parse(frame.geom.dataset[model.snapshot]??'null');
  assert.ok(d&&Number.isFinite(d[model.clock]),'missing '+model.snapshot+' clock');
  return {time:d[model.clock],state:d};
}
function batchAPhysics(frame,model){
  const {state}=batchAFrame(frame,model);
  if(model.code==='S04'){const {readoutLane,...physics}=state;return physics;}
  return state;
}
async function currentBatchA(page,model){
  return {geom:{dataset:await page.getByTestId('simulation-canvas').evaluate(c=>({...c.dataset}))}};
}
function assertBatchAState(a,b,model,context){
  assert.deepEqual(batchAPhysics(a,model),batchAPhysics(b,model),context);
}
async function batchAPlay(page,row,model){
  const play=page.getByTestId('fullscreen-controls').getByTestId('btn-play-pause');
  await play.waitFor({state:'visible'});
  assert.equal(await play.getAttribute('aria-label'),'运行');
  assert.ok(await play.isEnabled(),'applicable evolving preset must permit playback');
  const start=row.batchAFullscreen.time;
  await play.click();
  await page.waitForFunction(({snapshot,clock,start,code})=>{
    const d=JSON.parse(document.querySelector('[data-testid="simulation-canvas"]')?.dataset[snapshot]??'null');
    return d&&Number.isFinite(d[clock])&&(d[clock]>start+.02||(code==='E02'&&d.terminal===1&&d[clock]>start));
  },{snapshot:model.snapshot,clock:model.clock,start,code:model.code},{timeout:12000});
  // Terminal oil-drop events legitimately auto-pause before the usual interval.
  if(await play.getAttribute('aria-label')==='暂停')await play.click();
  await page.waitForFunction(()=>document.querySelector('[data-testid="fullscreen-controls"] [data-testid="btn-play-pause"]')?.getAttribute('aria-label')==='运行');
}
// A title can be visually ellipsized even when its surrounding stage passed.
// Read native line rectangles, not a screenshot bounding-box proxy.
async function verifyDirectPortraitTitle(page) {
  const result=await page.evaluate(()=>{
    const root=document.querySelector('[data-testid="fullscreen-title"]');
    if(!root||!root.firstElementChild||!root.lastElementChild)return null;
    const box=e=>{const r=e.getBoundingClientRect();return {left:r.left,top:r.top,right:r.right,bottom:r.bottom,width:r.width,height:r.height};};
    const panel=document.querySelector('[data-testid="fullscreen-formula"]');
    const measure=e=>{
      const range=document.createRange();range.selectNodeContents(e);
      const style=getComputedStyle(e);
      const lines=Array.from(range.getClientRects(),r=>({left:r.left,top:r.top,right:r.right,bottom:r.bottom,width:r.width,height:r.height})).filter(r=>r.width>0&&r.height>0);
      return {text:e.textContent,box:box(e),lines,clientWidth:e.clientWidth,scrollWidth:e.scrollWidth,clientHeight:e.clientHeight,scrollHeight:e.scrollHeight,fontSize:parseFloat(style.fontSize),whiteSpace:style.whiteSpace};
    };
    return {title:measure(root.firstElementChild),caption:measure(root.lastElementChild),formula:panel?box(panel):null,viewport:{width:innerWidth,height:innerHeight}};
  });
  assert.ok(result?.title.text?.trim()&&result.caption.text?.trim(),'missing actual presentation title/caption');
  assert.ok(result.title.fontSize>=24,'portrait title reduced instead of wrapped');
  for(const item of [result.title,result.caption]){
    assert.ok(item.lines.length>0&&item.scrollWidth<=item.clientWidth+1&&item.scrollHeight<=item.clientHeight+1,'clipped title/caption '+JSON.stringify(item));
    for(const line of item.lines){
      assert.ok(line.left>=item.box.left-1&&line.right<=item.box.right+1&&line.top>=-1&&line.bottom<=result.viewport.height+1&&line.right<=result.viewport.width+1,'title line outside visible lane '+JSON.stringify(line));
      const f=result.formula;
      if(f)assert.ok(line.right<=f.left-1||line.left>=f.right+1||line.bottom<=f.top-1||line.top>=f.bottom+1,'title overlaps formula '+JSON.stringify({line,formula:f}));
    }
  }
  return result;
}
async function verifyFormulaRows(page, selector, model, firstScreen=false) {
  const host=page.locator(selector);
  await host.locator('.pf-katex-row .katex-html, .pf-live-formula-markup .katex-html').first().waitFor({state:'attached'});
  const receipt=await host.evaluate(async h=>{
    await document.fonts.ready;
    await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);
    const outer=h.getBoundingClientRect();
    const values=h.querySelector('[data-testid="stage-formula-values"]');
    const rows=[...h.querySelectorAll('.pf-katex-row,.pf-live-formula-markup')].filter(r=>r.clientWidth>0).map(r=>{
      const k=r.querySelector('.katex'),ink=k?.querySelector('.katex-html');
      const range=document.createRange();if(ink)range.selectNodeContents(ink);
      const b=r.getBoundingClientRect(),rects=ink?[...range.getClientRects()].filter(x=>x.width>0&&x.height>0):[];
      return {latex:k?.querySelector('annotation')?.textContent??null,live:r.matches('.pf-live-formula-markup'),text:ink?.textContent??'',readout:!!r.closest('[data-testid="stage-formula-values"]'),clientWidth:r.clientWidth,scrollWidth:r.scrollWidth,fontSize:k?parseFloat(getComputedStyle(k).fontSize):0,error:!!r.querySelector('.katex-error'),inkLeft:rects.length?Math.min(...rects.map(x=>x.left))-b.left:null,inkRight:rects.length?Math.max(...rects.map(x=>x.right))-b.left:null,inkTop:rects.length?Math.min(...rects.map(x=>x.top)):null,inkBottom:rects.length?Math.max(...rects.map(x=>x.bottom)):null};
    });
    return {rows,card:{top:outer.top,bottom:outer.bottom,left:outer.left,right:outer.right,clientHeight:h.clientHeight,scrollHeight:h.scrollHeight},readouts:values?{clientHeight:values.clientHeight,scrollHeight:values.scrollHeight}:null,viewport:{width:innerWidth,height:innerHeight}};
  });
  const {rows,card,readouts,viewport}=receipt;
  assert.ok(rows.length>=(model==='M11'?3:1),'missing actual formula rows '+model);
  for(const r of rows){
    const reference=Math.min(viewport.width/1024,viewport.height/571);
    const min=firstScreen&&model==='M11'?(r.readout?16:22)*reference:['S02','N03'].includes(model)&&selector.includes('fullscreen-formula')&&viewport.width<500&&!r.readout?14:10.9;
    assert.ok((r.latex||(r.live&&r.text))&&!r.error&&r.fontSize>=min&&r.scrollWidth<=r.clientWidth+1&&r.inkLeft!==null&&r.inkRight!==null&&r.inkLeft>=-1&&r.inkRight<=r.clientWidth+1,model+' formula overflow or illegibility '+JSON.stringify(r));
    if(firstScreen)assert.ok(r.inkTop>=card.top-1&&r.inkBottom<=card.bottom+1,model+' ink outside first screen '+JSON.stringify({r,card}));
  }
  if(firstScreen){
    assert.ok(card.scrollHeight<=card.clientHeight+1&&card.top>=0&&card.bottom<=viewport.height+1,model+' first screen card scroll '+JSON.stringify(card));
    assert.ok(readouts&&readouts.scrollHeight<=readouts.clientHeight+1,model+' first screen readouts scroll '+JSON.stringify(readouts));
  }
  return receipt;
}
let browser, server;
try {
  const served = await startDistServer();
  server = served.server;
  browser = await launchBrowser();
  const models = modelFilter
    ? TARGET_MODELS.filter((m) => modelFilter.includes(m.code) || modelFilter.includes(m.id))
    : TARGET_MODELS;

  const activeViewports = vpFilter ? VIEWPORTS.filter((v) => vpFilter.includes(v.tag)) : VIEWPORTS;
  assert.ok(models.length&&activeViewports.length,'empty model/viewport selection');
  if(modelFilter)assert.ok(modelFilter.every(id=>models.some(m=>m.code===id||m.id===id)),'unknown requested model');
  if(explicitPresets)assert.ok(explicitPresets.every(id=>models.some(m=>m.presets.includes(id))),'unknown explicit preset');
  const selectedPresets=m=>explicitPresets?m.presets.filter(id=>explicitPresets.includes(id)):fullPresets?m.presets:[m.presets[0]];
  report.expectedRows=models.reduce((n,m)=>n+selectedPresets(m).length*activeViewports.length,0);
  assert.ok(report.expectedRows>0,'empty explicit preset matrix');
  for (const mod of models) {
    const presetList = selectedPresets(mod);
    for (const presetId of presetList) {
      for (const vp of activeViewports) {
        const row = { code: mod.code, model: mod.id, preset: presetId, viewport: vp.tag, theme: vp.theme, frames: {}, issues: [] };
        report.rows.push(row);
        const ctx = await browser.newContext({
          viewport: { width: vp.width, height: vp.height },
          deviceScaleFactor: vp.dpr,
          serviceWorkers: 'block',
          locale: 'zh-CN'
        });
        const page = await ctx.newPage();
        if(mod.code==='S02'&&presetId==='mhd-peak-power')await page.addInitScript(installMhdPaintProbe);
        if(['N03','S02'].includes(mod.code))await page.addInitScript(installNuclearPaintProbe);
        page.setDefaultTimeout(12000);
        page.on('pageerror', (e) => row.issues.push('pageerror:' + e.message));
        page.on('request', (r) => {
          if (/^https?:/.test(r.url()) && !r.url().startsWith(served.origin + '/')) {
            row.issues.push('external:' + r.url());
          }
        });
        try {
          const url = new URL('/PhysForge/', served.origin);
          url.searchParams.set('model', mod.id);
          await page.goto(url.href, { waitUntil: 'domcontentloaded', timeout: 18000 });
          await page.waitForFunction((id) => document.querySelector('[data-testid="app-shell"]')?.dataset.modelId === id, mod.id);
          if(await page.locator('html').getAttribute('data-theme')!==vp.theme){
            await page.getByTestId('btn-tools-menu').click();await page.getByTestId('btn-theme').click();
            await page.waitForFunction(t=>document.documentElement.dataset.theme===t,vp.theme);
            if(await page.getByTestId('tools-menu').isVisible())await page.getByTestId('btn-tools-menu').click();
          }
          assert.equal(await page.locator('html').getAttribute('data-theme'),vp.theme);
          const select=page.getByTestId('preset-select');
          if(!await select.isVisible()){
            await page.getByTestId('btn-tools-menu').click();await page.getByTestId('btn-tools-parameter-panel').click();
          }
          await select.waitFor({state:'visible'});
          await select.selectOption(presetId);
          assert.equal(await select.inputValue(),presetId);
          const actualOptions=await select.locator('option[value]:not([value=""])').evaluateAll(es=>es.map(e=>e.value));
          assert.deepEqual([...actualOptions].sort(),[...mod.presets].sort(),'stock preset inventory mismatch '+mod.code);
          row.selectedPreset=await select.inputValue();row.actualTheme=await page.locator('html').getAttribute('data-theme');
          if(['M11','S02','N03'].includes(mod.code))row.formulaStudio=await verifyFormulaRows(page,'[data-testid="right-control-panel"]',mod.code);
          if(vp.width<900)await page.getByTestId('btn-close-parameter-panel').click();
          const basePrefix = `${mod.code}_${presetId}_${vp.tag}`;
          row.frames.studio = await captureFrame(page, `${basePrefix}__studio`, vp.theme);
          if(mod.code==='S02'&&presetId==='mhd-peak-power')row.mhdStudio=verifyMhdPaint(row.frames.studio);
          const measured=['B5','C02','C03'].includes(mod.code);
          if(measured)row.measuredStudio=verifyMeasuredLane(row.frames.studio,mod.id);
          const batchA=Boolean(mod.snapshot);
          if(batchA){
            row.batchAStudio=batchAFrame(row.frames.studio,mod);
            if(mod.code==='M11')row.pendulumStudio=verifyPendulumFraming(row.frames.studio);
            if(mod.code==='N03')row.nuclearStudio=verifyFiniteFraming(row.frames.studio,'nuclearFraming');
            if(mod.code==='S02'){row.deviceStudio=verifyFiniteFraming(row.frames.studio,'deviceFraming');row.deviceStudioInk=verifyDeviceTeachingInk(row.frames.studio,row.deviceStudio);}
            assert.equal(row.batchAStudio.time,0,'selected preset is not at initial time');
            row.batchAStatic=mod.staticPresets?.includes(presetId)??false;
          }
          if(mod.code==='B5'){
            const v=JSON.parse(row.frames.studio.geom.dataset.odeView);
            assert.ok(v.ordinateScale>0&&Number.isFinite(v.ordinateScale));
            if(presetId==='harmonic-undamped'){
              assert.equal(v.ordinateScale,4);
              assert.ok(Math.abs((v.chartBounds.maxX-v.chartBounds.minX)/(v.chartBounds.maxY-v.chartBounds.minY)-1)<1e-9);
            }else if(presetId==='kepler-elliptical-orbit')assert.equal(v.ordinateScale,1);
          }

          if (vp.tag === '1920x1080' && (presetId === mod.presets[0] || ['N03','S02'].includes(mod.code))) {
            const canvasBox = row.frames.studio.geom.canvas;
            const cx = canvasBox.x + canvasBox.w * 0.45;
            const cy = canvasBox.y + canvasBox.h * 0.45;
            await page.mouse.move(cx, cy);
            // The stage dispatches left-button hits to physical handles.
            // Middle-button pan selects the camera path, not a mass/angle/voltage
            // parameter. Preserve original preset data through the entire audit.
            await page.mouse.down({button:'middle'});
            await page.mouse.move(cx + 42, cy - 28, { steps: 4 });
            await page.mouse.up({button:'middle'});
            if(batchA){
              row.frames.manualPan=await captureFrame(page,`${basePrefix}__manual_pan`,vp.theme);
              if(mod.code==='N03'){const pan=verifyFiniteFraming(row.frames.manualPan,'nuclearFraming',false);assert.ok(Math.abs(pan.offsetX-row.nuclearStudio.offsetX)>20,'N03 pan unchanged');}
              if(mod.code==='S02'){const pan=verifyFiniteFraming(row.frames.manualPan,'deviceFraming',false);assert.ok(Math.abs(pan.offsetX-row.deviceStudio.offsetX)>20,'S02 pan unchanged');}
              assertBatchAState(row.frames.studio,row.frames.manualPan,mod,'pan modified a physical parameter/state');
              row.manualPanGeometry={before:row.frames.studio.metrics.fgBboxCss,after:row.frames.manualPan.metrics.fgBboxCss};
              if(mod.code==='M11'){
                const a=row.manualPanGeometry.before,b=row.manualPanGeometry.after;
                assert.ok(a&&b&&Math.max(Math.abs(a.left-b.left),Math.abs(a.right-b.right),Math.abs(a.top-b.top),Math.abs(a.bottom-b.bottom))>10,'M11 camera pan did not move foreground');
              }
            }
            await page.mouse.wheel(0, -180);
            await page.waitForTimeout(120);
            const zoomAfter = await page.evaluate(() => document.querySelector('[data-testid="viewport-zoom-badge"]')?.textContent ?? null);
            assert.ok(zoomAfter && zoomAfter !== '100%', `${mod.code} camera zoom was overridden or ignored: ${zoomAfter}`);
            row.interactive = { zoomAfterManualWheel: zoomAfter };
            if(batchA)assertBatchAState(row.frames.studio,await currentBatchA(page,mod),mod,'wheel zoom modified physical state');
            const resetViewBtn = page.getByTestId('btn-reset-view');
            if(measured){
              const manual=JSON.parse(await page.getByTestId('simulation-canvas').getAttribute('data-reference-lane'));
              assert.equal(manual.automatic,false,'manual camera ownership lost');
              assert.ok(manual.scale>0&&manual.scale!==row.measuredStudio.scale,'manual scale unchanged');
              assert.ok(await resetViewBtn.isVisible(),'reset view control missing');
            }
            if(['N03','S02'].includes(mod.code))await resetViewBtn.waitFor({state:'visible'});
            if (await resetViewBtn.isVisible()) {
              await resetViewBtn.click();
              await page.waitForTimeout(80);
            }
            if(batchA)assertBatchAState(row.frames.studio,await currentBatchA(page,mod),mod,'view reset modified physical state');
            if(['N03','S02'].includes(mod.code)){
              const key=mod.code==='N03'?'nuclearFraming':'deviceFraming';
              await page.waitForFunction(key=>JSON.parse(document.querySelector('[data-testid=simulation-canvas]')?.dataset[key]??'null')?.automatic===true,key);
              const restored=await currentBatchA(page,mod);const f=JSON.parse(restored.geom.dataset[key]);
              const initial=mod.code==='N03'?row.nuclearStudio:row.deviceStudio;
              assert.ok(Math.abs(f.scale-initial.scale)<1e-8&&Math.abs(f.offsetX-initial.offsetX)<1&&Math.abs(f.offsetY-initial.offsetY)<1,'reset did not restore fitted camera');
              row.manualResetFraming=f;
            }
          }

          if (true) {
            const fsBtn = page.getByTestId('btn-fullscreen-speech');
            if(measured||batchA)await fsBtn.waitFor({state:'visible'});
            if (await fsBtn.isVisible()) {
              await fsBtn.click();
              await page.getByTestId('btn-exit-fullscreen-speech').waitFor({ state: 'visible' });
              if(mod.code==='S02'){
                await page.getByTestId('fullscreen-formula').getByTestId('live-formula-card').waitFor({state:'visible'});
                await page.getByTestId('live-formula-card').locator('.pf-live-formula-markup .katex-html').first().waitFor({state:'attached'});
                if(vp.tag==='390x844')await page.waitForFunction(()=>{
                  const c=document.querySelector('[data-testid="simulation-canvas"]'),p=document.querySelector('[data-testid="fullscreen-formula"]');
                  if(!c||!p)return false;
                  const d=JSON.parse(c.dataset.deviceFraming??'null');
                  const box=c.getBoundingClientRect();
                  return d?.readout&&d.readout.top>=(p.getBoundingClientRect().bottom-box.top)*d.height/box.height+8;
                },null,{timeout:4000});
              }
              row.frames.fullscreen = await captureFrame(page, `${basePrefix}__fullscreen`, vp.theme);
              if(mod.code==='S02'&&presetId==='mhd-peak-power')row.mhdFullscreen=verifyMhdPaint(row.frames.fullscreen);
              if(vp.tag==="390x844"&&["M11","N03","S02"].includes(mod.code))row.titleReadability=await verifyDirectPortraitTitle(page);
              if(['M11','S02','N03'].includes(mod.code))row.formulaFullscreen=await verifyFormulaRows(page,'[data-testid="fullscreen-formula"]',mod.code,mod.code!=='N03'&&vp.width>=1000&&vp.height>=500);
              if(mod.code==='S02'&&presetId.startsWith('cyclotron')){
                const tokens=await page.getByTestId('fullscreen-formula').locator('.pf-live-var[data-param], .pf-live-var [data-param]').evaluateAll(es=>es.map(e=>e.getAttribute('data-param')));
                for(const key of ['bFieldT','cyclotronRadiusM','cyclotronVoltageV'])assert.ok(tokens.includes(key),'missing interactive cyclotron parameter '+key);
                row.cyclotronLiveTokens=tokens;
              }
              if(measured){
                row.measuredFullscreen=verifyMeasuredLane(row.frames.fullscreen,mod.id);
                assert.equal(row.measuredFullscreen.t,row.measuredStudio.t,'fullscreen changed paused physical time');
                if(mod.code==='B5')assert.deepEqual(row.measuredFullscreen.physics,row.measuredStudio.physics);
              }
              if(batchA){
                row.batchAFullscreen=batchAFrame(row.frames.fullscreen,mod);
                if(mod.code==='M11')row.pendulumFull=verifyPendulumFraming(row.frames.fullscreen);
                if(mod.code==='N03')row.nuclearFull=verifyFiniteFraming(row.frames.fullscreen,'nuclearFraming');
                if(mod.code==='S02'){row.deviceFull=verifyDeviceChrome(row.frames.fullscreen);row.deviceFullInk=verifyDeviceTeachingInk(row.frames.fullscreen,row.deviceFull.framing);}
                assert.equal(row.batchAFullscreen.time,row.batchAStudio.time,'fullscreen reset physical/demo clock');
                assertBatchAState(row.frames.studio,row.frames.fullscreen,mod,'fullscreen modified physical state');
              }
              if(batchA&&!row.batchAStatic&&vp.tag==='1920x1080'){
                await batchAPlay(page,row,mod);
                row.frames.fullscreenLate=await captureFrame(page,`${basePrefix}__fullscreen_late`,vp.theme);
                if(mod.code==='S02'&&presetId==='mhd-peak-power')row.mhdLate=verifyMhdPaint(row.frames.fullscreenLate);
                if(['M11','S02','N03'].includes(mod.code))row.formulaLate=await verifyFormulaRows(page,'[data-testid="fullscreen-formula"]',mod.code,mod.code!=='N03'&&vp.width>=1000&&vp.height>=500);
                row.batchALate=batchAFrame(row.frames.fullscreenLate,mod);
                if(mod.code==='M11')row.pendulumLate=verifyPendulumFraming(row.frames.fullscreenLate);
                if(mod.code==='N03')row.nuclearLate=verifyFiniteFraming(row.frames.fullscreenLate,'nuclearFraming');
                if(mod.code==='S02'){row.deviceLate=verifyDeviceChrome(row.frames.fullscreenLate);row.deviceLateInk=verifyDeviceTeachingInk(row.frames.fullscreenLate,row.deviceLate.framing);}
                assert.ok(row.batchALate.time>row.batchAFullscreen.time,'rendered clock did not advance');
                await page.waitForTimeout(180);
                const paused=JSON.parse(await page.getByTestId('simulation-canvas').getAttribute('data-'+mod.snapshot.replace(/[A-Z]/g,c=>'-'+c.toLowerCase())));
                assert.equal(paused[mod.clock],row.batchALate.time,'rendered clock advanced while paused');
                assertBatchAState(row.frames.fullscreenLate,await currentBatchA(page,mod),mod,'paused physical state changed');
              }else if(measured&&vp.tag==='1920x1080'&&row.measuredFullscreen.mode!=='minkowski-relativity'){
                const playBtn=page.getByTestId('fullscreen-controls').getByTestId('btn-play-pause');
                await playBtn.waitFor({state:'visible'});assert.ok(await playBtn.isEnabled(),'dynamic preset play disabled');
                await playBtn.click();
                await page.waitForFunction(t=>JSON.parse(document.querySelector('[data-testid="simulation-canvas"]')?.dataset.referenceLane??'null')?.t>t+.18,row.measuredFullscreen.t,{timeout:12000});
                await playBtn.click();
                row.frames.fullscreenLate=await captureFrame(page,`${basePrefix}__fullscreen_late`,vp.theme);
                row.measuredLate=verifyMeasuredLane(row.frames.fullscreenLate,mod.id);
                assert.ok(row.measuredLate.t>row.measuredFullscreen.t+.18,'physical time did not advance');
                await page.waitForTimeout(180);
                const paused=JSON.parse(await page.getByTestId('simulation-canvas').getAttribute('data-reference-lane'));
                assert.equal(paused.t,row.measuredLate.t,'physical time advanced after pause');
              }else if (!measured && mod.evolving && vp.tag === '1920x1080') {
                const playBtn = page.getByTestId('fullscreen-controls').getByTestId('btn-play-pause');
                if ((await playBtn.isVisible()) && (await playBtn.isEnabled())) {
                  await playBtn.click();
                  await page.waitForTimeout(900);
                  await playBtn.click();
                  row.frames.fullscreenLate = await captureFrame(page, `${basePrefix}__fullscreen_late`, vp.theme);
                }
              }
              await page.getByTestId('btn-exit-fullscreen-speech').click();
              if(batchA){
                row.frames.studioReturn=await captureFrame(page,`${basePrefix}__studio_return`,vp.theme);
                row.batchAReturn=batchAFrame(row.frames.studioReturn,mod);
                if(mod.code==='N03')row.nuclearReturn=verifyFiniteFraming(row.frames.studioReturn,'nuclearFraming');
                if(mod.code==='S02')row.deviceReturn=verifyFiniteFraming(row.frames.studioReturn,'deviceFraming');
                assert.equal(row.batchAReturn.time,(row.batchALate??row.batchAFullscreen).time,'return reset rendered clock');
                assertBatchAState(row.frames.fullscreenLate??row.frames.fullscreen,row.frames.studioReturn,mod,'exit fullscreen modified physical state');
              }
              if(measured){
                row.frames.studioReturn=await captureFrame(page,`${basePrefix}__studio_return`,vp.theme);
                row.measuredReturn=verifyMeasuredLane(row.frames.studioReturn,mod.id);
                assert.equal(row.measuredReturn.t,(row.measuredLate??row.measuredFullscreen).t,'exit fullscreen changed paused physical time');
                if(mod.code==='B5')assert.deepEqual(row.measuredReturn.physics,(row.measuredLate??row.measuredFullscreen).physics);
              }
            }
          }
        } catch (err) {
          row.issues.push(String(err));
        } finally {
          await ctx.close();
          writeReport();
          console.log('AUDIT_ROW', JSON.stringify({
            code: row.code,
            preset: row.preset,
            vp: row.viewport,
            studioOcc: row.frames.studio?.metrics ? { x: row.frames.studio.metrics.occupancyX, y: row.frames.studio.metrics.occupancyY, area: row.frames.studio.metrics.occupancyArea } : null,
            fsOcc: row.frames.fullscreen?.metrics ? { x: row.frames.fullscreen.metrics.occupancyX, y: row.frames.fullscreen.metrics.occupancyY, area: row.frames.fullscreen.metrics.occupancyArea } : null,
            issues: row.issues
          }));
        }
      }
    }
  }
} catch (err) {
  report.errors.push(String(err));
} finally {
  if (browser) await browser.close();
  if (server) await new Promise((r) => server.close(r));
  writeReport();
}
if(report.rows.length!==report.expectedRows)report.errors.push('row count mismatch '+report.rows.length+'/'+report.expectedRows);
writeReport();
if (report.errors.length || report.rows.some((r) => r.issues.length > 0)) {
  process.exitCode = 1;
}
