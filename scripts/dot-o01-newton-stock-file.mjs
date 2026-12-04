import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {launchBrowser} from './visual-audit.mjs';

const root=path.resolve('artifacts/o01-newton-stock-file'),html=path.join(root,'newtons-rings-standard.html'),sha=b=>createHash('sha256').update(b).digest('hex');
const report={source:execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),status:'INCOMPLETE',proof:[],http:[],errors:[]};
fs.mkdirSync(root,{recursive:true});
let browser,page;
try {
 const bytes=fs.readFileSync(html);report.build={bytes:bytes.length,sha256:sha(bytes)};
 assert.ok(bytes.length>100000&&bytes.length<6291456);
 if(process.env.GITHUB_SHA)assert.equal(report.source,process.env.GITHUB_SHA);
 browser=await launchBrowser();report.browser=browser.version();
 const ctx=await browser.newContext({viewport:{width:1280,height:800},offline:true,deviceScaleFactor:1,locale:'zh-CN',serviceWorkers:'block'});
 await ctx.addInitScript(()=>{window.__controls=[];document.addEventListener('change',e=>{
  if(e.target instanceof HTMLSelectElement&&e.target.dataset.testid==='sf-o01-presets')window.__controls.push({trusted:e.isTrusted,id:e.target.value});
 },true);});
 page=await ctx.newPage();page.setDefaultTimeout(12000);page.on('pageerror',e=>report.errors.push(e.message));
 page.on('request',q=>{if(/^https?:/.test(q.url()))report.http.push(q.url());});
 await page.goto(pathToFileURL(html).href,{waitUntil:'domcontentloaded'});
 const preset=page.getByTestId('sf-o01-presets'); await preset.waitFor();
 assert.equal(new URL(page.url()).protocol,'file:');
 const phases=[{id:'newtons-rings-standard',phase:true,center:0},{id:'newton-bright-center',phase:false,center:1},{id:'newtons-rings-standard',phase:true,center:0}];
 assert.equal(await preset.inputValue(),phases[0].id);
 for(const [i,k] of phases.entries()){
  if(i)await preset.selectOption(k.id);
  await page.waitForFunction(p=>{const s=JSON.parse(document.querySelector('[data-testid="sf-canvas"]')?.dataset.waveOpticsRendered||'null');return s?.mode==='newtons-rings'&&s?.halfWaveLoss===p.phase&&s?.t===0&&s?.outerTime===0&&Math.abs(s.centerIntensity-p.center)<1e-10;},k);
  const st=await page.getByTestId('sf-canvas').evaluate(c=>JSON.parse(c.dataset.waveOpticsRendered));
  const sg=k.phase?589e-9/2:589e-9/4,theory=1000*Math.sqrt(sg*(4-sg));
  assert.equal(st.wavelengthNm,589);assert.equal(st.lensRadiusR,2);assert.equal(st.refractiveIndexN2,1);
  assert.ok(Math.abs(st.newtonFirstDarkMm-theory)<1e-7);
  const r1=await page.getByTestId('sf-o01-newtonFirstDarkMm').innerText();
  assert.ok(Math.abs(parseFloat(r1)-theory)<.001,JSON.stringify({r1,theory}));
  assert.ok(await page.getByRole('button',{name:'运行',exact:true}).isDisabled());
  assert.ok(await page.getByRole('button',{name:'单步',exact:true}).isDisabled());
  const calc=page.locator('[data-formula-id="wave-optics-eq"]');await calc.scrollIntoViewIfNeeded();
  const math=await calc.locator('annotation').allTextContents();assert.ok(math.length>=2);
  const file=String(i)+'-'+k.id+'.png';const png=await page.screenshot({path:path.join(root,file)});
  report.proof.push({st,r1,theory,math,file,sha256:sha(png)});
 }
 assert.deepEqual(report.proof[0].st,report.proof[2].st);
 assert.deepEqual(report.errors,[]);assert.deepEqual(report.http,[]);
 report.events=await page.evaluate(()=>window.__controls);
 assert.deepEqual(report.events.map(q=>q.id),phases.slice(1).map(q=>q.id));
 report.status='PASS_REAL_FILE_STATIC_PRESET_ROUNDTRIP';
} catch(e) {report.status='HOLD_RETAINED';report.error=String(e.stack??e);process.exitCode=1;try{await page?.screenshot({path:path.join(root,'retained-hold.png')});}catch{}}
finally {await browser?.close();fs.writeFileSync(path.join(root,'report.json'),JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify({status:report.status,error:report.error}));}
