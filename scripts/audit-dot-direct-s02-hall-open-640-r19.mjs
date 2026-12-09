import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {launchBrowser,startDistServer,selectPreset} from './visual-audit.mjs';
const OUT='artifacts/dot-direct-s02-hall-open-640-r19';fs.mkdirSync(OUT,{recursive:true});
const report={source:process.env.GITHUB_SHA,scope:'static Hall classroom only, Web 390x640, no edits or time advancement',rows:[],errors:[]};
const sha=b=>createHash('sha256').update(b).digest('hex');
const server=await startDistServer(),browser=await launchBrowser();
const context=await browser.newContext({viewport:{width:1440,height:900},deviceScaleFactor:1,locale:'zh-CN'});
const page=await context.newPage();page.on('pageerror',e=>report.errors.push(e.message));
try{
 await page.goto(server.origin+'/PhysForge/?model=stse-em-devices-suite&preset=hall-electron-vs-hole',{waitUntil:'domcontentloaded'});
 await selectPreset(page,'hall-electron-vs-hole',true);
 await page.setViewportSize({width:390,height:640});
 const close=page.getByTestId('btn-close-parameter-panel');if(await close.isVisible())await close.click();
 const canvas=page.getByTestId('simulation-canvas');
 await page.waitForFunction(()=>{const c=document.querySelector('[data-testid="simulation-canvas"]');const s=JSON.parse(c?.dataset.deviceRendered||'null');return s?.device==='hall-sensor'&&s?.demoTime===0});
 await page.evaluate(async()=>{await document.fonts.ready;for(let n=0;n<4;n++)await new Promise(requestAnimationFrame)});
 const before=await canvas.evaluate(c=>({frame:JSON.parse(c.dataset.deviceFraming||'null'),state:JSON.parse(c.dataset.deviceRendered||'null'),rect:c.getBoundingClientRect().toJSON()}));
 assert.ok(before.frame?.bounds); const c=before.rect,d=before.frame.bounds;
 const diagram={left:c.x+d.left,right:c.x+d.right,top:c.y+d.top,bottom:c.y+d.bottom};
 const owner=page.getByTestId('direct-scalar-hall-material-inputs');await owner.waitFor({state:'visible'});
 const button=await owner.boundingBox();assert.ok(button); const hit=await page.evaluate(({x,y})=>document.elementFromPoint(x,y)?.closest('[data-testid]')?.dataset.testid,{x:button.x+button.width/2,y:button.y+button.height/2});assert.equal(hit,'direct-scalar-hall-material-inputs');
 const cap=async label=>{const file=path.join(OUT,label+'.png'),buf=await page.screenshot({path:file,animations:'disabled'});return {file:path.basename(file),bytes:buf.length,sha256:sha(buf)}};
 const closed=await cap('closed'); await owner.click();
 const id=await owner.getAttribute('aria-controls');const editor=page.locator('[id="'+id+'"]');await editor.waitFor({state:'visible'});const box=await editor.boundingBox();assert.ok(box);const opened=await cap('opened');
 const clear=b=>b.x+b.width<=diagram.left-3||b.x>=diagram.right+3||b.y+b.height<=diagram.top-5||b.y>=diagram.bottom+5;
 const fields=[];for(const el of await editor.locator('input,select').all()){await el.scrollIntoViewIfNeeded();fields.push(await el.evaluate(e=>{const r=e.getBoundingClientRect();return {id:e.dataset.testid,value:e.value,hit:document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)===e}}));}
 const actual=await canvas.evaluate(c=>JSON.parse(c.dataset.deviceRendered||'null'));assert.deepEqual(actual,before.state);
 const dock=await page.getByTestId('floating-scope-dock').boundingBox();assert.ok(dock,'actual graph dock missing');
 const separated=(a,b)=>a.x+a.width<=b.x||b.x+b.width<=a.x||a.y+a.height<=b.y||b.y+b.height<=a.y;
 const observed={diagram,button,editor:box,chartDock:dock,closedClear:clear(button),editorClear:clear(box),chartClear:separated(box,dock)&&separated(button,dock),fields,images:[closed,opened],stateUnchanged:true};
 report.rows.push(observed);
 if(process.env.PHYSFORGE_EXPECT_HALL_EDITOR_OVERLAP==='clear'){
  assert.ok(observed.closedClear&&observed.editorClear,'owner/editor intersects actual diagram');assert.ok(observed.chartClear,'owner/editor intersects actual chart');
  assert.equal(fields.length,4);assert.ok(fields.every(f=>f.hit&&f.value.length>0));
 }
 report.status=observed.closedClear&&observed.editorClear&&observed.chartClear&&fields.length===4&&fields.every(f=>f.hit)?'PASS_LOCAL_DIAGRAM_CLEAR':'OBSERVED_OVERLAP_OR_FIELD_HOLD';
}catch(e){report.errors.push(String(e.stack||e));report.status='HOLD';await page.screenshot({path:path.join(OUT,'hold.png')}).catch(()=>{});process.exitCode=1;}
finally{fs.writeFileSync(path.join(OUT,'report.json'),JSON.stringify(report,null,2));await browser.close();await new Promise(r=>server.server.close(r))}
