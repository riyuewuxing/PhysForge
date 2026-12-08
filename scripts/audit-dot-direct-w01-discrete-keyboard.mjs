import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {launchBrowser,startDistServer} from './visual-audit.mjs';
const MODEL='wave-vibration-coupling',PRESET='transverse-slope-rule';
const STOCK=['transverse','standing','interference','doppler'],ORDER=['standing','interference','doppler','interference','standing','transverse'];
const GROUP={transverse:'wave-frequency',standing:'wave-frequency',interference:'wave-sources',doppler:'moving-source'};
const KEYS=['amplitude','frequency','wavelength','t'];
const HTML=process.argv.find(x=>x.startsWith('--offline-html='))?.split('=').slice(1).join('=');
if(!HTML)throw Error('Need exact offline export from current approved source');
const OUT='artifacts/dot-direct-w01-discrete-keyboard';
await fs.mkdir(OUT,{recursive:true});
const sha=b=>createHash('sha256').update(b).digest('hex');
const exactSet=(a,b)=>assert.deepEqual([...a].sort(),[...b].sort());
const by=(p,id)=>p.getByTestId(id);
const evidence={model:MODEL,preset:PRESET,scope:'Real W01 D mode/direction/causal UI, safe classroom waves only. Adds no solver advance, new physical scenario, general visual or full-model approval.',source:process.env.GITHUB_SHA,hosts:[],fixture:{path:HTML,sha256:sha(await fs.readFile(HTML))}};
assert.match(evidence.source,/^[0-9a-f]{40}$/);
const prov=JSON.parse(await fs.readFile('apps/web/dist/t02-build-provenance.json','utf8'));
assert.equal(prov.source,evidence.source);assert.equal(prov.indexSha256,sha(await fs.readFile('apps/web/dist/index.html')));
const dist='apps/web/dist';
async function hashes(dir){const entries=(await fs.readdir(dir,{withFileTypes:true})).sort((a,b)=>a.name<b.name?-1:a.name>b.name?1:0),rows=[];
 for(const e of entries){const abs=path.join(dir,e.name),rel=path.relative(dist,abs);if(e.isDirectory())rows.push(...await hashes(abs));else if(rel!=='t02-build-provenance.json')rows.push([rel,sha(await fs.readFile(abs))]);}return rows;}
assert.equal(prov.distSha256,sha(Buffer.from(JSON.stringify(await hashes(dist)))));evidence.build=prov;
let browser,site;
async function audit(host){
 const row={host,status:'HOLD',errors:[],rows:[],screenshots:[]};evidence.hosts.push(row);
 const file=host==='file',id=file?'sf-canvas':'simulation-canvas';
 let ctx,page;
 try{
  ctx=await browser.newContext({viewport:{width:1440,height:900},deviceScaleFactor:1,locale:'zh-CN',offline:file,serviceWorkers:'block'});
  await ctx.route('**/*',route=>{const u=new URL(route.request().url());if(/^https?:$/.test(u.protocol)&&(file||u.origin!==site.origin)){
   row.errors.push(u.href);return route.abort();}return route.continue();});
  page=await ctx.newPage();page.on('pageerror',e=>row.errors.push(String(e)));page.on('console',m=>{if(m.type()==='error')row.errors.push(m.text())});
  await page.goto(file?pathToFileURL(path.resolve(HTML)).href:site.origin+'/PhysForge/?model='+MODEL,{waitUntil:'domcontentloaded'});
  if(file){
   assert.equal(new URL(page.url()).protocol,'file:');
   const t=by(page,'sf-toggle-parameters'),panel=by(page,'sf-parameter-panel');
   if(!(await panel.isVisible()))await t.click();
   await page.locator('[data-preset-id="'+PRESET+'"]').click();
  }else{
   await page.waitForFunction(m=>document.querySelector('[data-testid="app-shell"]')?.getAttribute('data-model-id')===m,MODEL);
   if(!(await by(page,'right-control-panel').isVisible()))await by(page,'btn-tools-parameter-panel').click();
   await by(page,'preset-select').selectOption(PRESET);
  }
  const usePanel=()=>by(page,file?'sf-parameter-panel':'right-control-panel');
  if(!file){const more=usePanel().locator('summary').filter({hasText:'更多参数与图层'});
   if(await more.count()===1&&await more.locator('xpath=..').getAttribute('open')===null)await more.click();}
  const read=()=>by(page,id).evaluate(el=>JSON.parse(el.dataset.waveRendered||'null'));
  async function wait(key,value){
   await page.waitForFunction(({id,key,value})=>{try{const x=JSON.parse(document.querySelector('[data-testid="'+id+'"]').dataset.waveRendered);
    return x.t===0&&x[key]===value;}catch{return false;}},{id,key,value},{timeout:10000});return read();
  }
  const base=await wait('mode','transverse');const stock=Object.fromEntries(KEYS.map(k=>[k,base[k]]));for(const k of KEYS)assert.ok(Number.isFinite(stock[k]),k+' finite native baseline');
  async function invariant(state){
   assert.deepEqual(Object.fromEntries(KEYS.map(k=>[k,state[k]])),stock,'D real edit does not silently change A/f/λ or advance solver time');
   assert.ok(Math.abs(state.waveSpeed-state.frequency*state.wavelength)<1e-10,'independent wave speed fλ remains correct');
  }
  async function select(key,expected){
   let c;
   if(!file)c=page.locator('#param-'+key);
   else{
    const options=usePanel().locator('select'),hits=[];
    for(let i=0;i<await options.count();i++){const z=options.nth(i),ids=await z.locator('option').evaluateAll(a=>a.map(x=>x.value));
     if(ids.length===expected.length&&expected.every(x=>ids.includes(x)))hits.push(z);}
    assert.equal(hits.length,1,'unique exact real standalone enum '+key);c=hits[0];
   }
   assert.equal(await c.count(),1,'unique real mode control');await c.scrollIntoViewIfNeeded();assert.ok(await c.isVisible());
   exactSet(await c.locator('option').evaluateAll(a=>a.map(x=>x.value)),expected);
   return c;
  }
  async function nativeChoice(key,options,dest){
   const c=await select(key,options),ordered=await c.locator('option').evaluateAll(a=>a.map(x=>x.value)),before=await c.inputValue();
   await c.evaluate(el=>{window.__w01DEvents=[];el.addEventListener('change',e=>window.__w01DEvents.push({value:e.target.value,trusted:e.isTrusted}),{once:true});});
   const d=ordered.indexOf(dest)-ordered.indexOf(before);assert.equal(Math.abs(d),1,'no skipped choices in actual author order');
   const keyName=d<0?'ArrowUp':'ArrowDown';await c.focus();await c.press(keyName);
   const state=await wait(key,dest),events=await page.evaluate(()=>window.__w01DEvents);
   assert.deepEqual(events,[{value:dest,trusted:true}]);assert.equal(await c.inputValue(),dest);await invariant(state);
   return {key,before,dest,keyName,event:events[0],state};
  }
  async function snap(name){
   const pth=path.join(OUT,host+'-'+name+'.png'),bytes=await page.screenshot({path:pth});
   row.screenshots.push({path:pth,sha256:sha(bytes)});
  }
  for(const [i,mode] of ORDER.entries()){
   const rr=await nativeChoice('mode',STOCK,mode);
   const expected=GROUP[mode];await by(page,'direct-scalar-'+expected).waitFor({state:'visible',timeout:10000});
   for(const k of new Set(Object.values(GROUP)))assert.equal(await by(page,'direct-scalar-'+k).count(),k===expected?1:0,'only model mode local group '+k);
   row.rows.push({...rr,visibleGroup:expected});if(i<3)await snap('mode-'+mode);
  }
  const now=await read(),dirs=['left','right'];
  for(const direction of [now.direction==='left'?'right':'left',now.direction])row.rows.push(await nativeChoice('direction',dirs,direction));
  const causal=usePanel().getByRole('checkbox',{name:'启用起振因果波前',exact:true});
  assert.equal(await causal.count(),1,'actual native causal checkbox');await causal.scrollIntoViewIfNeeded();
  assert.ok(await causal.isVisible());const orig=await causal.isChecked();
  await causal.evaluate(el=>{window.__w01Causal=[];el.addEventListener('change',e=>window.__w01Causal.push({value:e.target.checked,trusted:e.isTrusted}));});
  for(const v of [!orig,orig]){await causal.click();const state=await wait('causalFront',v);await invariant(state);row.rows.push({key:'causalFront',value:v,state});}
  const causalEvents=await page.evaluate(()=>window.__w01Causal);assert.deepEqual(causalEvents,[{value:!orig,trusted:true},{value:orig,trusted:true}]);row.causalEvents=causalEvents;
  await snap('transverse-restored');assert.deepEqual(row.errors,[]);row.status='PASS_SCOPED_W01_NATIVE_DISCRETE_INPUTS_ONLY';
 }catch(e){row.failure=String(e.stack||e);if(page)try{const f=path.join(OUT,host+'-HOLD.png'),b=await page.screenshot({path:f});row.screenshots.push({path:f,sha256:sha(b)});}catch{}}
 finally{if(ctx)await ctx.close().catch(()=>{});}
}
try{site=await startDistServer();browser=await launchBrowser();await Promise.all([audit('web'),audit('file')]);}
catch(e){evidence.fatal=String(e.stack||e);}
finally{if(browser)await browser.close();if(site?.server)await new Promise(r=>site.server.close(r));}
evidence.status=evidence.hosts.length===2&&evidence.hosts.every(x=>x.status.startsWith('PASS'))?'PASS_SCOPED_W01_NATIVE_DISCRETE_INPUTS_WEB_FILE':'HOLD';
const content=JSON.stringify(evidence,null,2)+'\n';
await fs.writeFile(path.join(OUT,'report.json'),content);await fs.writeFile(path.join(OUT,'report.sha256'),sha(Buffer.from(content))+'  report.json\n');
console.log(JSON.stringify({status:evidence.status,fatal:evidence.fatal,hosts:evidence.hosts.map(x=>({host:x.host,status:x.status,checks:x.rows.length,failure:x.failure}))},null,2));
if(evidence.status==='HOLD')process.exitCode=1;
