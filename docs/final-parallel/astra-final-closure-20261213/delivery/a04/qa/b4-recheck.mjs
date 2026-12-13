// Independent six-file clean rebuild. Prior size-only two-file identity retained.
import fs from 'node:fs';import assert from 'node:assert/strict';import path from 'node:path';
import {createHash} from 'node:crypto';import {execFileSync} from 'node:child_process';
const config=JSON.parse(fs.readFileSync(new URL('./b4-recheck.json',import.meta.url)));
const dir='artifacts/b4';fs.mkdirSync(dir,{recursive:true});
const receipt={source:process.env.GITHUB_SHA,product:process.env.PF_UI_PRODUCT,files:[],same:true};
for(const [p,sha] of Object.entries(config.sourceBlobs))assert.equal(execFileSync('git',['rev-parse','HEAD:'+p],{encoding:'utf8'}).trim(),sha);
assert.equal(config.rows.length,6);assert.equal(new Set(config.rows.map(r=>r[0])).size,6);
for(const [name,expectedSha,expectedSize] of config.rows){
 assert.match(name,/^builder-mechanics-lab\/[a-z0-9-]+\.html$/);
 const id=path.basename(name,'.html');
 const file=path.resolve(dir,id+'.html');
 execFileSync(process.execPath,['apps/singlefile-exporter/export.mjs','--model','builder-mechanics-lab','--preset',id,'--out',file],{stdio:'inherit'});
 const bytes=fs.readFileSync(file),sha=createHash('sha256').update(bytes).digest('hex');
 const same=bytes.length===expectedSize&&sha===expectedSha;
 receipt.same&&=same;
 receipt.files.push({name,sha256:sha,bytes:bytes.length,same});assert.ok(bytes.length>0&&bytes.length<2500000);
 fs.writeFileSync(dir+'/report.json',JSON.stringify(receipt,null,2)+'\n');
}
console.log(JSON.stringify(receipt));assert.equal(receipt.same,true,'hold any changed pin for independent investigation');
