import fs from 'node:fs';
import assert from 'node:assert/strict';
import { spawnSync,execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';

const expect=JSON.parse(fs.readFileSync('docs/final-parallel/sol-closure-20261210/p03/AUTHORIZED_TEST_SELECTION.json','utf8'));
assert.equal(expect.files.length,206);const tests=[...expect.files,'apps/web/src/stage/e10ComponentDamage.test.ts','simulations/circuit-dc-capacitor-mna/dividerIvAnchor.test.ts','simulations/modern-photoelectric-compton/visible-owner-ink.test.ts'];assert.equal(tests.length,209);assert.ok(!fs.existsSync('simulations/stse-em-devices-suite/p06-controls.test.ts'));
assert.equal(tests.length,new Set(tests).size);
assert.ok(tests.every(p=>/^(apps|packages|scripts|simulations)\/.+\.test\.ts$/.test(p)));
assert.ok(!fs.existsSync('simulations/stse-em-launch-regen-brake'));
const source=process.env.GITHUB_SHA,product=process.env.PF_UI_PRODUCT;
assert.equal(source,execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim());
const dir='artifacts/p03-closure-static';fs.mkdirSync(dir,{recursive:true});
const output=dir+'/vitest.json';
const run=spawnSync('pnpm',['exec','vitest','run','--reporter=json','--outputFile',output,...tests],{stdio:'inherit'});
const raw=fs.readFileSync(output),v=JSON.parse(raw.toString());
const rows=tests.map(file=>{
  const matched=v.testResults.filter(row=>row.name.endsWith('/'+file));
  const a=matched[0]?.assertionResults??[];
  return {file, gitBlob:execFileSync('git',['rev-parse','HEAD:'+file],{encoding:'utf8'}).trim(),
    discovery:matched.length, status:matched[0]?.status, assertions:a.length, passing:a.filter(s=>s.status==='passed').length};
});
const found=v.testResults.length, pass=run.status===0&&found===tests.length&&rows.every(r=>r.discovery===1&&r.assertions>0&&r.passing===r.assertions&&r.status==='passed');
const data={source,product,scope:expect.scope+' plus 3 A01 files, including four named visible-only source controls; record each original assertion, not a canonical unrestricted green',files:tests.length,found,exit:run.status,result:pass?'PASS_EXACT_AUTHORIZED_SELECTION':'FAILED_TREND',passes:rows.reduce((n,x)=>n+x.passing,0),rawSha256:createHash('sha256').update(raw).digest('hex'),rows};
fs.writeFileSync(dir+'/unit-discovery.json',JSON.stringify(data,null,2)+'\n');
console.log(JSON.stringify({result:data.result,files:data.files,found,passes:data.passes,failures:rows.filter(x=>x.passing!==x.assertions||x.assertions===0)}));
assert.ok(pass,'authorized unit selection not all discovered/passing');assert.equal(data.passes,1224,'retain prior 1222 and add exact rolling attachment plus visible-source label cases');
const meters=v.testResults.find(t=>t.name.endsWith('/simulations/exp-electrical-error-lab/emf-axis-ink.test.ts'));assert.ok(meters.assertionResults.some(t=>t.title.includes('leaves the source value'))&&meters.assertionResults.some(t=>t.title.includes('physically available margins')));
const media=rows.find(x=>x.file==='packages/export-studio/src/mediaRecorder.test.ts');assert.equal(media?.assertions,4,'previous three recorder tests plus native bounded-bit-rate proof');

for(const [suffix,title] of [['comp-rigid-rolling-slip/direct-manipulation.test.ts','C01 short classroom'],['builder-custom-ode-lab/direct-manipulation.test.ts','puts the harmonic owner']]){const hits=v.testResults.filter(r=>r.name.endsWith('/'+suffix));assert.equal(hits.length,1);assert.equal(hits[0].assertionResults.filter(t=>t.title.startsWith(title)&&t.status==='passed').length,1);}
