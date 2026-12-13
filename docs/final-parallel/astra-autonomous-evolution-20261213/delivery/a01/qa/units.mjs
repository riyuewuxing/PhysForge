import fs from 'node:fs';
import assert from 'node:assert/strict';
import { spawnSync,execFileSync } from 'node:child_process';
const tests=JSON.parse(process.env.PF_NEW_TESTS);
const file='artifacts/targeted.json';
assert.equal(new Set(tests).size,tests.length);
for(const name of tests) if (!['simulations/mech-free-sandbox/cradleFlight.test.ts','simulations/mech-free-sandbox/rigid-status.test.ts','simulations/em-ac-generator-rms/resistive-load.test.ts'].includes(name)) assert.match(name,/^(apps\/(singlefile-exporter|web)|packages\/sim-sdk)\/src\/[A-Za-z0-9/]+\.test\.ts$/);
const r=spawnSync('pnpm',['exec','vitest','run',...tests,'--reporter=json','--outputFile',file],{stdio:'inherit'});
const raw=JSON.parse(fs.readFileSync(file));
const rows=tests.map(test=>{
 const found=raw.testResults.filter(t=>t.name.endsWith('/'+test));
 const cases=found.flatMap(t=>t.assertionResults);
 const errors=cases.filter(c=>c.status!=='passed').map(c=>[c.title,c.status,c.failureMessages?.[0]?.slice(0,550)]);
 return {test,blob:execFileSync('git',['rev-parse','HEAD:'+test],{encoding:'utf8'}).trim(),
   found:found.length,assertions:cases.length,errors,status:found[0]?.status};
});
console.log(JSON.stringify(rows));
fs.writeFileSync('artifacts/targeted-index.json',JSON.stringify({source:process.env.GITHUB_SHA,product:process.env.PF_UI_PRODUCT,exit:r.status,rows},null,2));
assert.deepEqual(raw.testResults.length,tests.length);
assert.ok(rows.every(row=>row.found===1&&row.assertions>0&&row.errors.length===0&&row.status==='passed'));
assert.equal(r.status,0);
