import fs from 'node:fs';import {createHash} from 'node:crypto';import assert from 'node:assert/strict';import {spawnSync,execFileSync} from 'node:child_process';
const root=process.env.A01, lease=JSON.parse(fs.readFileSync(root+'/g1b_named_bank.json')),g=(...args)=>execFileSync('git',args,{encoding:'utf8'}).trim(),P=process.env.PF_PRODUCT;
assert.equal(lease.product,P);assert.equal(P,"7456c4ec552156ac704e38d996dffb6d082347da");assert.equal(lease.rows.length,27);assert.equal(new Set(lease.rows.map(x=>x.id)).size,27);const group=process.env.PF_GATE;
const bump={"path":"simulations/thermo-cycles-kinetic-md/plugin.ts","old":"10dbf1901879e0b1cef2cc82840461c784a6ef3c","h":"cd2678f776bbc7db0f092ba485a1aea43a62e73b","prod":"c000322dac8fcc63cab42a9fd6049c3f890b8d66"};
const d=g('diff','--name-only',bump.prod,P,'--','apps','simulations','content','packages','scripts','pnpm-lock.yaml');
assert.equal(d,bump.path);assert.equal(g('rev-parse',bump.prod+':'+bump.path),bump.old);assert.equal(g('rev-parse',P+':'+bump.path),bump.h);
const source=process.env.GITHUB_SHA;for(const f of ['apps','simulations','content','packages','scripts','pnpm-lock.yaml'])assert.equal(g('rev-parse','HEAD:'+f),g('rev-parse',P+':'+f));
const previous=JSON.parse(fs.readFileSync(root+'/gap01_b4_pins.json'));assert.equal(previous.actualSourcePins[bump.path],bump.old);
previous.actualSourcePins[bump.path]=bump.h;const checked=JSON.parse(fs.readFileSync(root+'/g1b_pins.json'));delete checked.updated;assert.deepEqual(checked,previous);
for(const [f,h]of Object.entries(checked.actualSourcePins))assert.equal(g('rev-parse','HEAD:'+f),h);
const rows=lease.rows.filter(t=>t.group===group),results=[],sha=b=>createHash('sha256').update(b).digest('hex');
const report={product:P,source,delta:bump,group,rows:results};fs.mkdirSync('artifacts/p03-closure-build',{recursive:true});
if(group==='bind'){
 for(const base of ['root','pages']){
  const proof=JSON.parse(fs.readFileSync('artifacts/p03-closure-build/'+base+'.json'));
  assert.equal(proof.product,P);assert.equal(proof.source,lease.rebindFrom);assert.equal(proof.count,648);
  assert.equal(proof.manifestSha256,lease.bases[base].manifestSha256);
  assert.ok(proof.gzip<350000);assert.equal(proof.gzip,lease.bases[base].gzip);
  const manifest=fs.readFileSync('artifacts/p03-closure-build/'+base+'.SHA256SUMS');
  assert.equal(sha(manifest),proof.manifestSha256);
 }
 assert.equal(rows.length,0);
}else{
 assert.equal(rows.length,{field:9,lab:8,dynamics:10}[group]);fs.mkdirSync('artifacts/units',{recursive:true});
 for(const row of rows){
  const [model,preset]=row.id.split('/');assert.ok(['em-electrostatic-field','comp-chaos-normal-coriolis','comp-rigid-rolling-slip','builder-custom-ode-lab','modern-photoelectric-compton','exp-electrical-error-lab'].includes(model));
  if(model==='modern-photoelectric-compton')assert.ok(['photoelectric-shutter-closed','photoelectric-sodium-violet','photoelectric-red-below-cutoff','photoelectric-same-frequency-bright'].includes(preset));
  const f='units/'+preset+'.html';const r=spawnSync(process.execPath,['apps/singlefile-exporter/export.mjs','--model',model,'--preset',preset,'--out','artifacts/'+f],{encoding:'utf8',timeout:170000,maxBuffer:8e6});assert.equal(r.status,0,r.stderr);
  const b=fs.readFileSync('artifacts/'+f);assert.ok(b.length<2500000);const hash=sha(b);
  results.push({id:row.id,file:f,bytes:b.length,sha256:hash,reference:row.reference,identical:b.length===row.reference.bytes&&hash===row.reference.sha256});
  fs.writeFileSync('artifacts/identity.json',JSON.stringify(report,null,2));
 }
 assert.equal(results.length,rows.length);
}
fs.writeFileSync('artifacts/identity.json',JSON.stringify(report,null,2));
