import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
const manifest=JSON.parse(fs.readFileSync('docs/final-parallel/recovery-chat01/turn02-premerge-manifest.json','utf8'));
const git=(...args)=>execFileSync('git',args,{encoding:'utf8',maxBuffer:16*1024*1024}).trimEnd();
const blob=(ref,p)=>git('rev-parse',ref+':'+p);
const content=(ref,p)=>execFileSync('git',['show',ref+':'+p],{encoding:'utf8',maxBuffer:16*1024*1024});
const hash=s=>createHash('sha256').update(s).digest('hex');
const source=git('rev-parse','HEAD');
assert.equal(source,process.env.GITHUB_SHA);
assert.equal(process.env.GITHUB_REPOSITORY,'riyuewuxing/PhysForge');
assert.ok(!fs.existsSync('simulations/stse-em-launch-regen-brake'));
const out='artifacts/premerge';
fs.mkdirSync(out,{recursive:true});
const report={source,base:manifest.base,old:manifest.old,scope:manifest.scope,rows:[],status:'HOLD'};
const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'pf-premerge-'));
const line=(s,anchor)=>{const a=s.split('\n').filter(l=>l.includes(anchor));assert.equal(a.length,1,'ambiguous anchor '+anchor);return a[0];};
const one=(s,a,b)=>{assert.equal(s.split(a).length,2,'nonunique replace');return s.replace(a,b);};
try{
 for(const row of manifest.files){
  const p=row.path; assert.ok(/^(apps|simulations)\//.test(p)); assert.ok(!p.includes('launch-regen-brake'));
  assert.equal(blob(manifest.old,p),row.sha,'old1 blob mismatch '+p);
  const theirs=content(manifest.old,p);
  let result,kind,oursSha=null;
  if(row.status==='added'){
   assert.ok(!fs.existsSync(p),'unexpected existing added path '+p);result=theirs;kind='exact_add';
  }else{
   const original=content(manifest.base,p),ours=fs.readFileSync(p,'utf8');oursSha=hash(ours);
   if(ours===original){result=theirs;kind='exact_old1';}
   else{
    let normalized=theirs,fix=x=>x;
    if(p==='apps/web/src/App.tsx'){
     const anchor='const reservePresentationTitle =';
     const baseLine=line(original,anchor),theirLine=line(theirs,anchor);
     assert.equal(theirLine,one(baseLine,anchor,anchor+" (portraitViewport && plugin.meta.id === 'exp-electrical-error-lab') ||"));
     normalized=one(theirs,theirLine,baseLine);
     fix=x=>{const oldLine=line(x,anchor);for(const token of ['portraitRollingLayout','portraitChaosLayout','portraitFusionLayout'])assert.ok(oldLine.includes(token));const patched=one(x,oldLine,one(oldLine,anchor,anchor+" (portraitViewport && plugin.meta.id === 'exp-electrical-error-lab') ||"));assert.ok(line(patched,'const portraitMechanicsLayout =').includes('mech-collision-recoil'));return patched;};
    }else if(p==='apps/singlefile-exporter/src/SingleFileApp.tsx'){
     const anchor="sf-f05-layers";
     const baseLine=line(original,anchor),theirLine=line(theirs,anchor);
     assert.equal(theirLine,one(one(baseLine,'(equilibriumSlice||','(electricalErrorSlice||equilibriumSlice||'),"data-testid={nuclearSlice?","data-testid={electricalErrorSlice?'sf-x02-layers':nuclearSlice?"));
     normalized=one(theirs,theirLine,baseLine);
     fix=x=>{const oldLine=line(x,anchor);assert.ok(oldLine.includes("mirrorScope?'sf-s01-layers'"));return one(x,oldLine,one(one(oldLine,'(mirrorScope||equilibriumSlice','(electricalErrorSlice||mirrorScope||equilibriumSlice'),"data-testid={mirrorScope?","data-testid={electricalErrorSlice?'sf-x02-layers':mirrorScope?"));};
    }
    const a=path.join(tmp,'ours'),b=path.join(tmp,'base'),c=path.join(tmp,'theirs');fs.writeFileSync(a,ours);fs.writeFileSync(b,original);fs.writeFileSync(c,normalized);
    const merge=spawnSync('git',['merge-file','-p',a,b,c],{encoding:'utf8',maxBuffer:16*1024*1024});
    if(merge.status!==0){fs.writeFileSync(path.join(out,'conflict-'+path.basename(p)),merge.stdout??'');throw Error('unresolved merge '+p+' status '+merge.status);}
    result=fix(merge.stdout);kind=normalized===theirs?'three_way_clean':'explicit_union_then_three_way';
   }
  }
  assert.ok(!/^<{7}|^={7}$|^>{7}/m.test(result),'conflict marker '+p);
  fs.mkdirSync(path.dirname(p),{recursive:true});fs.writeFileSync(p,result);
  report.rows.push({path:p,old1Blob:row.sha,kind,oursSha256:oursSha,resultSha256:hash(result)});
 }
 assert.equal(report.rows.length,18);
 const actual=git('diff','--name-only').split('\n').filter(Boolean);
 const untracked=git('ls-files','--others','--exclude-standard','apps','simulations').split('\n').filter(Boolean);
 assert.deepEqual([...new Set([...actual,...untracked])].sort(),manifest.files.map(f=>f.path).concat(['simulations/catalog.ts','simulations/registry.ts']).sort(),'fixture mutation scope');
 git('diff','--check');
 report.status='PASS_PREMERGE_ONLY';
}finally{fs.rmSync(tmp,{recursive:true,force:true});fs.writeFileSync(out+'/merge.json',JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify(report));}
