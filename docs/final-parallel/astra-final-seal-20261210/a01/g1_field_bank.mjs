import fs from 'node:fs';import path from 'node:path';import assert from 'node:assert/strict';import {createHash} from 'node:crypto';import {execFileSync} from 'node:child_process';
const hash=b=>createHash('sha256').update(b).digest('hex'),git=(...a)=>execFileSync('git',a,{encoding:'utf8'}).trim();
const source=process.env.PF_PRODUCT,base=process.env.PF_BASE,dist='apps/web/dist';
assert.equal(source,'7456c4ec552156ac704e38d996dffb6d082347da');
const release=JSON.parse(fs.readFileSync('proof/p03-closure-build/'+base+'.json'));
assert.equal(release.product,source);assert.equal(release.source,'775cbf01f5fce4f267a78c21f1c21e9aa4c1c132');
assert.equal(release.manifestSha256,{"root":"d2219a9734d3503122cb6882b5694daebb8858be69b8fcf4ac690e286723ffac","pages":"5617124d755becf2fabd0f3ff340d119ebf666429003fceea2867889af09c428"}[base]);
assert.equal(hash(fs.readFileSync('evidence/bound-files.txt')),release.manifestSha256);
assert.equal(git('merge-base',source,'HEAD'),source);
for(const p of ['apps','packages','simulations','scripts','content','pnpm-lock.yaml'])assert.equal(git('rev-parse','HEAD:'+p),git('rev-parse',source+':'+p));
const bank=JSON.parse(fs.readFileSync('actual/identity.json'));assert.equal(bank.source,'4cee09ec8c5dc80cc07b14da6cfa08c5434611d4');assert.equal(bank.product,source);assert.equal(bank.group,'field');
const pins={"em-electrostatic-field/dipole-opposite-charges":"7645c8c78e85f5ea5ceca6b346526356d31407cca7e27efad86be32bc7a13c62","em-electrostatic-field/equal-same-sign-charges":"1a53c92c910d310c80c7d2f68b8ed02c1509f771f13cd95a38b1f13057e14e12","em-electrostatic-field/uniform-three-point-trisection":"407c1c6203ba1c5ff4b2f5a116e704f8f5b281fe1389e659a8f4367b7b0ccfa0","em-electrostatic-field/deflection-capacitor-tube":"967b0259e72601e898ee17ba957a5c0b43a6cc1220e4cb96f0df0b88bfc11da7","em-electrostatic-field/uniform-reordered-potential":"2a9ee4b659062a4dff837d790fb9b06db7a0ce9d2225480bbf5ab958e9859f86","em-electrostatic-field/uniform-equal-potential":"d9cbcd4bb78c3c4c18b05915ebfa61a9f1466ffd1b6b708cec64032007a8bd2b","em-electrostatic-field/deflection-plate-contact":"8d6d7220bd0f760e63f32ee0e489e9f33e28b88d657dae9e44b4de87cd40cba3","em-electrostatic-field/deflection-negative-charge":"2b5479cee50128364a7090f6f5df71383d08fce5c5c44d719acdb030e990065c","em-electrostatic-field/deflection-neutral":"2cbe55d22ce2d70a5c1e4dab841f55d139ec4b85024da97d246da90c62fb1297"};
assert.equal(bank.rows.length,9);
fs.mkdirSync('inputs/a01-e01-field-file',{recursive:true});
for(const e of bank.rows){
 const [m,k]=e.id.split('/');assert.equal(m,'em-electrostatic-field');assert.equal(e.file,'units/'+k+'.html');
 const data=fs.readFileSync('actual/'+e.file);assert.equal(data.length,e.bytes);assert.equal(hash(data),pins[e.id]);assert.equal(e.sha256,pins[e.id]);assert.ok(e.identical);assert.ok(e.bytes<2500000);delete pins[e.id];fs.writeFileSync('inputs/a01-e01-field-file/'+k+'.html',data);
}
assert.equal(Object.keys(pins).length,0);
const walk=p=>fs.readdirSync(p,{withFileTypes:true}).sort((a,b)=>a.name<b.name?-1:a.name>b.name?1:0).flatMap(e=>{
  const f=path.join(p,e.name);return e.isDirectory()?walk(f):e.name==='t02-build-provenance.json'?[]:[[path.relative(dist,f),hash(fs.readFileSync(f))]];
});
const build={source,runner:process.env.GITHUB_SHA,release,bank,distSha256:hash(JSON.stringify(walk(dist))),indexSha256:hash(fs.readFileSync(dist+'/index.html'))};
fs.mkdirSync('artifacts/premerge',{recursive:true});fs.writeFileSync('artifacts/premerge/exact-selected-build.json',JSON.stringify(build,null,2));
fs.writeFileSync('evidence/identity.json',JSON.stringify(build,null,2));
