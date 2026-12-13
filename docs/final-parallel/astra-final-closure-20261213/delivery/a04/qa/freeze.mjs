import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { gzipSync } from 'node:zlib';
const product=process.env.PF_UI_PRODUCT, source=process.env.GITHUB_SHA;
const out='artifacts/products';
const sha = data => createHash('sha256').update(data).digest('hex');
const save = (p,v) => fs.writeFileSync(path.join(out,p),JSON.stringify(v,null,2)+'\n');
const bytes = p=>fs.readFileSync(path.join(out,p));
fs.mkdirSync(out,{recursive:true});
assert.equal(process.env.GITHUB_REPOSITORY,'riyuewuxing/PhysForge');
assert.equal(process.env.GITHUB_REF_NAME,'cloud/v4-astra-final-closure-a04-20261213');
assert.equal(execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),source);
const {allowed}=JSON.parse(fs.readFileSync(new URL('./scope.json',import.meta.url)));
assert.equal(allowed.length,225);
assert.equal(new Set(allowed.map(r=>r.id)).size,225);
const reference=JSON.parse(fs.readFileSync(new URL('./reference.json',import.meta.url)));
assert.deepEqual(Object.keys(reference.native.rows).sort(),allowed.map(a=>a.id).sort());
assert.equal(reference.native.bytes,Object.values(reference.native.rows).reduce((n,a)=>n+a[1],0));
const mode=process.argv[2];
if(mode==='web'){
  const report=[];
  for (const [label,base] of [['root','/'],['pages','/PhysForge/']]){
    const folder=label+'-dist', root=path.join(out,folder);
    const names=fs.readdirSync(root,{recursive:true,withFileTypes:true})
      .filter(r=>r.isFile()).map(r=>path.relative(root,path.join(r.parentPath,r.name))).sort();
    const manifest=names.map(p=>sha(bytes(folder+'/'+p))+'  ./'+p+'\n').join('');
    fs.writeFileSync(path.join(out,label+'.SHA256SUMS'),manifest);
    const html=bytes(folder+'/index.html').toString();
    const entry=html.match(/src="([^"]*\/assets\/index-[^"]+\.js)"/)?.[1];
    assert.ok(entry?.startsWith(base+'assets/index-'));
    const filename=entry.slice(base.length);
    const gzip=gzipSync(bytes(folder+'/'+filename)).length;
    const lazy=names.filter(p=>p.startsWith('assets/RulerToolboxOverlay-')&&p.endsWith('.js'));
    const receipt={source, product, base, entry, gzip, count:names.length,
      manifestSha256:sha(manifest), ruler:lazy, initialScripts:[...html.matchAll(/(?:src|href)="([^"]+\.js)"/g)].map(m=>m[1])};
    save(label+'.json',receipt); report.push(receipt);console.log(receipt);
    assert.equal(receipt.manifestSha256,reference.web[label],'prior Web proof does not transfer');
    console.log(JSON.stringify({base,gzip,files:names.length,sameWeb:true,entry:sha(bytes(folder+'/index.html')),worker:sha(bytes(folder+'/sw.js')),manifest:receipt.manifestSha256}));
    assert.ok(names.includes('sw.js')&&names.includes('manifest.webmanifest')&&names.includes('ai-vault.html'));
    const deferred=names.filter(p=>p.startsWith('assets/FieldReadouts-')&&p.endsWith('.js'));
    assert.ok(deferred.length===1 && bytes(folder+'/sw.js').toString().includes(deferred[0]));
    assert.ok(!receipt.initialScripts.some(s=>s.includes('FieldReadouts')));
    assert.ok(lazy.length===1 && bytes(folder+'/sw.js').toString().includes(lazy[0]));
    assert.ok(!receipt.initialScripts.some(s=>s.includes('RulerToolboxOverlay')));
  }
  assert.ok(report.every(r=>r.gzip<350000),'strict main entry budget');
}else if(mode==='native'){
  let selected=JSON.parse(process.env.PF_SELECTED);
  const gate=process.env.PF_GATE;
  if (gate.startsWith('native-')) {
    // Bind every shard to the complete positive register, not an option
    // accepting arbitrary model names. No wider-family smoke fallback.
    const split=JSON.parse(fs.readFileSync(new URL('./shards.json',import.meta.url)));
    const keys=['native-0','native-1','native-2','native-3','native-limit','native-fixed'];
    assert.deepEqual(Object.keys(split),keys); assert.ok(keys.includes(gate));
    assert.deepEqual(keys.map(k=>split[k].length),[49,49,48,48,26,5]);
    assert.deepEqual(Object.values(split).flat().sort(),allowed.map(r=>r.id).sort());
    assert.deepEqual(split['native-fixed'].slice().sort(),allowed.filter(r=>r.profile==='COLD_0').map(r=>r.id).sort());
    selected=split[gate];
  }
  const wanted=new Set(selected);
  const chosen=allowed.filter(r=>wanted.has(r.id));
  assert.equal(wanted.size,selected.length);assert.equal(chosen.length,wanted.size);assert.ok(wanted.size>0);
  const results=[];
  for(const r of chosen){
    assert.equal(r.id,r.model+'/'+r.preset);
    assert.match(r.id,/^[a-zA-Z0-9_-]+\/[a-zA-Z0-9_-]+$/);
    const file=r.id+'.html';
    const dst=path.resolve(out,file);
    fs.mkdirSync(path.dirname(dst),{recursive:true});
    const args=['apps/singlefile-exporter/export.mjs','--model',r.model,'--preset',r.preset,'--out',dst];
    execFileSync(process.execPath,args,{stdio:'inherit'});
    const body=bytes(file);
    const receipt={model:r.model,preset:r.preset,authorization:r.authorization,profile:r.profile,file,sha256:sha(body),bytes:body.length};
    results.push(receipt);console.log(receipt);save('native.json',{source,product,rows:results});
    assert.ok(body.length>0);
    const [digest,byteCount,part]=reference.native.rows[r.id];
    assert.equal(part,gate);assert.equal(sha(body),digest,'prior HTML proof does not transfer');assert.equal(body.length,byteCount);
    if(r.model==='builder-mechanics-lab')assert.ok(body.length<2500000);
  }
  assert.equal(results.length,wanted.size);
  console.log(JSON.stringify({gate,count:results.length,total:results.reduce((s,r)=>s+r.bytes,0),manifest:sha(bytes('native.json')),sameNative:true}));
}else throw Error('unknown product gate');
