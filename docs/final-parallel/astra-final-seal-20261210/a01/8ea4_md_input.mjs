import assert from 'node:assert/strict';import http from 'node:http';import fs from 'node:fs';import {createHash} from 'node:crypto';import path from 'node:path';import {spawnSync} from 'node:child_process';
const lane=process.env.PF_LANE;assert.equal(lane,'md-stock-gap');
const src='scripts/audit-dot-direct-t02-'+lane+'.mjs', orig=fs.readFileSync(src,'utf8'), c=lane==='stock'?'ctx':'context';
const re=new RegExp('  if \\(offline\\) await '+c+'\\.setOffline\\(true\\);');assert.ok(re.test(orig));
const needle='  await '+c+'.route(';assert.equal(orig.split(needle).length,2);const named=[{"model":"thermo-cycles-kinetic-md","key":"md-400-pollen","file":"thermo-cycles-kinetic-md--md-400-pollen.html","sha256":"90a487efe3ca9344d2f61f5a62cac82cac6d3a752d4f066520e29e6aad4d7e06","bytes":2190139,"shard":0},{"model":"thermo-cycles-kinetic-md","key":"kinetic-md-300-maxwell","file":"thermo-cycles-kinetic-md--kinetic-md-300-maxwell.html","sha256":"2f4dae3f6b457775505f81e864f4c33173f7e0d89ce91a52a1e85ac7c31f62ca","bytes":2190148,"shard":1},{"model":"thermo-cycles-kinetic-md","key":"md-fast-sample","file":"thermo-cycles-kinetic-md--md-fast-sample.html","sha256":"c7e5f8d30513405f976ffbf4750f88f9eaa6749c458171229b9db883070e2d1c","bytes":2190140,"shard":2}];
const stamp=lane==='stock'?'carnot-ideal-cycle':'kinetic-md-300-maxwell';
const row=named.find(q=>q.key===stamp);const dir=fs.readdirSync('offline',{recursive:true}).find(p=>p.endsWith(row.file));assert.ok(dir);const seed=path.resolve('offline',dir),data=fs.readFileSync(seed);assert.equal(data.length,row.bytes);assert.equal(createHash('sha256').update(data).digest('hex'),row.sha256);
const dest='scripts/a01-sealed-thermal-'+lane+'.mjs';const result=orig.replace(needle,'  if(!offline) await '+c+'.route(').replace(re,()=>`  if(offline){
    const c=${c};const nodeHttp=await import('node:http');
    const srv=nodeHttp.createServer((req,res)=>{res.writeHead(200,{'Content-Type':'text/plain','Cache-Control':'no-store'});res.end('a01-public-thermal-network-sentinel');});await new Promise(ok=>srv.listen(0,'127.0.0.1',ok));
    const cal=await c.newPage(),base='http://127.0.0.1:'+srv.address().port+'/only-text';
    try {const r=await cal.goto(base+'?positive');if(r.status()!==200 || (await r.text())!=='a01-public-thermal-network-sentinel')throw Error('sentinel positive');
      await c.setOffline(true);const fail=cal.waitForEvent('requestfailed',{predicate:r=>r.url()===base+'?offline',timeout:9000});
      const val=await cal.evaluate(async u=>{try{await fetch(u,{cache:'no-store'});return 'unexpected'}catch(e){return String(e)}},base+'?offline');const reason=(await fail).failure().errorText;
      if(!reason.includes('ERR_INTERNET_DISCONNECTED')||val==='unexpected')throw Error('native offline not verified '+reason);
      fs.writeFileSync('evidence/native-disconnect.json',JSON.stringify({online:200,reason,priorToFile:true,routes:0})); 
    } finally {await cal.close();await new Promise((ok,no)=>srv.close(e=>e?no(e):ok()));}
    page.on('request',r=>{if(/^https?:/.test(r.url()))errors.blockedExternalRequests.push(r.url())});
  }`);
assert.ok(result!==orig);fs.writeFileSync(dest,result);const sha=s=>createHash('sha256').update(s).digest('hex');
fs.writeFileSync('evidence/source-authority.json',JSON.stringify({original:src,originalSha256:sha(orig),calibratedCopy:dest,copySha256:sha(result),product:process.env.PF_PRODUCT,source:process.env.GITHUB_SHA,seed:row,change:'Positive unmodified mechanics and UI assertions. File has zero network intercepts and native disconnection is positively calibrated with an independent text-only local endpoint before file is opened.'},null,2));const run=spawnSync(process.execPath,[dest,'--offline-html='+seed,'--out=evidence/direct-results'],{stdio:'inherit'});process.exitCode=run.status??1;
