import fs from'node:fs';import assert from'node:assert/strict';import{spawnSync,execFileSync}from'node:child_process';import{createHash}from'node:crypto';
const sha=b=>createHash('sha256').update(b).digest('hex'),A=process.env.A01,p=process.env.PF_PRODUCT,D=JSON.parse(fs.readFileSync(A+'/03033_expected_40.json')),fold=+process.env.SHARD,git=(...args)=>execFileSync('git',args,{encoding:'utf8'}).trim();assert.equal(D.product,p);assert.equal(D.rows.length,40);assert.equal(new Set(D.rows.map(r=>r.id)).size,40);assert.equal(git('rev-parse','HEAD:apps/singlefile-exporter/licensed-pupil-projection.mjs'),D.pins.adapter);assert.equal(git('rev-parse','HEAD:apps/singlefile-exporter/src/licensedThermalOwnerLane.css'),D.pins.css);for(const [n,h]of Object.entries(D.sourcePins)){assert.equal(git("rev-parse","HEAD:"+n),h);assert.equal(git("rev-parse",p+":"+n),h);}
fs.mkdirSync('evidence',{recursive:true});fs.mkdirSync('offline',{recursive:true});const R={product:p,runner:process.env.GITHUB_SHA,branch:process.env.GITHUB_REF_NAME,shard:fold,rows:[]},save=()=>fs.writeFileSync('evidence/checked.json',JSON.stringify(R,null,2));for(const [i,r] of D.rows.entries()){if((i%6)!==fold)continue;const [m,k]=r.id.split('/'),f='offline/'+m+'--'+k+'.html';const o=spawnSync(process.execPath,['apps/singlefile-exporter/export.mjs','--model',m,'--preset',k,'--out',f],{encoding:'utf8',maxBuffer:8e6});assert.equal(o.status,0,o.stderr);const b=fs.readFileSync(f),rec={id:r.id,kind:r.kind,prior:r.binary,measuredBytes:b.length,sha256:sha(b),matches:b.length===r.bytes&&sha(b)===r.sha256,file:f,priorRun:r.report.run};R.rows.push(rec);save();if(r.kind==='B4')assert.ok(b.length<2500000);}assert.equal(R.rows.length,D.rows.filter((_,i)=>i%6===fold).length);assert.ok(R.rows.every(t=>t.matches),JSON.stringify(R.rows.filter(t=>!t.matches)));
if(fold===0){
 const name='apps/singlefile-exporter/licensed-pupil-projection.mjs';
 const prior=execFileSync('git',['show',D.origin+':'+name]);
 const previous=await import('data:text/javascript;base64,'+prior.toString('base64'));
 const current=await import('data:text/javascript;base64,'+fs.readFileSync(name).toString('base64'));
 const file='apps/singlefile-exporter/src/SingleFileApp.tsx', code=fs.readFileSync(file,'utf8'),verified=[];
 assert.deepEqual(git('diff','--name-only',D.origin,p,'--','apps','simulations','packages','scripts','content','pnpm-lock.yaml').split('\n'),["apps/singlefile-exporter/licensed-pupil-projection.mjs","apps/singlefile-exporter/src/licensedCompactLab.css","apps/singlefile-exporter/src/licensedInlineTrace.ts","apps/singlefile-exporter/src/licensedPanelTrace.css","apps/singlefile-exporter/src/licensedSpectrumTrace.css","apps/web/src/index.css"]);
 for(const [m,k] of D.names){
  const x=current.licensedPupilProjectionPlugin(m,k,false),o=previous.licensedPupilProjectionPlugin(m,k,false);
  assert.equal(x.length,1);assert.equal(current.licensedPupilProjectionPlugin(m,k,true).length,0);assert.equal(current.licensedPupilProjectionPlugin(m,'not-authored',false).length,0);
  const id=m+'/'+k,now=x[0].transform(code,file).code;
  if(D.rows.some(t=>t.kind==='trace'&&t.id===id)){assert.equal(o.length,0);assert.ok(now.includes("licensedInlineTrace.js"));}
  else{assert.equal(o.length,1);assert.equal(o[0].transform(code,file).code,now);assert.ok(!now.includes("licensedInlineTrace.js"));}
  verified.push({id,previous:o.length===1,sha256:sha(now)});
 }
 assert.equal(verified.filter(r=>r.previous).length,150);assert.equal(verified.length,169);
 fs.writeFileSync('evidence/transforms.json',JSON.stringify({prior:D.origin,product:p,runner:process.env.GITHUB_SHA,verified},null,2));
}
