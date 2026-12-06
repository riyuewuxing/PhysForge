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
   context=await browser.newContext({viewport:{width:1440,height:900},offline:true,serviceWorkers:'block'});
   const page=await context.newPage();page.setDefaultTimeout(15000);
   page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});page.on('request',r=>{if(/^https?:/.test(r.url()))network.push(r.url());});
   await page.goto(pathToFileURL(file).href);
   const cases=await audit(page,true,id=>page.getByTestId(selector).selectOption(id));
   reports[model]={cases,errors,network,bytes:fs.statSync(file).size,htmlSha256:hash(fs.readFileSync(file))};
   assert.deepEqual(errors,[]);assert.deepEqual(network,[]);
  }catch(e){failures.push({model,error:String(e.stack??e),errors,network});}
  finally{if(context)await context.close();}
 }
}finally{
 await browser.close();
 const files=fs.readdirSync(out).filter(n=>/\.(png|svg|html)$/.test(n)).sort().map(n=>({name:n,sha256:hash(fs.readFileSync(path.join(out,n)))}));
 fs.writeFileSync(out+'/chat02-offline-report.json',JSON.stringify({source,reports,failures,files},null,2));
}
assert.deepEqual(failures,[]);
