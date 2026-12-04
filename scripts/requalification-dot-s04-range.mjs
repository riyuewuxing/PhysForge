import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {launchBrowser,startDistServer} from './visual-audit.mjs';

const out='artifacts/dot-s04-range';
fs.mkdirSync(out,{recursive:true});
const hash=b=>createHash('sha256').update(b).digest('hex');
const dist='apps/web/dist';
const report={scope:'S04 model only; range controls for the two existing flyby presets (no animation replay)',source:execFileSync('git',['rev-parse','HEAD'],{encoding:'utf-8'}).trim(),indexSha256:hash(fs.readFileSync(dist+'/index.html')),photos:{},cases:[],pageErrors:[],external:[]};
const {server,origin}=await startDistServer();let browser,context,page;
try{
 browser=await launchBrowser();report.browser=browser.version();
 context=await browser.newContext({viewport:{width:1024,height:576},deviceScaleFactor:1,locale:'zh-CN',serviceWorkers:'block'});
 page=await context.newPage();
 page.on('pageerror',e=>report.pageErrors.push(e.message));page.on('request',r=>{if(/^https?:/.test(r.url())&&!r.url().startsWith(origin+'/'))report.external.push(r.url())});
 await page.goto(origin+'/PhysForge/?model=stse-gravity-assist-rendezvous');
 const t=id=>page.getByTestId(id);
 const settle=()=>page.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame)});
 const playState=()=>t('simulation-canvas').evaluate(c=>JSON.parse(c.dataset.orbitCompareRendered));
 await page.waitForFunction(()=>Boolean(document.querySelector('[data-testid=simulation-canvas]')?.dataset.orbitCompareRendered));
 if(!await t('preset-select').isVisible()){await t('btn-tools-menu').click();await t('btn-tools-parameter-panel').click();}
 for(const [preset,side,sign] of [['slingshot-trailing-speedup','trailing',-1],['slingshot-leading-braking','leading',1]]){
   await t('preset-select').selectOption(preset);await settle();
   const slider=key=>t('param-slider-'+key);
   const read=async key=>({slider:Number(await slider(key).inputValue()),label:Number((await t('param-value-'+key).innerText()).trim().split(/\s+/)[0])});
   const expectRange=async (key,value)=>assert.deepEqual(await read(key),{slider:value,label:value},key);
   await expectRange('impactParam',.38);await expectRange('muPlanet',.16);
   const before=await playState();assert.equal(before.flybySide,side);assert.equal(before.t,0);assert.equal(before.posY,.38*sign);
   for(const [key,value] of [['impactParam',.39],['muPlanet',.17]]){
     await slider(key).focus();await page.keyboard.press('ArrowRight');await settle();await expectRange(key,value);
   }
   const edited=await playState();assert.equal(edited.posY,.39*sign);assert.equal(edited.t,0);
   const file=preset+'-adjusted.png';report.photos[file]=hash(await page.screenshot({path:out+'/'+file}));
   await t('preset-select').selectOption(preset);await settle();
   await expectRange('impactParam',.38);await expectRange('muPlanet',.16);
   const restored=await playState();assert.deepEqual(restored,before);
   report.cases.push({preset,side,start:{impactParam:.38,muPlanet:.16,y:before.posY},after:{impactParam:.39,muPlanet:.17,y:edited.posY},restored:true});
 }
 assert.deepEqual(report.pageErrors,[]);assert.deepEqual(report.external,[]);
 report.status='S04_RANGE_NATIVE_CONTROLS_PASS';
}catch(e){report.status='FAILED';report.error=e.stack;throw e;}
finally{
 fs.writeFileSync(out+'/report.json',JSON.stringify(report,null,2)+'\n');
 await context?.close();await browser?.close();await new Promise(resolve=>server.close(resolve));
}
