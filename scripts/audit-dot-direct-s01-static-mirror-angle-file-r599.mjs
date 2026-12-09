import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {pathToFileURL} from 'node:url';
import {launchBrowser} from './visual-audit.mjs';

const out='artifacts/dot-direct-s01-static-mirror-angle-file-r599',model='stse-tokamak-magnetic-mirror',preset='mirror-trapped-bounce';
const hash=b=>createHash('sha256').update(b).digest('hex');
fs.mkdirSync(out,{recursive:true});
const report={source:execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),status:'HOLD',
  scope:'Only the existing ideal single-particle mirror classroom initial snapshot. Disconnected file, one native particle-angle input and restoration, independent initial velocity components, no playback, coils, field, device, hardware, or other presets.',images:[],errors:[]};
assert.equal(process.env.GITHUB_SHA||report.source,report.source);
let browser,ctx;
const read=page=>page.getByTestId('sf-canvas').evaluate(c=>JSON.parse(c.dataset.s01Rendered||'null'));
const near=(a,b,tol=1e-7)=>assert.ok(Number.isFinite(a)&&Math.abs(a-b)<tol,JSON.stringify({actual:a,expected:b,tol}));
function validate(d,degrees){
  assert.equal(d.mode,'magnetic-mirror');assert.equal(d.outerTime,0);assert.equal(d.pitchAngleDeg,degrees);
  const rad=degrees*Math.PI/180;
  near(d.vParallel,d.speed0*Math.cos(rad));near(d.vPerp,d.speed0*Math.sin(rad));
  near(Math.hypot(d.vParallel,d.vPerp),d.speed0);
}
async function shot(page,name){
  const b=await page.screenshot({path:path.join(out,name+'.png'),animations:'disabled'});
  report.images.push({file:name+'.png',sha256:hash(b),bytes:b.length});
}
try{
  const html=path.resolve(out,'mirror-trapped-bounce.html');
  execFileSync(process.execPath,['apps/singlefile-exporter/export.mjs','--model',model,'--preset',preset,'--out',html],{encoding:'utf8',timeout:180000,stdio:'inherit'});
  const data=fs.readFileSync(html);
  assert.ok(data.length>0&&data.length<=2500000);
  report.fixture={file:path.basename(html),bytes:data.length,sha256:hash(data)};
  browser=await launchBrowser();
  ctx=await browser.newContext({viewport:{width:1440,height:900},locale:'zh-CN',deviceScaleFactor:1,offline:true,serviceWorkers:'block'});
  const page=await ctx.newPage();
  page.setDefaultTimeout(13000);
  page.on('pageerror',e=>report.errors.push(e.message));
  page.on('request',r=>{if(/^https?:/i.test(r.url()))report.errors.push('unexpected network '+r.url());});
  await page.addInitScript(()=>{
    window.__pfMirrorInputs=[];
    for(const type of ['click','input','submit'])document.addEventListener(type,e=>{
      const t=e.target;if(!(t instanceof Element)||!t.closest('[data-scalar-group="mirror-classroom-angle"]'))return;
      window.__pfMirrorInputs.push({type,trusted:e.isTrusted,value:t instanceof HTMLInputElement?t.value:null});
    },true);
  });
  await page.goto(pathToFileURL(html).href,{waitUntil:'domcontentloaded'});
  assert.equal(new URL(page.url()).protocol,'file:');
  await page.waitForFunction(()=>JSON.parse(document.querySelector('[data-testid="sf-canvas"]')?.dataset.s01Rendered||'null')?.pitchAngleDeg===52);
  const initial=await read(page);validate(initial,52);report.initial=initial;
  const parameters=page.getByTestId('sf-toggle-parameters');if((await parameters.getAttribute('aria-expanded'))==='true')await parameters.click();
  const owner=page.getByTestId('direct-scalar-mirror-classroom-angle');
  const key=page.getByTestId('direct-scalar-value-pitchAngleDeg');
  await owner.waitFor({state:'visible'});
  await shot(page,'authored-static-owner');
  async function apply(from,to,gesture){
    await owner.click();
    assert.equal(await key.inputValue(),String(from));
    assert.deepEqual([await key.getAttribute('min'),await key.getAttribute('max'),await key.getAttribute('step')],['10','85','2']);
    assert.equal(await page.locator('[data-scalar-group="mirror-classroom-angle"] input').count(),1);
    await key.focus();await key.press(gesture);
    assert.equal(await key.inputValue(),String(to));
    await key.press('Enter');
    await page.waitForFunction(deg=>JSON.parse(document.querySelector('[data-testid="sf-canvas"]')?.dataset.s01Rendered||'null')?.pitchAngleDeg===deg,to);
    const d=await read(page);validate(d,to);
    for(const k of ['b0Tesla','mirrorLengthM','coilHalfSpanM','speed0','qOverM','z','bMagT'])assert.equal(d[k],initial[k],k+' is not modified by an initial heading change');
    return d;
  }
  report.edited=await apply(52,54,'ArrowUp');await shot(page,'native-angle-static-components');
  report.restored=await apply(54,52,'ArrowDown');await shot(page,'restored-initial-angle');
  const native=await page.evaluate(()=>window.__pfMirrorInputs);
  assert.ok(native.some(e=>e.type==='input'&&e.trusted&&e.value==='54')&&native.some(e=>e.type==='input'&&e.trusted&&e.value==='52'));
  assert.ok(native.filter(e=>e.type==='submit'&&e.trusted).length===2);
  assert.deepEqual(report.errors,[]);
  report.native=native;report.status='PASS_SCOPED';
}catch(e){report.fail=String(e.stack||e);}
finally{
  fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(report,null,2));
  if(ctx)await ctx.close();if(browser)await browser.close();
  if(report.status!=='PASS_SCOPED')process.exitCode=1;
}
