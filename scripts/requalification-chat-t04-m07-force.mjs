import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { startDistServer, launchBrowser, selectPreset } from './visual-audit.mjs';

const installPaint = () => {
  const proto = CanvasRenderingContext2D.prototype;
  const paints = new WeakMap();
  const isCanvas = c => c?.dataset?.testid === 'simulation-canvas';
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
          paints.set(c, { texts: [], strokeCount: 0, fillCount: 0 });
        }
        const p = paints.get(c);
        if (p) {
          if (op === 'stroke') p.strokeCount += 1;
          if (op === 'fill') p.fillCount += 1;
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
              ...box([
                point(x - leftOff, y - asc),
                point(x + rightOff, y - asc),
                point(x - leftOff, y + desc),
                point(x + rightOff, y + desc)
              ])
            });
          }
        }
      }
      return original.apply(this, a);
    };
  }
  window.pfM07Peek = () => {
    const c = document.querySelector('[data-testid=simulation-canvas]');
    if (!c || !c.dataset.turntableRendered || !paints.has(c)) return null;
    const b = c.getBoundingClientRect();
    const p = paints.get(c);
    const overlays = Array.from(
      document.querySelectorAll('[data-testid=fullscreen-title],[data-testid=fullscreen-formula],[data-testid=fullscreen-controls],[data-testid=right-control-panel],[data-testid=floating-scope-dock]')
    )
      .filter(n => n.getClientRects().length)
      .map(n => {
        const q = n.getBoundingClientRect();
        return { id: n.dataset.testid, l: q.left - b.left, r: q.right - b.left, u: q.top - b.top, b: q.bottom - b.top };
      });
    return {
      state: JSON.parse(c.dataset.turntableRendered),
      view: JSON.parse(c.dataset.turntableViewport),
      auto: c.dataset.turntableAutoFit,
      paint: p,
      overlays,
      css: [b.width, b.height],
      viewport: [innerWidth, innerHeight],
      theme: document.documentElement.dataset.theme,
      wallMs: performance.now()
    };
  };
};

const G = 9.8;
const near = (a, b, tol, msg) => assert.ok(Number.isFinite(a) && Math.abs(a - b) <= tol, `${msg}: ${JSON.stringify({ a, b, tol })}`);
const relNear = (a, b, rel = 2e-7, msg = 'relNear') => near(a, b, rel * Math.max(1, Math.abs(b)), msg);

const expectedStatic = (w, mu, m) => {
  const f = [mu * G * m.A, mu * G * m.B];
  const k = [m.A * m.a * w * w, m.B * m.b * w * w];
  const lo = Math.max(0, k[0] - f[0], k[1] - f[1]);
  const hi = Math.min(k[0] + f[0], k[1] + f[1]);
  const D = m.B * m.b - m.A * m.a;
  return { lo, hi, D, f, k, ok: lo <= hi };
};

const checkCone = (s, omega, L = 1.5) => {
  const rotating = omega > Math.sqrt(G / L);
  const c = rotating ? G / (L * omega * omega) : 1;
  const r = L * Math.sqrt(1 - c * c);
  const phi = rotating ? omega * s.t : 0;
  near(s.xA, r * Math.cos(phi), 1e-8, 'cone xA');
  near(s.yA, 1.1 - L * c, 1e-8, 'cone yA');
  near(s.vxA, -r * omega * Math.sin(phi), 1e-8, 'cone vxA');
  near(s.vyA, 0, 1e-8, 'cone vyA');
  near(s.rA, r, 1e-8, 'cone rA');
  near(s.ropeLength, L, 1e-8, 'cone L');
  near(s.phaseRad, phi, 1e-8, 'cone phi');
  near(s.coneTensionY, G, 1e-8, 'cone Ty');
  near(s.tensionN, rotating ? L * omega * omega : G, 1e-8, 'cone T');
  near(s.kineticEnergy, 0.5 * (omega * r) ** 2, 1e-8, 'cone KE');
  near(s.energyResidual, 0, 1e-9, 'cone residual');
  assert.equal(s.rotatingCone, Number(rotating));
  if (rotating) {
    near(s.period, (2 * Math.PI) / omega, 1e-8, 'cone period');
    near((s.tensionN * r) / L, omega * omega * r, 1e-8, 'cone centripetal');
  } else {
    assert.ok(!('period' in s));
  }
};

const cases = {
  'turntable-friction-flip': { mode: 'turntable-dual', m: { A: 1, B: 2, a: 0.6, b: 1.5 }, omega: 1.7, sweep: [1.3, 1.5, 1.6, 1.9, 2.0] },
  'turntable-breakout': { mode: 'turntable-dual', m: { A: 1, B: 2, a: 0.6, b: 1.5 }, omega: 3.2, breakout: true },
  'conical-pendulum-steady': { mode: 'conical-pendulum', omega: 3.6, L: 1.5, steadyCone: true },
  'turntable-a-dominant': { mode: 'turntable-dual', m: { A: 5, B: 0.5, a: 1.2, b: 1.5 }, omega: 1.72, sweep: [1.3, 1.6, 1.7, 1.8] },
  'turntable-balanced': { mode: 'turntable-dual', m: { A: 2.5, B: 1, a: 0.6, b: 1.5 }, omega: 4.0, sweep: [0, 2, 4, 6] },
  'conical-pendulum-rest': { mode: 'conical-pendulum', omega: 1.0, L: 1.5, restCone: true }
};


const id=process.argv[2],spec=cases[id];assert.ok(spec);
const candidate=process.env.PF_PRODUCT_SHA??execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim();
const dist='apps/web/dist',out='artifacts/chat-t04-m07-force/'+id;fs.mkdirSync(out,{recursive:true});
const hash=b=>createHash('sha256').update(b).digest('hex');
const build=JSON.parse(fs.readFileSync(dist+'/t02-build-provenance.json','utf8'));
const walk=p=>fs.readdirSync(p,{withFileTypes:true}).sort((a,b)=>a.name<b.name?-1:a.name>b.name?1:0).flatMap(e=>{const f=path.join(p,e.name);return e.isDirectory()?walk(f):e.name==='t02-build-provenance.json'?[]:[[path.relative(dist,f),hash(fs.readFileSync(f))]]});
assert.equal(build.source,candidate);assert.equal(build.distSha256,hash(JSON.stringify(walk(dist))));assert.equal(build.indexSha256,hash(fs.readFileSync(dist+'/index.html')));
const report={id,candidate,testSource:execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),build,photos:{},checks:[],errors:[],outside:[],status:'NOT_SIGNED'};
const {server,origin}=await startDistServer();let browser,context,page;
const overlaps=(a,b)=>Math.min(a.r,b.r)-Math.max(a.l,b.l)>2&&Math.min(a.b,b.b)-Math.max(a.u,b.u)>2;
const numeric=q=>/^(mg|T|T \(投影\)|T_A|T_B|f_A|f_B|F合 \(投影\)) = /.test(q.t);
try{
 browser=await launchBrowser();context=await browser.newContext({viewport:{width:1280,height:720},locale:'zh-CN',serviceWorkers:'block'});await context.addInitScript(installPaint);page=await context.newPage();
 page.on('pageerror',e=>report.errors.push(e.message));page.on('request',req=>{if(/^https?:/.test(req.url())&&!req.url().startsWith(origin+'/'))report.outside.push(req.url())});
 await page.goto(origin+'/PhysForge/?model=mech-conical-turntable');await page.getByTestId('preset-select').waitFor();
 await selectPreset(page,id,true);
 const settle=()=>page.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame)});
 const peek=()=>page.evaluate(()=>window.pfM07Peek());await settle();
 const visible=id=>page.locator('[data-testid="'+id+'"]:visible');
 const forceLayer=page.getByRole('checkbox',{name:'实际受力矢量（同力标尺）',exact:true});
 const setNative=async on=>{if(!await forceLayer.isVisible())await page.getByText('更多参数与图层',{exact:false}).first().click();await forceLayer.waitFor({state:'visible',timeout:5000});await forceLayer.setChecked(on,{timeout:5000});await settle()};
 const enter=async()=>{await page.getByTestId('btn-fullscreen-speech').click();await settle()};
 const exit=async()=>{await page.getByTestId('btn-exit-fullscreen-speech').click();await settle()};
 const setFbd=async on=>{const e=page.getByTestId('btn-stage-fbd');if((await e.getAttribute('aria-pressed'))!==String(on))await e.click();await settle();assert.equal(await e.getAttribute('aria-pressed'),String(on))};
 const theme=async target=>{if(await page.locator('html').getAttribute('data-theme')===target)return;const m=page.getByTestId('btn-tools-menu');if(!await page.getByTestId('tools-menu').isVisible())await m.click();await page.getByTestId('btn-theme').click();await page.waitForFunction(t=>document.documentElement.dataset.theme===t,target);if(await page.getByTestId('tools-menu').isVisible())await m.click();await settle()};
 const check=async(name,frozen,expected)=>{
  const p=await peek();assert.deepEqual(p.state,frozen);
  const issues=[];for(const q of p.paint.texts){if(q.l<0||q.u<0||q.r>p.css[0]||q.b>p.css[1])issues.push([q.t,'clip']);for(const o of p.overlays)if(overlaps(q,o))issues.push([q.t,o.id])}
  for(let i=0;i<p.paint.texts.length;i++)for(let j=i+1;j<p.paint.texts.length;j++)if(overlaps(p.paint.texts[i],p.paint.texts[j]))issues.push([p.paint.texts[i].t,p.paint.texts[j].t]);
  const file=name+'.png';report.photos[file]=hash(await page.screenshot({path:out+'/'+file}));
  const f=p.paint.texts.filter(numeric);report.checks.push({name,state:p.state,view:p.view,labels:f,issues,file});
  assert.equal(issues.length,0,name+' label obstruction '+JSON.stringify(issues));
  if(expected){
   const values={};for(const q of f){const [key,value]=q.t.split(' = ');assert.ok(!(key in values),'duplicate '+key);values[key]=parseFloat(value)}
   assert.deepEqual(Object.keys(values).sort(),Object.keys(expected).sort(),name+' wrong actual force count');
   for(const [key,v] of Object.entries(expected))near(values[key],v,.005001,name+' '+key);
   assert.ok(!p.paint.texts.some(q=>/^(mg|T_A|T_B|f_A|f_B|F合 \(投影\))$/.test(q.t)),'duplicate native labels');
  }else assert.equal(f.length,0,'numeric FBD stayed visible when disabled');
  if(spec.restCone){
   const q=p.paint.texts.find(q=>/^L=/.test(q.t));assert.ok(q,'length handle caption absent');
   const v=p.view,ppm=.24*Math.min(v.width,v.height)*v.scale,bx=.45*v.width+v.offsetX+frozen.xA*ppm,by=.5*v.height+v.offsetY-frozen.yA*ppm;
   const r=Math.max(7,.065*frozen.ropeLength*ppm);
   assert.ok(q.l>=bx+r+7||q.r<=bx-r-7||q.u>=by+r+7||q.b<=by-r-7,'handle caption touches actual bob');
  }
 };
 if(!spec.restCone){await visible('btn-play-pause').click();await page.waitForFunction(t=>window.pfM07Peek()?.state.t>=t,spec.breakout?.45:spec.steadyCone?.61:.6,{timeout:12000});await visible('btn-play-pause').click();await settle()}
 const frozen=(await peek()).state;
 const mags=spec.mode==='conical-pendulum'?{'mg':9.8,[frozen.rotatingCone?'T (投影)':'T']:Math.hypot(frozen.tensionN*frozen.xA/frozen.ropeLength,frozen.coneTensionY),'F合 (投影)':Math.hypot(frozen.tensionN*frozen.xA/frozen.ropeLength,frozen.coneTensionY-9.8)}:{f_A:frozen.frictionAMagnitude,f_B:frozen.frictionBMagnitude,T_A:frozen.tensionN,T_B:frozen.tensionN};
 // Independent magnitudes from rendered physical observables. A zero vector
 // has no arrow. The stock chosen phases have no nonzero subpixel arrows.
 const expected=Object.fromEntries(Object.entries(mags).filter(([,v])=>v>1e-8));
 if(spec.steadyCone){near(frozen.tensionN,spec.L*spec.omega**2,1e-9,'actual 3D tension');assert.ok(mags['T (投影)']<frozen.tensionN-.1,'test must exercise different projection and full magnitude');}
 for(const t of ['chalkboard','projector']){
  await theme(t);await setNative(true);await enter();await setFbd(true);await check(t+'-both',frozen,expected);await setFbd(false);await check(t+'-native',frozen,null);await exit();
  await setNative(false);await enter();await setFbd(true);await check(t+'-fbd-only',frozen,expected);await setFbd(false);await check(t+'-neither',frozen,null);await exit();
 }
 await setNative(true);assert.deepEqual((await peek()).state,frozen);
 assert.deepEqual(report.errors,[]);assert.deepEqual(report.outside,[]);report.status='FOCUSED_FORCE_OWNERSHIP_PASS_NOT_STRICT_SIGNED';
}finally{fs.writeFileSync(out+'/report.json',JSON.stringify(report,null,2)+'\n');await context?.close();await browser?.close();await new Promise(resolve=>server.close(resolve))}
