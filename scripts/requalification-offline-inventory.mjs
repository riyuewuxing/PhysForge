// Independent file:// artifacts: no service worker and no network.
import fs from 'node:fs';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';
import {execFileSync,spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {gzipSync} from 'node:zlib';
import {launchBrowser} from './visual-audit.mjs';

const sha=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim();
const product=process.env.PHYSFORGE_PRODUCT_SHA||sha;
assert.equal(execFileSync('git',['merge-base',product,sha],{encoding:'utf8'}).trim(),product);
const paths=execFileSync('git',['diff','--name-only',product,sha],{encoding:'utf8'}).trim().split('\n').filter(Boolean);
assert.ok(paths.every(x=>/^(?:scripts\/|docs\/|\.github\/workflows\/)/.test(x)),'cannot reuse a previous runtime');
const inventory=fs.readFileSync('docs/v4-visual-preset-inventory.tsv','utf8').trim().split('\n').slice(1).map(l=>l.split('\t')[0]);
// Scope out the mixed-use standalone binary rather than distribute an artifact with non-reviewed modes.
const models=inventory.filter(id=>id!=='stse-em-launch-regen-brake');
assert.equal(new Set(models).size,42);
const parts=Number(process.env.PF_OFFLINE_PARTS||6), shard=Number(process.env.PF_OFFLINE_SHARD||0);
assert.ok(Number.isInteger(shard)&&Number.isInteger(parts)&&shard>=0&&shard<parts);
const expected=models.filter((_,i)=>i%parts===shard);
const out=path.resolve('artifacts/v4-offline-inventory',String(shard));
fs.mkdirSync(out,{recursive:true});
const presets={ 'mech-shm-resonance':'small-angle-pendulum-reference',
  'em-induction-double-rod':'single-rod-battery-drive',
  'builder-optics-ray':'tir-water-air','builder-circuit-mna':'divider-lamp-measurement',
  'em-3d-magnetic-fields':'finite-solenoid-3d','stse-gravity-assist-rendezvous':'slingshot-trailing-speedup' };
const rows=[];
const hash=b=>createHash('sha256').update(b).digest('hex');
const browser=await launchBrowser();
const write=()=>fs.writeFileSync(path.join(out,'report.json'),JSON.stringify({source:sha,product,expected,shard,parts,browser:browser.version(),rows},null,2));
try{
  for(const model of expected){
    const html=path.join(out,model+'.html');
    const row={model,preset:presets[model]??null,errors:[],external:[]};rows.push(row);
    const context=await browser.newContext({offline:true,viewport:{width:1440,height:900},serviceWorkers:'block',locale:'zh-CN'});
    try{
      const args=['apps/singlefile-exporter/export.mjs','--model',model,'--out',html];
      if(presets[model])args.push('--preset',presets[model]);
      const built=spawnSync(process.execPath,args,{encoding:'utf8',timeout:90_000});
      if(built.status!==0)throw new Error('export failed: '+(built.stderr||built.error||built.stdout).toString().slice(-1800));
      const bytes=fs.readFileSync(html);
      row.bytes=bytes.length;row.gzipBytes=gzipSync(bytes).length;row.htmlSha256=hash(bytes);
      const page=await context.newPage();page.setDefaultTimeout(12000);
      page.on('pageerror',e=>row.errors.push(e.message));
      page.on('console',m=>{if(m.type()==='error')row.errors.push(m.text());});
      page.on('request',r=>{if(/^https?:/.test(r.url()))row.external.push(r.url());});
      await page.goto(pathToFileURL(html).href);
      await page.getByTestId('singlefile-shell').waitFor();
      assert.equal(await page.getByTestId('singlefile-shell').getAttribute('data-model-id'),model);
      const canvas=page.getByTestId('sf-canvas');
      await canvas.waitFor();
      assert.ok(await canvas.evaluate(e=>e.width>=100&&e.height>=100));
      const toggle=page.getByTestId('sf-toggle-parameters');
      const prior=await toggle.getAttribute('aria-expanded');
      await toggle.click();assert.notEqual(await toggle.getAttribute('aria-expanded'),prior);
      await toggle.click();assert.equal(await toggle.getAttribute('aria-expanded'),prior);
      const play=page.getByTestId('sf-play-pause');
      if(await play.isEnabled()){
        const begin=+await page.getByTestId('sf-summary-clock').getAttribute('data-sample-time');
        await play.click();
        await page.waitForFunction(t=>+document.querySelector('[data-testid=sf-summary-clock]')?.dataset.sampleTime>t,begin,{timeout:9000});
        await play.click();
        row.interaction='offline running clock and pause';
      }else row.interaction='offline parameter panel; play disabled under this preset';
      const png=await page.screenshot({path:path.join(out,model+'.png')});
      row.pngSha256=hash(png);
      assert.deepEqual(row.external,[]);
    }catch(e){row.errors.push(String(e));}
    finally{await context.close();if(fs.existsSync(html))fs.rmSync(html);write();}
    console.log('OFFLINE_INVENTORY',model,row.bytes??0,row.errors.join(' | '));
  }
  assert.equal(rows.length,expected.length);
  if(rows.some(r=>r.errors.length||r.external.length))process.exitCode=1;
}finally{write();await browser.close();}
