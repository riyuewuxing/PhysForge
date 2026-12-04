import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { launchBrowser, startDistServer, selectPreset } from './visual-audit.mjs';

const out='artifacts/dot-s04-native';
const dist='apps/web/dist';
const wanted='4a9e658a3f19f54e679f04ec32f623d51cf43935';
const stamp=JSON.parse(fs.readFileSync(dist+'/t02-build-provenance.json','utf8'));
const hash=b=>createHash('sha256').update(b).digest('hex');
const walk=d=>fs.readdirSync(d,{withFileTypes:true}).sort((a,b)=>a.name<b.name?-1:a.name>b.name?1:0).flatMap(e=>{
  const f=path.join(d,e.name);return e.isDirectory()?walk(f):e.name==='t02-build-provenance.json'?[]:[[path.relative(dist,f),hash(fs.readFileSync(f))]];
});
assert.equal(stamp.source,wanted);assert.equal(stamp.distSha256,hash(JSON.stringify(walk(dist))));
assert.equal(stamp.indexSha256,hash(fs.readFileSync(dist+'/index.html')));
fs.mkdirSync(out,{recursive:true});
const report={scope:'one educational local two-body trailing pass; not model/flight/strict signoff',preset:'slingshot-trailing-speedup',testSource:execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),stamp,photos:{},pageErrors:[],outside:[],status:'NOT_SCORED'};
const {server,origin}=await startDistServer();
let browser,context,page;
try {
  browser=await launchBrowser();report.browser=browser.version();
  context=await browser.newContext({viewport:{width:1280,height:720},locale:'zh-CN',serviceWorkers:'block',recordVideo:{dir:out+'/video',size:{width:1280,height:720}}});
  await context.addInitScript(()=>{
    const p=CanvasRenderingContext2D.prototype, paints=new WeakMap(),trace=new WeakMap();
    for(const op of ['beginPath','moveTo','lineTo','stroke','fillText','fillRect']){
      const f=p[op];p[op]=function(...a){
        const c=this.canvas;
        if(c?.dataset?.testid==='simulation-canvas'){
          const d=this.getTransform(),b=c.getBoundingClientRect();
          const xy=(x,y)=>[(d.a*x+d.c*y+d.e)*b.width/c.width,(d.b*x+d.d*y+d.f)*b.height/c.height];
          if(op==='fillRect'&&a[0]===0&&a[1]===0&&Math.abs(a[2]*d.a-c.width)<2&&Math.abs(a[3]*d.d-c.height)<2)paints.set(c,{trail:null,labels:[]});
          if(op==='beginPath')trace.set(this,[]);
          if(op==='moveTo'||op==='lineTo')trace.get(this)?.push(xy(a[0],a[1]));
          const z=paints.get(c);
          if(z&&op==='stroke'&&String(this.strokeStyle).toLowerCase()==='#38bdf8'&&trace.get(this)?.length>2) {
            const s=trace.get(this);z.trail={n:s.length,start:s[0],tip:s.at(-1),total:s.slice(1).reduce((n,q,i)=>n+Math.hypot(q[0]-s[i][0],q[1]-s[i][1]),0)};
          }
          if(z&&op==='fillText')z.labels.push(String(a[0]));
        }
        return f.apply(this,a);
      }
    }
    let active=false;const a=[];window.pfS04Begin=()=>{active=true};window.pfS04Witness=a;
    window.pfS04Read=()=>{
      const c=document.querySelector('[data-testid=simulation-canvas]');
      if(!c?.dataset.orbitCompareRendered||!c.dataset.orbitCompareViewport)return null;
      return {s:JSON.parse(c.dataset.orbitCompareRendered),v:JSON.parse(c.dataset.orbitCompareViewport),p:paints.get(c)??null,ms:performance.now()};
    };
    const tick=()=>{if(active&&a.length<1700){const r=window.pfS04Read();if(r&&(!a.length||r.s.t>a.at(-1).s.t))a.push(r)} requestAnimationFrame(tick);};requestAnimationFrame(tick);
  });
  page=await context.newPage();
  page.on('pageerror',e=>report.pageErrors.push(e.message));
  page.on('request',q=>{if(/^https?:/.test(q.url())&&!q.url().startsWith(origin+'/'))report.outside.push(q.url())});
  await page.goto(origin+'/PhysForge/?model=stse-gravity-assist-rendezvous');
  await selectPreset(page,report.preset,true);
  await page.getByTestId('btn-tools-menu').click();
  await page.getByTestId('select-reference-frame').selectOption('planet-frame');
  await page.keyboard.press('Escape');
  const settle=()=>page.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame)});
  await settle();
  const read=()=>page.evaluate(()=>window.pfS04Read());
  const photo=async (n)=>{const file=n+'.png';report.photos[file]=hash(await page.screenshot({path:out+'/'+file}));};
  await photo('workbench-initial');
  const wb=await read();assert.equal(wb.s.t,0);
  await page.getByTestId('btn-fullscreen-speech').click();await settle();
  const initial=await read();assert.equal(initial.s.t,0);assert.equal(initial.s.observationFrame,'planet-frame');
  await photo('fullscreen-held-initial');
  await page.evaluate(()=>window.pfS04Begin());
  const play=page.locator('[data-testid="btn-play-pause"]:visible');
  await play.click();
  await page.waitForFunction(()=>window.pfS04Read()?.s.t>=11.1,null,{timeout:28000});
  await play.click();await settle();
  const f=await read();await photo('fullscreen-held-departure');
  await page.waitForTimeout(350);
  const held=await read();assert.deepEqual(held.s,f.s);
  const shots=await page.evaluate(()=>window.pfS04Witness);
  fs.writeFileSync(out+'/trace.json',JSON.stringify(shots));
  assert.ok(shots.length>100);
  const active=shots.filter(z=>z.s.t>=0.2);
  const maxDelta=Math.max(...active.slice(1).map((r,i)=>r.s.t-active[i].s.t));
  assert.ok(maxDelta<0.18,'timeline resolution was too sparse');
  assert.ok(active.every(z=>z.s.trailStart===0&&z.s.trailCount<=420&&z.p?.trail?.n>=3&&z.p.trail.total>0),'rendered track missing, reset, or overfull');
  const m=Math.min(...active.map(x=>x.s.relativeRadius));const nearPass=active.find(x=>x.s.relativeRadius===m);
  assert.ok(nearPass.s.t>0.6&&nearPass.s.t<f.s.t-1&&f.s.relativeRadius>m+0.4,'bounded flyby does not have a resolved approach and departure');
  assert.ok(f.s.planetFrameSpeedRelErr<1e-5&&f.s.deltaHelioEnergy>0.05,'archived physical invariants must hold');
  assert.ok(active.every(x=>x.p.labels.some(s=>s.includes('探测器'))&&x.p.labels.some(s=>s.includes('行星'))),'painted essential labels vanished');
  await page.getByTestId('btn-exit-fullscreen-speech').click();await settle();
  const back=await read();assert.equal(f.s.t,back.s.t);assert.equal(f.s.posX,back.s.posX);assert.equal(f.s.posY,back.s.posY);await photo('workbench-return');
  assert.deepEqual(report.pageErrors,[]);assert.deepEqual(report.outside,[]);
  const recording=page.video();await context.close();context=null;
  const fpath=await recording.path();const timings=JSON.parse(execFileSync('ffprobe',['-v','error','-select_streams','v:0','-show_entries','frame=best_effort_timestamp_time','-of','json',fpath],{encoding:'utf8'})).frames.map(q=>Number(q.best_effort_timestamp_time));
  assert.ok(timings.length>150&&timings.every((x,i)=>i===0||x>timings[i-1]));
  report.continuity={sampleCount:active.length,firstTime:active[0].s.t,lastTime:active.at(-1).s.t,maxDelta,nearPass:nearPass.s,departure:f.s,
    media:{path:path.relative(out,fpath),sha256:hash(fs.readFileSync(fpath)),count:timings.length,maxPresentationGap:Math.max(...timings.slice(1).map((x,i)=>x-timings[i]))}};
  report.status='NATIVE_CONTINUOUS_TRAILING_ONLY_NOT_STRICT';
} finally {
  fs.writeFileSync(out+'/report.json',JSON.stringify(report,null,2)+'\n');
  await context?.close();await browser?.close();await new Promise(resolve=>server.close(resolve));
}
