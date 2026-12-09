import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {launchBrowser,startDistServer} from './visual-audit.mjs';

const root=process.cwd(),out=path.resolve('artifacts/dot-direct-c03-static-apply-fast');
const viewport={width:390,height:844},model='comp-relativity-quantum-tunneling',preset='minkowski-lorentz-twins';
const ownerId='direct-scalar-minkowski-boost-speed',fieldId='direct-scalar-value-lorentzBeta';
const sha=x=>createHash('sha256').update(x).digest('hex');
const source=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim();
const report={source,scope:'One already paired classroom static Minkowski stock. Native input and Apply on both real hosts in one paired static classroom preset: beta change and exact restoration at t=0. No other mode or simulation playback.',rows:[]};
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
      const snap=()=>canvas.evaluate(el=>{
        const a=JSON.parse(el.dataset.relativityQuantumRendered||'null'),v=a.params;
        return {mode:a.mode,t:a.t,beta:v.lorentzBeta,x:v.eventX,ct:v.eventCt,metrics:a.lorentz};
      });
      const owner=page.getByTestId(ownerId);
      const field=page.getByTestId(fieldId);
      const read=(s,beta)=>{
        assert.equal(s.mode,'minkowski-relativity');
        assert.deepEqual([s.t,s.x,s.ct,s.beta],[0,3,5,beta]);
        // Independent rational results for the two authorized static classroom states.
        const expected=beta===.6?{gamma:1.25,xPrime:0,ctPrime:4,s2:16,s2Prime:16}
          :{gamma:5/Math.sqrt(21),xPrime:5/Math.sqrt(21),ctPrime:19/Math.sqrt(21),s2:16,s2Prime:16};
        for(const [k,v] of Object.entries(expected)){
          assert.ok(Number.isFinite(s.metrics?.[k])&&Math.abs(s.metrics[k]-v)<1e-9,k+' live rendered static metric differs');
        }
      };
      const before=await snap();read(before,.6);
      await page.evaluate(()=>{
        window.__c03Actual={input:0,apply:0};
        document.addEventListener('input',e=>{
          if(e.isTrusted&&e.target?.dataset?.testid==='direct-scalar-value-lorentzBeta')window.__c03Actual.input++;
        },true);
        document.addEventListener('click',e=>{
          const button=e.target instanceof Element?e.target.closest('button[type="submit"]'):null;
          if(e.isTrusted&&button?.form?.querySelector('[data-testid="direct-scalar-value-lorentzBeta"]'))window.__c03Actual.apply++;
        },true);
      });
      const commit=async (from,to,label)=>{
        await owner.waitFor({state:'visible'});assert.equal(await owner.getAttribute('aria-expanded'),'false');
        await owner.click();await field.waitFor({state:'visible'});
        assert.equal(Number(await field.inputValue()),from);
        await field.fill(String(to));
        assert.ok(await field.evaluate(el=>el.checkValidity()));
        // Filling a draft isn't a physical change. Without Apply the diagram must not move.
        read(await snap(),from);
        await field.locator('xpath=ancestor::form[1]').getByRole('button',{name:'应用',exact:true}).click();
        await field.waitFor({state:'hidden'});
        await page.waitForFunction(({id,beta})=>{
          const s=JSON.parse(document.querySelector('[data-testid="'+id+'"]')?.dataset.relativityQuantumRendered||'null');
          return s?.mode==='minkowski-relativity'&&s.t===0&&s.params?.lorentzBeta===beta;
        },{id:canvasId,beta:to});
        const after=await snap();read(after,to);
        await capture(label);return after;
      };
      await capture('initial');
      row.changed=await commit(.6,.4,'applied');
      row.restored=await commit(.4,.6,'restored');
      assert.deepEqual(row.restored,before);
      row.trusted=await page.evaluate(()=>window.__c03Actual);
      assert.ok(row.trusted.input>=2&&row.trusted.apply===2);
      assert.deepEqual(row.errors,[]);
      row.status='PASS_SCOPED_STATIC_NATIVE_APPLY_RESTORE';
    }catch(e){row.error=String(e.stack||e);await capture('HOLD').catch(()=>{})}finally{await ctx.close()}
  }
}finally{await browser.close();await new Promise(r=>server.server.close(r))}
report.status=report.rows.length===2&&report.rows.every(r=>r.status.startsWith('PASS'))?'PASS_SCOPED':'HOLD';
fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(report,null,2));
if(report.status==='HOLD')process.exitCode=1;
