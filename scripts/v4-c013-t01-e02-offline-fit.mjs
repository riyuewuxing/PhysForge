import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {launchBrowser} from './visual-audit.mjs';
const out='artifacts/c013-t01-e02-offline-fit';
fs.mkdirSync(out,{recursive:true});
const source=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim();
assert.equal(source,process.env.GITHUB_SHA);
const model='em-capacitor-millikan',html=path.resolve(out,model+'.html');
execFileSync(process.execPath,['apps/singlefile-exporter/export.mjs','--model',model,'--out',html],{stdio:'inherit',timeout:180000});
const ids=['open-switch-distance-invariant','closed-switch-const-u','millikan-oil-drop-balance','top-plate-grounded-potential','millikan-free-fall','millikan-rise-contact','capacitor-reversed-polarity','capacitor-reference-double-gap'];
const viewports=[{width:1024,height:571},{width:1280,height:720},{width:390,height:844}];
const report={source,run:process.env.GITHUB_RUN_ID,status:'RUNNING',rows:[],errors:[],external:[]};
const browser=await launchBrowser();
try{
for(const viewport of viewports){
 const context=await browser.newContext({viewport,deviceScaleFactor:viewport.width===390?2:1,offline:true,serviceWorkers:'block',locale:'zh-CN'});
 const page=await context.newPage();page.setDefaultTimeout(20000);
 page.on('request',r=>{if(/^https?:/.test(r.url()))report.external.push(r.url());});
 page.on('pageerror',e=>report.errors.push(e.message));
 try{
 await page.goto(pathToFileURL(html).href,{waitUntil:'domcontentloaded'});
 assert.equal(await page.evaluate(()=>navigator.onLine),false);
 const canvas=page.getByTestId('sf-canvas'),toggle=page.getByTestId('sf-toggle-parameters');
 const panel=page.getByTestId('sf-parameter-panel');
 const read=()=>canvas.evaluate(c=>JSON.parse(c.dataset.capacitorRendered));
 const geom=()=>canvas.evaluate(c=>({v:JSON.parse(c.dataset.capacitorView),rect:c.getBoundingClientRect().toJSON()}));
 const settle=()=>page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
 for(const id of ids){
 if(await toggle.getAttribute('aria-expanded')!=='true')await toggle.click();
 const button=panel.locator('[data-preset-id="'+id+'"]');await button.click();
 await settle();assert.equal(await button.getAttribute('aria-pressed'),'true');
 const initial=await read();assert.equal(initial.t,0);
 // At phone width the parameter drawer overlays the stage; close it before assessing usable geometry.
 if(viewport.width===390)await toggle.click();
 await canvas.scrollIntoViewIfNeeded();await settle();
 const {v,rect}=await geom();const top=v.boxes.find(b=>b.id==='top-plate'),bottom=v.boxes.find(b=>b.id==='bottom-plate');
 const row={viewport,id,initial,geometry:v,rect,topWidth:top.right-top.left-4,bottomWidth:bottom.right-bottom.left-4};
 report.rows.push(row);
 await page.screenshot({path:path.join(out,viewport.width+'-'+id+'.png'),animations:'disabled'});
 // Bounds and width must independently pass; a near-zero geometry cannot satisfy the fit.
 assert.ok(row.topWidth>=80&&row.bottomWidth>=100,'degenerate plates '+JSON.stringify({id,viewport,width:row.topWidth,bottom:row.bottomWidth}));
 for(const b of v.boxes)assert.ok(b.left>=v.safe.left-1&&b.right<=v.safe.right+1&&b.top>=v.safe.top-1&&b.bottom<=v.safe.bottom+1,'box outside safe '+JSON.stringify({id,viewport,b,safe:v.safe}));
 assert.ok(rect.top>=0&&rect.bottom<=viewport.height+1,'canvas not fully visible '+JSON.stringify({id,viewport,rect}));
 await page.getByRole('button',{name:'单步',exact:true}).click();
 await page.waitForFunction(()=>JSON.parse(document.querySelector('[data-testid="sf-canvas"]').dataset.capacitorRendered).t>0);
 row.stepped=await read();await page.getByRole('button',{name:'复位',exact:true}).click();
 await settle();assert.deepEqual(await read(),initial);
 row.resetExactly=true;
 }
 }finally{await context.close();}
}
assert.equal(report.rows.length,24);assert.deepEqual(report.errors,[]);assert.deepEqual(report.external,[]);
report.status='PASS_SCOPED';
}finally{
 await browser.close();
 fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(report,null,2));
 const files=fs.readdirSync(out).filter(f=>f!=='SHA256SUMS').sort();fs.writeFileSync(path.join(out,'SHA256SUMS'),files.map(f=>createHash('sha256').update(fs.readFileSync(path.join(out,f))).digest('hex')+'  '+f).join('\n')+'\n');
}
