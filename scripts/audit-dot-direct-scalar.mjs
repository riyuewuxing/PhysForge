import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { launchBrowser, startDistServer } from './visual-audit.mjs';

const offline = process.argv[2] === 'offline';
const out = 'artifacts/dot-direct-scalar-' + (offline ? 'offline' : 'web');
fs.mkdirSync(out, {recursive:true});
const report = { source:process.env.GITHUB_SHA, offline, rows:[], images:[], errors:[] };
const site = offline ? null : await startDistServer();
const browser = await launchBrowser();
const canvasId = offline ? 'sf-canvas' : 'simulation-canvas';

async function check(model, file, cases, touch) {
  const ctx = await browser.newContext({viewport:{width:1440,height:900}, locale:'zh-CN', hasTouch:touch, offline, serviceWorkers:'block'});
  const page = await ctx.newPage();
  page.setDefaultTimeout(12000);
  page.on('pageerror',e=>report.errors.push(e.message));
  page.on('request',r=>{if(/^https?:/.test(r.url())&&(!site||!r.url().startsWith(site.origin+'/')))report.errors.push(r.url());});
  try {
    await page.goto(offline?pathToFileURL(process.cwd()+'/artifacts/direct-offline-html/'+file).href:site.origin+'/PhysForge/?model='+model);
    if(!offline)await page.waitForFunction(model=>document.querySelector('[data-testid="app-shell"]')?.dataset.modelId===model,model);
    for(const c of cases) {
      if(offline)await page.locator('[data-preset-id="'+c.preset+'"]').click();
      else await page.getByTestId('preset-select').selectOption(c.preset);
      const trigger=page.getByTestId('direct-scalar-'+c.group);
      await trigger.waitFor({state:'visible'});
      const target=await trigger.boundingBox();
      assert.ok(target&&target.height>=30&&target.width>22);
      if(touch)await trigger.tap();else await trigger.click();
      const editor=page.getByTestId('direct-scalar-value-'+c.key);
      await editor.fill(c.invalid);
      await editor.press('Enter');
      assert.equal(await editor.evaluate(e=>e.validity.valid),false,'out of range rejected');
      await editor.fill(c.value);
      const png=file.replace('.html','')+'-'+c.key+(touch?'-touch':'-mouse')+'.png';
      const b=await page.screenshot({path:out+'/'+png});
      report.images.push({file:png,sha256:createHash('sha256').update(b).digest('hex')});
      if(touch) await editor.locator('xpath=..').getByRole('button',{name:'应用'}).tap();
      else if(c.key==='n1')await editor.locator('xpath=..').getByRole('button',{name:'应用'}).click();
      else await editor.press('Enter');
      await page.waitForFunction(({canvasId,c})=>{
        const e=document.querySelector('[data-testid="'+canvasId+'"]');
        const frame=JSON.parse(e?.dataset[c.frame]||'null');
        const side=document.querySelector('[data-testid="'+c.inspector+'"]');
        return frame?.mode===c.mode&&frame.t===0&&Math.abs(frame[c.output]-c.expected)<1e-5&&Number(side?.value)===Number(c.value)&&(!c.also||Math.abs(frame[c.also.key]-c.also.value)<1e-5);
      },{canvasId,c:{...c,inspector:(offline?'sf-param-':'param-slider-')+c.key}});
      report.rows.push({key:c.key,value:Number(c.value),output:c.output,expected:c.expected,also:c.also??null,initialState:true,input:touch?'browser touch + number entry':'mouse + keyboard'});
    }
  } finally { await ctx.close(); }
}
try {
  await check('builder-optics-ray','optics.html',[
    {preset:'tir-water-air',group:'interface',key:'n1',value:'1.65',invalid:'2.25',output:'criticalAngleDeg',expected:180/Math.PI*Math.asin(1/1.65),frame:'b3Rendered',mode:'tir-interface'},
    {preset:'double-slit-interference',group:'slits',key:'slitSeparationMm',value:'0.75',invalid:'0.1',output:'fringeSpacingMm',expected:.6*1.5/.75,frame:'b3Rendered',mode:'double-slit'},
  ],false);
  await check('wave-vibration-coupling','wave.html',[
    {preset:'interference-in-phase',group:'wave-sources',key:'phaseDiffDeg',value:'180',invalid:'375',output:'phaseDiffDeg',expected:180,also:{key:'analyticalAmplitude',value:0},frame:'waveRendered',mode:'interference'},
    {preset:'doppler-sonic-boundary',group:'moving-source',key:'sourceSpeedRatio',value:'0.8',invalid:'1.25',output:'sourceSpeedRatio',expected:0.8,frame:'waveRendered',mode:'doppler'},
    {preset:'transverse-slope-rule',group:'wave-frequency',key:'frequency',value:'1.7',invalid:'0.1',output:'frequency',expected:1.7,also:{key:'waveSpeed',value:1.7*2.4},frame:'waveRendered',mode:'transverse'},
  ],true);
  assert.equal(report.rows.length,5);
  assert.deepEqual(report.errors,[]);
} catch(e) {
  report.error=String(e.stack??e);
  throw e;
} finally {
  fs.writeFileSync(out+'/report.json',JSON.stringify(report,null,2));
  await browser.close();
  if(site)await new Promise(r=>site.server.close(r));
}
