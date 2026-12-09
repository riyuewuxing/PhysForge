import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const dir=process.argv[2]||path.join(root,'docs/final-parallel/direct-manipulation-dot');
const modelHeader=['model','stock_rows','scoped_web_rows','scoped_file_rows','safety_hold_rows','full_direct_acceptance'];
const presetHeader=['model','preset','scanned_active_input_keys','scanned_scalar_groups','full_direct_qualification','web_representative','file_representative','run_ids','verified_scope'];
function read(name,expected){
 const [header,...lines]=fs.readFileSync(path.join(dir,name),'utf8').trimEnd().split(/\r?\n/);
 assert.deepEqual(header.split('\t'),expected,'exact direct-specialty schema '+name);
 return lines.filter(Boolean).map((line,i)=>{
  const parts=line.split('\t');while(parts.length<expected.length)parts.push('');
  assert.equal(parts.length,expected.length,name+':'+(i+2)+' malformed TSV');
  return Object.fromEntries(expected.map((key,n)=>[key,parts[n]]));
 });
}
const models=read('MODEL_DIRECT_PROGRESS.tsv',modelHeader);
const rows=read('PRESET_DIRECT_PROGRESS.tsv',presetHeader);
const byModel=new Map(models.map(m=>[m.model,[]]));
assert.equal(byModel.size,models.length,'model ids must be unique');
const ids=new Set(),pass='SCOPED_PASS',full='PASS_DIRECT_SCOPE_CANDIDATE';
const hold=r=>r.full_direct_qualification==='HOLD_EXCLUDED_SCOPE';
for(const row of rows){
 assert.ok(byModel.has(row.model),'preset model does not exist: '+row.model);
 const id=row.model+'\t'+row.preset;assert.ok(row.preset&&!ids.has(id),'duplicate or missing preset id: '+id);ids.add(id);
 if(hold(row))assert.ok(row.web_representative!==pass&&row.file_representative!==pass,'safety hold cannot acquire a scoped pass '+id);
 if(row.web_representative===pass||row.file_representative===pass)assert.ok(row.run_ids&&row.verified_scope,'missing exact evidence id or safe scope '+id);
 byModel.get(row.model).push(row);
}
const paired=r=>r.web_representative===pass&&r.file_representative===pass;
const count=(set,check)=>set.filter(check).length;
for(const model of models){
 const entries=byModel.get(model.model);assert.ok(entries.length,'stock model has no authored presets: '+model.model);
 for(const [key,v] of Object.entries({stock_rows:entries.length,
   scoped_web_rows:count(entries,r=>r.web_representative===pass),
   scoped_file_rows:count(entries,r=>r.file_representative===pass),
   safety_hold_rows:count(entries,hold)})){
  assert.ok(/^\d+$/.test(model[key])&&Number(model[key])===v,model.model+' '+key+' must match actual scoped rows');
 }
 if(model.full_direct_acceptance===full)assert.ok(entries.filter(r=>!hold(r)).every(paired),
   model.model+' whole direct acceptance cannot exceed verified native paired cases');
}
const pct=(n,d)=>Math.round(1000*n/d)/10;
const whole=count(models,m=>m.full_direct_acceptance===full),both=count(rows,paired);
console.log(JSON.stringify({
 scope:'PhysForge direct-manipulation specialty only; neither formal V4 A–G nor physical devices',
 wholeModels:{passed:whole,total:models.length,percent:pct(whole,models.length)},
 pairedPresets:{passed:both,total:rows.length,percent:pct(both,rows.length)},
 webScoped:count(rows,r=>r.web_representative===pass),
 fileScoped:count(rows,r=>r.file_representative===pass),
 safetyHeld:count(rows,hold),
},null,2));
