import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {pathToFileURL} from 'node:url';
import {launchBrowser} from '../../../scripts/visual-audit.mjs';
const out=path.resolve('artifacts/premerge-s01-offline'),source=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim();
assert.equal(source,process.env.GITHUB_SHA);
assert.ok(!fs.existsSync('simulations/stse-em-launch-regen-brake'));
fs.mkdirSync(out,{recursive:true});
const hash=b=>createHash('sha256').update(b).digest('hex');
const reports={},failures=[];
const browser=await launchBrowser();
try{
 const model='stse-tokamak-magnetic-mirror',file=path.join(out,model+'.html');
 try{
 execFileSync(process.execPath,['apps/singlefile-exporter/export.mjs','--model',model,'--preset','mirror-trapped-bounce','--out',file],{stdio:'inherit'});
 for(const [size,viewport] of [['desktop',{width:1440,height:900}],['phone',{width:390,height:844}]]){
 const context=await browser.newContext({viewport,offline:true,serviceWorkers:'block'}),errors=[],network=[],rows=[];
 try{
 const page=await context.newPage();page.setDefaultTimeout(15000);
 page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>{if(/^https?:/.test(r.url()))network.push(r.url());});
 await page.goto(pathToFileURL(file).href);
 const read=()=>page.getByTestId('sf-canvas').evaluate(c=>JSON.parse(c.dataset.s01Rendered||'null'));
 const ready=()=>page.waitForFunction(()=>!!document.querySelector('[data-testid=sf-canvas]')?.dataset.s01Rendered);
 const show=async()=>{if(!await page.getByTestId('sf-parameter-panel').isVisible())await page.getByTestId('sf-toggle-parameters').click();};
 const hide=async()=>{if(await page.getByTestId('sf-parameter-panel').isVisible())await page.getByTestId('sf-toggle-parameters').click();};
 for(const id of ['mirror-trapped-bounce','mirror-loss-cone-escape','tokamak-helical-confinement']){
 await show();await page.locator('[data-preset-id="'+id+'"]').click();
 await page.waitForFunction(()=>JSON.parse(document.querySelector('[data-testid=sf-canvas]')?.dataset.s01Rendered||'null')?.t===0);
 await hide();await ready();const initial=await read();
 await page.getByTestId('sf-play-pause').click();
 await page.waitForFunction(id=>{const s=JSON.parse(document.querySelector('[data-testid=sf-canvas]')?.dataset.s01Rendered||'null');return s&&(id==='mirror-trapped-bounce'?s.reflectionCount>=1:id==='mirror-loss-cone-escape'?s.escaped:s.t>=1);},id,{timeout:20000});
 if((await page.getByTestId('sf-play-pause').textContent()).includes('暂停'))await page.getByTestId('sf-play-pause').click();
 await page.waitForTimeout(200);const late=await read();
 assert.ok(Math.abs(late.t-late.outerTime)<1e-9);assert.ok(late.keDriftRel<1e-8);
 await page.screenshot({path:path.join(out,'s01-'+size+'-'+id+'-late.png')});
 await show();const layerSection=page.getByTestId('sf-s01-layers');await layerSection.waitFor({state:'visible'});assert.equal(await page.getByTestId('sf-x02-layers').count(),0);const layer=layerSection.getByTestId('sf-layer-fieldLines3d');const was=await layer.isChecked();const canvas=page.getByTestId('sf-canvas');const settle=()=>page.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame)});await settle();const beforeLayer=await canvas.evaluate(c=>c.toDataURL());await layer.setChecked(!was);await settle();const hiddenLayer=await canvas.evaluate(c=>c.toDataURL());assert.notEqual(hiddenLayer,beforeLayer,'actual S01 layer must change paint');assert.deepEqual(await read(),late);await layer.setChecked(was);await settle();assert.equal(await canvas.evaluate(c=>c.toDataURL()),beforeLayer,'S01 layer must restore paint');assert.deepEqual(await read(),late);
 await hide();await page.getByRole('button',{name:'复位',exact:true}).click();await page.waitForFunction(()=>JSON.parse(document.querySelector('[data-testid=sf-canvas]')?.dataset.s01Rendered||'null')?.t===0);
 assert.deepEqual(await read(),initial);rows.push({id,initial,late,layerStatePreserved:true,reset:true});
 }
 reports[model+'-'+size]={rows,errors,network,bytes:fs.statSync(file).size,htmlSha256:hash(fs.readFileSync(file))};assert.deepEqual(errors,[]);assert.deepEqual(network,[]);
 }catch(e){failures.push({model,size,error:String(e.stack??e),errors,network});}finally{await context.close();}
 }
 }catch(e){failures.push({model,error:String(e.stack??e)});}

}finally{
 await browser.close();
 const files=fs.readdirSync(out).filter(n=>/\.(png|svg|html)$/.test(n)).sort().map(n=>({name:n,sha256:hash(fs.readFileSync(path.join(out,n)))}));
 fs.writeFileSync(out+'/report.json',JSON.stringify({source,reports,failures,files},null,2));
}
assert.deepEqual(failures,[]);
assert.equal(Object.keys(reports).length,2);
assert.equal(Object.values(reports).reduce((n,r)=>n+r.rows.length,0),6);
