
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { launchBrowser } from './visual-audit.mjs';

const scope=JSON.parse(fs.readFileSync('docs/final-parallel/sol-closure-20261210/p03/OFFLINE_REPRESENTATIVE_SCOPE.json','utf8'));
const shard=Number(process.env.PF_SLICE),product=process.env.PF_UI_PRODUCT;
const assertOutput=sha=>assert.match(sha??'',/^[0-9a-f]{40}$/);
assertOutput(product);assertOutput(process.env.GITHUB_SHA);
assert.ok(Number.isInteger(shard)&&shard>=0&&shard<6);
assert.equal(scope.cases.length,42);assert.equal(new Set(scope.cases.map(x=>x.model)).size,42);
assert.ok(scope.cases.every(x=>x.model!=='stse-em-launch-regen-brake'&&/^[a-z0-9-]+$/.test(x.model)&&/^[a-z0-9-]+$/.test(x.preset)));
assert.ok(!fs.existsSync('simulations/stse-em-launch-regen-brake'));
const cases=scope.cases.filter((_,i)=>i%6===shard);
assert.equal(cases.length,7);
const dir='artifacts/p03-standalone-'+shard;fs.mkdirSync(dir,{recursive:true});
const report={source:process.env.GITHUB_SHA,product,shard,scope:scope.scope,results:[]};
const digest=b=>createHash('sha256').update(b).digest('hex'), flush=()=>fs.writeFileSync(dir+'/report.json',JSON.stringify(report,null,2)+'\n');
const browser=await launchBrowser();
report.browser=browser.version();
try{
  for(const entry of cases){
    const row={...entry,external:[],errors:[],paints:[]};report.results.push(row);flush();
    const stem=entry.model+'--'+entry.preset;
    const dst=path.resolve(dir,stem+'.html');
    const result=spawnSync(process.execPath,['apps/singlefile-exporter/export.mjs','--model',entry.model,'--preset',entry.preset,'--out',dst],{encoding:'utf8',timeout:120000,maxBuffer:8000000});
    fs.writeFileSync(dir+'/'+stem+'-build.log',result.stdout+'\n'+result.stderr);
    row.buildExit=result.status;
    let context;
    try{
      assert.equal(result.status,0,'exact standalone build: '+result.error);
      const b=fs.readFileSync(dst);row.output={file:path.basename(dst),bytes:b.length,sha256:digest(b)};
      assert.ok(b.length>0&&b.length<2500000,'strict under 2.5MB file cap');
      context=await browser.newContext({offline:true,viewport:{width:1024,height:768},locale:'zh-CN',deviceScaleFactor:1,serviceWorkers:'block'});
      await context.route('**/*',r=>/^https?:/i.test(r.request().url())?(row.external.push(r.request().url()),r.abort()):r.continue());
      const page=await context.newPage();page.setDefaultTimeout(14000);
      page.on('pageerror',e=>row.errors.push(e.message));
      await page.goto(pathToFileURL(dst).href,{waitUntil:'domcontentloaded'});
      const see=async tag=>{
        const root=page.getByTestId('singlefile-shell'),canvas=page.getByTestId('sf-canvas');
        await root.waitFor({state:'visible'});
        assert.equal(await root.getAttribute('data-model-id'),entry.model);
        assert.equal(new URL(page.url()).protocol,'file:');
        await canvas.waitFor({state:'visible'});
        const frame=await canvas.evaluate(async el=>{
          await document.fonts.ready;
          for(let i=0;i<4;i++)await new Promise(requestAnimationFrame);
          const ctx=el.getContext('2d'),w=el.width,h=el.height;
          const img=ctx.getImageData(0,0,w,h).data,spans=new Set();
          for(let i=0;i<img.length;i+=52)spans.add(img[i]+256*img[i+1]+256*256*img[i+2]);
          return {w,h,colors:spans.size,paintMarkers:Object.keys(el.dataset).filter(k=>/render|flow|field/i.test(k))};
        });
        assert.ok(frame.w>300&&frame.h>=220&&frame.colors>=8,'live distinct canvas colors, no blank shell');
        const image=stem+'-'+tag+'.png',data=await page.screenshot({path:dir+'/'+image});
        row.paints.push({...frame,tag,image,sha256:digest(data)});
      };
      await see('cold');
      await page.reload({waitUntil:'domcontentloaded'});await see('reload');
      assert.deepEqual(row.errors,[]);assert.deepEqual(row.external,[]);
      row.result='PASS_SCOPED_NATIVE_FILE_BOOT_AND_RELOAD';
    }catch(e){row.result='UNVERIFIED';row.reason=String(e?.stack??e);}
    finally{await context?.close();flush();}
  }
}finally{await browser.close();}
report.result=report.results.length===cases.length&&report.results.every(x=>x.result==='PASS_SCOPED_NATIVE_FILE_BOOT_AND_RELOAD')?'PASS_SCOPED':'UNVERIFIED';
flush();
console.log(JSON.stringify(report.results.map(x=>[x.model,x.preset,x.output?.bytes,x.result,x.reason])));
assert.equal(report.result,'PASS_SCOPED');
