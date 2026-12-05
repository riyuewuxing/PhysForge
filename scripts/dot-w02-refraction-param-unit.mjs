import fs from 'node:fs';
import assert from 'node:assert/strict';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {launchBrowser,startDistServer} from './visual-audit.mjs';
const d='artifacts/w02-refraction-param-unit',model='wave-2d-ripple-fdtd',preset='fdtd-refraction-snell';
const r={head:execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),cases:{},errors:[]};
let b,s;
const H=x=>createHash('sha256').update(x).digest('hex');
try{
 s=await startDistServer();b=await launchBrowser();
 for(const offline of [false,true]){
  const c=await b.newContext({viewport:{width:1280,height:800},offline,locale:'zh-CN',serviceWorkers:'block',deviceScaleFactor:1});
  const p=await c.newPage();p.on('pageerror',e=>r.errors.push(e.message));const k=offline?'sf-canvas':'simulation-canvas';
  const seen=[];if(offline)p.on('request',q=>{if(/^https?:/.test(q.url()))seen.push(q.url());});
  await p.goto(offline?pathToFileURL(path.resolve(d,'stock.html')).href:s.origin+'/PhysForge/?model='+model);
  if(!offline)await p.getByTestId('preset-select').selectOption(preset);
  const t=p.getByTestId(k);await t.waitFor();
  const snap=(n)=>p.screenshot({path:d+'/'+(offline?'file':'web')+'-'+n+'.png'});
  const read=()=>t.evaluate(e=>JSON.parse(e.dataset.rippleRendered));
  const f=offline?p.locator('input[type=range]').filter({hasNot:p.locator('none')}).nth(3):p.getByTestId('param-slider-refractiveIndexN');
  const i=offline?p.locator('input[type=range]').and(p.locator('[min="1"][max="2.5"]')):f;
  const nested=await i.evaluate(el=>!!el.closest('details:not([open])'));
  if(nested)await i.locator('xpath=ancestor::details[not(@open)][1]').locator('summary').click();
  await i.waitFor({state:'visible'});await i.scrollIntoViewIfNeeded();await p.evaluate(()=>document.fonts.ready);
  const init=await read();assert.equal(init.refractiveIndexN,1.75);assert.equal(await i.inputValue(),'1.75');assert.equal(await i.getAttribute('step'),'0.05');
  const before=await snap('initial-n175'),affected={t:init.fieldTime,n:init.refractiveIndexN};
  await p.evaluate(()=>{window.__nProbe=[];for(const ev of ['pointerdown','keydown','input','change'])document.addEventListener(ev,e=>{const el=e.target;if(el instanceof HTMLInputElement&&el.type==='range')window.__nProbe.push({event:e.type,trusted:e.isTrusted,key:e.key,value:el.value,id:el.id,testid:el.dataset.testid});},true);});
  const box=await i.boundingBox();assert.ok(box&&box.width>40);
  await i.click({position:{x:box.width/2,y:box.height/2}});
  const focus=await p.evaluate(()=>({tag:document.activeElement?.tagName,testId:document.activeElement?.dataset?.testid,id:document.activeElement?.id,value:document.activeElement?.value}));
  r.cases[k]={focus};
  await p.keyboard.press('ArrowRight');
  try{await p.waitForFunction(k=>Math.abs((JSON.parse(document.querySelector('[data-testid="'+k+'"]').dataset.rippleRendered).refractiveIndexN??0)-1.8)<1e-8,k,{timeout:6500});}finally{
   r.cases[k]={...r.cases[k],actual:await read(),controlValue:await i.inputValue(),events:await p.evaluate(()=>window.__nProbe)};
  }
  const changed=await read();assert.ok(Math.abs(changed.refractiveIndexN-1.8)<1e-8);assert.deepEqual([changed.fieldTime,changed.screenAverageSamples],[0,0]);
  assert.equal(await i.inputValue(),'1.8');
  const after=await snap('actual-keyboard-increment');
  if(offline)await p.getByRole('button',{name:/波速梯度斜界面折射/}).click();else await p.getByTestId('preset-select').selectOption(preset);
  await p.waitForFunction(k=>JSON.parse(document.querySelector('[data-testid="'+k+'"]').dataset.rippleRendered).refractiveIndexN===1.75,k);
  assert.equal(await i.inputValue(),'1.75');assert.deepEqual(await read(),init);assert.deepEqual(seen,[]);
  assert.ok(r.cases[k].events.some(e=>e.event==='keydown'&&e.trusted&&e.key==='ArrowRight'));r.cases[k]={...r.cases[k],affected,changedN:changed.refractiveIndexN,exactReset:true,seen,before:H(before),after:H(after)};
  await c.close();
 }
 assert.deepEqual(r.errors,[]);
}catch(e){r.fail=String(e.stack??e);process.exitCode=1;}
finally{await b?.close();if(s)await new Promise(x=>s.server.close(x));fs.writeFileSync(d+'/report.json',JSON.stringify(r,null,2));}
