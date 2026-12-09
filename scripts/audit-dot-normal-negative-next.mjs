import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { launchBrowser, startDistServer } from './visual-audit.mjs';

const host=process.argv[2], version=process.env.PF_VERSION, offline=host==='offline';
assert.ok(['web','offline'].includes(host)&&['baseline','candidate'].includes(version));
const id=offline?'sf-canvas':'simulation-canvas';
const out='artifacts/normal-negative/'+version+'-'+host;
fs.mkdirSync(out,{recursive:true});
const digest=b=>createHash('sha256').update(b).digest('hex');
const near=(a,b,what)=>assert.ok(Number.isFinite(a)&&Number.isFinite(b)&&Math.abs(a-b)<1e-8,what+': '+a+' != '+b);
const report={checkout:process.env.GITHUB_SHA,plugin:process.env.PF_NORMAL_PLUGIN_BLOB,version,host,scope:'coupled-normal-modes-beat / classroom equal-mass linear oscillators at t=0',viewport:[1280,720],frames:{},rows:[],errors:[]};
const site=offline?null:await startDistServer(), browser=await launchBrowser();
const ctx=await browser.newContext({viewport:{width:1280,height:720},deviceScaleFactor:1,locale:'zh-CN',colorScheme:'light',reducedMotion:'reduce',offline,serviceWorkers:'block'});
const p=await ctx.newPage(),canvas=p.getByTestId(id),owner=p.getByTestId('direct-scalar-normal-mode-inputs'),field=p.getByTestId('direct-scalar-value-normalExcite');
p.setDefaultTimeout(18000);
p.on('pageerror',e=>report.errors.push(e.message));
p.on('request',r=>{if(/^https?:/.test(r.url())&&(!site||!r.url().startsWith(site.origin+'/')))report.errors.push('unexpected remote request: '+new URL(r.url()).origin)});
const read=()=>canvas.evaluate(e=>JSON.parse(e.dataset.advancedMechanicsRendered||'null'));
const settle=()=>p.evaluate(async()=>{await document.fonts.ready;await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))});
const shape=async(locator)=>{const r=await locator.boundingBox();assert.ok(r&&[r.x,r.y,r.width,r.height].every(Number.isFinite));return r};
async function shot(name){
  await settle();
  const original=await p.screenshot({path:out+'/'+name+'.png',animations:'disabled',caret:'hide'});
  const bitmap=await canvas.evaluate(c=>c.toDataURL('image/png'));
  const fieldVisible=await field.isVisible(),canvasRect=await shape(canvas);
  assert.ok(canvasRect.width>500,'normal-width guard must be inactive: '+canvasRect.width);
  const frame={png:digest(original),bitmap:digest(Buffer.from(bitmap.split(',')[1],'base64')),canvas:canvasRect,owner:await shape(owner),field:fieldVisible?await shape(field):null};
  report.frames[name]=frame;
}
try {
  if(offline){
    const f=process.env.PF_NORMAL_FILE_HTML;assert.ok(f);
    const b=fs.readFileSync(f);report.html={bytes:b.length,sha256:digest(b)};
    await p.goto(pathToFileURL(f).href);assert.equal(new URL(p.url()).protocol,'file:');
    const toggle=p.getByTestId('sf-toggle-parameters');
    if(await toggle.getAttribute('aria-expanded')==='true')await toggle.click();
  }else{
    const url=site.origin+'/PhysForge/?model=comp-chaos-normal-coriolis&preset=coupled-normal-modes-beat';
    await p.goto(url);
    await p.waitForFunction(()=>document.querySelector('[data-testid="app-shell"]')?.dataset.modelId==='comp-chaos-normal-coriolis');
    await p.waitForFunction(()=>document.querySelector('[data-testid="preset-select"]')?.value==='coupled-normal-modes-beat');
    const close=p.getByTestId('btn-close-parameter-panel');
    if(await close.isVisible().catch(()=>false))await close.click();
  }
  await p.waitForFunction(id=>{const s=JSON.parse(document.querySelector('[data-testid="'+id+'"]')?.dataset.advancedMechanicsRendered||'null');return s?.mode==='normal-modes'&&s.t===0},id);
  await owner.waitFor({state:'visible'});
  assert.deepEqual(await p.evaluate(()=>[innerWidth,innerHeight,devicePixelRatio]),[1280,720,1]);
  const first=await read();assert.equal(first.params.normalExcite,'single-beat');near(first.q.w1,5,'stock w1');near(first.q.w2,Math.sqrt(45),'stock w2');
  await shot('initial');
  await owner.click();await field.waitFor({state:'visible'});await shot('editor-open');
  for(const value of ['symmetric','antisymmetric']){
    if(!await field.isVisible())await owner.click();
    await field.waitFor({state:'visible'});await field.scrollIntoViewIfNeeded();await field.selectOption(value);
    await field.locator('xpath=..').getByRole('button',{name:'应用',exact:true}).click();
    await p.waitForFunction(({id,value})=>{const s=JSON.parse(document.querySelector('[data-testid="'+id+'"]')?.dataset.advancedMechanicsRendered||'null');return s?.mode==='normal-modes'&&s?.params?.normalExcite===value&&s.t===0},{id,value});
    const {params,q}=await read(),{springKw:kw,springKc:kc,m1Kg:m}=params;
    for(const n of [kw,kc,m,q.x1,q.x2,q.v1,q.v2,q.w1,q.w2,q.Es,q.Ea,q.E])assert.ok(Number.isFinite(n),'finite oscillator state');
    assert.ok(m>0&&kw>0&&kc>0);near(q.w1,Math.sqrt(kw/m),'symmetric frequency');near(q.w2,Math.sqrt((kw+2*kc)/m),'antisymmetric frequency');
    const sym=value==='symmetric',A=.6,expected=(sym?kw:kw+2*kc)*A*A;
    near(q.x1,A,'authored x1');near(q.x2,sym?A:-A,'phase x2');near(q.v1,0,'v1');near(q.v2,0,'v2');
    near(q.Es,sym?expected:0,'symmetric energy');near(q.Ea,sym?0:expected,'antisymmetric energy');near(q.E,expected,'total energy');near(q.E,q.Es+q.Ea,'sum of modal energies');
    report.rows.push({value,m,kw,kc,independentE:expected,q:{x1:q.x1,x2:q.x2,v1:q.v1,v2:q.v2,w1:q.w1,w2:q.w2,Es:q.Es,Ea:q.Ea,E:q.E}});
    if(await field.isVisible()){await p.keyboard.press('Escape');await field.waitFor({state:'hidden'})}
    await shot(value);
  }
  assert.deepEqual(report.errors,[]);report.status='PASS_SCOPED';
}catch(e){report.status='HOLD';report.error=String(e.stack||e);await p.screenshot({path:out+'/hold.png'}).catch(()=>{});process.exitCode=1}
finally{fs.writeFileSync(out+'/report.json',JSON.stringify(report,null,2));await ctx.close();await browser.close();if(site)await new Promise(r=>site.server.close(r))}
