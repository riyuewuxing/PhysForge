// Consume a single GitHub artifact group without building, mixing trees or
// interpreting a teacher scene as code. Verify bytes before a browser opens.
import fs from 'node:fs';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {gzipSync} from 'node:zlib';
import path from 'node:path';
const {PF_UI_PRODUCT:product, PF_ART_SOURCE:source, PF_HOST:host} = process.env;
assert.equal(process.env.GITHUB_REPOSITORY,'riyuewuxing/PhysForge');
assert.equal(process.env.GITHUB_REF_NAME,'cloud/v4-astra-cloud-final-acceptance-a03-20261213');
assert.ok(['root','pages','native'].includes(host));
const root='bound/products/';
const sha=b=>createHash('sha256').update(b).digest('hex');
const read=p=>JSON.parse(fs.readFileSync(p));
const bind=m=>{assert.equal(m.source,source);assert.equal(m.product,product);};
fs.mkdirSync('evidence',{recursive:true});
if(host==='native'){
  const selected=new Set(JSON.parse(process.env.PF_KEYS));
  const shards=read(new URL('./shards.json',import.meta.url));
  const rows=[],inputs=[];
  fs.mkdirSync(root,{recursive:true});
  for(let i=0;i<4;i++){
    const k='native-'+i;
    const paths=fs.readdirSync('native').filter(n=>n.match(/^a01-[-a-z0-9]+-native-[0-3]$/)&&n.endsWith('-'+k));
    assert.equal(paths.length,1);
    const dir='native/'+paths[0]+'/products/',m=read(dir+'native.json');
    bind(m);assert.deepEqual(m.rows.map(r=>r.model+'/'+r.preset).sort(),shards[k].sort());
    inputs.push({k,sha:sha(fs.readFileSync(dir+'native.json')),count:m.rows.length});
    for(const r of m.rows){
      const key=r.model+'/'+r.preset;
      assert.equal(r.file,key+'.html');assert.match(key,/^[A-Za-z0-9_-]+\/[A-Za-z0-9_-]+$/);
      if(!selected.has(key))continue;
      const bytes=fs.readFileSync(dir+r.file);
      assert.equal(bytes.length,r.bytes);assert.equal(sha(bytes),r.sha256);
      fs.mkdirSync(root+r.model,{recursive:true});fs.copyFileSync(dir+r.file,root+r.file,fs.constants.COPYFILE_EXCL);rows.push(r);
    }
  }
  assert.equal(rows.length,selected.size);assert.ok(selected.size>0);
  const manifest={source,product,rows,inputs};
  fs.writeFileSync(root+'native.json',JSON.stringify(manifest));
  fs.writeFileSync('evidence/mount.json',JSON.stringify(manifest,null,2));
}else{
  const file=host+'.json',m=read(root+file);bind(m);
  const src=root+host+'-dist',base=host==='root'?'/':'/PhysForge/';
  assert.equal(m.base,base);assert.ok(m.entry.startsWith(base+'assets/'));
  const names=fs.readdirSync(src,{recursive:true,withFileTypes:true}).filter(e=>e.isFile())
    .map(e=>path.relative(src,path.join(e.parentPath,e.name))).sort();
  const list=names.map(f=>sha(fs.readFileSync(src+'/'+f))+'  ./'+f+'\n').join('');
  assert.equal(list,fs.readFileSync(root+host+'.SHA256SUMS','utf8'));
  assert.equal(sha(list),m.manifestSha256);assert.equal(names.length,m.count);
  const gzip=gzipSync(fs.readFileSync(src+'/'+m.entry.slice(base.length))).length;
  assert.equal(gzip,m.gzip);assert.ok(gzip<350000);
  fs.copyFileSync(root+file,'evidence/mount.json');
  if(process.argv[2]==='link'){
    fs.mkdirSync('apps/web',{recursive:true});
    fs.symlinkSync(path.resolve(src),'apps/web/dist','dir');
  }
}
