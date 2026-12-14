// MIT. Standalone classroom, synthetic writes only, fresh browser profiles.
// Exercise the public UI. Block/unblock *only* this fixture's IndexedDB; no
// access to teacher data, other sites, real pickers or an external service.
// The browser fixture owns only in-memory strings. No file handles are requested.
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
assert.equal(product,'22d4fe86e2fc77743ea318e8f4ac005b49fc6ad7');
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
    const hook={down,count:0,calls:0,opens:0,writes:0,closes:0,last:'sentinel'};
    // Use a synthetic adapter from first navigation, verify it before each use.
    const open=async()=>{
      hook.calls++;
      return {name:'temporary-test',getFileHandle:async name=>{
        if(name!=='physforge-vault-snapshot.json')throw Error('unexpected name');
        hook.opens++;
        return {createWritable:async()=>({
          write:async s=>{hook.writes++;hook.last=s;},
          close:async()=>{hook.closes++}
        })};
      }};
    };
    hook.stub=open;
    Object.defineProperty(window,'showDirectoryPicker',{value:open,configurable:false});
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
  const sync=async()=>{
    assert.equal(await p.evaluate(()=>window.showDirectoryPicker===window.fixture.stub),true);
    await p.getByRole('button',{name:'目录同步',exact:true}).click();
  };
  const snapshot=()=>p.evaluate(()=>{
    const {calls,opens,writes,closes,last}=window.fixture;
    return {calls,opens,writes,closes,untouched:last==='sentinel',
      total:last==='sentinel'?0:JSON.parse(last).length,
      user:last==='sentinel'?0:JSON.parse(last).filter(r=>r.source==='user').length};
  });
  const save=async()=>{await id('btn-vault-save').click();await status.filter({hasText:/收藏/}).waitFor()};
  return {p,ctx,save,set,sync,snapshot,problem,status,hint,t};
}
try {
  const temp=await profile('temporary',true,390,844);
  await temp.save();await temp.hint.waitFor();
  await temp.set(false);
  await temp.sync();await temp.problem.filter({hasText:/不能覆盖目录备份/}).waitFor();
  temp.t.refused=await temp.snapshot();
  assert.equal(temp.t.refused.calls,0);assert.equal(temp.t.refused.untouched,true);
  await temp.ctx.close();

  const disk=await profile('persistent');
  await disk.save();await disk.set(true);await disk.sync();
  await disk.problem.filter({hasText:/暂时无法访问/}).waitFor();
  disk.t.interrupted=await disk.snapshot();
  assert.equal(disk.t.interrupted.calls,1);assert.equal(disk.t.interrupted.opens,0);
  assert.equal(disk.t.interrupted.untouched,true);
  await disk.set(false);await disk.sync();
  await disk.status.filter({hasText:/已同步 11 条/}).waitFor();
  disk.t.recovered=await disk.snapshot();
  assert.deepEqual(disk.t.recovered,{calls:2,opens:1,writes:1,closes:1,untouched:false,total:11,user:1});

  // Well-formed empty archive with an inconsistent record count. Reject before committing.
  const fixture=execFileSync('python3',['-c',String.raw`
import io,zipfile,json,sys
b=io.BytesIO()
with zipfile.ZipFile(b,'w') as z:z.writestr('manifest.json',json.dumps(dict(schemaVersion='2.0',recordCount=1)))
sys.stdout.buffer.write(b.getvalue())
`]);
  await disk.p.locator(upload).setInputFiles({name:'synthetic-count.zip',mimeType:'application/zip',buffer:fixture});
  await disk.problem.filter({hasText:/manifest\/count/}).waitFor();
  disk.t.rejectedManifest=await disk.problem.innerText();
  await disk.sync();await disk.status.filter({hasText:/已同步 11 条/}).waitFor();
  disk.t.retained=await disk.snapshot();
  assert.deepEqual(disk.t.retained,{calls:3,opens:2,writes:2,closes:2,untouched:false,total:11,user:1});
  await disk.ctx.close();
  assert.deepEqual(item.errors,[]);
  item.status='CHECKED_MOCK_HANDLE_REAL_BROWSER';
} finally {
  fs.writeFileSync('evidence/directory.json',JSON.stringify(item,null,2)+'\n');
  await browser.close();server.close();
}
console.log('A07_DIRECTORY',JSON.stringify(item));
