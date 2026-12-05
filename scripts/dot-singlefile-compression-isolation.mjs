import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {launchBrowser} from './visual-audit.mjs';
const dir=path.resolve('artifacts/v4-singlefile-compression-isolation'),cases={
 'fdtd-obstacle-shadow-bend':{model:'wave-2d-ripple-fdtd',subset:'rippleRendered',key:'slitWidthCells',from:5,to:6,arrow:'ArrowRight'},
 'fdtd-double-slit-fast':{model:'wave-2d-ripple-fdtd',subset:'rippleRendered',key:'waveSpeed',from:2,to:1.9,arrow:'ArrowLeft'},
 'spring-zero-tangent':{model:'mech-spring-separation',subset:'springRendered',key:'initialComp',from:.98,to:.99,arrow:'ArrowRight'}
};
const r={source:execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),cases:{},errors:[]};
fs.mkdirSync(dir,{recursive:true});let browser;
try{
 browser=await launchBrowser();
 for(const [preset,k] of Object.entries(cases)){
  const x=r.cases[preset]={outside:[]};let context;
  try{
   const file=path.join(dir,preset+'.html');
   const log=execFileSync('node',['apps/singlefile-exporter/export.mjs','--model',k.model,'--preset',preset,'--out',file],{encoding:'utf8',stdio:'pipe',timeout:120000});
   const bytes=fs.readFileSync(file);x.export={log,bytes:bytes.length,sha256:createHash('sha256').update(bytes).digest('hex')};
   if(k.model==='wave-2d-ripple-fdtd')assert.ok(!bytes.toString('utf8').includes('mech-spring-separation'),'unrelated model marker remains forbidden');
   else assert.ok(!bytes.toString('utf8').includes('wave-2d-ripple-fdtd'),'converse unrelated marker remains forbidden');
   context=await browser.newContext({viewport:{width:1280,height:800},offline:true,serviceWorkers:'block',locale:'zh-CN'});
   const p=await context.newPage(),id=t=>p.getByTestId(t);p.on('pageerror',e=>r.errors.push(e.message));
   await p.route(/^https?:/,o=>{x.outside.push(o.request().url());return o.abort()});
   await p.goto(pathToFileURL(file).href);
   const cv=id('sf-canvas'), settle=()=>p.evaluate(async()=>{await document.fonts.ready;for(let i=0;i<3;i++)await new Promise(requestAnimationFrame);});
   await cv.waitFor();await settle();
   const read=()=>cv.evaluate((e,k)=>JSON.parse(e.dataset[k]),k.subset);
   const initial=await read();assert.equal(initial[k.key],k.from);
   const gate=id('sf-toggle-parameters');if(await gate.getAttribute('aria-expanded')!=='true')await gate.click();
   const slider=id('sf-param-'+k.key);await slider.scrollIntoViewIfNeeded();await slider.press(k.arrow);await settle();
   const after=await read();assert.equal(after[k.key],k.to);assert.equal(Number(await slider.inputValue()),k.to);
   if(k.key==='initialComp'){assert.equal(await slider.getAttribute('step'),'0.01');assert.equal(after.normalForceN,19.8);}
   else{
    assert.equal(after.screenAverageSamples,0);
    if(k.key==='slitWidthCells')assert.equal(after.geometry.widthCells,13);
    else assert.ok(Math.abs(after.frequency-3.8)<1e-10);
   }
   await id('sf-preset-list').locator('[data-preset-id="'+preset+'"]').click();await settle();assert.deepEqual(await read(),initial);
   await p.getByRole('button',{name:'单步',exact:true}).press('Enter');await settle();let step=await read();
   assert.ok(Math.abs((step.t??step.outerTime)-1/60)<1e-9);x.physical={from:initial[k.key],to:after[k.key],step:step.t??step.outerTime};
   await p.getByRole('button',{name:'复位',exact:true}).press('Enter');await settle();assert.deepEqual(await read(),initial);
   assert.deepEqual(x.outside,[]);await p.screenshot({path:path.join(dir,preset+'-true-offline.png')});x.status='ACTUAL_ENFORCED_SINGLE_MODEL_FILE_PASS';
  }catch(e){x.status='HOLD';x.failure=String(e.stack??e);x.exporterStderr=e.stderr?.toString().slice(-1200)??null;process.exitCode=1;}
  finally{await context?.close();}
 }
 assert.deepEqual(r.errors,[]);
}catch(e){r.failure=String(e.stack??e);process.exitCode=1;}
finally{await browser?.close();fs.writeFileSync(path.join(dir,'report.json'),JSON.stringify(r,null,2));}
