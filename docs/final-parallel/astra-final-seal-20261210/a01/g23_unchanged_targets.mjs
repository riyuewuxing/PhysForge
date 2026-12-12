import fs from 'node:fs';import {createHash} from 'node:crypto';import assert from 'node:assert/strict';import {spawnSync,execFileSync} from 'node:child_process';
const root=process.env.A01, lease=JSON.parse(fs.readFileSync(root+'/g23_unchanged_targets.json')),g=(...args)=>execFileSync('git',args,{encoding:'utf8'}).trim(),P=process.env.PF_PRODUCT;
assert.equal(lease.product,P);assert.equal(P,"cff262d6ba498463ff69aa107bc732a9e197fd2e");assert.equal(lease.rows.length,14);assert.equal(new Set(lease.rows.map(x=>x.id)).size,14);const group=process.env.PF_GATE;
const bump={"path":"apps/web/src/components/ExportStudioDrawer.tsx","old":"76f3481435935a236a999d6317bfa902f7ea89cb","prod":"fa992678e4b7dd9e23e225cff3238d38c9df6c24","h":"e18be8f5ac6c4e50a4217791a0728cf87fa924d8"};
const d=g('diff','--name-only',bump.prod,P,'--','apps','simulations','content','packages','scripts','pnpm-lock.yaml');
assert.equal(d,bump.path);assert.equal(g('rev-parse',bump.prod+':'+bump.path),bump.old);assert.equal(g('rev-parse',P+':'+bump.path),bump.h);
const source=process.env.GITHUB_SHA;for(const f of ['apps','simulations','content','packages','scripts','pnpm-lock.yaml'])assert.equal(g('rev-parse','HEAD:'+f),g('rev-parse',P+':'+f));
const checked=JSON.parse(fs.readFileSync(root+'/g23_promoted_b4_pins.json'));assert.equal(checked.actualSourcePins[bump.path],bump.h);assert.equal(checked.product,P);
for(const [f,h]of Object.entries(checked.actualSourcePins))assert.equal(g('rev-parse','HEAD:'+f),h);
const rows=lease.rows.filter(t=>t.group===group),results=[],sha=b=>createHash('sha256').update(b).digest('hex');
const report={product:P,source,delta:bump,group,rows:results};fs.mkdirSync('artifacts/p03-closure-build',{recursive:true});
{
 assert.equal(rows.length,{b5:4,c01:3,c02:3,x02a:4}[group]);fs.mkdirSync('artifacts/units',{recursive:true});
 for(const row of rows){
  const [model,preset]=row.id.split('/');assert.ok(["builder-custom-ode-lab/harmonic-undamped","builder-custom-ode-lab/nonlinear-duffing-expr","builder-custom-ode-lab/kepler-elliptical-orbit","builder-custom-ode-lab/lagrangian-driven-pendulum","comp-chaos-normal-coriolis/chaos-double-pendulum","comp-chaos-normal-coriolis/coupled-normal-modes-beat","comp-chaos-normal-coriolis/coriolis-rotating-disk","comp-rigid-rolling-slip/solid-sphere-slip-to-roll","comp-rigid-rolling-slip/bowling-backspin-return","comp-rigid-rolling-slip/four-rigid-bodies-incline-race","exp-electrical-error-lab/emf-voltmeter-across-source","exp-electrical-error-lab/half-bias-rg-bias","exp-electrical-error-lab/bulb-divider-vs-limit","exp-electrical-error-lab/caliper-micrometer-drill"].includes(row.id));
  const f='units/'+preset+'.html';const r=spawnSync(process.execPath,['apps/singlefile-exporter/export.mjs','--model',model,'--preset',preset,'--out','artifacts/'+f],{encoding:'utf8',timeout:170000,maxBuffer:8e6});assert.equal(r.status,0,r.stderr);
  const b=fs.readFileSync('artifacts/'+f);assert.ok(b.length<2500000);const hash=sha(b);
  results.push({id:row.id,file:f,bytes:b.length,sha256:hash,reference:row.reference,identical:b.length===row.reference.bytes&&hash===row.reference.sha256});
  fs.writeFileSync('artifacts/identity-'+group+'.json',JSON.stringify(report,null,2));
 }
 assert.equal(results.length,rows.length);
}
fs.writeFileSync('artifacts/identity-'+group+'.json',JSON.stringify(report,null,2));
