// MIT. Standalone classroom, synthetic writes only, fresh browser profiles.
// Exercise the public UI. Block/unblock *only* this fixture's IndexedDB; no
// access to teacher data, other sites, directory pickers or an external service.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {execFileSync} from 'node:child_process';
import {chromium,firefox,webkit} from 'playwright';

const {GITHUB_REPOSITORY,GITHUB_REF_NAME,GITHUB_SHA,GITHUB_RUN_ID,PF_QA,PF_UI_PRODUCT:product,PF_HOST:host}=process.env;
assert.equal(GITHUB_REPOSITORY,'riyuewuxing/PhysForge');
assert.equal(GITHUB_REF_NAME,'cloud/v4-astra-cloud-completion-a07-20261214');
assert.ok(['root','pages'].includes(host));
const baseline=product==='80cece2224deafba2aeb2c10df3757ddfe8b5f67';
const expected=JSON.parse(fs.readFileSync('evidence/mount.json'));
assert.equal(expected.product,product);
const engine=process.env.PF_ENGINE??'chromium';
const out=host+'-'+engine;
const item={host,product,engine,event:GITHUB_SHA,run:GITHUB_RUN_ID,baseline,entry:expected.entry,tree:expected.manifestSha256,profiles:[],errors:[]};
const {startSubpathServer,isAllowedRequest,basePrefix}=await import(pathToFileURL(path.resolve(PF_QA,'server.mjs')).href);
assert.equal(basePrefix,expected.base);
const {server,origin}=await startSubpathServer();
const url=origin+basePrefix+'?model=thermo-cycles-kinetic-md&preset=md-400-pollen';
const sha=b=>createHash('sha256').update(b).digest('hex');
const upload='input[type=file][accept=".zip"]';
const browser=await ({chromium,firefox,webkit})[engine].launch({headless:true,...(engine==='chromium'?{executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH}:{})});
item.browser=browser.version();
async function profile(label,down=false,width=1280,height=720){
  const t={label,width,height,down,exports:[],captures:[]};
  item.profiles.push(t);
  const ctx=await browser.newContext({viewport:{width,height},acceptDownloads:true,locale:'zh-CN',serviceWorkers:'block'});
  await ctx.addInitScript(({down})=>{
    const real=window.indexedDB;
    // A storage availability fixture, not a change to the application.
    const hook={down,count:0};
    window.fixture=hook;
    Object.defineProperty(window,'indexedDB',{configurable:true,get:()=>{if(hook.down){hook.count++;return undefined}return real}});
  },{down});
  await ctx.route('**/*',route=>{
    if(isAllowedRequest(route.request().url(),origin))return route.continue();
    item.errors.push('unexpected request');return route.abort();
  });
  const p=await ctx.newPage();
  p.setDefaultTimeout(14000);
  p.on('pageerror',e=>item.errors.push(e.message.slice(0,110)));
  const id=x=>p.getByTestId(x),status=id('vault-status'),problem=id('vault-error'),hint=id('vault-memory-only');
  const open=async()=>{
    await id('app-shell').and(p.locator('[data-model-id=thermo-cycles-kinetic-md][data-active-preset=md-400-pollen]')).waitFor();
    assert.equal(await p.evaluate(()=>[...document.scripts].map(n=>n.src).filter(Boolean).map(s=>new URL(s).pathname).find(x=>x.includes('/assets/index-'))),expected.entry);
    await p.keyboard.press('Control+k');
    await id('btn-vault-save').waitFor();
  };
  await p.goto(url);await open();
  const set=async value=>p.evaluate(v=>{window.fixture.down=v},value);
  const clip=async tag=>{
    const toolbar=id('btn-vault-save').locator('..');
    const name=out+'-'+tag+'.png', bytes=await toolbar.screenshot({path:'evidence/'+name});
    const geometry=await toolbar.evaluate(e=>{
      const box=e.getBoundingClientRect(),on=[...e.querySelectorAll('button,[data-testid=vault-memory-only]')].map(k=>{
        const b=k.getBoundingClientRect();
        return {id:k.dataset.testid??'sync',w:Math.round(b.width),h:Math.round(b.height),
          contained:b.left>=box.left-1&&b.right<=box.right+1&&b.left>=-1&&b.right<=window.innerWidth+1};
      });
      return {viewport:[innerWidth,innerHeight],scroll:e.scrollWidth,width:e.clientWidth,on};
    });
    t.captures.push({name,sha256:sha(bytes),geometry});
    if(!baseline)assert.ok(geometry.on.every(r=>r.contained),'control clipped');
  };
  const backup=async tag=>{
    const wait=p.waitForEvent('download');
    await id('btn-vault-export-zip').click();
    const download=await wait;
    const data=fs.readFileSync(await download.path());
    const summary=JSON.parse(execFileSync('python3',['-c',String.raw`
import io,sys,zipfile,json,hashlib
z=zipfile.ZipFile(io.BytesIO(sys.stdin.buffer.read()))
assert not z.testzip()
m=json.loads(z.read("manifest.json"))
a=[json.loads(z.read(n)) for n in z.namelist() if n.startswith("records/")]
assert len(a)==m['recordCount']==len(set(x['id'] for x in a))
personal=sorted(json.dumps(x,sort_keys=True,ensure_ascii=False) for x in a if x.get('source')=='user')
print(json.dumps(dict(total=len(a),user=len(personal),digest=hashlib.sha256('\n'.join(personal).encode()).hexdigest())))
`],{input:data,encoding:'utf8'}));
    t.exports.push({tag,...summary});
    return {data,...summary};
  };
  const restore=async bytes=>{
    await p.locator(upload).setInputFiles({name:'synthetic.zip',mimeType:'application/zip',buffer:bytes});
    await status.filter({hasText:/ZIP.*恢复/}).waitFor();
    return status.innerText();
  };
  const record=async()=>{await id('btn-vault-save').click();await status.filter({hasText:/收藏/}).waitFor();};
  const finish=async()=>{t.denials=await p.evaluate(()=>window.fixture.count);await ctx.close()};
  return {t,p,id,set,status,problem,hint,record,open,clip,backup,restore,finish};
}
try{
  const a=await profile('start-memory',true);
  await a.record();a.t.msg=await a.status.innerText();a.t.warning=await a.hint.count();
  await a.clip('initial');
  const one=await a.backup('before');assert.equal(one.user,1);
  await a.set(false);
  const after=await a.backup('after-access-back');
  a.t.lost=one.digest!==after.digest;
  await a.finish();
  const b=await profile('start-persistent');
  await b.record();
  const base=await b.backup('saved');assert.equal(base.user,1);
  await b.set(true);
  await b.id('btn-vault-save').click();
  await b.problem.or(b.status.filter({hasText:/收藏/})).first().waitFor();
  b.t.report=await b.problem.or(b.status).first().innerText();
  b.t.declined=await b.problem.isVisible();
  await b.clip('interruption');
  if(baseline)await b.backup('during-interruption');
  else{
    let downloads=0;b.p.on('download',()=>{downloads++});
    await b.id('btn-vault-export-zip').click();
    await b.problem.waitFor();assert.equal(downloads,0);
  }
  await b.set(false);
  const saved=await b.backup('after-return');assert.equal(saved.digest,base.digest);
  await b.finish();
  const c=await profile('restore-memory',true,390,844);
  c.t.msg=await c.restore(one.data);c.t.warning=await c.hint.count();
  await c.clip('import');
  const opened=await c.backup('before');assert.equal(opened.digest,one.digest);
  await c.set(false);
  const again=await c.backup('after-access-back');
  c.t.lost=again.digest!==one.digest;
  await c.finish();
  const d=await profile('restore-persistent');
  await d.restore(one.data);
  await d.p.reload();await d.open();
  const disk=await d.backup('reopened');assert.equal(disk.digest,one.digest);
  await d.p.locator(upload).setInputFiles({name:'truncated.zip',mimeType:'application/zip',buffer:one.data.subarray(0,17)});
  await d.problem.waitFor();d.t.badZip='refused';
  const unchanged=await d.backup('after-refusal');assert.equal(unchanged.digest,one.digest);
  await d.finish();
  assert.deepEqual(item.errors,[]);
  if(baseline){
    assert.equal(a.t.lost,true);assert.equal(c.t.lost,true);
    assert.equal(b.t.declined,false);
    item.status='REPRODUCED_DATA_MISSING_FROM_R28_EXPORT';
  }else{
    assert.equal(a.t.warning,1);assert.equal(c.t.warning,1);
    assert.equal(a.t.lost,false);assert.equal(c.t.lost,false);
    assert.equal(b.t.declined,true);
    assert.equal(b.t.denials>0,true);
    item.status='SCOPED_RECOVERY_PASS';
  }
}finally{
  fs.writeFileSync('evidence/'+out+'.json',JSON.stringify(item,null,2)+'\n');
  console.log('A07_PROOF',JSON.stringify(item));
  await browser.close();server.close();
}
