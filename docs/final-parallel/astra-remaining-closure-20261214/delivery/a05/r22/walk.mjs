// MIT. Exercise the delivered file tree offline, with its NEW distinct classroom and menu versions.
import {chromium} from 'playwright';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
const root=path.resolve('classroom');
const folder=k=>path.resolve(root,k);
const digest=k=>createHash('sha256').update(fs.readFileSync(folder(k))).digest('hex');
const data=JSON.parse(fs.readFileSync(folder('INDEX.json')));
const url=pathToFileURL(folder('START.html')).href;
const expected=data.native.map(r=>'native/'+r.file);
assert.equal(data.product,process.env.PF_UI_PRODUCT);
assert.equal(data.nativeComponent.product,'465538eb9fafb229af0cedaf04566d06e9a52065');
assert.equal(data.workflow,'afa89cb9b17bfbb3f7ec113eb37d05160a1159a3');
assert.equal(data.guide,'4f68e8e3a3ee2f621e2ab05800489d24dccf3c9320ce942459b4571e4eb0a594');
assert.equal(data.guide,digest('START.html'));
assert.equal(data.thermalComponent.id,16692820861);assert.equal(data.nativeComponent.verified,218);
assert.equal(data.native.filter(v=>v.shard==='thermal'&&v.model==='thermo-cycles-kinetic-md'&&v.artifact===data.thermalComponent.id).length,7);
assert.equal(expected.length,225);assert.equal(new Set(expected).size,225);
for(const row of data.native)assert.equal(row.sha256,digest('native/'+row.file));
const result={product:data.product,menu:data.guide,source:data.guideSource,runner:process.env.GITHUB_SHA,sessions:[],failures:[],external:[]};
const driver=await chromium.launch({executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH,headless:true});
try{
 for(const [width,height,hasTouch,colorScheme,target,query] of [
   [390,844,true,'light','em-induction-double-rod/single-rod-battery-drive','单杆 反电动势'],
   [820,1180,true,'light','thermo-cycles-kinetic-md/md-400-pollen','400 花粉'],
   [1280,720,false,'dark','em-transformer-grid/high-voltage-10x-vs-20x','远距离 高压输电'],
   [1024,571,true,'dark','builder-circuit-mna/bridge-capacitor-polarity','电桥 极性'],
   [1366,768,false,'dark','em-3d-magnetic-fields/finite-solenoid-3d','螺线管'],
   [1729,863,false,'light','em-induction-double-rod/single-rod-battery-drive','单杆 反电动势']
 ]){
  const ctx=await driver.newContext({viewport:{width,height},hasTouch,colorScheme,offline:true,serviceWorkers:'block'});
  const p=await ctx.newPage();p.setDefaultTimeout(12000);
  p.on('pageerror',e=>result.failures.push(e.message));
  await ctx.route(/^https?:/,r=>{result.external.push(r.request().url());return r.abort()});
  await p.goto(url);assert.equal(await p.evaluate(()=>navigator.onLine),false);
  assert.ok((await p.locator('footer').innerText()).replace(/\s/g,'').includes('课堂版本·45516977目录来源·c9d3aa50'));
  const hits=p.locator('li:visible'),q=p.locator('#search'),tabs=p.locator('#tabs button'),clear=p.locator('#clear');
  assert.deepEqual((await p.locator('li a').evaluateAll(links=>links.map(a=>a.getAttribute('href')))).sort(),expected.slice().sort());
  assert.equal(await hits.count(),225);assert.equal(await tabs.count(),7);
  const stats=await p.evaluate(()=>({wide:document.documentElement.scrollWidth>innerWidth,wrap:[...document.querySelectorAll('li a,button')].filter(a=>a.scrollWidth>a.clientWidth+1||a.getBoundingClientRect().height<44).length}));
  assert.deepEqual(stats,{wide:false,wrap:0});
  await p.screenshot({path:'evidence/menu-'+width+'.png'});
  let total=0;
  for(let i=1;i<=6;i++){await tabs.nth(i).click();total+=await hits.count()}
  assert.equal(total,225);await q.fill('无效查询/none000');assert.equal(await hits.count(),0);assert.ok(await p.locator('#empty').isVisible());
  await clear.click();assert.equal(await hits.count(),225);await q.fill(query);
  const link=p.locator('a[href="native/'+target+'.html"]');
  assert.ok(await link.isVisible());let matches=await hits.count();
  await link.scrollIntoViewIfNeeded();await p.screenshot({path:'evidence/result-'+width+'.png'});
  if(hasTouch)await link.tap();else{await link.focus();await p.keyboard.press('Enter')}
  const shell=p.getByTestId('singlefile-shell');await shell.waitFor();
  assert.equal(await shell.getAttribute('data-model-id'),target.split('/')[0]);
  assert.equal(await shell.getAttribute('data-active-preset'),target.split('/')[1]);
  assert.equal(p.url(),pathToFileURL(folder('native/'+target+'.html')).href);
  await p.screenshot({path:'evidence/open-'+width+'.png'});
  await p.goBack();await q.waitFor();assert.equal(p.url(),url);
  await clear.click();assert.equal(await hits.count(),225);
  result.sessions.push({width,height,hasTouch,colorScheme,total,stats,matches,query,target,returned:true});
  await ctx.close();
 }
 assert.equal(result.sessions.length,6);assert.deepEqual(result.failures,[]);assert.deepEqual(result.external,[]);
}finally{await driver.close();fs.writeFileSync('evidence/walk.json',JSON.stringify(result,null,2)+'\n')}
