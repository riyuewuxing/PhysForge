import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { launchBrowser, startDistServer } from './visual-audit.mjs';
const out='artifacts/dot-b1-compact-keyboard';
const fixture='artifacts/direct-offline-html/b1-lorentz-work.html';
fs.mkdirSync(out,{recursive:true});
const site=await startDistServer(), browser=await launchBrowser();
const report={productBaseline:'7c15d83a0d898798d590fa0aa914c2d84d22672d',source:process.env.GITHUB_SHA,scope:'B1 existing stationary classroom stock; 390x640; keyboard focus and non-input no-op; no physics acceptance',hosts:[],errors:[],images:[]};
const capture=async(page,name)=>{const b=await page.screenshot({path:path.join(out,name)});report.images.push({name,sha256:createHash('sha256').update(b).digest('hex')});};
async function run(host){
 const context=await browser.newContext({viewport:{width:1440,height:900},deviceScaleFactor:1,locale:'zh-CN',offline:host==='file',serviceWorkers:'block'});
 const page=await context.newPage();page.setDefaultTimeout(12000);
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 page.on('request',r=>{if(host==='file'&&/^https?:/.test(r.url())) errors.push('offline network '+r.url());});
 const canvasId=host==='file'?'sf-canvas':'simulation-canvas';
 try{
  if(host==='file'){await page.goto(pathToFileURL(path.resolve(fixture)).href);assert.equal(await page.locator('[data-preset-id="misconception-lorentz-work"]').getAttribute('aria-pressed'),'true');}
  else{await page.goto(site.origin+'/PhysForge/?model=builder-composite-em-field');await page.waitForFunction(()=>document.querySelector('[data-testid="app-shell"]')?.dataset.modelId==='builder-composite-em-field');await page.getByTestId('preset-select').selectOption('misconception-lorentz-work');}
  await page.setViewportSize({width:390,height:640});
  await page.waitForFunction(id=>{const c=document.querySelector('[data-testid="'+id+'"]');return !!c?.dataset.b1Viewport&&Number(c.dataset.b1Time)===0;},canvasId);
  const state=()=>page.getByTestId(canvasId).evaluate(e=>({time:Number(e.dataset.b1Time),viewport:JSON.parse(e.dataset.b1Viewport)}));
  const initial=await state();
  const owner=page.getByTestId('direct-scalar-field-settings');
  await owner.waitFor({state:'visible'});
  await page.locator('body').click({position:{x:2,y:2}});
  let reached=false, tabs=0;
  for(;tabs<100;tabs++){await page.keyboard.press('Tab');if(await owner.evaluate(e=>e===document.activeElement)){reached=true;break;}}
  assert.ok(reached,'native tab order must reach field owner');
  const focus=await owner.evaluate(e=>{const c=getComputedStyle(e),r=e.getBoundingClientRect();return {active:e===document.activeElement,outline:c.outline,boxShadow:c.boxShadow,rect:r.toJSON(),topmost:document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)?.getAttribute('data-testid'),topmostHtml:document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)?.outerHTML.slice(0,500),center:{x:r.x+r.width/2,y:r.y+r.height/2},viewport:{width:innerWidth,height:innerHeight}};});
  console.log('FOCUS_WITNESS '+host+' '+JSON.stringify(focus));
  await capture(page,host+'-focused.png');
  assert.equal(focus.topmost,'direct-scalar-field-settings','focused owner must be unobstructed');
  await page.keyboard.press('Enter');
  assert.equal(await owner.getAttribute('aria-expanded'),'true');
  await page.getByTestId('direct-scalar-value-magneticFieldZ').waitFor({state:'visible'});
  await capture(page,host+'-open.png');
  await page.keyboard.press('Enter');
  assert.equal(await owner.getAttribute('aria-expanded'),'false');
  const final=await state();
  assert.deepEqual(final,initial,'keyboard disclosure must not change time or camera');
  assert.deepEqual(errors,[]);
  report.hosts.push({host,tabs:tabs+1,focus,initial,final});
 }catch(e){report.errors.push(host+': '+String(e.stack||e));try{await capture(page,host+'-HOLD.png');}catch{}}
 finally{await context.close();}
}
try {await run('web');await run('file');}
finally {const b=Buffer.from(JSON.stringify(report,null,2)+'\n');fs.writeFileSync(path.join(out,'report.json'),b);console.log('REPORT_SHA256 '+createHash('sha256').update(b).digest('hex'));console.log('REPORT '+b);await browser.close();await new Promise(r=>site.server.close(r));}
assert.equal(report.errors.length,0);assert.equal(report.hosts.length,2);
