import fs from 'node:fs';import path from 'node:path';import assert from 'node:assert/strict';import {createHash} from 'node:crypto';import {execFileSync} from 'node:child_process';
const hash=b=>createHash('sha256').update(b).digest('hex'),git=(...a)=>execFileSync('git',a,{encoding:'utf8'}).trim();
const source=process.env.PF_PRODUCT,base=process.env.PF_BASE,dist='apps/web/dist';
assert.equal(source,'fa992678e4b7dd9e23e225cff3238d38c9df6c24');
const release=JSON.parse(fs.readFileSync('proof/p03-closure-build/'+base+'.json'));
assert.equal(release.product,source);assert.equal(release.source,'f5d53643fd3cc61ca0d8856ffe8f7d045bc78659');
assert.equal(release.manifestSha256,{"root":"29bf92b50f536259ca7a779f5b2eb5a87d787dfb5981a7464e70464085ed318f","pages":"3b193526de761df2edb5c3027305d5594be62b1d3e194150b1aa94d296d1bbbc"}[base]);
assert.equal(hash(fs.readFileSync('evidence/bound-files.txt')),release.manifestSha256);
assert.equal(git('merge-base',source,'HEAD'),source);
for(const p of ['apps','packages','simulations','scripts','content','pnpm-lock.yaml'])assert.equal(git('rev-parse','HEAD:'+p),git('rev-parse',source+':'+p));
const pins={"em-electrostatic-field/deflection-capacitor-tube":"1ac89fe3f934dc2ebb75635e95a488833b9eafec1441cebdcac66df497e4711f","em-electrostatic-field/deflection-negative-charge":"239f59e21f7e96342c335d3765e80e46379478347a89f7619ffbd282b0d66020","em-electrostatic-field/deflection-neutral":"0401b2404311af198c1ed7130d536e23588c1158c6ae96bc4fd0cc7a5451d2b9","em-electrostatic-field/deflection-plate-contact":"d0d768bbbed55af55d97cba3480717a9f348226020366a4c22cd90ee013b2032","em-electrostatic-field/dipole-opposite-charges":"a459350be4f6dd59b001333a0431cbbf588763c981cfc4a260da98a4f94dcea1","em-electrostatic-field/equal-same-sign-charges":"e62f861175f03a1e5ce31d36993b286d0e789f60d51a8a6f7c5456c3a8d78132","em-electrostatic-field/uniform-equal-potential":"901bd0c2fc5af21195b85215712a03b677e6ab9aa4ed96efcd3fe67beeb638fd","em-electrostatic-field/uniform-reordered-potential":"ab07a98fefeb5faa935d08428113e65cf183bea1e945590da6ac84056c5ace6b","em-electrostatic-field/uniform-three-point-trisection":"c2c2b4ef5447f1041e317e1022b673b5a4f287c29e88adcf845488cfde49e258"};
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
