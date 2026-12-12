import fs from 'node:fs';import path from 'node:path';import assert from 'node:assert/strict';import {createHash} from 'node:crypto';import {execFileSync} from 'node:child_process';
const hash=b=>createHash('sha256').update(b).digest('hex'),git=(...a)=>execFileSync('git',a,{encoding:'utf8'}).trim();
const source=process.env.PF_PRODUCT,base=process.env.PF_BASE,dist='apps/web/dist';
assert.equal(source,'e0cba5ea3c678fff46b40deba79922c3d5355a62');
const release=JSON.parse(fs.readFileSync('proof/p03-closure-build/'+base+'.json'));
assert.equal(release.product,source);assert.equal(release.source,'b82e276dee9c738fafe35feb0d995780a909c5a7');
assert.equal(release.manifestSha256,{"root":"caeebf9c239111a06774b863f9b23d37a3a5ebe8912dc6a5445fae81a134f4e8","pages":"159d779f7792bc8c852b8d0ac490815fdfd8230b461425ed52e67f281d3169ad"}[base]);
assert.equal(hash(fs.readFileSync('evidence/bound-files.txt')),release.manifestSha256);
assert.equal(git('merge-base',source,'HEAD'),source);
for(const p of ['apps','packages','simulations','scripts','content','pnpm-lock.yaml'])assert.equal(git('rev-parse','HEAD:'+p),git('rev-parse',source+':'+p));
const pins={"em-electrostatic-field/deflection-capacitor-tube":"f8ddf64069077d15722eb61acb3f418520433893d77a812db69155445c44f6da","em-electrostatic-field/deflection-negative-charge":"a40752c762955aa9d4cb865653cdef090ae3f275eca92d13f78ed5b53632610d","em-electrostatic-field/deflection-neutral":"1702daae8d327e189c69fb98e08a9bc9722e445ff056c8e63275a08d6216c1f6","em-electrostatic-field/deflection-plate-contact":"98f45f5e60f3292ba6640f1b5959e0d14effd0c31e32c8cd7945370ea5365e82","em-electrostatic-field/dipole-opposite-charges":"4cc7ed2bbf8433cc8994c046c2e0ce6d391c4b308b01f4928469cdf42ee67fe3","em-electrostatic-field/equal-same-sign-charges":"11d2395e31705e28a90d20f3156312926b6e85a2b0c0f4733d5d05d0a1f38076","em-electrostatic-field/uniform-equal-potential":"ece71f7f68a713158e516a0b310c21c30160838047b15726f5162deb3425e764","em-electrostatic-field/uniform-reordered-potential":"901f72c44714a018f2291ebfff67ad6794f2bae03cae94a60cbf99a564e9207e","em-electrostatic-field/uniform-three-point-trisection":"ff59dfdefd5f2948006b98740b735f3905920b1954971f98ba6fec42420a88dd"};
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
