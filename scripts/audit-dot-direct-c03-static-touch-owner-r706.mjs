import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {launchBrowser,startDistServer} from './visual-audit.mjs';

const root=process.cwd(),out=path.resolve('artifacts/dot-direct-c03-static-touch-owner-r706');
const viewport={width:390,height:844},model='comp-relativity-quantum-tunneling',preset='minkowski-lorentz-twins';
const ownerId='direct-scalar-minkowski-boost-speed',fieldId='direct-scalar-value-lorentzBeta';
const sha=x=>createHash('sha256').update(x).digest('hex');
const source=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim();
const report={source,scope:'One already paired classroom static Minkowski stock. Trusted browser touch opens only the compact beta owner in each origin, then Escape without any edits or dynamic replay.',rows:[]};
fs.mkdirSync(out,{recursive:true});
const html=path.join(out,preset+'.html');
execFileSync(process.execPath,['apps/singlefile-exporter/export.mjs','--model',model,'--preset',preset,'--out',html],{cwd:root,stdio:'inherit',timeout:150000});
const content=fs.readFileSync(html);
assert.ok(content.length>0&&content.length<=2500000);
report.file={name:path.basename(html),bytes:content.length,sha256:sha(content)};
const server=await startDistServer(),browser=await launchBrowser();
try{
  for(const host of ['web','file']){
    const offline=host==='file',row={host,status:'HOLD',errors:[],png:[]};report.rows.push(row);
    const ctx=await browser.newContext({viewport:offline?viewport:{width:1440,height:900},deviceScaleFactor:1,offline,locale:'zh-CN',hasTouch:true,serviceWorkers:'block'});
    const page=await ctx.newPage();page.setDefaultTimeout(12000);
    page.on('pageerror',e=>row.errors.push(e.message));
    page.on('request',q=>{if(/^https?:/i.test(q.url())&&(offline||!q.url().startsWith(server.origin+'/')))row.errors.push('external request')});
    await page.route('**/*',q=>/^https?:/i.test(q.request().url())&&(offline||!q.request().url().startsWith(server.origin+'/'))?q.abort():q.continue());
    const capture=async label=>{const name=host+'-'+label+'.png';const b=await page.screenshot({path:path.join(out,name),animations:'disabled'});row.png.push({name,bytes:b.length,sha256:sha(b)});};
    try{
      await page.goto(offline?pathToFileURL(html).href:server.origin+'/PhysForge/?model='+model+'&preset='+preset,{waitUntil:'domcontentloaded'});
      if(!offline){
        const selector=page.getByTestId('preset-select');await selector.waitFor({state:'attached'});assert.equal(await selector.inputValue(),preset);
        await page.setViewportSize(viewport);const close=page.getByTestId('btn-close-parameter-panel');if(await close.isVisible())await close.click();
      }else assert.equal(new URL(page.url()).protocol,'file:');
      const canvasId=offline?'sf-canvas':'simulation-canvas';
      const canvas=page.getByTestId(canvasId);
      await page.waitForFunction(id=>{const s=JSON.parse(document.querySelector('[data-testid="'+id+'"]')?.dataset.relativityQuantumRendered||'null');return s?.mode==='minkowski-relativity'&&s.t===0&&s.params?.lorentzBeta===.6&&s.params?.eventX===3&&s.params?.eventCt===5},canvasId);
      const snap=()=>canvas.evaluate(el=>{const a=JSON.parse(el.dataset.relativityQuantumRendered||'null'),v=a.params;return {mode:a.mode,t:a.t,beta:v.lorentzBeta,x:v.eventX,ct:v.eventCt}});
      const before=await snap();
      const owner=page.getByTestId(ownerId);await owner.waitFor({state:'visible'});assert.equal(await owner.getAttribute('aria-expanded'),'false');
      const box=await owner.boundingBox();assert.ok(box&&box.x>=0&&box.y>=0&&box.x+box.width<=390.5&&box.y+box.height<=844.5);
      const pt=[box.x+box.width/2,box.y+box.height/2];
      assert.equal(await page.evaluate(([x,y])=>document.elementFromPoint(x,y)?.closest('[data-testid]')?.dataset.testid,pt),ownerId);
      await page.evaluate(()=>{window.__c03TouchAfterBoot={down:[],edits:0,submit:0};const m=window.__c03TouchAfterBoot;
        document.addEventListener('pointerdown',e=>m.down.push({type:e.pointerType,trusted:e.isTrusted,target:e.target?.closest('[data-testid]')?.dataset.testid||null,x:e.clientX,y:e.clientY}),true);
        for(const kind of ['input','change'])document.addEventListener(kind,()=>m.edits++,true);
        document.addEventListener('submit',e=>{m.submit++;e.preventDefault()},true);
      });
      await capture('closed');
      await page.touchscreen.tap(...pt);
      await owner.waitFor({state:'visible'});
      const field=page.getByTestId(fieldId);await field.waitFor({state:'visible'});
      assert.equal(await owner.getAttribute('aria-expanded'),'true');
      assert.equal(await field.inputValue(),'0.6');
      assert.ok(await field.evaluate(el=>{const b=el.getBoundingClientRect();return document.elementFromPoint(b.x+b.width/2,b.y+b.height/2)===el}));
      await capture('opened');
      await field.press('Escape');await field.waitFor({state:'hidden'});assert.equal(await owner.getAttribute('aria-expanded'),'false');
      const after=await snap();assert.deepEqual(after,before);
      const events=await page.evaluate(()=>({...window.__c03TouchAfterBoot,maxTouchPoints:navigator.maxTouchPoints}));
      assert.ok(events.maxTouchPoints>0&&events.down.length===1&&events.down[0].trusted&&events.down[0].type==='touch'&&events.down[0].target===ownerId);
      assert.deepEqual([events.edits,events.submit],[0,0]);assert.deepEqual(row.errors,[]);
      row.events=events;row.sameExactStaticState=true;
      await capture('restored');row.status='PASS_SCOPED_STATIC_DISCLOSURE_ONLY';
    }catch(e){row.error=String(e.stack||e);await capture('HOLD').catch(()=>{})}finally{await ctx.close()}
  }
}finally{await browser.close();await new Promise(r=>server.server.close(r))}
report.status=report.rows.length===2&&report.rows.every(r=>r.status.startsWith('PASS'))?'PASS_SCOPED':'HOLD';
fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(report,null,2));
if(report.status==='HOLD')process.exitCode=1;
