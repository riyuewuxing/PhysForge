// Standard library only. Fixed ledger names; no source checkout or application execution.
import {readFileSync} from 'node:fs';
function verify(read) {
  // This checks joins across evidence records, not application behavior.
  const require = (condition, why) => { if (!condition) throw new Error(why); };
  const val = Object.values, keys = Object.keys;
  const s=read('FINAL_STATUS'), c=read('CANDIDATE_FILES'), r=read('RUN_INDEX'), gates=read('GATE_MATRIX');
  const scope=read('COVERAGE'), lessons=read('KEYS'), h=read('ENTRIES'), views=read('VIEWS');
  const exports=read('OBJECTS'), portable=read('FILE_ENGINES'), summaries=read('OBSERVATIONS');
  const result=read('DETAILS'), ui=read('CLASSROOM_CHECKS'), clocks=read('FINAL_CLOCKS'), proj=read('E10_PROJECTOR');
  const pkg=read('PACKAGE_RECIPE'), n=read('NATIVE_CLOSURE_R11'), diff=read('FINAL_WEB_DIFF_R11');
  const checks=read('L3_DISCOVERY'), b4=read('B4_FINGERPRINTS'), history=read('PRODUCT_HISTORY');
  require([c.product,pkg.product,n.source,diff.root.after.product,diff.pages.after.product,checks.product,
      b4.confirmation.product,history.finalProduct,scope.product,gates.product,proj.sources[1],ui.product,clocks.product]
      .every(x=>x===s.product), 'product revision');
  require([c.workflow,pkg.workflow,n.runner,checks.runner,b4.confirmation.workflow,history.finalWorkflow,
      gates.workflow,diff.root.after.source,diff.pages.after.source,r.runs[s.build].workflow].every(x=>x===s.workflow), 'build revision');
  require(c.packaging===s.packaging && r.runs[s.packaging].workflow===c.packageRunner && c.receipt.walk.runner===s.packagingRevision, 'assembly revision');
  require(r.final.length===10 && new Set(r.final).size===10 && r.final.every(id=>s.technicalEvidence.latestRuns.includes(id)), 'run set');
  let jobs=0;
  const byId=new Map();
  for(const [id,run] of Object.entries(r.runs)) {
    const info=r.branchRuns.results[id];
    require(info && info[1]===run.workflow, 'workflow '+id);
    require(run.finalProduct===r.final.includes(+id), 'vintage '+id);
    if(run.finalProduct){
      require(info[2]==='success' && run.success===run.allJobs && run.allJobs===run.jobSummary.length &&
              run.jobSummary.every(row=>row[2]==='success'), 'job/'+id);
      jobs+=run.allJobs;
    }
    for(const [z,name,bytes,sha] of run.artifacts) {
      require(!byId.has(z)&&bytes>0&&/^[a-f0-9]{64}$/.test(sha),'transport/'+z);
      byId.set(z,{run:+id,name,bytes,sha});
    }
  }
  require(jobs===33 && jobs===s.technicalEvidence.finalOrchestrationJobs,'job count');
  const ref=(z,run,sha)=>require(byId.get(z)?.run===run && byId.get(z)?.sha===sha,'binding/'+z);
  for(const o of c.actionArtifacts)ref(o.id,s.packaging,o.sha256);
  for(const [k,o] of Object.entries(pkg.artifacts)) {
    if(k==='finder') {require(o.run===pkg.finderSource.run && o.run in r.priorRuns,'finder');continue;}
    ref(o.id,s.build,o.sha256);
  }
  for(const [z,id,runner,sha] of [...ui.inputs,...clocks.inputs]) {ref(z,id,sha);require(r.runs[id].workflow===runner,'workflow/'+id);}
  for(const pair of proj.originals)pair.forEach(([z,d,a,ad],i)=>{ref(z,proj.runs[i],d);ref(a,proj.runs[i],ad);});
  const admitted=new Map();
  for(const x of summaries.inputs){
    ref(x.zip,x.run,x.digest);ref(x.raw,x.run,x.rawDigest);
    require(x.runner===r.runs[x.run].workflow && x.name===byId.get(x.zip).name && !admitted.has(x.zip),'selected/'+x.zip);
    admitted.set(x.zip,x);
  }
  require(admitted.size===101 && summaries.inputs.filter(t=>t.product===s.product).length===9,'input set');
  const track=([zip,row])=>require(admitted.has(zip)&&Number.isInteger(row)&&row>=0,'unbound row/'+zip);
  const allowed=new Set(Object.values(pkg.shards).flat());
  require(allowed.size===225 && keys(h).length===225 && keys(views).length===225 && keys(lessons).length===225,'roster');
  const held=scope.heldLineAndHistoricalSignature, counted=scope.countOnly.formalUnsigned;
  require(held.length===31 && counted===2 && !scope.countOnly.checks,'hard boundaries');
  const lineNos=new Set(held.map(t=>t[0]));
  let signed=held.filter(t=>t[1]).length, union=counted+held.filter(t=>!t[1]).length;
  let old=0,intersection=0,edits=0,pages=0,images=0,fullscreen=0,encoded=0,decoded=0,ffmpeg=0;
  for(const [key,row] of Object.entries(lessons)) {
    const [line,,,mode,sign,legacy,unsigned]=row;
    require(allowed.has(key)&&!lineNos.has(line)&&sign+unsigned===1,'row/'+key);
    lineNos.add(line);signed+=sign;old+=legacy;union+=Number(!!(unsigned||legacy));intersection+=legacy*unsigned;
    const pair=h[key], whole=mode.startsWith('FULL_');
    require(pair?.root && pair.native && views[key]?.length,'incomplete/'+key);
    val(pair).forEach(track);
    require(!!pair.root[3]===whole && !!pair.native[3]===whole,'edit/'+key);
    pages+=Number(!!pair.pages);
    if(whole){edits++;track(portable[key].webkit);track(portable[key].firefox);}
    else require(!(key in portable),'unapproved portable/'+key);
    for(const v of views[key]){track(v);images+=v[4];fullscreen+=v[5];}
    if(mode==='FULL_SPATIAL'){
      for(const z of [pair.root[0],pair.pages[0],...views[key].map(v=>v[0])])require(admitted.get(z).product===s.product,'old GL/'+key);
    }
    if(!legacy){require(!exports[key],'unsupported export/'+key);continue;}
    for(const route of ['root','pages']){
      const x=exports[key]['final.'+route]??exports[key][route];
      track(x);encoded++;decoded+=x[3];ffmpeg+=x[4];
      if(mode==='FULL_SPATIAL')require(admitted.get(x[0]).product===s.product,'old export/'+key);
    }
  }
  require(lineNos.size+counted===258 && signed===176 && old===220 && intersection===54 && union===248,'historical accounting');
  require(edits===194 && pages===35 && images===1592 && fullscreen===758 && encoded===440,'host accounting');
  require(decoded===result.counts['chosen.browser'] && ffmpeg===result.counts['chosen.ffmpeg'] && ffmpeg>0 && decoded>0,'decoder accounting');
  require(n.unchanged===225 && n.mismatch.length+n.missing.length===0 && n.B4.length===6 && n.B4.every(t=>t[2]<2500000),'native');
  require(c.receipt.assembly.members===1549 && c.receipt.native===225 && c.receipt.roots===1306 && c.receipt.walk.sessions.every(t=>t.returned),'package');
  require(c.web.every(w=>w.count===653&&w.gzip<350000) &&
     ui.platform.every(q=>q.index===c.receipt.manifest[(q.host==='root'?'root-dist/':'pages/PhysForge/')+'index.html']),'HTTP identity');
  require(proj.fixed.length===4 && proj.captionAfter.every(t=>t[2]===0) && proj.contrast.every(t=>Math.min(...t.titleSubtitleAngleVAB)>4.5),'projection');
  require(clocks.E10.filter(t=>t.product===s.product && t.distinctGL===180 && t.traceHz<60).length===2,'software display');
  require(checks.content.commands.find(t=>t.key==='canonical-vault-original-43').exit===1 && checks.scope.protectedMixedTest==='NOT_RUN','original gates');
  const stats={};for(const g of val(gates.gates)){
    stats[g.state]=(stats[g.state]||0)+1;
    for(const id of g.runs)require(id in r.branchRuns.results||id in r.priorRuns,'missing gate run/'+id);
  }
  require(val(gates.gates).length===19 && keys(stats).every(k=>s.gates[k]===stats[k]),'gate counts');
  require(!c.production.candidateOnline && !s.technicalSeal && !s.signed && !s.productionReady && !s.productionChanged,'no substitution');
  return {product:s.product,registry:keys(r.branchRuns.results).length,finalJobs:jobs,selected:admitted.size,
    historical:{signed,old,intersection,union},profiles:allowed.size,editsPerHost:edits,pages,images,fullscreen,encoded,decoded,ffmpeg,
    formalApproval:false,technicalSeal:false,live:false};
}
const read=name=>JSON.parse(readFileSync(new URL('../'+name+'.json',import.meta.url),'utf8'));
const result=verify(read);
if(JSON.stringify(result)!==JSON.stringify(read('DELIVERY_CHECK')))throw new Error('Ledger result changed');
console.log(JSON.stringify(result,null,2));
