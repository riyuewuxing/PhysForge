import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {pathToFileURL} from 'node:url';
import {launchBrowser} from './visual-audit.mjs';
const model='modern-rutherford-bohr',out='artifacts/dot-direct-n02-current-file-origin-r670';
const cases=[
 ['bohr-balmer-ensemble-vs-single',12.09,['excitedLevelN','populationMode']],
 ['bohr-photon-vs-electron-excitation',12.50,['excitedLevelN','populationMode']]
];
fs.mkdirSync(out,{recursive:true});
const sha=b=>createHash('sha256').update(b).digest('hex');
const report={source:execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),status:'HOLD',scope:'Only previously allowed static Bohr classroom presets at exact compact file origin. Verify actual top graphic clearance and unchanged normal native two-group access; no edits, scattering, sources, apparatus, dynamics, play, step or other modes.',rows:[]};
assert.equal(process.env.GITHUB_SHA||report.source,report.source);
const browser=await launchBrowser();
try{
  for(const [preset,expected,emission] of cases){
    const r={preset,status:'HOLD',errors:[],images:[]};report.rows.push(r);
    const context=await browser.newContext({viewport:{width:390,height:844},deviceScaleFactor:1,locale:'zh-CN',hasTouch:true,offline:true,serviceWorkers:'block'});
    const page=await context.newPage();page.setDefaultTimeout(13000);
    page.on('pageerror',e=>r.errors.push(e.message));
    page.on('request',n=>{if(/^https?:/i.test(n.url()))r.errors.push('external '+n.url());});
    const capture=async name=>{const f=preset+'-'+name+'.png',b=await page.screenshot({path:path.join(out,f),animations:'disabled'});r.images.push({file:f,sha256:sha(b),bytes:b.length});};
    try{
      const html=path.resolve(out,preset+'.html');
      execFileSync(process.execPath,['apps/singlefile-exporter/export.mjs','--model',model,'--preset',preset,'--out',html],{encoding:'utf8',timeout:180000,stdio:'inherit'});
      const data=fs.readFileSync(html);assert.ok(data.length>0&&data.length<=2500000);
      r.fixture={file:path.basename(html),bytes:data.length,sha256:sha(data)};
      await page.goto(pathToFileURL(html).href,{waitUntil:'domcontentloaded'});
      assert.equal(new URL(page.url()).protocol,'file:');
      const big=page.getByRole('button',{name:'大屏模式',exact:true});
      await big.click();
      await page.waitForFunction(()=>document.querySelector('[data-testid="singlefile-shell"]')?.classList.contains('big-screen-mode'));
      const id='sf-canvas',canvas=page.getByTestId(id);
      await page.waitForFunction(({id,expected})=>{
        const c=document.querySelector('[data-testid="'+id+'"]');
        const f=JSON.parse(c?.dataset.atomicRendered||'null');
        return f?.mode==='bohr'&&f.outerTime===0&&Math.abs(f.probeEnergyEv-expected)<1e-8&&c.dataset.atomicDirectViewport;
      },{id,expected});
      const read=()=>canvas.evaluate(c=>({frame:JSON.parse(c.dataset.atomicRendered),viewport:JSON.parse(c.dataset.atomicDirectViewport),rect:c.getBoundingClientRect().toJSON()}));
      const a=await read(),v=a.viewport,c=a.rect;
      const ppm=.24*Math.min(v.width,v.height)*v.scale;
      const scienceTop=c.y+(.5*v.height+v.offsetY-3.5*ppm)*c.height/v.height;
      r.scene={actualCanvas:c,actualViewport:v,actualRoiTop:scienceTop};
      const clear=box=>box&&box.y>=c.y+3&&box.y+box.height<=scienceTop-9&&box.x>=c.x&&box.x+box.width<=c.x+c.width;
      const groupSet=[['n02-bohr-emission',emission],['n02-bohr-probe-kind',['probeKind']]];
      const tested=[];
      for(const [group,keys] of groupSet){
        const owner=page.getByTestId('direct-scalar-'+group);
        await owner.waitFor({state:'visible'});
        const chip=await owner.boundingBox();
        assert.ok(clear(chip),'actual idle chip still inside science footprint '+JSON.stringify({group,chip,scienceTop,viewport:v}));
        await owner.tap();
        const editorId=await owner.getAttribute('aria-controls'),editor=page.locator('[id="'+editorId+'"]');
        await editor.waitFor({state:'visible'});
        const ebe=await editor.boundingBox();
        const shelfCapacity=await editor.evaluate(e=>Number.parseFloat(getComputedStyle(e).maxHeight));
        assert.ok(clear(ebe)&&shelfCapacity>=75,'actual safe shelf must retain 75+ CSS px capacity '+JSON.stringify({group,ebe,scienceTop,shelfCapacity}));
        const checked=[];
        for(const key of keys){
          const field=page.getByTestId('direct-scalar-value-'+key);
          await field.scrollIntoViewIfNeeded();
          const e=await field.evaluate(el=>{
            const b=el.getBoundingClientRect(),w=document.elementFromPoint(b.x+b.width/2,b.y+b.height/2);
            return {value:el.value,hit:w===el||el.contains(w),width:b.width,height:b.height};
          });
          assert.ok(e.hit&&e.value.length>0&&e.width>=38&&e.height>=16,'actual reachable native editor field '+key);
          checked.push(e);
        }
        await capture(group+'-read-only-editor');
        await page.getByTestId('direct-scalar-value-'+keys.at(-1)).press('Escape');
        await editor.waitFor({state:'hidden'});
        tested.push({group,chip,editor:ebe,shelfCapacity,checked});
      }
      await capture('compact-science-and-owners');
      assert.deepEqual(await read(),a,'native read-only owner operations preserve exact camera and physical readback');
      assert.deepEqual(r.errors,[]);
      r.controls=tested;r.status='PASS_SCOPED_ACTUAL_CANVAS_CLEARANCE';
    }catch(e){r.error=String(e.stack||e);await capture('HOLD').catch(()=>{});}
    finally{await context.close();}
  }
  if(report.rows.length===2&&report.rows.every(x=>x.status==='PASS_SCOPED_ACTUAL_CANVAS_CLEARANCE'))report.status='PASS_SCOPED';
}finally{
  fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(report,null,2));
  await browser.close();
  if(report.status!=='PASS_SCOPED')process.exitCode=1;
}
