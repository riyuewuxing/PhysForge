#!/usr/bin/env node
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const dir=process.argv[2]||'docs/final-parallel/direct-manipulation-dot';
const candidate='PASS_DIRECT_SCOPE_CANDIDATE',pass='SCOPED_PASS',hold='HOLD_EXCLUDED_SCOPE';
function tsv(name,cols){
 const [head,...rows]=fs.readFileSync(path.join(dir,name),'utf8').trimEnd().split(/\r?\n/).map(x=>x.split('\t'));
 assert.deepEqual(head,cols,name+' exact header');
 return rows.map((r,i)=>{
  assert.equal(r.length,cols.length,name+' row '+(i+2)+' exact field count');
  return Object.fromEntries(cols.map((k,j)=>[k,r[j]]));
 });
}
const presets=tsv('PRESET_DIRECT_PROGRESS.tsv',['model','preset','scanned_active_input_keys','scanned_scalar_groups','full_direct_qualification','web_representative','file_representative','run_ids','verified_scope']);
const models=tsv('MODEL_DIRECT_PROGRESS.tsv',['model','stock_rows','scoped_web_rows','scoped_file_rows','safety_hold_rows','full_direct_acceptance']);
assert.equal(new Set(models.map(x=>x.model)).size,models.length,'unique model IDs');
assert.equal(new Set(presets.map(x=>x.model+'/'+x.preset)).size,presets.length,'unique stock preset IDs');
assert.equal(models.length,42,'current frozen stock model inventory (review source revision before changing)');
assert.equal(presets.length,256,'current frozen stock inventory (review source revision before changing)');
for(const p of presets){
 assert.ok(models.some(x=>x.model===p.model),'unexpected model key '+p.model);
 const verified=p.web_representative===pass||p.file_representative===pass;
 if(verified)assert.ok(/^\d+(,\d+)*$/.test(p.run_ids)&&p.verified_scope.trim(),'verified row must cite real CI ID(s) and exact scope: '+p.preset);
 if(p.full_direct_qualification===candidate){
   assert.equal(p.web_representative,pass);assert.equal(p.file_representative,pass);
 }else if(p.full_direct_qualification===hold){
   assert.notEqual(p.web_representative,pass);assert.notEqual(p.file_representative,pass);
 }else assert.equal(p.full_direct_qualification,'OPEN_PRESERVE_EXISTING_EVIDENCE');
}
for(const m of models){
 const r=presets.filter(x=>x.model===m.model);
 const stat=(key,want)=>r.filter(x=>x[key]===want).length;
 assert.equal(r.length,+m.stock_rows,m.model+' stock rows');
 assert.equal(stat('web_representative',pass),+m.scoped_web_rows,m.model+' exact web total');
 assert.equal(stat('file_representative',pass),+m.scoped_file_rows,m.model+' exact file total');
 assert.equal(stat('full_direct_qualification',hold),+m.safety_hold_rows,m.model+' six explicit scope-hold counts');
 if(m.full_direct_acceptance===candidate)assert.ok(r.every(x=>x.full_direct_qualification===candidate),m.model+' incomplete preset promoted');
 else assert.equal(m.full_direct_acceptance,'OPEN');
}
console.log(JSON.stringify({
 inventory:{models:models.length,presets:presets.length},
 modelRepresentative:models.filter(m=>+m.scoped_web_rows>0||+m.scoped_file_rows>0).length,
 scoped:{
  web:presets.filter(p=>p.web_representative===pass).length,
  file:presets.filter(p=>p.file_representative===pass).length,
  both:presets.filter(p=>p.web_representative===pass&&p.file_representative===pass).length
 },
 completedDirectCandidates:models.filter(m=>m.full_direct_acceptance===candidate).map(m=>m.model),
 explicitScopeHolds:presets.filter(p=>p.full_direct_qualification===hold).length,
 note:'Direct-specialty candidates are separate from formal V4 or release admission.'
},null,2));
