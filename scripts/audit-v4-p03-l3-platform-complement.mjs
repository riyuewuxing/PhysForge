import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createHash} from 'node:crypto';
import {execFileSync,spawnSync} from 'node:child_process';

const selected=[
  "apps/web/src/stage/RulerToolboxOverlay.test.ts",
  "apps/web/src/stage/atomicCamera.test.ts",
  "apps/web/src/stage/dynamicTubeTrail.test.ts",
  "apps/web/src/stage/stage.test.ts",
  "apps/web/src/presentation/liveFormulaEngine.test.ts",
  "packages/pedagogy-schema/src/index.test.ts",
  "packages/sim-sdk/src/index.test.ts",
  "packages/workspace-vault/src/intentEvidenceDocument.test.ts",
  "packages/workspace-vault/src/lessonExchange.test.ts",
  "apps/web/src/workers/sweepTask.test.ts",
  "apps/web/src/workers/aiAuditTask.test.ts"
];
const out='artifacts/p03-l3-platform-complement';
const source=process.env.GITHUB_SHA,product=process.env.PF_UI_PRODUCT;
assert.match(source??'',/^[a-f0-9]{40}$/);assert.match(product??'',/^[a-f0-9]{40}$/);
assert.ok(!fs.existsSync('simulations/stse-em-launch-regen-brake'));
for(const p of ['simulations/registry.ts','simulations/catalog.ts'])assert.ok(!fs.readFileSync(p,'utf8').includes('stse-em-launch-regen-brake'));
fs.mkdirSync(out,{recursive:true});
const hashes=Object.fromEntries(selected.map(file=>[file,execFileSync('git',['rev-parse','HEAD:'+file],{encoding:'utf8'}).trim()]));
for(const [file,hash] of Object.entries(hashes))assert.equal(execFileSync('git',['rev-parse',product+':'+file],{encoding:'utf8'}).trim(),hash);
const raw=out+'/vitest.json';
const run=spawnSync('pnpm',['exec','vitest','run','--reporter=json','--outputFile='+raw,...selected],{stdio:'inherit'});
const r=JSON.parse(fs.readFileSync(raw,'utf8'));
const rows=selected.map(path=>{
 const test=r.testResults.find(t=>t.name.endsWith('/'+path));
 return {path,gitBlob:hashes[path],total:test?.assertionResults.length??0,
   passed:test?.assertionResults.filter(x=>x.status==='passed').length??0,status:test?.status??'NOT_DISCOVERED'};
});
const ok=run.status===0&&r.testResults.length===rows.length&&rows.every(t=>t.total>0&&t.passed===t.total&&t.status==='passed');
const sum=rows.reduce((a,x)=>a+x.passed,0);
fs.writeFileSync(out+'/report.json',JSON.stringify({scope:'safe incremental Web/SDK/lesson/Vault/test contracts; existing mixed and restricted tests are not selected',source,product,
  status:ok?'PASS_SCOPED_ATTESTED_DISCOVERY':'NOT_PASSED',verifiedAssertions:sum,rows,rawSha256:createHash('sha256').update(fs.readFileSync(raw)).digest('hex')},null,2)+'\n');
console.log(JSON.stringify(rows));
assert.ok(ok);
