// PhysForge • MIT. Two genuine immutable releases at one isolated origin;
// this does not contact a production origin, user browser or real vault.
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {chromium} from 'playwright';
const {PF_HOST:host,PF_UI_PRODUCT:product,PF_ART_SOURCE:build,GITHUB_SHA:runner}=process.env;
assert.equal(process.env.GITHUB_REPOSITORY,'riyuewuxing/PhysForge');
assert.equal(process.env.GITHUB_REF_NAME,'cloud/v4-astra-remaining-closure-a05-20261214');
assert.ok(host==='root'||host==='pages');
const base=host==='root'?'/':'/PhysForge/';
const sha=b=>createHash('sha256').update(b).digest('hex');
const read=(p)=>fs.readFileSync(p);
const out='artifacts/rollback/';fs.mkdirSync(out,{recursive:true});
const version=(name,folder,expected,source)=>{
 const f=folder+'/products/'+host;
 const m=JSON.parse(read(f+'.json'));
 assert.equal(m.source,source);assert.equal(m.product,expected);assert.equal(m.base,base);
 const dir=path.resolve(f+'-dist'),names=fs.readdirSync(dir,{recursive:true,withFileTypes:true}).filter(v=>v.isFile())
   .map(v=>path.relative(dir,path.join(v.parentPath,v.name))).sort();
 const sums=names.map(k=>sha(read(dir+'/'+k))+'  ./'+k+'\n').join('');
 assert.equal(sums,read(f+'.SHA256SUMS').toString());assert.equal(sha(sums),m.manifestSha256);
 assert.equal(names.length,m.count);
 return {name,dir,m,sw:sha(read(dir+'/sw.js')),paths:new Set(names)};
};
const before=version('r18','previous','465538eb9fafb229af0cedaf04566d06e9a52065','169841aae402cfc269276a394e0bd9d734af0c31'),next=version('candidate','bound',product,build);
assert.notEqual(before.sw,next.sw);assert.notEqual(before.m.entry,next.m.entry);
let active=before;
const report={runner,build,product,base,phases:[],failed:[],outside:[],errors:[],synthetic:true,productionTouched:false};
const save=()=>fs.writeFileSync(out+'report.json',JSON.stringify(report,null,2));
const mime={'.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.html':'text/html','.wasm':'application/wasm','.json':'application/json','.webmanifest':'application/manifest+json','.png':'image/png','.svg':'image/svg+xml','.woff2':'font/woff2','.woff':'font/woff','.ttf':'font/ttf'};
const server=http.createServer((req,res)=>{
 const u=new URL(req.url,'http://127.0.0.1/'),key=decodeURIComponent(u.pathname.slice(base.length))||'index.html';
 if(u.pathname==='/favicon.ico'){res.writeHead(204);res.end();return;}
 if(!u.pathname.startsWith(base)||!active.paths.has(key)){report.failed.push([active.name,u.pathname]);res.writeHead(404);res.end();return;}
 res.writeHead(200,{'Content-Type':mime[path.extname(key)]||'application/octet-stream','Cache-Control':'no-store'});
 res.end(read(active.dir+'/'+key));
});
await new Promise(ok=>server.listen(0,'127.0.0.1',ok));
const origin='http://127.0.0.1:'+server.address().port,url=origin+base+'?model=em-induction-double-rod&preset=single-rod-battery-drive';
const browser=await chromium.launch({executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH,headless:true});
report.browser=browser.version();
const setup=async()=>{
 const ctx=await browser.newContext({viewport:{width:1440,height:900},acceptDownloads:true,serviceWorkers:'allow',locale:'zh-CN'});
 const p=await ctx.newPage();p.setDefaultTimeout(16000);
 p.on('pageerror',e=>report.errors.push(e.message));
 ctx.on('request',r=>{if(/^https?:/.test(r.url())&&!r.url().startsWith(origin+base))report.outside.push(r.url())});
 return {ctx,p};
};
 const palette=async p=>{await p.keyboard.press('Control+k');await p.getByTestId('command-palette-modal').waitFor({state:'visible'});};
 const closePalette=async p=>{await p.getByRole('button',{name:'关闭搜索面板'}).click();await p.getByTestId('command-palette-modal').waitFor({state:'hidden'});};
 const records=async p=>await p.evaluate(()=>new Promise((resolve,reject)=>{
   const req=indexedDB.open('physforge-workspace-vault-v2');
   req.onerror=()=>reject(req.error);req.onupgradeneeded=()=>{req.transaction.abort();reject(Error('Expected existing database'))};
   req.onsuccess=()=>{const db=req.result;try{const tx=db.transaction('records','readonly'),q=tx.objectStore('records').getAll();q.onsuccess=()=>resolve(q.result);q.onerror=()=>reject(q.error);tx.oncomplete=()=>db.close();}catch(e){db.close();reject(e)}};
 }));

const open=async(p,target=url)=>{
 await p.goto(target,{waitUntil:'load'});await p.getByTestId('simulation-canvas').waitFor();
 await p.evaluate(()=>navigator.serviceWorker.ready);await p.waitForFunction(()=>!!navigator.serviceWorker.controller);
};
const checkLabel=async(p,s)=>{
 const c=await p.evaluate(async()=>{
   const known=await caches.keys(),all=(await Promise.all(known.map(async k=>(await (await caches.open(k)).keys()).map(r=>new URL(r.url).pathname)))).flat();
   return {entry:[...document.scripts].map(s=>new URL(s.src||location.href).pathname).find(p=>p.includes('/assets/index-')),scope:(await navigator.serviceWorker.ready).scope,paths:all,online:navigator.onLine};
 });
 assert.equal(c.entry,active.m.entry);assert.equal(c.scope,origin+base);assert.ok(c.paths.includes(active.m.entry));
 const stale=active===before?next:before;
 assert.ok(!c.paths.includes(stale.m.entry),'old entry remained in this cache after activation');
 assert.ok(c.paths.every(p=>p.startsWith(base)));s.entry=c.entry;s.scope=base;s.cached=c.paths.length;
};
const change=async(p,v)=>{
 active=v;
 await p.evaluate(async()=>{
   const registration=await navigator.serviceWorker.ready;
   const changed=new Promise((resolve,reject)=>{
     const timer=setTimeout(()=>reject(new Error('new real service worker never took control')),60000);
     navigator.serviceWorker.addEventListener('controllerchange',()=>{clearTimeout(timer);resolve(true)},{once:true});
   });
   await registration.update();await changed;
 });
 await open(p);
};
const readBack=async(p,expected)=>{
 const rows=await records(p);
 assert.deepEqual(rows.filter(x=>x.source==='user').sort((a,b)=>a.id.localeCompare(b.id)),[...expected].sort((a,b)=>a.id.localeCompare(b.id)));
 return {user:expected.length,userHash:sha(JSON.stringify(expected)),builtins:rows.filter(x=>x.source==='builtin').length};
};
const expectItem=async(p,id)=>{await p.getByTestId('command-palette-input').fill(id);await p.getByTestId('palette-item-vault:'+id).waitFor()};
const backup=async(p,stage)=>{
 const [dl]=await Promise.all([p.waitForEvent('download'),p.getByTestId('btn-vault-export-zip').click()]);
 const file=out+stage+'.zip';await dl.saveAs(file);const data=read(file);assert.equal(data.subarray(0,2).toString(),'PK');
 return {file,bytes:data.length,sha256:sha(data)};
};
const add=async(p)=>{
 await p.getByTestId('btn-vault-save').click();await p.getByTestId('vault-status').filter({hasText:'已收藏'}).waitFor();
 return (await records(p)).filter(x=>x.source==='user');
};
const stage=tag=>{const r={tag};report.phases.push(r);save();return r};
const finish=r=>{r.ok=true;save();console.log(JSON.stringify(r))};
try{
 const {ctx,p}=await setup();
 const seed=stage('R18 UI save and independent backup');await open(p);await checkLabel(p,seed);await palette(p);
 const first=await add(p);assert.equal(first.length,1);assert.equal(first[0].modelId,'em-induction-double-rod');
 await expectItem(p,first[0].id);seed.data=await readBack(p,first);seed.backup=await backup(p,'r18');
 assert.equal(seed.data.builtins,10);
 // Synthetic copy of a verified, allowed classroom scene. No history, no customer data.
 const benign=(await records(p)).find(x=>x.source==='builtin');
 const retired={...benign,id:'builtin:retired:sentinel',title:'Retired compatibility fixture'};
 await p.evaluate(row=>new Promise((resolve,reject)=>{
   const op=indexedDB.open('physforge-workspace-vault-v2');
   op.onsuccess=()=>{const db=op.result,tx=db.transaction('records','readwrite');tx.objectStore('records').add(row);
     tx.oncomplete=()=>{db.close();resolve(true)};tx.onabort=()=>reject(tx.error)};
   op.onerror=()=>reject(op.error);
 }),retired);
 await closePalette(p);finish(seed);
 const up=stage('R18 → candidate, existing origin and DB, no purge');
 await change(p,next);await checkLabel(p,up);await palette(p);await expectItem(p,first[0].id);
 up.data=await readBack(p,first);assert.equal(up.data.builtins,11);
 assert.deepEqual((await records(p)).find(x=>x.id===retired.id),retired);
 await p.getByTestId('vault-inactive-builtins').filter({hasText:'1 条其他版本'}).waitFor();
 await p.getByTestId('command-palette-input').fill(retired.id);
 assert.equal(await p.getByTestId('palette-item-vault:'+retired.id).count(),0);
 up.hiddenAndPreserved=true;await closePalette(p);finish(up);
 const fresh=stage('candidate offline save and new lesson search');
 await ctx.setOffline(true);await open(p,origin+base+'?model=em-lc-rlc-oscillation&preset=lc-free-energy-exchange');
 await checkLabel(p,fresh);assert.equal(await p.evaluate(()=>navigator.onLine),false);
 await palette(p);const two=await add(p);assert.equal(two.length,2);assert.ok(two.some(r=>r.modelId==='em-lc-rlc-oscillation'));
 for(const key of ["builtin:em-lc-rlc-oscillation:lc-period-quadruple-c","builtin:em-lc-rlc-oscillation:rlc-return-no-crossing","builtin:em-lc-rlc-oscillation:rlc-sign-flip"])await expectItem(p,key);
 fresh.data=await readBack(p,two);fresh.backup=await backup(p,'new');
 await p.screenshot({path:out+'offline.png'});await closePalette(p);await ctx.setOffline(false);finish(fresh);
 const back=stage('candidate → R18, same cache scope and same DB');
 await change(p,before);await checkLabel(p,back);await palette(p);for(const r of two)await expectItem(p,r.id);
 back.data=await readBack(p,two);await closePalette(p);await ctx.setOffline(true);await open(p);
 await checkLabel(p,back);assert.equal(await p.evaluate(()=>navigator.onLine),false);await ctx.setOffline(false);finish(back);
 for(const [version,from,expected] of [[before,fresh,two],[next,seed,first]]){
  const r=stage('fresh ZIP restore into '+version.name);active=version;
  const c=await setup();
  try{await open(c.p);await checkLabel(c.p,r);await palette(c.p);
   await c.p.locator('input[type=file][accept=".zip"]').setInputFiles(from.backup.file);
   await c.p.getByTestId('vault-status').filter({hasText:'已从 ZIP 恢复'}).waitFor();
   await expectItem(c.p,expected[0].id);r.data=await readBack(c.p,expected);
   assert.equal(r.data.builtins,10);assert.ok(!(await records(c.p)).some(v=>v.id===retired.id));
  }finally{await c.ctx.close()}finish(r);
 }
 const again=stage('second forward migration, offline after reload');
 await change(p,next);await ctx.setOffline(true);await open(p);await checkLabel(p,again);await palette(p);
 for(const r of two)await expectItem(p,r.id);again.data=await readBack(p,two);assert.equal(again.data.builtins,11);assert.deepEqual((await records(p)).find(x=>x.id===retired.id),retired);await ctx.close();finish(again);
 assert.equal(report.phases.length,7);assert.deepEqual(report.errors,[]);assert.deepEqual(report.failed,[]);assert.deepEqual(report.outside,[]);
 report.status='VERIFIED_SYNTHETIC';
}catch(e){report.error=String(e.stack);console.error(JSON.stringify({stage:report.phases.at(-1),failed:report.failed.slice(-6),errors:report.errors,outside:report.outside}));throw e;}
finally{save();await browser.close();server.close();}
