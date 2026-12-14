// Consume a single GitHub artifact group without building, mixing trees or
// interpreting a teacher scene as code. Verify bytes before a browser opens.
import fs from 'node:fs';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {gzipSync} from 'node:zlib';
import path from 'node:path';
const {PF_UI_PRODUCT:product, PF_ART_SOURCE:source, PF_HOST:host} = process.env;
assert.equal(process.env.GITHUB_REPOSITORY,'riyuewuxing/PhysForge');
assert.equal(process.env.GITHUB_REF_NAME,'cloud/v4-astra-cloud-completion-a07-20261214');
assert.ok(['root','pages'].includes(host));
const root='bound/products/';
const sha=b=>createHash('sha256').update(b).digest('hex');
const read=p=>JSON.parse(fs.readFileSync(p));
const bind=m=>{assert.equal(m.source,source);assert.equal(m.product,product);};
fs.mkdirSync('evidence',{recursive:true});
{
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
