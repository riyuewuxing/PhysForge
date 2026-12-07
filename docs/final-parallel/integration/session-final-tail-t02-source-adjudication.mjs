import fs from 'node:fs';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';

const source=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim();
const product='703fc2fc1628b7c08cf3f6e28198433cca017783';
assert.equal(source,process.env.GITHUB_SHA);
assert.ok(!fs.existsSync('simulations/stse-em-launch-regen-brake'));
const out='artifacts/final-tail-t02-adjudication';fs.mkdirSync(out,{recursive:true});
const git=(args)=>execFileSync('git',args,{encoding:'utf8',maxBuffer:16*1024*1024}).trimEnd();
const readAt=(ref,path)=>git(['show',ref+':'+path]);
const blob=(ref,path)=>{try{return git(['rev-parse','--verify',ref+':'+path])}catch{return null}};
const changed=(base,path)=>git(['diff','--name-only',base,product,'--',path]).split('\n').filter(Boolean);
const keys='ABCDEFG'.split('');
const ledger=fs.readFileSync('docs/final-parallel/integration/candidate-evidence-ledger.tsv','utf8').trim().split('\n').slice(1).map(l=>l.split('\t'));
assert.equal(ledger.length,258);
const independent=ledger.filter(r=>r[4]==='INDEPENDENT_STRICT');
assert.equal(independent.length,80);
assert.equal(ledger.filter(r=>r[4]==='HISTORICAL_STRICT').length,176);
assert.equal(ledger.filter(r=>r[4]==='HOLD').length,2);
const expected=JSON.parse(fs.readFileSync('docs/final-parallel/integration/session2011-t03-receipt.json','utf8')).visual.keys;
assert.deepEqual(independent.map(r=>r[1]+'/'+r[2]).sort(),[...expected].sort());
const tail=JSON.parse(fs.readFileSync('docs/final-parallel/integration/session-final-tail-t01-receipt.json','utf8'));
assert.equal(tail.combined.pass,80);assert.equal(tail.combined.fail,0);
const models=[...new Set(independent.map(r=>r[1]))].sort();
assert.equal(models.length,15);
const report={source,product,scope:'INDEPENDENT_A_G_RECEIPT_AND_EXACT_SOURCE_IMPACT_AUDIT_NOT_FINAL_L3_SIGNOFF',rows:[],models:[],formalFrozen:176,holds:2};
const gatePass=v=>typeof v==='string'&&v.startsWith('PASS');
const digest=s=>createHash('sha256').update(s).digest('hex');
const cached=new Map();
const getReceipt=(r)=>{
 let path=r[8],ref=r[6];
 if(!path.startsWith('docs/')){
  const name=path.match(/(TURN02-[A-Z0-9-]+-SIGNOFF\.md)/)?.[1];
  assert.ok(name);
  path='docs/final-parallel/recovery-chat02/'+name;
 }
 const key=ref+':'+path;
 if(!cached.has(key)){const raw=readAt(ref,path);cached.set(key,{path,ref,raw,sha256:digest(raw),blob:blob(ref,path),json:path.endsWith('.json')?JSON.parse(raw):null});}
 return cached.get(key);
};
for(const model of models){
 const rr=independent.filter(r=>r[1]===model);
 const directory='simulations/'+(model==='builder-composite-em-field'?'em-bounded-magnetic-field':model);
 assert.ok(fs.existsSync(directory+'/engine.ts'),directory);
 // Compare the exact product referenced by the independent receipt, not the
 // receipt's later documentation head. Separate engine/stock from display.
 const prior=rr[0][7];assert.ok(/^[0-9a-f]{40}$/.test(prior));
 assert.ok(rr.every(r=>r[7]===prior),model+' conflicting product refs');
 const files=changed(prior,directory);
 const engine={path:directory+'/engine.ts',prior:blob(prior,directory+'/engine.ts'),current:blob(product,directory+'/engine.ts')};
 assert.ok(engine.prior&&engine.current);
 const preset={path:directory+'/presets.ts',prior:blob(prior,directory+'/presets.ts'),current:blob(product,directory+'/presets.ts')};
 // Some models author their preset list in plugin.ts; exact model path diff
 // is always retained so missing presets.ts is not treated as proof of identity.
 const core=changed(prior,'packages/physics-core');
 const sdk=changed(prior,'packages/sim-sdk');
 const shared=['apps/web/src','apps/singlefile-exporter','packages/export-studio'].map(path=>({path,files:changed(prior,path)}));
 const row={model,directory,prior,engine:{...engine,equal:engine.prior===engine.current},preset:{...preset,equal:preset.prior!==null&&preset.prior===preset.current},modelFiles:files,core,sdk,shared,presetCount:rr.length};
 report.models.push(row);
 for(const r of rr){
  const rec=getReceipt(r),id=r[2];
  let gateEvidence,kind;
  if(rec.json){
   const j=rec.json;
   assert.equal(j.product,prior,'receipt product mismatch '+model);
   const list=j.rows??j.presets??(Array.isArray(j.scope)?j.scope:null);
   assert.ok(Array.isArray(list),model+' absent receipt inventory');
   const matches=list.filter(x=>(typeof x==='string'?x:x.id)===id);
   assert.equal(matches.length,1,model+'/'+id);
   if(typeof matches[0]==='object'){
    gateEvidence=Object.fromEntries(keys.map(g=>[g,matches[0][g]]));
    assert.ok(keys.every(g=>gatePass(gateEvidence[g])),model+'/'+id+' gate');
    kind='PER_KEY_A_G';
   }else{
    assert.ok(typeof j.status==='string'&&/STRICT.*PASS|STRICT_SIGNED/.test(j.status),model+' receipt status');
    gateEvidence=j.gateCoverage;
    assert.ok(keys.every(g=>typeof gateEvidence?.[g]==='string'&&gateEvidence[g].length>10),model+' gate');
    kind='EXACT_PRESET_LIST_WITH_MODEL_A_G_COVERAGE';
   }
  }else{
   const qual=readAt(rec.ref,'docs/final-parallel/recovery-chat02/qualification.tsv').split('\n').slice(1).map(l=>l.split('\t'));
   const matches=qual.filter(q=>q[0] === (model==='builder-composite-em-field'?'C01':'S02') && q[1]===id);
   assert.equal(matches.length,1,model+'/'+id);
   assert.ok(matches[0].slice(2,10).every(g=>g==='PASS'),model+'/'+id+' gate');
   assert.ok(rec.raw.includes('| '+id+' |'));
   gateEvidence=Object.fromEntries(keys.map((g,i)=>[g,matches[0][i+2]]));
   kind='EXACT_PER_KEY_LEDGER_AND_SIGNOFF';
  }
  report.rows.push({model,preset:id,receipt:{path:rec.path,ref:rec.ref,sha256:rec.sha256,blob:rec.blob,product:prior,kind},gateEvidence,engineEqual:row.engine.equal,presetsFileEqual:row.preset.equal,stageFormula:'PASS_VERSIONED_T01',offline:'PASS_VERSIONED_2011_T03_DEPENDENCY_REVIEW_REQUIRED',integratedStatus:'RECEIPT_BOUND_PENDING_IMPACT_AND_FINAL_GATES'});
 }
}
assert.equal(report.rows.length,80);
assert.equal(new Set(report.rows.map(r=>r.model+'/'+r.preset)).size,80);
report.summary={receiptBound:80,models:15,engineEqual:report.models.filter(m=>m.engine.equal).length,presetFileEqual:report.models.filter(m=>m.preset.equal).length,coreChanged:report.models.filter(m=>m.core.length).map(m=>m.model),sdkChanged:report.models.filter(m=>m.sdk.length).map(m=>m.model),modelChanged:report.models.filter(m=>m.modelFiles.length).map(m=>({model:m.model,files:m.modelFiles}))};
fs.writeFileSync(out+'/report.json',JSON.stringify(report,null,2)+'\n');
console.log(JSON.stringify(report.summary,null,2));
