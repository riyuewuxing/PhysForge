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
assert.equal(process.env.GITHUB_REF_NAME,'cloud/v4-astra-final-closure-a06-20261214');
assert.equal(execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),product);
const {allowed}=JSON.parse(fs.readFileSync(process.env.PF_QA+'/scope.json'));
assert.equal(allowed.length,225);
assert.equal(new Set(allowed.map(r=>r.id)).size,225);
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
    assert.ok(names.includes('sw.js')&&names.includes('manifest.webmanifest')&&names.includes('ai-vault.html'));
    const deferred=names.filter(p=>p.startsWith('assets/FieldReadouts-')&&p.endsWith('.js'));
    assert.ok(deferred.length===1 && bytes(folder+'/sw.js').toString().includes(deferred[0]));
    assert.ok(!receipt.initialScripts.some(s=>s.includes('FieldReadouts')));
    assert.ok(lazy.length===1 && bytes(folder+'/sw.js').toString().includes(lazy[0]));
    assert.ok(!receipt.initialScripts.some(s=>s.includes('RulerToolboxOverlay')));
  }
  assert.ok(report.every(r=>r.gzip<350000),'strict main entry budget');
}else throw Error('unknown gate');
