// P02: use only the Carnot and rectangular classroom cycles. No fabricated input events,
// no store or canvas mutation. Restore this probe by exact hash when exercising an earlier product.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {pathToFileURL} from 'node:url';
import {launchBrowser,startDistServer} from '../../../scripts/visual-audit.mjs';
const ROOT=process.cwd(),OUT=path.join(ROOT,'artifacts/p02-t02-native'),MODEL='thermo-cycles-kinetic-md';
const BASELINE=process.env.PF_GRID_PHASE==='before', PHASE=BASELINE?'before':'after', HASH=b=>createHash('sha256').update(b).digest('hex');
const GIT=(...args)=>execFileSync('git',args,{encoding:'utf8'}).trim();
const source=GIT('rev-parse','HEAD'),run=process.env.GITHUB_RUN_ID;
assert.equal(source,process.env.PF_PRODUCT_SHA); assert.equal(fs.existsSync('simulations/stse-em-launch-regen-brake'),false);
const report={schema:'physforge.p02.native-thermal-grid.v1',product:source,proofSource:process.env.GITHUB_SHA,run,phase:PHASE,model:MODEL,physicalDevice:'NOT_RUN',geometrySignoff:'NOT_THIS_PROBE',browser:null,fixtureExclusion:['registry','catalog'].map(n=>({path:'simulations/'+n+'.ts',sha256:HASH(fs.readFileSync('simulations/'+n+'.ts'))})),web:null,html:null,hosts:{},status:'HOLD'};
fs.mkdirSync(OUT,{recursive:true});
const html=path.resolve(process.env.PF_OFFLINE_HTML);const bytes=fs.readFileSync(html);
const webIndex=fs.readFileSync('apps/web/dist/index.html','utf8'),entry=webIndex.match(/src="([^"]*\/assets\/index-[^"]+\.js)"/)?.[1];
assert.ok(entry&&entry.startsWith('/PhysForge/assets/'));
report.html={file:path.basename(html),bytes:bytes.length,sha256:HASH(bytes)};report.web={entry,indexSha256:HASH(webIndex)};
const within=(actual,target,abs=2e-7)=>assert.ok(Number.isFinite(actual)&&Math.abs(actual-target)<abs,'physics: '+actual+' vs '+target);
const wanted=['mode','molesN','tHotK','tColdK','compressionRatioV2OverV1','rectPressureRatio','cycleValid','minTemperatureK','maxTemperatureK','efficiencyPct','carnotEfficiencyPct','sumWJ','qInJ','sumQJ','sumDuJ','outerTime'];
function snap(raw){return Object.fromEntries(wanted.filter(k=>Object.hasOwn(raw,k)).map(k=>[k,raw[k]]));}
function science(s){assert.equal(s.cycleValid,1);assert.equal(s.outerTime,0);const u=s.molesN*8.31446261815324,rv=s.compressionRatioV2OverV1,rp=s.rectPressureRatio,w=s.mode==='cycle-carnot'?u*(s.tHotK-s.tColdK)*Math.log(rv):u*s.tColdK*(rp-1)*(rv-1);
const qin=s.mode==='cycle-carnot'?u*s.tHotK*Math.log(rv):u*s.tColdK*(1.5*(rp-1)+2.5*rp*(rv-1));within(s.sumWJ,w);within(s.qInJ,qin);within(s.sumQJ,w);within(s.sumDuJ,0);within(s.efficiencyPct,100*w/qin,1e-8);within(s.maxTemperatureK,s.mode==='cycle-carnot'?s.tHotK:s.tColdK*rp*rv,1e-8);}
const ids=host=>host==='web'?{canvas:'simulation-canvas',preset:'preset-select',slider:'param-slider-'}:{canvas:'sf-canvas',preset:'sf-f02-presets',slider:'sf-param-'};
async function frame(page,i,expected){await page.waitForFunction(({i,expected})=>{const el=document.querySelector('[data-testid="'+i+'"]');if(!el?.dataset.thermalRendered)return false;const s=JSON.parse(el.dataset.thermalRendered);return s.outerTime===0&&Object.entries(expected).every(([k,v])=>s[k]===v);},{i,expected},{timeout:18000});
const s=snap(await page.getByTestId(i).evaluate(e=>JSON.parse(e.dataset.thermalRendered)));science(s);return s;}
const readInput=locator=>locator.evaluate(e=>({value:e.valueAsNumber,min:Number(e.min),max:Number(e.max),step:Number(e.step),valid:e.validity.valid,stepMismatch:e.validity.stepMismatch,rangeOverflow:e.validity.rangeOverflow}));
async function image(page,row,name){const file=row.host+'-'+name+'.png',b=await page.screenshot({animations:'disabled'});fs.writeFileSync(path.join(OUT,file),b);row.images.push({file,bytes:b.length,sha256:HASH(b)});}
let browser,server;
async function test(host){const row={host,status:'HOLD',initial:{},examples:{},images:[],external:[],errors:[],events:[]};report.hosts[host]=row;
const {canvas,preset,slider}=ids(host);const ctx=await browser.newContext({viewport:{width:1440,height:900},deviceScaleFactor:1,locale:'zh-CN',offline:host==='file',serviceWorkers:'block'});
try{await ctx.route('**/*',r=>{const u=new URL(r.request().url());if(['http:','https:'].includes(u.protocol)&&(host==='file'||u.origin!==server.origin)){row.external.push(u.origin);return r.abort();}return r.continue();});
const page=await ctx.newPage();page.setDefaultTimeout(14000);
page.on('pageerror',e=>row.errors.push(String(e.message)));
await page.addInitScript(()=>{window.__p02Native=[];for(const kind of ['click','input','submit','invalid'])document.addEventListener(kind,e=>{const el=e.target,id=el.dataset?.testid??el.getAttribute?.('name')??'';if(id.startsWith('direct-scalar')||el.tagName==='FORM'||kind==='invalid')window.__p02Native.push({kind,id,trusted:e.isTrusted});},true);});
await page.goto(host==='web'?server.origin+'/PhysForge/?model='+MODEL:pathToFileURL(html).href,{waitUntil:'load'});
if(host==='web'){await page.waitForFunction(m=>document.querySelector('[data-testid="app-shell"]')?.dataset.modelId===m,MODEL);const loaded=await page.locator('script[src]').evaluateAll(ss=>ss.map(s=>new URL(s.src).pathname));assert.ok(loaded.includes(entry));row.servedEntry=entry;}
else{const sh=page.getByTestId('singlefile-shell');await sh.waitFor({state:'visible'});assert.equal(await sh.getAttribute('data-model-id'),MODEL);assert.equal(new URL(page.url()).protocol,'file:');}
const sel=page.getByTestId(preset);await sel.selectOption('carnot-ideal-cycle');
const car='carnot-cycle-scalars',rec='rect-cycle-scalars',ratio='compressionRatioV2OverV1',press='rectPressureRatio';
const owner=g=>page.getByTestId('direct-scalar-'+g),input=k=>page.getByTestId('direct-scalar-value-'+k);
async function open(g,k){const o=owner(g);await o.waitFor({state:'visible'});if(await o.getAttribute('aria-expanded')!=='true')await o.click();const f=input(k);await f.waitFor({state:'visible'});return f;}
const apply=f=>f.locator('xpath=..').getByRole('button',{name:'应用'}).click();
row.initial.carnot=await frame(page,canvas,{mode:'cycle-carnot',tHotK:600,tColdK:300,compressionRatioV2OverV1:2.5,molesN:1});
let f=await open(car,ratio);row.initial.carnotField=await readInput(f);assert.equal(row.initial.carnotField.value,2.5);assert.equal(row.initial.carnotField.step,BASELINE?.2:.1);assert.equal(row.initial.carnotField.stepMismatch,BASELINE);assert.equal(row.initial.carnotField.valid,!BASELINE);
const rn=page.getByTestId(slider+ratio);assert.equal(await rn.count(),1);row.initial.inspectorRange=await readInput(rn);if(BASELINE)assert.notEqual(row.initial.inspectorRange.value,2.5);else assert.equal(row.initial.inspectorRange.value,2.5);
await image(page,row,'carnot-stock');await apply(f);
assert.equal(await owner(car).getAttribute('aria-expanded'),BASELINE?'true':'false');
if(!BASELINE){for(const r of [2.6,2.5]){f=await open(car,ratio);await f.fill(String(r));assert.equal((await readInput(f)).valid,true);await apply(f);row.examples['carnot'+r]=await frame(page,canvas,{mode:'cycle-carnot',compressionRatioV2OverV1:r});assert.equal(await owner(car).getAttribute('aria-expanded'),'false');assert.equal((await readInput(rn)).value,r);}}
else{await f.press('Escape');}
await sel.selectOption('rect-pv-thermo-cycle');row.initial.rectangle=await frame(page,canvas,{mode:'cycle-rect-pv',compressionRatioV2OverV1:2.2,rectPressureRatio:2});
f=await open(rec,press);await f.fill('3.5');row.initial.rectMaxField=await readInput(f);assert.equal(row.initial.rectMaxField.stepMismatch,BASELINE);assert.equal(row.initial.rectMaxField.valid,!BASELINE);assert.equal(row.initial.rectMaxField.rangeOverflow,false);await image(page,row,'rectangle-limit-field');await apply(f);
row.examples.rectangleLimit=await frame(page,canvas,{mode:'cycle-rect-pv',rectPressureRatio:BASELINE?2:3.5});
if(!BASELINE){assert.equal((await readInput(page.getByTestId(slider+press))).value,3.5);for(const [val,flag] of [['3.55','rangeOverflow'],['3.45','stepMismatch']]){f=await open(rec,press);await f.fill(val);assert.equal((await readInput(f))[flag],true);await apply(f);assert.equal(await owner(rec).getAttribute('aria-expanded'),'true');row.examples['rejected'+val]=await frame(page,canvas,{mode:'cycle-rect-pv',rectPressureRatio:3.5});await f.press('Escape');}await image(page,row,'rectangle-applied-unchanged-after-invalid');}
row.events=await page.evaluate(()=>window.__p02Native);assert.ok(row.events.some(e=>e.trusted&&e.kind==='click'));assert.ok(row.events.some(e=>e.trusted&&e.kind==='invalid'));if(!BASELINE)assert.ok(row.events.some(e=>e.trusted&&e.kind==='submit'));assert.deepEqual(row.external,[]);assert.deepEqual(row.errors,[]);row.status=BASELINE?'REPRODUCED_ON_UNCHANGED_PRODUCT':'PASS_SCOPED_NATIVE_AND_SCIENCE';
}catch(e){row.error=String(e.stack??e);}finally{await ctx.close();}}
try{browser=await launchBrowser();report.browser=browser.version();server=await startDistServer();await test('web');await test('file');const expected=BASELINE?'REPRODUCED_ON_UNCHANGED_PRODUCT':'PASS_SCOPED_NATIVE_AND_SCIENCE';if(Object.values(report.hosts).length===2&&Object.values(report.hosts).every(r=>r.status===expected))report.status=expected;}
catch(e){report.error=String(e.stack??e);}finally{if(browser)await browser.close();if(server)await new Promise(r=>server.server.close(r));fs.writeFileSync(path.join(OUT,'report.json'),JSON.stringify(report,null,2)+'\n');console.log('P02_BROWSER_RESULT '+JSON.stringify(report));if(report.status==='HOLD')process.exitCode=1;}
