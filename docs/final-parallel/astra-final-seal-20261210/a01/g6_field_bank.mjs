import fs from 'node:fs';import path from 'node:path';import assert from 'node:assert/strict';import {createHash} from 'node:crypto';import {execFileSync} from 'node:child_process';
const hash=b=>createHash('sha256').update(b).digest('hex'),git=(...a)=>execFileSync('git',a,{encoding:'utf8'}).trim();
const source=process.env.PF_PRODUCT,base=process.env.PF_BASE,dist='apps/web/dist';
assert.equal(source,'fe44eb8ee3e2479220dafddb950ab4ca7adc1afc');
const release=JSON.parse(fs.readFileSync('proof/p03-closure-build/'+base+'.json'));
assert.equal(release.product,source);assert.equal(release.source,'47f4542ea5238046c9fe9dca81d5360a52dd3f19');
assert.equal(release.manifestSha256,{"root":"64e539ba0ea892425d6a2814d4a6f6628dee5fa686edff343b00c385fd6ad946","pages":"179c63277e0d308e7a5ccb1757aaac1696f7578e14f758add701b2405fed62d6"}[base]);
assert.equal(hash(fs.readFileSync('evidence/bound-files.txt')),release.manifestSha256);
assert.equal(git('merge-base',source,'HEAD'),source);
for(const p of ['apps','packages','simulations','scripts','content','pnpm-lock.yaml'])assert.equal(git('rev-parse','HEAD:'+p),git('rev-parse',source+':'+p));
const pins={"em-electrostatic-field/deflection-capacitor-tube":"b7cfac31b026240ab389195a26f458da483de04f697cd58557f8ebebb4bffbc0","em-electrostatic-field/deflection-negative-charge":"32ad41519f2ece45a309d33407f8f13048077d28b0a47f9d881b51bc8f9e1650","em-electrostatic-field/deflection-neutral":"5c628a703d8d4dc8c3afe652040b5d9ba3a0b6fe24a1223a9ea023f24956315d","em-electrostatic-field/deflection-plate-contact":"76e92209acea8129f66f7ba329a766cd88858eaf39f99a2a11182e4c6120ce56","em-electrostatic-field/dipole-opposite-charges":"5155c976efd911a50373c50911c8584ee607be0d13c864e9af0f80b1752706e6","em-electrostatic-field/equal-same-sign-charges":"50e6060c3e208180da2853edb9e7996552457c704eef674e2377ae5420987767","em-electrostatic-field/uniform-equal-potential":"55f22bbfa99df604f12e3a681aa0aa255c2f0453572503731f812bec8298e1ab","em-electrostatic-field/uniform-reordered-potential":"24c1af29b443be0ec0ebf25b7e899cf6c4a72d8a1e4f115c57d6a174fd7b8b1e","em-electrostatic-field/uniform-three-point-trisection":"b45bc1ca64fcfb0a1a57c5e8bf91227737c6e2df989526e0ef5c39a15ca78799"};
const basePath='proof/p03-closure-build/',sourceManifest=fs.readFileSync(basePath+'native.SHA256SUMS');
const bank={source:release.source,product:source,group:'field',nativeManifest:hash(sourceManifest),rows:[]};
const files=sourceManifest.toString().trim().split('\n');
assert.equal(files.length,9);fs.mkdirSync('inputs/a01-e01-field-file',{recursive:true});
for(const l of files){
 const [h,f]=l.split('  '),[m,k]=f.slice(0,-5).split('--'),id=m+'/'+k;
 assert.equal(f,'em-electrostatic-field--'+k+'.html');assert.equal(pins[id],h);
 const data=fs.readFileSync(basePath+'offline/'+f);assert.equal(hash(data),pins[id]);assert.ok(data.length<2500000);
 bank.rows.push({id,sha256:h,file:basePath+'offline/'+f,bytes:data.length});delete pins[id];fs.writeFileSync('inputs/a01-e01-field-file/'+k+'.html',data);
}
assert.equal(Object.keys(pins).length,0);
const walk=p=>fs.readdirSync(p,{withFileTypes:true}).sort((a,b)=>a.name<b.name?-1:a.name>b.name?1:0).flatMap(e=>{
  const f=path.join(p,e.name);return e.isDirectory()?walk(f):e.name==='t02-build-provenance.json'?[]:[[path.relative(dist,f),hash(fs.readFileSync(f))]];
});
const build={source,runner:process.env.GITHUB_SHA,release,bank,distSha256:hash(JSON.stringify(walk(dist))),indexSha256:hash(fs.readFileSync(dist+'/index.html'))};
fs.mkdirSync('artifacts/premerge',{recursive:true});fs.writeFileSync('artifacts/premerge/exact-selected-build.json',JSON.stringify(build,null,2));
fs.writeFileSync('evidence/identity.json',JSON.stringify(build,null,2));
