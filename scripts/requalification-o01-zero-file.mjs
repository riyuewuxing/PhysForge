import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {createHash} from 'node:crypto';
import {launchBrowser} from './visual-audit.mjs';

const out='artifacts/v4-o01-zero-file', file=path.resolve(out,'optics-wave-interference.html');
const hash=x=>createHash('sha256').update(x).digest('hex'), bytes=fs.readFileSync(file);
assert.ok(bytes.length<3*1024*1024);
const r={source:process.env.GITHUB_SHA,htmlBytes:bytes.length,htmlSha256:hash(bytes),scope:'zero-angle actual standalone phase, visual bitmap/layer causality and frozen clock only',errors:[],external:[],rows:[]};
let browser;
try{
 browser=await launchBrowser();r.browser=browser.version();
 const c=await browser.newContext({viewport:{width:1280,height:720},deviceScaleFactor:1,locale:'zh-CN',offline:true,serviceWorkers:'block'});
 const p=await c.newPage();
 p.on('pageerror',e=>r.errors.push(e.message));p.on('request',x=>{if(/^https?:/.test(x.url()))r.external.push(x.url());});
 await p.addInitScript(()=>{
  const main='sf-canvas',p=CanvasRenderingContext2D.prototype,fill=p.fillRect,draw=p.drawImage;
  window.__optics={events:[],sample:null};
  document.addEventListener('click',e=>{if(e.target instanceof HTMLInputElement)window.__optics.events.push([e.isTrusted,e.target.type,e.target.checked]);},true);
  p.fillRect=function(x,y,w,h){const t=this.getTransform();if(this.canvas.dataset.testid===main&&x===0&&y===0&&w*t.a>=this.canvas.width-2&&h*t.d>=this.canvas.height-2)window.__optics.sample=null;return fill.apply(this,arguments);};
  p.drawImage=function(s,...a){if(this.canvas.dataset.testid===main&&s instanceof HTMLCanvasElement&&a.length===4&&s.width>=32&&s.height>=32){
   const buf=s.getContext('2d').getImageData(0,0,s.width,s.height).data;let min=765,max=0;
   for(let i=0;i<buf.length;i+=4){const v=buf[i]+buf[i+1]+buf[i+2];min=Math.min(min,v);max=Math.max(max,v);}
   window.__optics.sample={sizes:[s.width,s.height],min,max};
  }return draw.call(this,s,...a);};
 });
 await p.goto(pathToFileURL(file).href);
 const menu=p.getByTestId('sf-o01-presets');
 if(!await menu.isVisible())await p.getByTestId('sf-toggle-parameters').click();
 await menu.selectOption('wedge-zero-angle');
 const phase=p.getByLabel('两反射束相对相移 π',{exact:true});
 const pattern=p.getByTestId('sf-layer-fringes');
 const canvas=p.getByTestId('sf-canvas');
 const shot=async(name,want)=>{
  await p.waitForFunction(v=>{
   const s=JSON.parse(document.querySelector('[data-testid=sf-canvas]')?.dataset.waveOpticsRendered||'null');
   return s?.wedgeAngleDeg===0&&s?.halfWaveLoss===v;
  },want);
  await p.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);});
  const state=JSON.parse(await canvas.getAttribute('data-wave-optics-rendered'));
  const sample=await p.evaluate(()=>window.__optics.sample);
  assert.equal(state.t,0);assert.equal(state.outerTime,0);assert.equal(state.centerIntensity,want?0:1);
  assert.equal((await p.getByTestId('sf-o01-wedgeFringeSpacingMm').textContent()).trim(),'—');
  const raw=await p.screenshot({path:path.join(out,name+'.png')});r.rows.push({name,state,sample,sha256:hash(raw)});
  return {state,sample};
 };
 const dark=await shot('01-dark',true);
 assert.equal(dark.sample.min,0);assert.equal(dark.sample.max,0);
 assert.ok(await p.getByRole('button',{name:'单步',exact:true}).isDisabled());assert.ok(await p.getByTestId('sf-play-pause').isDisabled());
 await phase.uncheck();const bright=await shot('02-bright',false);
 assert.ok(bright.sample.min>90&&bright.sample.min===bright.sample.max);
 await pattern.uncheck();const hidden=await shot('03-layer-off',false);
 assert.equal(hidden.sample,null);assert.deepEqual(hidden.state,bright.state);
 await pattern.check();assert.deepEqual(await shot('04-layer-restored',false),bright);
 await phase.check();assert.deepEqual(await shot('05-dark-restored',true),dark);
 r.events=await p.evaluate(()=>window.__optics.events);r.origin=await p.evaluate(()=>location.protocol);
 assert.equal(r.events.filter(x=>x[0]&&x[1]==='checkbox').length,4);
 assert.equal(r.origin,'file:');assert.equal(r.external.length,0);assert.equal(r.errors.length,0);
 r.status='PASS_O01_STOCK_ZERO_CONTACT_ACTUAL_STANDALONE';
}catch(e){r.error=e.stack;throw e}
finally{fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(r,null,2)+'\n');if(browser)await browser.close();}
