import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {launchBrowser,startDistServer} from './visual-audit.mjs';

const preset='unequal-double-rod-momentum',model='em-induction-double-rod',dist='apps/web/dist',out='artifacts/e04-unequal-settled-card';
const h=b=>createHash('sha256').update(b).digest('hex');
const read=p=>fs.readFileSync(p,'utf8');
const hashDirectory=d=>fs.readdirSync(d,{withFileTypes:true}).sort((a,b)=>a.name<b.name?-1:a.name>b.name?1:0).flatMap(e=>{
 const p=path.join(d,e.name);return e.isDirectory()?hashDirectory(p):e.name==='t02-build-provenance.json'?[]:[[path.relative(dist,p),h(fs.readFileSync(p))]];
});
const obj={preset,model,source:process.env.PHYSFORGE_PRODUCT_SHA,harness:execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),
 browser:null,errors:[],requests:[],run:process.env.GITHUB_RUN_ID,photos:{},status:'PENDING'};
fs.mkdirSync(out,{recursive:true});
let server,browser,page,origin,failure;
const shot=async(name)=>{
 const f=path.join(out,name),b=await page.screenshot({path:f,timeout:10000});
 obj.photos[name]={bytes:b.length,sha256:h(b),viewport:page.viewportSize()};
};
try{
 const seal=JSON.parse(read(path.join(dist,'t02-build-provenance.json')));obj.build=seal;
 assert.equal(seal.source,obj.source);assert.equal(seal.harness,obj.harness);assert.equal(seal.run,obj.run);
 const files=hashDirectory(dist);
 assert.equal(seal.files,files.length);assert.equal(seal.indexSha256,h(fs.readFileSync(path.join(dist,'index.html'))));assert.equal(seal.distSha256,h(JSON.stringify(files)));
 ({origin,server}=await startDistServer());browser=await launchBrowser();obj.browser=browser.version();
 const ctx=await browser.newContext({viewport:{width:3840,height:2160},deviceScaleFactor:1,locale:'zh-CN',serviceWorkers:'block'});
 page=await ctx.newPage();page.setDefaultTimeout(12000);
 page.on('pageerror',e=>obj.errors.push(e.message));
 page.on('request',r=>{if(/^https?:/.test(r.url())&&!r.url().startsWith(origin+'/'))obj.requests.push(r.url());});
 await page.goto(origin+'/PhysForge/?model='+model,{waitUntil:'domcontentloaded'});
 const id=k=>page.getByTestId(k),pose=async()=>JSON.parse(await id('simulation-canvas').getAttribute('data-induction-rendered'));
 await page.waitForFunction(k=>document.querySelector('[data-testid=app-shell]')?.dataset.modelId===k,model);
 await id('preset-select').selectOption(preset);
 await page.waitForFunction(()=>{
  const c=JSON.parse(document.querySelector('[data-testid=simulation-canvas]')?.dataset.inductionRendered??'null');
  return c?.t===0&&c.rodMode==='double'&&c.railWidth===1.2&&c.railWidth2===.6&&c.v1===4&&c.v2===0;
 });
 obj.initial=await pose();
 await id('btn-tools-menu').click();await id('btn-theme').click();
 await page.waitForFunction(()=>document.documentElement.dataset.theme==='projector');
 if(await id('tools-menu').isVisible())await id('btn-tools-menu').click();
 await id('btn-fullscreen-speech').click();
 // The transient fallback can be quite different. Prove the actually resolved
 // LazyLiveFormulaCard, with the exact new read-only formula and its visible ink.
 const live=id('live-formula-card'),markup=live.getByTestId('live-formula-unequal-rod-weighted-momentum');
 await markup.locator('.katex-html').waitFor({state:'visible'});
 const probe=()=>page.evaluate(()=>{
  const q=s=>document.querySelector(s),loc=s=>'[data-testid="'+s+'"]',card=q(loc('fullscreen-formula')),
   sym=q(loc('live-formula-card')+' '+loc('live-formula-unequal-rod-weighted-momentum')),ro=q(loc('stage-formula-readouts'));
  const rect=x=>{const r=x?.getBoundingClientRect();return r?[r.left,r.top,r.right,r.bottom]:null;};
  const val=[...ro.querySelectorAll('.katex')].find(n=>n.querySelector('annotation')?.textContent.includes('4.800'));
  const bound=n=>n?{tex:n.querySelector('annotation')?.textContent,ink:rect(n.querySelector('.katex-html')),parent:rect(n.closest('.pf-katex-row')??n.parentElement),
    opacity:getComputedStyle(n).opacity}:null;
  return {loaded:Boolean(sym&&card?.contains(sym)),symbol:bound(sym),value:bound(val),
   panel:rect(card),readoutVisibleRegion:rect(q(loc('stage-formula-values'))),title:rect(q(loc('fullscreen-title'))),
   controls:rect(q(loc('fullscreen-controls'))),theme:document.documentElement.dataset.theme,
   canvas:rect(q(loc('simulation-canvas'))),draggableTerms:sym?.querySelectorAll('.pf-live-var').length,
   t:JSON.parse(q(loc('simulation-canvas')).dataset.inductionRendered).t};
 });
 const stable=()=>page.evaluate(async()=>{await document.fonts.ready;for(let i=0;i<14;i++)await new Promise(requestAnimationFrame);});
 await stable();obj.before=await probe();await shot('UHD-projector-settled-weighted-momentum.png');await stable();obj.after=await probe();
 assert.deepEqual(obj.after,obj.before,'actual settled layout persists across independent browser frames/screenshot');
 const v=obj.before;assert.ok(v.loaded&&v.theme==='projector'&&v.draggableTerms===0);
 assert.ok(v.symbol.tex.includes('m_1L_2v_1+m_2L_1v_2')&&v.symbol.tex.includes('\\mathrm{const}'));
 assert.ok(v.value.tex.includes('4.800\\,\\mathrm{kg}\\cdot\\mathrm{m}^2/\\mathrm{s}'));
 const inRect=(a,b)=>a&&b&&a[0]>=b[0]&&a[1]>=b[1]&&a[2]<=b[2]&&a[3]<=b[3]&&a[2]>a[0]&&a[3]>a[1];
 assert.ok(inRect(v.symbol.ink,v.panel)&&inRect(v.value.ink,v.panel)&&inRect(v.value.ink,v.readoutVisibleRegion));
 assert.equal(v.t,0);assert.deepEqual(await pose(),obj.initial);
 assert.deepEqual(obj.errors,[]);assert.deepEqual(obj.requests,[]);
 obj.status='SETTLED_WEIGHTED_UHD_NATIVE_AWAITING_MANUAL_ORIGINAL_REVIEW';
}catch(e){failure=e;obj.status='RED_PRESERVE';obj.red=String(e.stack??e);if(page) await shot('stopped-settled-UHD.png').catch(()=>{});}
finally{
 if(browser)await browser.close().catch(()=>{});if(server)await new Promise(r=>server.close(r));
 fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(obj,null,2)+'\n');
 if(failure){console.error(failure);process.exitCode=1;}
}
