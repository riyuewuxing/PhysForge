import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createHash} from 'node:crypto';
import {launchBrowser,startDistServer} from './visual-audit.mjs';
const product=process.env.PF_UI_PRODUCT,src=process.env.GITHUB_SHA,entry=process.env.PF_SHELL_EXPECTED_ENTRY;
assert.match(product??'',/^[a-f0-9]{40}$/);assert.match(src??'',/^[a-f0-9]{40}$/);assert.ok(entry);
const dir='artifacts/p03-e10-damage-camera';fs.mkdirSync(dir,{recursive:true});
const {server,origin}=await startDistServer(),b=await launchBrowser();
const ctx=await b.newContext({viewport:{width:1280,height:720},locale:'zh-CN',deviceScaleFactor:1,serviceWorkers:'block'});
const p=await ctx.newPage();p.setDefaultTimeout(20000);
const stage='[data-testid="three-stage-container"]';
const report={product,src,entry,browser:b.version(),scope:'Finite solenoid only. Trusted camera and resize, rest/paint-only quality with standard hosted browser WebGL; no physical display',states:[],errors:[],external:[]};
const sha=x=>createHash('sha256').update(x).digest('hex'),save=()=>fs.writeFileSync(dir+'/report.json',JSON.stringify(report,null,2)+'\n');
const settle=()=>p.evaluate(async()=>{await document.fonts.ready;for(let i=0;i<4;i++)await new Promise(requestAnimationFrame);});
const mass=async()=>JSON.parse(await p.locator(stage).getAttribute('data-magnetic-rendered'));
const latest=()=>p.locator(stage).evaluate(n=>{
  const c=n.querySelector('canvas'),gl=c.getContext('webgl2'),e=gl.getExtension('WEBGL_debug_renderer_info');
  const bounds=JSON.parse(n.dataset.e10SolenoidBounds??'null');
  return {bounds,auto:n.dataset.e10AutoFit==='true',morph:Number(n.dataset.morphT),area:Number(n.dataset.e10RenderArea),width:c.width,height:c.height,
    renderer:e?gl.getParameter(e.UNMASKED_RENDERER_WEBGL):null,scissorEnabled:gl.isEnabled(gl.SCISSOR_TEST),
    lines:Number(n.dataset.fieldLineCount),conductors:Number(n.dataset.conductorCount),state:JSON.parse(n.dataset.magneticRendered??'null')};
});
const photo=async(tag)=>{
  const current=await latest();
  assert.ok(current.width>0&&current.height>0&&!current.scissorEnabled&&current.lines>0&&current.conductors>0&&current.bounds?.body?.visible);
  const file=tag+'.png',png=await p.screenshot({path:dir+'/'+file});
  report.states.push({tag,...current,file,sha256:sha(png),bytes:png.length});save();return current;
};
try{
  await ctx.route('**/*',r=>{const u=r.request().url();if(/^https?:/.test(u)&&new URL(u).origin!==origin){report.external.push(u);return r.abort();}return r.continue();});
  p.on('pageerror',e=>report.errors.push(e.message));p.on('response',r=>{if(r.status()>=400)report.errors.push(r.status()+' '+r.url());});
  await p.addInitScript(()=>{
    window.__p03CamEvents=[];
    for(const ev of ['pointerdown','pointermove','pointerup','pointercancel'])document.addEventListener(ev,e=>{
      if(e.target instanceof HTMLCanvasElement&&e.target.closest('[data-testid="three-stage-container"]'))
        window.__p03CamEvents.push([ev,e.isTrusted,e.pointerType,e.clientX,e.clientY]);
    },true);
  });
  await p.goto(origin+'/PhysForge/?model=em-3d-magnetic-fields&preset=finite-solenoid-3d',{waitUntil:'networkidle'});
  await p.waitForFunction(()=>document.querySelector('[data-testid="preset-select"]')?.value==='finite-solenoid-3d');
  assert.equal(new URL(await p.locator('script[type=module][src]').first().getAttribute('src'),p.url()).pathname,entry);
  await p.waitForFunction(css=>JSON.parse(document.querySelector(css)?.dataset.e10SolenoidBounds??'null')?.body?.visible,stage);
  await p.getByTestId('btn-fullscreen-speech').click();
  await p.waitForFunction(()=>document.querySelector('[data-testid="app-shell"]')?.dataset.e10CompactHero==='true');
  await p.getByTestId('e10-frame-body').click();
  await p.waitForFunction(css=>{
    const n=document.querySelector(css),s=JSON.parse(n?.dataset.e10SolenoidBounds??'null');
    return s?.mode==='body'&&s.fitOverlaps===0&&n.dataset.e10AutoFit==='true';
  },stage);
  await settle();
  const a=await photo('compact-body');
  const c=await p.locator(stage+' canvas').boundingBox();
  assert.ok(c);
  const x=c.x+c.width*.46,y=c.y+c.height*.47;
  assert.ok(await p.evaluate(({x,y})=>document.elementFromPoint(x,y) instanceof HTMLCanvasElement,{x,y}));
  await p.mouse.move(x,y);await p.mouse.down();await p.mouse.move(x+70,y+23,{steps:10});await p.mouse.up();
  await p.waitForFunction(css=>document.querySelector(css)?.dataset.e10AutoFit==='false',stage);
  await settle();
  const manual=await photo('manual-orbit');
  assert.deepEqual(manual.state,a.state);
  assert.notDeepEqual(manual.bounds.body,a.bounds.body);
  report.trusted=(await p.evaluate(()=>window.__p03CamEvents)).filter(x=>x[1]&&x[2]==='mouse');
  assert.ok(report.trusted.some(x=>x[0]==='pointerdown')&&report.trusted.some(x=>x[0]==='pointerup'));
  await p.getByTestId('e10-frame-domain').click();
  await p.waitForFunction(css=>JSON.parse(document.querySelector(css)?.dataset.e10SolenoidBounds??'null')?.mode==='domain',stage);
  await settle();
  const domain=await photo('domain');
  assert.ok(domain.auto&&domain.bounds.fitSamples>=a.bounds.fitSamples);
  for(const z of [manual,domain])assert.deepEqual([z.lines,z.conductors],[a.lines,a.conductors]);
  await p.setViewportSize({width:3840,height:2160});
  await p.getByTestId('e10-frame-body').click();
  await p.waitForFunction(css=>{
    const n=document.querySelector(css),s=JSON.parse(n?.dataset.e10SolenoidBounds??'null');
    return s?.viewport?.width===3840&&s.viewport.height===2160&&s.mode==='body'&&s.fitOverlaps===0;
  },stage);
  await settle();
  const wide=await photo('uhd-restored-body');
  assert.deepEqual([wide.width,wide.height],[3840,2160]);
  assert.deepEqual([wide.lines,wide.conductors],[a.lines,a.conductors]);
  assert.deepEqual(await mass(),a.state);
  const show=p.getByTestId('fullscreen-controls').getByTestId('btn-view-3d-fullscreen');
  await show.click();
  await p.getByTestId('simulation-canvas').waitFor({state:'visible'});
  await p.waitForFunction(css=>!document.querySelector(css)?.querySelector('canvas')?.checkVisibility(),stage);
  await show.click();
  await p.waitForFunction(css=>{
    const n=document.querySelector(css);return n?.querySelector('canvas')?.checkVisibility()&&Number(n.dataset.morphT)===0&&JSON.parse(n.dataset.magneticRendered??'null')?.t===0;
  },stage);
  await p.waitForFunction(css=>JSON.parse(document.querySelector(css)?.dataset.e10SolenoidBounds??'null')?.body?.visible,stage);
  await settle();
  const back=await photo('uhd-after-2d-roundtrip');
  assert.deepEqual(back.state,a.state);
  assert.deepEqual([back.lines,back.conductors],[a.lines,a.conductors]);
  assert.deepEqual(report.errors,[]);assert.deepEqual(report.external,[]);
  report.status='PASS_SCOPED_CAMERA_AND_RESIZE';
}catch(e){report.status='UNVERIFIED';report.failure=String(e?.stack??e);try{const png=await p.screenshot({path:dir+'/failure.png'});report.failurePng=sha(png);}catch{} throw e;}
finally{save();await ctx.close();await b.close();await new Promise(r=>server.close(r));}
