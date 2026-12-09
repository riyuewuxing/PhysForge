import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {pathToFileURL} from 'node:url';
import {launchBrowser,startDistServer,selectPreset} from './visual-audit.mjs';
const out='artifacts/dot-direct-default-owner-regression-r611';
fs.mkdirSync(out,{recursive:true});
const sha=b=>createHash('sha256').update(b).digest('hex');
const report={scope:'Only default scalar editor ownership and previous layout height after E08-specific optional placement metadata. No edit or physical replay. B3 interface mouse and W01 frequency browser touch, each Web and disconnected file.',source:execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),status:'HOLD',rows:[]};
assert.equal(process.env.GITHUB_SHA||report.source,report.source);
const configs=[
 {model:'builder-optics-ray',preset:'tir-water-air',mode:'tir-interface',data:'b3Rendered',owner:'interface',key:'n1',touch:false},
 {model:'wave-vibration-coupling',preset:'transverse-slope-rule',mode:'transverse',data:'waveRendered',owner:'wave-frequency',key:'frequency',touch:true}
];
const {server,origin}=await startDistServer();
let browser;
try{
  browser=await launchBrowser();
  for(const cfg of configs){
    const html=path.resolve(out,cfg.preset+'.html');
    execFileSync(process.execPath,['apps/singlefile-exporter/export.mjs','--model',cfg.model,'--preset',cfg.preset,'--out',html],{encoding:'utf8',timeout:180000,stdio:'inherit'});
    const bytes=fs.readFileSync(html);assert.ok(bytes.length>0&&bytes.length<=2500000);
    for(const [host,offline] of [['web',false],['file',true]]){
      const row={host,preset:cfg.preset,status:'HOLD',errors:[],fixture:{file:path.basename(html),bytes:bytes.length,sha256:sha(bytes)},screenshots:[]};report.rows.push(row);
      const context=await browser.newContext({viewport:{width:1440,height:900},deviceScaleFactor:1,locale:'zh-CN',offline,hasTouch:cfg.touch,serviceWorkers:'block'});
      const page=await context.newPage();page.setDefaultTimeout(13000);
      page.on('pageerror',e=>row.errors.push(e.message));
      page.on('request',r=>{if(/^https?:/.test(r.url())&&(offline||!r.url().startsWith(origin+'/')))row.errors.push('external '+r.url());});
      await page.addInitScript(()=>{
        window.__defaultOwnerNative=[];
        for(const type of ['click','pointerdown','submit'])document.addEventListener(type,e=>{
          const el=e.target instanceof Element?e.target.closest('[data-scalar-group]'):null;
          if(el)window.__defaultOwnerNative.push({type,group:el.dataset.scalarGroup,trusted:e.isTrusted,pointer:e.pointerType||null});
        },true);
      });
      try{
        if(offline){
          await page.goto(pathToFileURL(html).href,{waitUntil:'domcontentloaded'});
          assert.equal(new URL(page.url()).protocol,'file:');
        }else{
          await page.goto(origin+'/PhysForge/?model='+cfg.model+'&preset='+cfg.preset,{waitUntil:'domcontentloaded'});
          await page.locator('[data-testid="preset-select"] option[value="'+cfg.preset+'"]').waitFor({state:'attached'});
          await selectPreset(page,cfg.preset,true);
        }
        const id=offline?'sf-canvas':'simulation-canvas';
        await page.waitForFunction(({id,cfg})=>{
          const c=document.querySelector('[data-testid="'+id+'"]');
          const f=JSON.parse(c?.dataset[cfg.data]||'null');
          return f?.mode===cfg.mode&&f.t===0;
        },{id,cfg});
        const canvas=page.getByTestId(id),read=()=>canvas.evaluate((e,k)=>JSON.parse(e.dataset[k]),cfg.data);
        const initial=await read();
        const owner=page.getByTestId('direct-scalar-'+cfg.owner),field=page.getByTestId('direct-scalar-value-'+cfg.key);
        await owner.waitFor({state:'visible'});
        assert.equal(await owner.getAttribute('aria-expanded'),'false');
        if(cfg.touch)await owner.tap();else await owner.click();
        await field.waitFor({state:'visible'});
        const values=await field.evaluate(el=>{
          const wrap=el.closest('[data-scalar-group]'), r=el.getBoundingClientRect();
          const host=wrap?.querySelector('[id]');
          const actual=document.elementFromPoint(r.left+r.width/2,r.top+r.height/2);
          return {value:Number(el.value),box:r.toJSON(),maxHeight:host?getComputedStyle(host).maxHeight:null,topHit:actual===el||el.contains(actual)};
        });
        assert.equal(values.maxHeight,'185px','default untouched generic editor height');
        assert.ok(values.topHit&&Number.isFinite(values.value)&&values.box.width>30&&values.box.height>15,'a native readable field is the actual hit');
        const file=host+'-'+cfg.preset+'-actual-owner.png';
        const png=await page.screenshot({path:path.join(out,file),animations:'disabled'});
        row.screenshots.push({file,sha256:sha(png),bytes:png.length});
        await field.press('Escape');
        await field.waitFor({state:'hidden'});
        assert.deepEqual(await read(),initial,'read-only owner use keeps every rendered physics field unchanged');
        const native=await page.evaluate(()=>window.__defaultOwnerNative);
        assert.ok(native.some(e=>e.type==='click'&&e.group===cfg.owner&&e.trusted),'real native owner click');
        if(cfg.touch)assert.ok(native.some(e=>e.type==='pointerdown'&&e.trusted&&e.pointer==='touch'));
        assert.equal(native.filter(e=>e.type==='submit').length,0);
        assert.deepEqual(row.errors,[]);
        row.measured={values,native};
        row.status='PASS_SCOPED_DEFAULT_OWNER';
      }catch(e){row.error=String(e.stack||e);}
      finally{await context.close();}
    }
  }
  if(report.rows.length===4&&report.rows.every(r=>r.status==='PASS_SCOPED_DEFAULT_OWNER'))report.status='PASS_SCOPED';
}catch(e){report.error=String(e.stack||e);}
finally{
  fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(report,null,2));
  if(browser)await browser.close();
  await new Promise(r=>server.close(r));
  if(report.status!=='PASS_SCOPED')process.exitCode=1;
}
