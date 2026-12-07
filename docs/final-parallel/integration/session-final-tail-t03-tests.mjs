import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
const out='artifacts/premerge';
const sources=[[47801764501,"recovery-chat01-premerge-evidence","discovery.json",35,"f2939442ece2d112fe52c90808356bc3bee4434d"],[47803567780,"integrated-remaining-model-core","expanded-discovery.json",125,"06b8340bbe00ed64ec1002a7035ed259b8dd953a"],[47804028054,"integrated-alias-engines","alias-discovery.json",17,"68766c797abcd16ffcadc0aae7dc2b952057ce1a"],[47809492618,"integrated-formula-product-shared-safe-tests","actual-discovery.json",7,"05ae8ed11c78dd6aec4499efe3b447615221623c"],[47810091184,"integrated-host-complement","host-complement-discovery.json",47,"d3d3cfe6f26c7af59119c34eef32571f4220305c"]];
const find=(d,n)=>fs.readdirSync(d,{withFileTypes:true}).flatMap(e=>e.isDirectory()?find(path.join(d,e.name),n):e.name===n?[path.join(d,e.name)]:[]);
const files=[], prior=[];
for(const [i,[run,name,file,count,sha]] of sources.entries()){
 const hits=find('artifacts/prior-discovery/'+i,file);assert.equal(hits.length,1);
 const data=JSON.parse(fs.readFileSync(hits[0]));assert.equal(data.source,sha);assert.equal(data.files.length,count);
 for(const x of data.files){const p=x.path;assert.match(p,/^(simulations\/|packages\/|apps\/web\/src\/)[a-zA-Z0-9_./-]+\.test\.tsx?$/);assert.ok(!p.split('/').includes('..'));assert.ok(!p.includes('launch-regen-brake'));assert.ok(fs.existsSync(p));assert.ok(!/stse-em-launch-regen-brake|stseEmLaunchRegenBrakePlugin/.test(fs.readFileSync(p,'utf8')),p);files.push(p);}
 prior.push({run,name,file,count,sha});
}
assert.equal(files.length,231);assert.equal(new Set(files).size,231);
fs.writeFileSync(out+'/same-product-allowlist.json',JSON.stringify({source:process.env.GITHUB_SHA,prior,files},null,2));
const extra='apps/web/src/components/compactFormulaLayout.test.ts';
assert.ok(fs.existsSync(extra));assert.ok(!/stse-em-launch-regen-brake|stseEmLaunchRegenBrakePlugin/.test(fs.readFileSync(extra,'utf8')));
if(!files.includes(extra))files.push(extra);
assert.equal(new Set(files).size,files.length);
const blocker=out+'/no-external-fetch.cjs';
fs.writeFileSync(blocker,"globalThis.fetch=async()=>{throw new Error('Unmocked fetch blocked in scoped unit gate');};\n");
const env={...process.env,NODE_OPTIONS:(process.env.NODE_OPTIONS??'')+' --require='+process.cwd()+'/'+blocker};
execFileSync('pnpm',['exec','vitest','run',...files,'--reporter=json','--outputFile='+out+'/same-product-tests.json'],{stdio:'inherit',env,maxBuffer:64*1024*1024});
const r=JSON.parse(fs.readFileSync(out+'/same-product-tests.json'));assert.equal(r.success,true);
const seen=files.map(p=>{const row=r.testResults.find(x=>x.name.endsWith('/'+p));assert.ok(row&&row.assertionResults.length>0,p);assert.ok(row.assertionResults.every(x=>x.status==='passed'),p);return {path:p,tests:row.assertionResults.length};});
assert.equal(r.testResults.length,files.length);assert.equal(r.numPassedTests,r.numTotalTests);
fs.writeFileSync(out+'/same-product-receipt.json',JSON.stringify({source:process.env.GITHUB_SHA,files:seen,total:r.numTotalTests,passed:r.numPassedTests,product:'703fc2fc1628b7c08cf3f6e28198433cca017783',scope:'ISOLATED_42_MODEL_SAME_PRODUCT_NOT_FINAL_L3'},null,2));
