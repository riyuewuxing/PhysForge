import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { launchBrowser, startDistServer, selectPreset } from './visual-audit.mjs';

// Read-only compact owner/presentation audit for exactly the two scoped S02
// classroom stocks. It only opens/closes the permitted native owner; it never changes inputs, plays, or steps.
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.resolve(ROOT, 'artifacts/astra-b-s02');
let VIEWPORT = { width:390,height:640 };
const MODEL = 'stse-em-devices-suite';
const CASES = [
  { preset: 'hall-electron-vs-hole', device: 'hall-sensor',
    ownerId: 'direct-scalar-hall-material-inputs' },
  { preset: 'flowmeter-open-circuit', device: 'em-flowmeter',
    ownerId: 'direct-scalar-flowmeter-inputs' }
];
const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');
function sourceRevision() {
  for (const value of [process.env.GITHUB_SHA, process.env.PHYSFORGE_AUDIT_SOURCE_SHA]) {
    if (value && /^[0-9a-f]{40}$/i.test(value.trim())) return value.trim();
  }
  try { return execFileSync('git', ['rev-parse', 'HEAD'], { cwd: ROOT, encoding: 'utf8' }).trim(); }
  catch { return 'UNKNOWN'; }
}
function assertFrame(frame, canvasRect) {
  assert.ok(frame && Number.isFinite(frame.width) && Number.isFinite(frame.height));
  assert.ok(Math.abs(frame.width - canvasRect.width) <= 1.5 &&
    Math.abs(frame.height - canvasRect.height) <= 1.5,
    'rendered model viewport disagrees with the actual canvas box');
  assert.ok(frame.bounds && ['left','right','top','bottom'].every(k => Number.isFinite(frame.bounds[k])),
    'missing real rendered model bounds');
  assert.ok(frame.bounds.left >= 0 && frame.bounds.right <= frame.width + 1 &&
    frame.bounds.top >= 0 && frame.bounds.bottom <= frame.height + 1,
    'model bounds are not fully visible in the compact canvas: ' + JSON.stringify(frame.bounds));
}
async function attachErrors(page, row, allowedOrigin) {
  page.on('pageerror', e => row.errors.push('pageerror: ' + e.message));
  page.on('console', m => { if (m.type() === 'error') row.errors.push('console: ' + m.text()); });
  page.on('request', req => {
    if (!/^https?:/.test(req.url())) return;
    const requestOrigin = new URL(req.url()).origin;
    if (!allowedOrigin || requestOrigin !== allowedOrigin)
      row.errors.push('unexpected external request: ' + req.url());
  });
}
async function instrument(page){
 await page.addInitScript(()=>{
  const m=new WeakMap(),body=new WeakMap(),p=CanvasRenderingContext2D.prototype;
  const orig=p.fillText;
  p.fillText=function(text,x,y,...rest){
    const c=this.canvas;
    if(['sf-canvas','simulation-canvas'].includes(c?.getAttribute?.('data-testid'))){
      let z=m.get(c);if(!z){z={rows:[],complete:[],active:false};m.set(c,z)}
      const label=String(text);
      if(['E_H','电子漂移','F洛'].includes(label)||label.startsWith('下 ')||label.startsWith('圆管截面')||label==='U=V下−V上 · 开路测量'){
        let set=body.get(c);if(!set){set=new Map();body.set(c,set)}
        const metric=this.measureText(label),r=c.getBoundingClientRect(),tr=this.getTransform(),sx=r.width/c.width,sy=r.height/c.height;
        const px=u=>r.left+(tr.a*u+tr.e)*sx,py=v=>r.top+(tr.d*v+tr.f)*sy;
        set.set(label,{s:label,font:this.font,color:this.fillStyle,align:this.textAlign,x:px(x),y:py(y),l:px(x-metric.actualBoundingBoxLeft),r:px(x+metric.actualBoundingBoxRight),t:py(y-metric.actualBoundingBoxAscent),b:py(y+metric.actualBoundingBoxDescent)});
      }
      // One paint cycle runs title then subtitle at the end of this plugin's draw.
      // Re-arm only at the next actual science heading, not other dimension labels.
      if(label.startsWith('霍尔电压')||label.startsWith('电磁流量计')){z.rows=[];z.active=true}
      if(z.active){
        const metric=this.measureText(label),r=c.getBoundingClientRect(),tr=this.getTransform(),sx=r.width/c.width,sy=r.height/c.height;
        const k=rest.length&&Number.isFinite(rest[0])&&metric.width>0?Math.min(1,rest[0]/metric.width):1;
        const px=u=>r.left+(tr.a*u+tr.e)*sx,py=v=>r.top+(tr.d*v+tr.f)*sy;
        z.rows.push({s:label,font:this.font,color:this.fillStyle,align:this.textAlign,x:px(x),y:py(y),l:px(x-k*metric.actualBoundingBoxLeft),r:px(x+k*metric.actualBoundingBoxRight),t:py(y-metric.actualBoundingBoxAscent),b:py(y+metric.actualBoundingBoxDescent)});
        if(z.rows.map(v=>v.s).join('').replace(/\s+/gu,'').endsWith('示意慢放')){z.complete=z.rows.slice();z.active=false}
        if(z.rows.length>18)z.active=false;
      }
    }
    return orig.call(this,text,x,y,...rest);
  };
  window.__s02Current=c=>m.get(c)?.complete||[];window.__s02SensorBody=c=>Array.from(body.get(c)?.values()||[]);
 });
}
function exportHtml(cfg) {
  const file = path.join(OUT, cfg.preset + '.html');
  execFileSync(process.execPath, [
    path.resolve(ROOT, 'apps/singlefile-exporter/export.mjs'),
    '--model', MODEL, '--preset', cfg.preset, '--out', file
  ], { cwd: ROOT, encoding: 'utf8', timeout: 240000, stdio: 'inherit' });
  assert.ok(fs.existsSync(file), 'missing exported standalone classroom fixture');
  return file;
}
async function openWeb(browser, origin, cfg, row) {
  const context = await browser.newContext({
    viewport: {width:1440,height:900}, deviceScaleFactor: 1, locale: 'zh-CN', serviceWorkers: 'block'
  });
  const page = await context.newPage();
  page.setDefaultTimeout(15000);
  await instrument(page);
  const allowedOrigin = new URL(origin).origin;
  await attachErrors(page, row, allowedOrigin);
  await page.route('**/*', route => {
    const url = route.request().url();
    if (/^https?:/.test(url) && new URL(url).origin !== allowedOrigin) {
      row.errors.push('blocked external request: ' + url);
      return route.abort();
    }
    return route.continue();
  });
  const url = new URL('/PhysForge/', origin);
  url.searchParams.set('model', MODEL);
  url.searchParams.set('preset', cfg.preset);
  await page.goto(url.toString(), { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(({ model, preset }) =>
    document.querySelector('[data-testid="app-shell"]')?.dataset.modelId === model &&
    new URL(location.href).searchParams.get('preset') === preset,
    { model: MODEL, preset: cfg.preset }, { timeout: 20000 });
  await page.locator('[data-testid="preset-select"] option[value="'+cfg.preset+'"]').waitFor({state:'attached'});
  await selectPreset(page,cfg.preset,true);
  if(!(await page.getByTestId('simulation-canvas').isVisible())){
    const toggle=page.getByTestId('btn-view-3d');
    if(!(await toggle.isVisible()))await page.getByTestId('btn-tools-menu').click();
    assert.match(await toggle.innerText(),/切回 2D/);
    await toggle.click();
  }
  await page.setViewportSize(VIEWPORT);
  const close=page.getByTestId('btn-close-parameter-panel');
  if(await close.isVisible())await close.click();
  await close.waitFor({state:'hidden'});
  return { context, page };
}
async function openFile(browser, file, row, cfg) {
  const context = await browser.newContext({
    viewport: VIEWPORT, deviceScaleFactor: 1, locale: 'zh-CN',
    offline: true, serviceWorkers: 'block'
  });
  const page = await context.newPage();
  page.setDefaultTimeout(15000);
  await attachErrors(page, row, null);
  await instrument(page);
  await page.goto(pathToFileURL(file).href, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(({ canvasId, device }) => {
    const el = document.querySelector('[data-testid="' + canvasId + '"]');
    const actual = JSON.parse(el?.dataset.deviceRendered || 'null');
    return actual?.device === device && actual.outerTime === 0;
  }, { canvasId: 'sf-canvas', device: cfg.device }, { timeout: 20000 });
  return { context, page };
}

async function runRow(page,cfg,host,row){
 const id=host==='web'?'simulation-canvas':'sf-canvas',c=page.getByTestId(id);
 await page.waitForFunction(({id,dev})=>{const el=document.querySelector('[data-testid="'+id+'"]');const state=JSON.parse(el?.dataset.deviceRendered||'null');return state?.device===dev&&(state.demoTime??state.outerTime)===0;},{id,dev:cfg.device});
 await page.evaluate(async()=>{await document.fonts.ready;for(let i=0;i<6;i++)await new Promise(requestAnimationFrame)});
 const marker=async()=>await c.evaluate(el=>({box:el.getBoundingClientRect().toJSON(),f:JSON.parse(el.dataset.deviceFraming||'null'),s:JSON.parse(el.dataset.deviceRendered||'null')}));
 let before=await marker();assertFrame(before.f,before.box);row.state=before.s;row.frame=before.f;row.canvas=before.box;
 const owner=page.getByTestId(cfg.ownerId);await owner.waitFor({state:'visible'});row.owner=await owner.boundingBox();assert.equal(await owner.getAttribute('aria-expanded'),'false');
 const shot=async(label)=>{const file=host+'-'+VIEWPORT.height+'-'+cfg.device+'-'+label+'.png',buf=await page.screenshot({animations:'disabled'});fs.writeFileSync(path.join(OUT,file),buf);row.shots.push({file,bytes:buf.length,sha256:sha256(buf)});return buf;};
 await shot('closed');
 const topHit=await owner.evaluate(el=>{let b=el.getBoundingClientRect();return document.elementFromPoint(b.x+b.width/2,b.y+b.height/2)?.closest('[data-testid]')===el});row.ownerHit=topHit;assert.ok(topHit,'owner centre blocked');await owner.click();
 let tgt=await owner.getAttribute('aria-controls'),e=page.locator('[id="'+tgt+'"]');await e.waitFor({state:'visible'});
 let er=await e.boundingBox();row.editor=er;
 await page.evaluate(async()=>{for(let i=0;i<3;i++)await new Promise(requestAnimationFrame)});
 const buf=await shot('open');
 const cfgData=await page.evaluate(async({id,device,shot})=>{
  const c=document.querySelector('[data-testid="'+id+'"]'),arr=window.__s02Current(c),cr=c.getBoundingClientRect(),f=JSON.parse(c.dataset.deviceFraming);
  let dy=cr.y+f.bounds.top;
  // Model readout uses the true authored title colours and the neutral subtitle; exclude other diagram captions.
  const top=arr;
  const img=new Image();await new Promise((res,rej)=>{img.onload=res;img.onerror=rej;img.src='data:image/png;base64,'+shot});
  const cn=document.createElement('canvas');cn.width=img.width;cn.height=img.height;const cc=cn.getContext('2d');cc.drawImage(img,0,0);const d=cc.getImageData(0,0,cn.width,cn.height).data;
  const measure=z=>{let n=0;const hex=z.color.slice(1),col=[0,2,4].map(i=>parseInt(hex.slice(i,i+2),16));for(let y=Math.max(0,Math.floor(z.t));y<Math.min(img.height,Math.ceil(z.b));y++)for(let x=Math.max(0,Math.floor(z.l));x<Math.min(img.width,Math.ceil(z.r));x++){const at=(y*img.width+x)*4;if(col.every((w,k)=>Math.abs(d[at+k]-w)<34))n++} const x=(z.l+z.r)/2,y=(z.t+z.b)/2;return {...z,foregroundPixels:n,canvasOnTop:document.elementFromPoint(x,y)===c}};
  const doc=top.map(measure);const wanted=window.__s02SensorBody(c).filter(z=>device==='hall-sensor'?['E_H','电子漂移','F洛'].includes(z.s):z.s.startsWith('下 ')||z.s.startsWith('圆管截面')||z.s==='U=V下−V上 · 开路测量').map(measure);
  return {body:wanted,all:arr.filter(z=>z.t<cr.y+125).map(z=>z.s).slice(-22),foot:doc};
 },{id,device:cfg.device,shot:buf.toString('base64')});
 row.paint=cfgData;
 const norm=s=>s.replace(/\s+/gu,'');const joined=norm(cfgData.foot.map(p=>p.s).join(''));
 const tokens=cfg.device==='hall-sensor'?['霍尔电压','U_H','−上','电子漂移','U=V下−V上',Number(before.s.hallVoltageMv).toFixed(4)+'mV','下−/上+','示意慢放']:['电磁流量计','开路','均匀流速理想模型','U=V下−V上',Number(before.s.flowVoltageMv/1000).toFixed(3)+'V','Q='+Number(before.s.flowRateM3ps).toExponential(3)+'m³/s','下+/上−','示意慢放'];
 const bounds=before.f.bounds,rect={x:before.box.x+bounds.left,y:before.box.y+bounds.top,width:bounds.right-bounds.left,height:bounds.bottom-bounds.top};row.diagram=rect;
 const separate=(a,b,g=0)=>a.x+a.width+g<=b.x||b.x+b.width+g<=a.x||a.y+a.height+g<=b.y||b.y+b.height+g<=a.y;
 row.wordAudit={tokens,joined,complete:tokens.every(t=>joined.includes(norm(t)))};
 row.occ=cfgData.foot.filter(z=>z.l<before.box.left+1||z.r>Math.min(before.box.right,VIEWPORT.width)-1||z.t<before.box.top||z.b>before.box.bottom||!separate({x:z.l,y:z.t,width:z.r-z.l,height:z.b-z.t},er,2)||!z.canvasOnTop||z.foregroundPixels<2).map(z=>z.s);
 if(host==='file'&&VIEWPORT.height===640){
   const body=cfgData.body,sort=cfg.device==='hall-sensor'?(a,b)=>a.l-b.l:(a,b)=>a.t-b.t;body.sort(sort);
   const gaps=body.slice(1).map((q,i)=>cfg.device==='hall-sensor'?q.l-body[i].r:q.t-body[i].b);
   row.bodyInk={names:body.map(v=>v.s),gaps,foreground:body.map(v=>v.foregroundPixels)};
   assert.equal(body.length,3,'missing body proof');assert.ok(body.every(z=>z.foregroundPixels>=5&&z.canvasOnTop&&z.l>=before.box.left+1&&z.r<=before.box.right-1&&z.t>=before.box.top+1&&z.b<=before.box.bottom-1),'body label unseen or clipped');
   assert.ok(gaps.every(x=>x>=2.5),'actual body glyphs too close: '+gaps.join(','));
 }
 const dock=host==='web'?await page.getByTestId('floating-scope-dock').boundingBox():null;
 row.chart=dock;row.dataSeparation=separate(er,rect,3)&&separate(row.owner,rect,3)&&(!dock||(separate(er,dock,2)&&separate(row.owner,dock,2)));
 const fields=e.locator('input,select');row.fields=[];
 for(let i=0;i<await fields.count();i++){const w=fields.nth(i);await w.scrollIntoViewIfNeeded();row.fields.push(await w.evaluate(el=>{const b=el.getBoundingClientRect();return {id:el.getAttribute('data-testid'),value:el.value,hit:document.elementFromPoint(b.x+b.width/2,b.y+b.height/2)===el}}));}
 await fields.last().press('Escape');await e.waitFor({state:'hidden'});const after=await marker();row.untouched=JSON.stringify(before.s)===JSON.stringify(after.s)&&JSON.stringify(before.f)===JSON.stringify(after.f);
 assert.ok(row.dataSeparation,'chart/diagram/owner overlap');assert.ok(row.wordAudit.complete,'incomplete rendered terminology: '+joined);assert.deepEqual(row.occ,[],'actual scientific glyph boxes/pixels obscured');
 assert.equal(row.fields.length,cfg.device==='hall-sensor'?4:2);assert.ok(row.fields.every(x=>x.value.length>0&&x.hit));assert.ok(row.untouched,'state/framing changed');assert.deepEqual(row.errors,[]);row.status='PASS_NATIVE_INITIAL_OPEN_CLOSE';
}
async function main(){
 fs.mkdirSync(OUT,{recursive:true});const browser=await launchBrowser(),server=await startDistServer(),report={run:process.env.GITHUB_RUN_ID,product:process.env.PF_S02_PRODUCT,source:sourceRevision(),browser:browser.version(),rows:[]};
 try{for(const cfg of CASES){const file=exportHtml(cfg),buf=fs.readFileSync(file);for(const height of [640,844])for(const host of ['web','file']){
  VIEWPORT={width:390,height};const row={host,height,preset:cfg.preset,status:'HOLD',errors:[],shots:[],html:host==='file'?{bytes:buf.length,sha256:sha256(buf)}:null};report.rows.push(row);let site;
  try{site=host==='web'?await openWeb(browser,server.origin,cfg,row):await openFile(browser,file,row,cfg);await runRow(site.page,cfg,host,row)}
  catch(e){row.error=String(e?.stack||e);if(site?.page&&!row.shots.some(x=>x.file.endsWith('-open.png'))){const file=host+'-'+height+'-'+cfg.device+'-hold.png',b=await site.page.screenshot();fs.writeFileSync(path.join(OUT,file),b);row.shots.push({file,bytes:b.length,sha256:sha256(b)})}}finally{await site?.context?.close()}
 }}}
 finally{await browser.close();await new Promise(r=>server.server.close(r));const raw=JSON.stringify(report,null,2)+'\n';fs.writeFileSync(path.join(OUT,'report.json'),raw);console.log('S02_REPORT '+JSON.stringify(report));console.log('S02_DIGEST '+sha256(Buffer.from(raw)));
 for(const row of report.rows)for(const im of row.shots.filter(z=>z.file.endsWith('-open.png'))){const s=fs.readFileSync(path.join(OUT,im.file)).toString('base64'),parts=s.match(/.{1,3000}/g)||[];parts.forEach((p,i)=>console.log('S02_NATIVE '+im.file+' '+i+' '+parts.length+' '+p))}
 if(report.rows.length!==8||report.rows.some(z=>z.status!=='PASS_NATIVE_INITIAL_OPEN_CLOSE'))process.exitCode=1;}
}
await main();
