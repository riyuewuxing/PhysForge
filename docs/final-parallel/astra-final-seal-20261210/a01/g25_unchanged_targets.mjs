import fs from 'node:fs';import {createHash} from 'node:crypto';import assert from 'node:assert/strict';import {spawnSync,execFileSync} from 'node:child_process';
const root=process.env.A01, lease=JSON.parse(fs.readFileSync(root+'/g25_unchanged_targets.json')),g=(...args)=>execFileSync('git',args,{encoding:'utf8'}).trim(),P=process.env.PF_PRODUCT;
assert.equal(lease.product,P);assert.equal(P,"88e8e8e4561ab45252dbb1faf61d5ae768a40c1d");assert.equal(lease.rows.length,10);assert.equal(new Set(lease.rows.map(x=>x.id)).size,10);const group=process.env.PF_GATE;
const bump={"path":"simulations/builder-custom-ode-lab/plugin.ts","old":"885c7727eae912dbc5adf9f42e56979b5c59bc65","h":"16fde333d7e421de9ad5bcbfb7e54f66920d40a4","prod":"cff262d6ba498463ff69aa107bc732a9e197fd2e"};
const d=g('diff','--name-only',bump.prod,P,'--','apps','simulations','content','packages','scripts','pnpm-lock.yaml');
assert.equal(d,bump.path);assert.equal(g('rev-parse',bump.prod+':'+bump.path),bump.old);assert.equal(g('rev-parse',P+':'+bump.path),bump.h);
const source=process.env.GITHUB_SHA;for(const f of ['apps','simulations','content','packages','scripts','pnpm-lock.yaml'])assert.equal(g('rev-parse','HEAD:'+f),g('rev-parse',P+':'+f));
const checked=JSON.parse(fs.readFileSync(root+'/g24d_promoted_b4_pins.json'));assert.equal(checked.actualSourcePins[bump.path],bump.h);assert.equal(checked.product,P);
for(const [f,h]of Object.entries(checked.actualSourcePins))assert.equal(g('rev-parse','HEAD:'+f),h);
const rows=lease.rows.filter(t=>t.group===group),results=[],sha=b=>createHash('sha256').update(b).digest('hex');
const report={product:P,source,delta:bump,group,rows:results};fs.mkdirSync('artifacts/p03-closure-build',{recursive:true});
{
 assert.equal(rows.length,{vlight:4,spheres:6}[group]);fs.mkdirSync('artifacts/units',{recursive:true});
 for(const row of rows){
  const [model,preset]=row.id.split('/');assert.ok(["modern-photoelectric-compton/photoelectric-sodium-violet","modern-photoelectric-compton/photoelectric-red-below-cutoff","modern-photoelectric-compton/photoelectric-shutter-closed","modern-photoelectric-compton/photoelectric-same-frequency-bright","mech-collision-recoil/oblique-grazing","mech-collision-recoil/oblique-equal-mass-elastic","mech-collision-recoil/elastic-1d-heavy-hits-light","mech-collision-recoil/oblique-miss","mech-collision-recoil/boat-person-recoil","mech-collision-recoil/boat-zero-speed"].includes(row.id));
  const f='units/'+preset+'.html';const r=spawnSync(process.execPath,['apps/singlefile-exporter/export.mjs','--model',model,'--preset',preset,'--out','artifacts/'+f],{encoding:'utf8',timeout:170000,maxBuffer:8e6});assert.equal(r.status,0,r.stderr);
  const b=fs.readFileSync('artifacts/'+f);assert.ok(b.length<2500000);const hash=sha(b);
  results.push({id:row.id,file:f,bytes:b.length,sha256:hash,reference:row.reference,identical:b.length===row.reference.bytes&&hash===row.reference.sha256});
  fs.writeFileSync('artifacts/identity-'+group+'.json',JSON.stringify(report,null,2));
 }
 assert.equal(results.length,rows.length);
}
fs.writeFileSync('artifacts/identity-'+group+'.json',JSON.stringify(report,null,2));
