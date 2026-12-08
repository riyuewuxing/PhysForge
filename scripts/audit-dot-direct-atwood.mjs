import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {launchBrowser,startDistServer} from './visual-audit.mjs';
const offline=process.argv[2]==='offline',out='artifacts/dot-direct-atwood-'+(offline?'offline':'web');
fs.mkdirSync(out,{recursive:true});
const report={source:process.env.GITHUB_SHA,rows:[],errors:[],images:[]};
const site=offline?null:await startDistServer(),browser=await launchBrowser();
const ctx=await browser.newContext({viewport:{width:1440,height:900},locale:'zh-CN',offline,serviceWorkers:'block',hasTouch:offline});
const p=await ctx.newPage();p.setDefaultTimeout(12000);
p.on('pageerror',e=>report.errors.push(e.message));p.on('request',r=>{if(/^https?:/.test(r.url())&&(!site||!r.url().startsWith(site.origin+'/')))report.errors.push(r.url());});
try{
 await p.goto(offline?pathToFileURL(process.cwd()+'/artifacts/direct-offline-html/b4.html').href:site.origin+'/PhysForge/?model=builder-mechanics-lab');
 if(!offline){await p.waitForFunction(()=>document.querySelector('[data-testid="app-shell"]')?.dataset.modelId==='builder-mechanics-lab');await p.getByTestId('preset-select').selectOption('atwood-udwadia-analytical');}
 const button=p.getByTestId('direct-scalar-atwood-load');
 if(offline)await button.tap();else await button.click();
 const field=p.getByTestId('direct-scalar-value-massRatio');await field.fill('2.5');
 const apply=field.locator('xpath=..').getByRole('button',{name:'应用'});
 if(offline)await apply.tap();else await apply.click();
 const size=2.5,want=2*9.8*size/(1+size),id=offline?'sf-canvas':'simulation-canvas';
 const f=await p.waitForFunction(({id,want})=>{
  const d=JSON.parse(document.querySelector('[data-testid="'+id+'"]')?.dataset.b4Rendered||'null');
  return d?.scenario==='atwood-constrained'&&d.t===0&&Math.abs(d.constraintTensionN-want)<1e-7&&d.primaryVy===0&&d.secondaryVy===0?d:false;
 },{id,want});
 assert.deepEqual(report.errors,[]);
 report.rows.push({massKg:size,expectedN:want,actual:(await f.jsonValue()).constraintTensionN,initialEpoch:true});
 const file='atwood-tension.png',b=await p.screenshot({path:out+'/'+file});report.images.push({file,sha256:createHash('sha256').update(b).digest('hex')});
}catch(e){report.error=String(e.stack??e);throw e;}
finally{fs.writeFileSync(out+'/report.json',JSON.stringify(report,null,2));await ctx.close();await browser.close();if(site)await new Promise(r=>site.server.close(r));}
