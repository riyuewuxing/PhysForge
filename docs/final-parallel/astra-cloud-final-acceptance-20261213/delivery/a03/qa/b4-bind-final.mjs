// MIT. Independent implementation identity, not approval or a rewritten audit.
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';
const {old,candidate}=JSON.parse(fs.readFileSync(new URL('./b4-candidate-final.json', import.meta.url)));
const out='artifacts/products/', manifest=JSON.parse(fs.readFileSync(out+'native.json'));
assert.equal(manifest.product, process.env.PF_UI_PRODUCT);
assert.equal(manifest.source, process.env.GITHUB_SHA);
const git=(ref,p)=>execFileSync('git',['rev-parse',ref+':'+p],{encoding:'utf8'}).trim();
for (const [p,sha] of Object.entries(candidate.pins)) {
  assert.equal(git('HEAD',p),sha);
  assert.equal(git(candidate.source,p),sha);
  if(old.pins[p]) assert.notEqual(old.pins[p],sha);
}
assert.equal(manifest.rows.length,6);
assert.deepEqual(manifest.rows.map(v=>v.preset).sort(),candidate.files.map(v=>v.preset).sort());
function counts(path,expected){
  const bytes=fs.readFileSync(path);
  const seen={bytes:bytes.length,sha256:createHash('sha256').update(bytes).digest('hex')};
  assert.equal(seen.bytes,expected.bytes);assert.equal(seen.sha256,expected.sha256);
  assert.ok(seen.bytes>0&&seen.bytes<2500000);return seen;
}
const comparisons=[];
for(const r of manifest.rows){
  const k=r.preset,ref=candidate.files.find(v=>v.preset===k);
  assert.equal(r.model,'builder-mechanics-lab');assert.equal(r.file,ref.file);
  const fresh=counts(out+r.file,ref);
  assert.equal(r.sha256,fresh.sha256);assert.equal(r.bytes,fresh.bytes);
  const row={k,fresh,previousArchive:ref.zip,finalArchive:ref.finalZip,free:2500000-fresh.bytes};
  if (Object.hasOwn(old.originals,k)){
    // The old originals are explicitly approved only as bytes.
    const before=counts('prior/b4/'+k+'.html',old.originals[k]);
    assert.notEqual(before.sha256,fresh.sha256);
    row.before=before;row.delta=fresh.bytes-before.bytes;
  }
  comparisons.push(row);
}
assert.equal(comparisons.filter(r=>r.before).length,2);
const evidence={...manifest,prior:old.zip,identity:'CANDIDATE_ONLY_LEGACY_PIN_SEPARATE',comparisons};
fs.writeFileSync('artifacts/size-and-identity.json',JSON.stringify(evidence,null,2)+'\n');
console.log(JSON.stringify(comparisons));
