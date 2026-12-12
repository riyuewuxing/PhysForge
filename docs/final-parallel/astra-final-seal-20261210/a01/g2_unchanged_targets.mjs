import fs from 'node:fs';import {createHash} from 'node:crypto';import assert from 'node:assert/strict';import {spawnSync,execFileSync} from 'node:child_process';
const root=process.env.A01, lease=JSON.parse(fs.readFileSync(root+'/g2_unchanged_targets.json')),g=(...args)=>execFileSync('git',args,{encoding:'utf8'}).trim(),P=process.env.PF_PRODUCT;
assert.equal(lease.product,P);assert.equal(P,"f4797bb1451716cf037844370381b6e796971999");assert.equal(lease.rows.length,31);assert.equal(new Set(lease.rows.map(x=>x.id)).size,31);const group=process.env.PF_GATE;
const bump={"path":"simulations/em-electrostatic-field/plugin.ts","old":"7e635f57600b7d2195855fa3e1328075f74dc580","prod":"7456c4ec552156ac704e38d996dffb6d082347da","h":"cafbc9cffe60dfc8df63a8f6e168a30f0d7d7d3e"};
const d=g('diff','--name-only',bump.prod,P,'--','apps','simulations','content','packages','scripts','pnpm-lock.yaml');
assert.equal(d,bump.path);assert.equal(g('rev-parse',bump.prod+':'+bump.path),bump.old);assert.equal(g('rev-parse',P+':'+bump.path),bump.h);
const source=process.env.GITHUB_SHA;for(const f of ['apps','simulations','content','packages','scripts','pnpm-lock.yaml'])assert.equal(g('rev-parse','HEAD:'+f),g('rev-parse',P+':'+f));
const checked=JSON.parse(fs.readFileSync(root+'/g2_promoted_b4_pins.json'));assert.equal(checked.actualSourcePins[bump.path],bump.h);assert.equal(checked.product,P);
for(const [f,h]of Object.entries(checked.actualSourcePins))assert.equal(g('rev-parse','HEAD:'+f),h);
const rows=lease.rows.filter(t=>t.group===group),results=[],sha=b=>createHash('sha256').update(b).digest('hex');
const report={product:P,source,delta:bump,group,rows:results};fs.mkdirSync('artifacts/p03-closure-build',{recursive:true});
{
 assert.equal(rows.length,{heat:7,spheres:6,lab:8,dynamics:10}[group]);fs.mkdirSync('artifacts/units',{recursive:true});
 for(const row of rows){
  const [model,preset]=row.id.split('/');assert.ok(['thermo-cycles-kinetic-md','mech-collision-recoil','comp-chaos-normal-coriolis','comp-rigid-rolling-slip','builder-custom-ode-lab','modern-photoelectric-compton','exp-electrical-error-lab'].includes(model));
  if(model==='modern-photoelectric-compton')assert.ok(['photoelectric-shutter-closed','photoelectric-sodium-violet','photoelectric-red-below-cutoff','photoelectric-same-frequency-bright'].includes(preset));
  if(model==='mech-collision-recoil')assert.ok(["oblique-grazing","oblique-equal-mass-elastic","elastic-1d-heavy-hits-light","oblique-miss","boat-person-recoil","boat-zero-speed"].includes(preset));
  const f='units/'+preset+'.html';const r=spawnSync(process.execPath,['apps/singlefile-exporter/export.mjs','--model',model,'--preset',preset,'--out','artifacts/'+f],{encoding:'utf8',timeout:170000,maxBuffer:8e6});assert.equal(r.status,0,r.stderr);
  const b=fs.readFileSync('artifacts/'+f);assert.ok(b.length<2500000);const hash=sha(b);
  results.push({id:row.id,file:f,bytes:b.length,sha256:hash,reference:row.reference,identical:b.length===row.reference.bytes&&hash===row.reference.sha256});
  fs.writeFileSync('artifacts/identity.json',JSON.stringify(report,null,2));
 }
 assert.equal(results.length,rows.length);
}
fs.writeFileSync('artifacts/identity.json',JSON.stringify(report,null,2));
