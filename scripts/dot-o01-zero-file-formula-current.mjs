import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {launchBrowser} from './visual-audit.mjs';
const root=path.resolve('artifacts/o01-zero-file-formula'),html=path.join(root,'wedge-zero-angle.html'),sha=b=>createHash('sha256').update(b).digest('hex');
const report={source:execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),status:'INCOMPLETE',proof:[],http:[],errors:[],preservedLayerWitness:{run:47407371938,artifact:15880400969}};
let browser,page;
try{
 const bytes=fs.readFileSync(html);report.build={bytes:bytes.length,sha256:sha(bytes)};
 assert.ok(bytes.length<3*1024*1024);
 browser=await launchBrowser();report.browser=browser.version();
 const ctx=await browser.newContext({viewport:{width:1280,height:800},offline:true,deviceScaleFactor:1,locale:'zh-CN',serviceWorkers:'block'});
 await ctx.addInitScript(()=>{window.__nativePhase=[];document.addEventListener('change',e=>{if(e.target instanceof HTMLInputElement&&e.target.type==='checkbox')window.__nativePhase.push({trusted:e.isTrusted,value:e.target.checked});},true);});
 page=await ctx.newPage();page.on('pageerror',x=>report.errors.push(x.message));page.on('request',x=>{if(/^https?:/.test(x.url()))report.http.push(x.url());});
 await page.goto(pathToFileURL(html).href,{waitUntil:'domcontentloaded'});
 const preset=page.getByTestId('sf-o01-presets'),pos=[0,1],phase=page.getByRole('checkbox',{name:'两反射束相对相移 π',exact:true});
 await preset.waitFor();
 assert.equal(await preset.inputValue(),'wedge-zero-angle');assert.equal(new URL(page.url()).protocol,'file:');
 const calc=page.locator('[data-formula-id="wave-optics-eq"]');const annotations=calc.locator('annotation');
 for(const i of pos){
   if(i)await phase.uncheck();
   await page.waitForFunction(v=>Number(document.querySelector('[data-testid="sf-o01-centerIntensity"]')?.textContent)===v,i);
   const canonical=i===0?'\\pi':'0';
   await page.waitForFunction(v=>[...document.querySelectorAll('[data-formula-id="wave-optics-eq"] annotation')].some(e=>e.textContent?.includes('I/I_0='+v)),i.toFixed(2));
   const tex=await annotations.allTextContents();
   assert.equal(tex[0],'h(x)\\equiv0,\\quad I/I_0=\\cos^2(\\delta/2)');
   assert.ok(tex[1].includes('\\delta='+canonical)&&tex[1].includes('I/I_0='+i.toFixed(2))&&tex[1].includes('无有限条纹间距'));
   assert.equal((await page.getByTestId('sf-o01-wedgeFringeSpacingMm').innerText()).trim(),'—');
   assert.equal(await page.getByRole('button',{name:'运行',exact:true}).isDisabled(),true);
   assert.equal(await page.getByRole('button',{name:'单步',exact:true}).isDisabled(),true);
   await calc.scrollIntoViewIfNeeded();
   const full=await page.screenshot({type:'png'}), file=i?'02-bright-native.png':'01-dark-native.png';
   fs.writeFileSync(path.join(root,file),full);
   report.proof.push({file,sha256:sha(full),tex,domIntensity:i});
 }
 assert.deepEqual(await page.evaluate(()=>window.__nativePhase),[{trusted:true,value:false}]);
 assert.deepEqual(report.errors,[]);assert.deepEqual(report.http,[]);
 report.status='PASS_ACTUAL_CURRENT_ZERO_FILE_FORMULA_SCOPED';
}catch(e){report.error=String(e.stack??e);process.exitCode=1;try{await page?.screenshot({path:path.join(root,'failed-native.png')});}catch{}}
finally{await browser?.close();fs.writeFileSync(path.join(root,'report.json'),JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify({status:report.status,error:report.error}));}
