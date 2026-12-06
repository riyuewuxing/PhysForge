import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {launchBrowser,startDistServer} from './visual-audit.mjs';
const out='artifacts/v4-b4-incline-tikz-native',model='builder-mechanics-lab';
fs.mkdirSync(out,{recursive:true});
const sha=b=>createHash('sha256').update(b).digest('hex');
const r={source:execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),status:'PENDING',cases:[],errors:[]};
let page,browser,server;
try{
 const s=await startDistServer();server=s.server;browser=await launchBrowser();r.browser=browser.version();
 page=await browser.newPage({viewport:{width:1280,height:720},deviceScaleFactor:1,acceptDownloads:true,locale:'zh-CN',serviceWorkers:'block'});
 page.setDefaultTimeout(13000);page.on('pageerror',e=>r.errors.push(e.message));
 await page.goto(s.origin+'/PhysForge/?model='+model,{waitUntil:'domcontentloaded'});
 await page.waitForFunction(x=>document.querySelector('[data-testid=app-shell]')?.dataset.modelId===x,model);
 for(const [id,scenario] of [['incline-slide-impact','incline-slide'],['ideal-spring-oscillator','spring-oscillator']]){
  const dropdown=page.getByTestId('preset-select');await dropdown.selectOption(id);
  await page.waitForFunction(y=>{const x=JSON.parse(document.querySelector('[data-testid=simulation-canvas]')?.dataset.b4Rendered||'null');return x?.scenario===y&&x.t===0;},scenario);
  const ep=page.getByTestId('btn-export-studio'),tools=page.getByTestId('btn-tools-menu');
  if(await ep.isVisible())await ep.click();else{await tools.click();await page.getByTestId('btn-export-studio-menu').click();}
  await page.getByTestId('tab-export-tikz').click();
  const preview=await page.getByTestId('tikz-code-preview').innerText(),evt=page.waitForEvent('download');
  await page.getByTestId('btn-download-tikz').click();const d=await evt;
  const f=id+'.tex';await d.saveAs(path.join(out,f));const text=fs.readFileSync(path.join(out,f),'utf8');
  assert.equal(preview.trim(),text.trim());
  const body=text.split('\n').filter(x=>x.includes('[thick, fill=black!5]'));
  const polygons=body.filter(x=>x.endsWith('-- cycle;'));
  if(scenario==='incline-slide'){
   assert.ok(polygons.length>=1&&body.length>polygons.length,'real slope rotated, other grounded shape stays axis-aligned');
   const angles=polygons.map(q=>{const a=[...q.matchAll(/\((-?[\d.]+), (-?[\d.]+)\)/g)].map(m=>[+m[1],+m[2]]);assert.equal(a.length,4);
    const slopes=a.map((p,i)=>Math.atan2(a[(i+1)%4][1]-p[1],a[(i+1)%4][0]-p[0])*180/Math.PI);
    return slopes;});
   assert.ok(angles.some(v=>v.some(a=>Math.abs(Math.abs(a)-30)<.15)),JSON.stringify(angles));r.inclineAngles=angles;
  }else assert.ok(body.length>=2&&!polygons.length,'all spring stock blocks keep byte-shape rectangle form');
  const png=await page.screenshot({type:'png'}),n=id+'-actual-tikz-preview.png';fs.writeFileSync(path.join(out,n),png);
  r.cases.push({id,source:f,sourceSHA256:sha(text),png:n,pngSHA256:sha(png),blocks:body,rotated:polygons.length});
  await page.getByTestId('btn-close-export-studio').click();
 }
 assert.deepEqual(r.errors,[]);r.status='PASS_ACTUAL_USER_TIKZ_ROTATED_SLOPE_AND_UPRIGHT_NEGATIVE';
}catch(e){r.error=String(e.stack??e);process.exitCode=1;try{if(page)await page.screenshot({path:path.join(out,'actual-stopped.png')});}catch{}}
finally{await browser?.close();await new Promise(k=>server?.close(k)??k());fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(r,null,2)+'\n');console.log(JSON.stringify({status:r.status,error:r.error}));}
