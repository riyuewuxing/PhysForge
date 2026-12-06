import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {launchBrowser,startDistServer,selectPreset,auditS01Physics,auditF03Cases,auditF04Cases} from '../../../scripts/visual-audit.mjs';
const out='artifacts/ui-audit',dist='apps/web/dist',source=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim();
const hash=b=>createHash('sha256').update(b).digest('hex');
const build=JSON.parse(fs.readFileSync(dist+'/t02-build-provenance.json','utf8'));
assert.equal(build.source,source);
const walk=d=>fs.readdirSync(d,{withFileTypes:true}).sort((a,b)=>a.name<b.name?-1:a.name>b.name?1:0).flatMap(e=>{const p=path.join(d,e.name);return e.isDirectory()?walk(p):e.name==='t02-build-provenance.json'?[]:[[path.relative(dist,p),hash(fs.readFileSync(p))]];});
assert.equal(build.distSha256,hash(JSON.stringify(walk(dist))));
fs.mkdirSync(out,{recursive:true});
const {server,origin}=await startDistServer();
let browser;const reports={},errors=[],external=[],failures=[];
try{
 browser=await launchBrowser();
 for(const [model,run] of [
 ['stse-tokamak-magnetic-mirror',(p)=>auditS01Physics(p,origin,n=>p.screenshot({path:out+'/'+n+'.png'}))],
 ['modern-photoelectric-compton',(p)=>auditF03Cases(p,false,id=>selectPreset(p,id,true))],
 ['modern-rutherford-bohr',(p)=>auditF04Cases(p,false,id=>selectPreset(p,id,true),'chat02_N02_')]
 ]){
  const context=await browser.newContext({viewport:{width:1440,height:900},deviceScaleFactor:1,locale:'zh-CN',serviceWorkers:'block',acceptDownloads:true});
  const page=await context.newPage();page.setDefaultTimeout(15000);
  page.on('pageerror',e=>errors.push({model,message:e.message}));page.on('request',r=>{if(/^https?:/.test(r.url())&&new URL(r.url()).origin!==new URL(origin).origin)external.push({model,url:r.url()});});
  try{
   const url=new URL(origin);url.searchParams.set('model',model);
   await page.goto(url.toString(),{waitUntil:'networkidle'});
   await page.waitForFunction(m=>document.querySelector('[data-testid="app-shell"]')?.getAttribute('data-model-id')===m,model);
   reports[model]=await run(page);
  }catch(e){failures.push({model,error:String(e.stack??e)});await page.screenshot({path:out+'/'+model+'-failure.png'}).catch(()=>{});}
  finally{await context.close();}
 }
}finally{
 if(browser)await browser.close();
 await new Promise(resolve=>server.close(resolve));
 const files=fs.readdirSync(out).filter(n=>/\.(png|svg)$/.test(n)).sort().map(n=>({name:n,sha256:hash(fs.readFileSync(out+'/'+n))}));
 fs.writeFileSync(out+'/chat02-report.json',JSON.stringify({source,build,reports,errors,external,failures,files},null,2));
}
assert.deepEqual(failures,[]);assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
