import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync, execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { launchBrowser, startDistServer, selectPreset } from './visual-audit.mjs';

// One non-duplicative, benign N02 Bohr teaching-stock viewport/ownership gate.
// No Rutherford mode, particle-source/device, physical apparatus, or parameter edit.
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const MODEL = 'modern-rutherford-bohr';
const PRESET = 'bohr-photon-vs-electron-excitation';
const BASE = '810ee5a5f60edc39f12dac731a6e987c17732a9d'; // canonical R528
const VIEWPORTS = [[1024,768],[1280,720],[1920,1080],[3840,2160]];
const OUTPUT = path.resolve(ROOT, 'artifacts/dot-direct-n02-photon-responsive-owner-r528');
const PINS = [
  ['simulations/modern-rutherford-bohr/plugin.ts','47a64d92f9deec3aaeadbe28e27a30d0a08d583f'],
  ['simulations/modern-rutherford-bohr/presets.ts','04170d8ab5952e7c70d4f5a4ca67b8c21fea7025'],
  ['simulations/modern-rutherford-bohr/sceneGeometry.ts','c8ce65915553539ea1f5c938cb3b5ddb8274bef5'],
  ['apps/web/src/components/DirectScalarControls.tsx','ecaa74fd710cc2bfd2ca9d33a8425302ed532eb8'],
  ['apps/web/src/components/SimulationStage.tsx','43f77395234a3bdb571c3477398b4ff2d3c4c285'],
  ['apps/singlefile-exporter/src/SingleFileApp.tsx','de6afde3a90260d9d6d403c7b61e6f9c2735fc1e'],
  ['apps/singlefile-exporter/export.mjs','0e8099e5bec793ccf75c72a2d57f983a6eec17bc'],
  ['scripts/visual-audit.mjs','d16be8bfe52288d66dd30804c570b8ebee7d2c45']
];
const GROUPS = ['n02-bohr-emission','n02-bohr-probe-kind'];
const hash = b => createHash('sha256').update(b).digest('hex');
const source = process.env.GITHUB_SHA || execFileSync('git',['rev-parse','HEAD'],{cwd:ROOT,encoding:'utf8'}).trim();
assert.match(source,/^[0-9a-f]{40}$/i,'runner must identify exact source commit');
function blobSha(file) {
  return execFileSync('git',['rev-parse','HEAD:'+file],{cwd:ROOT,encoding:'utf8'}).trim();
}
function readState(canvas) {
  return canvas.evaluate(e => {
    const s=JSON.parse(e.dataset.atomicRendered||'null');
    return {
      rendered:s,
      state:s && Object.fromEntries(['mode','outerTime','probeEnergyEv','excitedLevelN','populationMode',
        'probeKind','bohrLinesCount','totalCombinationLines','maxSingleAtomLines','hAlphaNm',
        'excitationAccepted','reachedLevel','ionized','absorbedEnergyEv','resonanceMismatchEv']
        .filter(k=>Object.hasOwn(s,k)).map(k=>[k,s[k]])),
      viewport:JSON.parse(e.dataset.atomicDirectViewport||e.dataset.atomicView||'null'),
      rect:e.getBoundingClientRect().toJSON()
    };
  });
}
function probePoint(snap) {
  const v=snap.viewport,r=snap.rect,s=snap.rendered;
  assert.ok(v && Number.isFinite(v.width) && Number.isFinite(v.height) && Number.isFinite(v.scale) && v.scale>0,
    'missing actual finite N02 viewport');
  assert.ok(r && r.width>0 && r.height>0,'canvas has no visible browser rectangle');
  const ppm=Math.min(v.width,v.height)*0.24*v.scale;
  const worldX=0.43+(s.probeEnergyEv-5)/10*1.72;
  const point={x:r.left+(0.45*v.width+(v.offsetX||0)+worldX*ppm)*r.width/v.width,
    y:r.top+(0.5*v.height+(v.offsetY||0)-3.55*ppm)*r.height/v.height};
  assert.ok(point.x>=r.left&&point.x<=r.right&&point.y>=r.top&&point.y<=r.bottom,
    'actual authored Bohr probe handle lies outside the canvas: '+JSON.stringify(point));
  return point;
}
async function waitFrames(page) {
  await page.evaluate(async()=>{for(let i=0;i<4;i++)await new Promise(requestAnimationFrame);});
}
async function enterPresentation(page, offline, width, height) {
  const button=offline?page.getByRole('button',{name:'大屏模式',exact:true}):page.getByTestId('btn-fullscreen-speech');
  await button.waitFor({state:'visible',timeout:8000});
  await button.click();
  if(offline) await page.waitForFunction(()=>document.querySelector('[data-testid="singlefile-shell"]')?.classList.contains('big-screen-mode'));
  else await page.waitForFunction(()=>document.querySelector('[data-testid="app-shell"]')?.dataset.appMode==='stage');
  await waitFrames(page);
  assert.equal(await page.evaluate(()=>[innerWidth,innerHeight].join('x')),width+'x'+height,'actual CSS presentation viewport changed');
}
async function runRow({browser,site,html,width,height,offline,report}) {
  const host=offline?'file':'web', canvasId=offline?'sf-canvas':'simulation-canvas';
  const row={host,width,height,preset:PRESET,status:'HOLD',screenshots:[],errors:[],externalRequests:[]};
  report.rows.push(row);
  const context=await browser.newContext({viewport:{width,height},deviceScaleFactor:1,locale:'zh-CN',hasTouch:true,
    offline,serviceWorkers:'block'});
  const page=await context.newPage();
  page.setDefaultTimeout(10000);
  page.on('pageerror',e=>row.errors.push(String(e.message)));
  page.on('request',r=>{
    if(/^https?:/i.test(r.url())&&(offline||!r.url().startsWith(site.origin+'/')))row.externalRequests.push(r.url());
  });
  const canvas=page.getByTestId(canvasId);
  const snapshot=()=>readState(canvas);
  const screenshot=async name=>{
    const file=host+'-'+width+'x'+height+'-'+name+'.png';
    const bytes=await page.screenshot({path:path.join(OUTPUT,file),fullPage:false});
    row.screenshots.push({file,bytes:bytes.length,sha256:hash(bytes)});
  };
  try {
    await page.goto(offline?pathToFileURL(html).href:site.origin+'/PhysForge/?model='+MODEL);
    if(!offline) {
      await page.waitForFunction(id=>document.querySelector('[data-testid="app-shell"]')?.dataset.modelId===id,MODEL);
      await selectPreset(page,PRESET,true);
    }
    await page.waitForFunction(({id,off})=>{
      const c=document.querySelector('[data-testid="'+id+'"]');
      const s=JSON.parse(c?.dataset.atomicRendered||'null');
      return s?.mode==='bohr'&&s?.populationMode==='single-atom'&&s?.probeKind==='electron'&&
        Math.abs(s?.probeEnergyEv-12.5)<1e-8&&s?.excitedLevelN===4&&s?.outerTime===0&&
        (off?!!c.dataset.atomicDirectViewport:!!c.dataset.atomicView);
    },{id:canvasId,off:offline});
    const initial=await snapshot();
    assert.deepEqual(initial.state && {
      mode:initial.state.mode,outerTime:initial.state.outerTime,probeEnergyEv:initial.state.probeEnergyEv,
      excitedLevelN:initial.state.excitedLevelN,populationMode:initial.state.populationMode,probeKind:initial.state.probeKind
    },{mode:'bohr',outerTime:0,probeEnergyEv:12.5,excitedLevelN:4,populationMode:'single-atom',probeKind:'electron'},
      'not the exact authored safe photon/electron Bohr teaching fixture');
    row.fixture={state:initial.state,canvas:initial.rect,viewport:initial.viewport};
    await enterPresentation(page,offline,width,height);
    const presented=await snapshot();
    assert.deepEqual(presented.state,initial.state,'presentation changed the actual static Bohr state');
    const groups=[];
    for(const group of GROUPS) {
      const testId='direct-scalar-'+group, trigger=page.getByTestId(testId);
      await trigger.waitFor({state:'visible',timeout:8000});
      const box=await trigger.boundingBox();
      assert.ok(box&&box.x>=0&&box.y>=0&&box.x+box.width<=width+1&&box.y+box.height<=height+1,
        group+' is clipped or not reachable within the presentation viewport: '+JSON.stringify(box));
      const hit=await page.evaluate(({x,y})=>document.elementFromPoint(x,y)?.closest('[data-testid]')?.getAttribute('data-testid'),
        {x:box.x+box.width/2,y:box.y+box.height/2});
      assert.equal(hit,testId,group+' visual owner is covered by another control');
      groups.push({group,box,hit});
    }
    const point=probePoint(presented);
    const hit=await page.evaluate(({x,y,id})=>({owner:document.elementFromPoint(x,y)?.getAttribute('data-testid'),
      cursor:getComputedStyle(document.querySelector('[data-testid="'+id+'"]')).cursor}),
      {x:point.x,y:point.y,id:canvasId});
    assert.equal(hit.owner,canvasId,'authored probe-energy locus is obscured or not owned by its model canvas');
    await page.mouse.move(point.x,point.y);
    await page.waitForFunction(id=>getComputedStyle(document.querySelector('[data-testid="'+id+'"]')).cursor==='pointer',
      canvasId,{timeout:5000});
    row.presentation={groups,probePoint:point,canvasHit:hit,viewport:presented.viewport};
    await screenshot('before-touch-cancel');

    // Real trusted touch on the visible painted model handle. A perpendicular
    // 4 CSS-pixel move only requests pointer capture; no probe value should change.
    await page.evaluate(()=>{
      window.__n02PhotonTouch=[];
      for(const type of ['pointerdown','gotpointercapture','pointermove','pointercancel','lostpointercapture']) {
        document.addEventListener(type,e=>window.__n02PhotonTouch.push({
          type,trusted:e.isTrusted,target:e.target?.getAttribute?.('data-testid')||null,
          pointerId:e.pointerId,pointerType:e.pointerType,hasCapture:!!e.target?.hasPointerCapture?.(e.pointerId)
        }),true);
      }
    });
    const cdp=await context.newCDPSession(page);
    await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{id:21,x:point.x,y:point.y}]});
    await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{id:21,x:point.x,y:point.y+4}]});
    await cdp.send('Input.dispatchTouchEvent',{type:'touchCancel',touchPoints:[]});
    await waitFrames(page);
    row.events=await page.evaluate(()=>window.__n02PhotonTouch||[]);
    const down=row.events.find(e=>e.type==='pointerdown'&&e.trusted&&e.target===canvasId&&e.pointerType==='touch');
    assert.ok(down,'real trusted touch did not begin on the actual N02 canvas handle');
    for(const type of ['gotpointercapture','pointercancel','lostpointercapture'])
      assert.ok(row.events.some(e=>e.type===type&&e.trusted&&e.pointerId===down.pointerId),
        'missing trusted '+type+' for the captured actual probe handle');
    assert.deepEqual((await snapshot()).state,initial.state,'touch cancellation changed Bohr physics/readback or left a live edit');
    assert.deepEqual(row.errors,[],'runtime page errors');
    assert.deepEqual(row.externalRequests,[],'unexpected external network request');
    row.status='PASS_SCOPED_SECOND_BOHR_PRESENTATION_AND_NATIVE_CANCEL';
    await screenshot('after-touch-cancel');
  } catch(e) {
    row.error=String(e?.stack||e);
    try {await screenshot('hold');} catch {}
  } finally { await context.close(); }
}

const report={
  schema:'physforge.dot-direct.n02.photon-responsive-owner.r528.v1',
  source,declaredBaseSha:BASE,model:MODEL,preset:PRESET,scope:
    'Only the authored safe n=4, single-atom Bohr photon/electron classroom comparison. At four standard Stage viewport sizes, Web and disconnected file-origin actual presentation must keep both model-owned native control groups and the painted probe-energy handle reachable; trusted touch must capture/cancel on the painted handle without changing any Bohr readback. No parameter is edited. No Rutherford mode, source/device, trajectory, or real apparatus.',
  reusedEvidence:[
    {run:48037274307,preset:PRESET,host:'web',scope:'prior scoped native direct/physics evidence; reused, not replayed'},
    {run:48038041342,preset:PRESET,host:'file',scope:'prior scoped native direct/physics evidence; reused, not replayed'},
    {run:48189213772,preset:'bohr-balmer-ensemble-vs-single',scope:'R495/R499 responsive fullscreen and owner/cancel gate is a different n=6 ensemble stock; not replayed'},
    {run:48154305153,scope:'N02 main-layer hide/restore both hosts; reused, not replayed'},
    {run:48177073004,scope:'N02 model-owned editor keyboard focus/Escape recovery; reused, not replayed'},
    {run:48189526714,scope:'N02 camera reachability; reused, not replayed'}
  ],
  pins:PINS.map(([file,expected])=>({file,expected,actual:null})),
  exports:[],rows:[],status:'HOLD',
  NOT_RUN:['public browser run','file-origin browser run','screenshots/artifact archive inspection','full N02 or 3/3 strict acceptance','hardware/device testing']
};
let server,browser;
try {
  fs.mkdirSync(OUTPUT,{recursive:true});
  report.pins=report.pins.map(p=>({...p,actual:execFileSync('git',['rev-parse','HEAD:'+p.file],{cwd:ROOT,encoding:'utf8'}).trim()}));
  for(const p of report.pins)assert.equal(p.actual,p.expected,'N02 audit source pin changed: '+p.file);
  const html=path.join(OUTPUT,PRESET+'.html');
  const exp=spawnSync(process.execPath,['apps/singlefile-exporter/export.mjs','--model',MODEL,'--preset',PRESET,'--out',html],
    {cwd:ROOT,encoding:'utf8',timeout:180000,maxBuffer:8*1024*1024});
  assert.ok(!exp.error&&exp.status===0,String(exp.error||exp.stderr||exp.stdout).slice(-1600));
  const htmlBytes=fs.readFileSync(html);
  report.exports.push({host:'file',file:path.basename(html),bytes:htmlBytes.length,sha256:hash(htmlBytes),status:'BUILT'});
  server=await startDistServer();
  browser=await launchBrowser();
  for(const [width,height] of VIEWPORTS)for(const offline of [false,true])
    await runRow({browser,site:server,html,width,height,offline,report});
  if(report.rows.length===VIEWPORTS.length*2&&report.rows.every(r=>r.status==='PASS_SCOPED_SECOND_BOHR_PRESENTATION_AND_NATIVE_CANCEL'))
    report.status='PASS_SCOPED_SECOND_BOHR_PRESENTATION_AND_NATIVE_CANCEL';
} catch(e) {
  report.error=String(e?.stack||e);
} finally {
  fs.writeFileSync(path.join(OUTPUT,'report.json'),JSON.stringify(report,null,2)+'\n');
  fs.writeFileSync(path.join(OUTPUT,'report.sha256'),hash(fs.readFileSync(path.join(OUTPUT,'report.json')))+'  report.json\n');
  console.log(JSON.stringify({status:report.status,source,rows:report.rows.map(r=>[r.host,r.width,r.height,r.status,r.error||null]),error:report.error||null}));
  if(browser)await browser.close();
  if(server)await new Promise(resolve=>server.server.close(resolve));
  if(report.status==='HOLD')process.exitCode=1;
}
