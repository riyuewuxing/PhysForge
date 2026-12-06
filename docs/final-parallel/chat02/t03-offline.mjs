import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {pathToFileURL} from 'node:url';
import {launchBrowser,auditF03Cases,auditF04Cases} from '../../../scripts/visual-audit.mjs';
const out=path.resolve('artifacts/ui-audit'),source=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim();
fs.mkdirSync(out,{recursive:true});
const hash=b=>createHash('sha256').update(b).digest('hex');
const reports={},failures=[];
const browser=await launchBrowser();
try{
 for(const [model,preset,selector,audit] of [
 ['modern-photoelectric-compton','photoelectric-sodium-violet','sf-f03-presets',auditF03Cases],
 ['modern-rutherford-bohr','rutherford-gold-foil-scatter','sf-f04-presets',auditF04Cases]
 ]){
  const file=path.join(out,model+'.html'),errors=[],network=[];
  let context;
  try{
   execFileSync(process.execPath,['apps/singlefile-exporter/export.mjs','--model',model,'--preset',preset,'--out',file],{stdio:'inherit'});
   const ids=model==='modern-photoelectric-compton'?['photoelectric-sodium-violet','photoelectric-red-below-cutoff','photoelectric-shutter-closed','photoelectric-same-frequency-bright','photoelectric-high-energy-stopped','compton-molybdenum-90deg','compton-forward-zero','compton-backscatter','compton-short-xray']:['rutherford-gold-foil-scatter','bohr-balmer-ensemble-vs-single','bohr-photon-vs-electron-excitation'];
   for(const [size,viewport] of [['desktop',{width:1440,height:900}],['phone',{width:390,height:844}]]){
    context=await browser.newContext({viewport,offline:true,serviceWorkers:'block'});
    const page=await context.newPage();page.setDefaultTimeout(15000);
    page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});page.on('request',r=>{if(/^https?:/.test(r.url()))network.push(r.url());});
    await page.goto(pathToFileURL(file).href);
    const read=()=>page.getByTestId('sf-canvas').evaluate(c=>JSON.parse(c.dataset.quantumRendered||c.dataset.atomicRendered||'null'));
    const show=async()=>{if(!await page.getByTestId('sf-parameter-panel').isVisible())await page.getByTestId('sf-toggle-parameters').click();};
    const hide=async()=>{if(await page.getByTestId('sf-parameter-panel').isVisible())await page.getByTestId('sf-toggle-parameters').click();await page.getByTestId('sf-parameter-panel').waitFor({state:'hidden'});};
    await show();
    const select=async id=>{assert.ok(ids.includes(id));await show();await page.getByTestId(selector).selectOption(id);};
    const cases=await audit(page,true,select),rows=[];
    for(const id of ids){
      await select(id);await page.waitForTimeout(180);await hide();await page.waitForTimeout(180);const state=await read();
      assert.ok(state&&(state.outerTime??state.t)===0);await page.screenshot({path:path.join(out,model+'-'+size+'-'+id+'.png')});rows.push({id,state});
      const initial=await read();await show();const label=page.getByRole('checkbox').filter({hasText:''});const layer=page.locator('[data-testid^="sf-layer-"]').first();
      if(await layer.count()){const checked=await layer.isChecked();await layer.setChecked(!checked);await page.waitForTimeout(100);assert.deepEqual(await read(),initial);await layer.setChecked(checked);await hide();}
    }
    reports[model+'-'+size]={cases,rows,errors:[...errors],network:[...network],bytes:fs.statSync(file).size,htmlSha256:hash(fs.readFileSync(file))};
    assert.deepEqual(errors,[]);assert.deepEqual(network,[]);await context.close();context=null;
   }
  }catch(e){failures.push({model,error:String(e.stack??e),errors,network});}
  finally{if(context)await context.close();}
 }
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
 await show();const layer=page.getByTestId('sf-layer-fieldLines3d');const was=await layer.isChecked();await layer.setChecked(!was);await page.waitForTimeout(100);assert.deepEqual(await read(),late);await layer.setChecked(was);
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
 fs.writeFileSync(out+'/chat02-offline-report.json',JSON.stringify({source,reports,failures,files},null,2));
}
assert.deepEqual(failures,[]);
