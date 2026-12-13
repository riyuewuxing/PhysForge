// Reconcile two immutable, already-generated evidence sets. This is not a product test.
// From a sparse local repository with both public commits available: node qa/reconcile.mjs
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';

const inputs={
  "a01": {
    "ref": "33baa98ace5e99eb5256100f0bc9dbde410cb27a",
    "blobs": {
      "qa/shards.json": "d44a9efd90e67290fff0ba5a133d33991ada296b",
      "RC_TEACHER_INDEX.json": "96d77fd2e9c089a922c846ba419cf80a95f63590",
      "RC_NATIVE_INDEX.json": "ef6f346fc0b83ed335176f4e1e057b19963d32f9",
      "ORIGIN.json": "458bfc0952856e8596e3ceb7ae464b1de7200bb6",
      "NATIVE_CLOSURE.json": "93f93525662c22a9db86225e47c6a4e86f531171",
      "FINAL_BINDINGS.json": "19c4139b55eb81d4bb7e8094e862ca4f0f094aa4",
      "RC_BINDINGS.json": "d158abf66b2225ab2fb03d0e2d5f02c4b1af9515",
      "RC_MEDIA_BINDINGS.json": "6f72179d9de6e032c7e41fb9b1d7c907f163e2af",
      "PRODUCT_DELTA.json": "962f672974e728b2675a5ced1ac74fe06edbe4fb"
    }
  },
  "a02": {
    "ref": "bc465432cba6c33570007d1ecffbfb6f4bae7040",
    "blobs": {
      "browser-225.json": "0653e926ff319162c7212a7b328f5f49712a5d83",
      "exports-220.json": "a23170793f8be72efddc0e96eb8bed5ce06520c3",
      "graph-dced19b9.json": "9b3e93e1392c3d2f08d3520c3ff210932cbe8c08",
      "media-scope.json": "3c35c8f1eb3f63671f280176f81e39929680ebdd",
      "clock-c9d3aa50.json": "a2f34f8575eb19afbf304245e036d9acb9e23330",
      "permitted-c9d3aa50.json": "88b73c50121f78ef04b6294fe471b744699d7a8e",
      "platform-dced19b9.json": "4f8dbded8361a1e36b04b2a60a2fbddba65bb63e"
    }
  }
};

function reconcile(A,B){
  // This joins receipts, never simulates, signs off or substitutes a test.
  const requireThat=(ok,reason)=>{if(!ok)throw Error(reason)};
  const equal=(x,y)=>JSON.stringify(x)===JSON.stringify(y);
  const keys=Object.keys;
  const sameSet=(x,y)=>new Set(x).size===x.length&&new Set(y).size===y.length&&equal([...x].sort(),[...y].sort());
  const f=A['qa/shards.json'],n=A['RC_NATIVE_INDEX.json'],t=A['RC_TEACHER_INDEX.json'],o=A['ORIGIN.json'],c=A['NATIVE_CLOSURE.json'],delta=A['PRODUCT_DELTA.json'];
  const b=B['browser-225.json'],e=B['exports-220.json'],m=B['media-scope.json'],g=B['graph-dced19b9.json'],pc=B['clock-c9d3aa50.json'],pp=B['permitted-c9d3aa50.json'],pl=B['platform-dced19b9.json'];
  const final=delta.history.product,previous=n.product;
  requireThat(final===g.pins.product&&final===c.after&&pl.product===final&&previous!==final,'finished identity');
  requireThat([b.product,t.origin.product,e.product,c.before,pc.subject,pp.native.candidate,pp.web.candidate].every(v=>v===previous),'pre-CSS identity');
  requireThat(t.origin.run===e.run&&n.source===t.origin.build&&n.source===e.build&&e.workflow===t.origin.workflow,'recording lineage');
  const receipts=new Map();
  for(const name of ['RC_BINDINGS.json','RC_MEDIA_BINDINGS.json','FINAL_BINDINGS.json']){
    const ix=A[name];
    for(const run of ix.entries)for(const a of run.artifacts){
      const row=[a.sha256,a.bytes,run.run,run.workflow,run.product];
      requireThat(a.downloaded_sha256_crc_paths_verified&&(!receipts.has(a.id)||equal(row,receipts.get(a.id))),'conflicting original '+a.id);
      receipts.set(a.id,row);
    }
  }
  const archiveBytes=[...receipts.values()].reduce((n,r)=>n+r[1],0);
  requireThat(receipts.size===delta.rawDeliveryReceipts.distinctZips&&archiveBytes===delta.rawDeliveryReceipts.unmodifiedZipBytes,'retained evidence');
  const [webId,size,digest]=g.pins.archives.web;
  requireThat(equal(receipts.get(webId),[digest,size,g.pins.run,g.pins.source,final]),'Web archive');
  const full=[0,1,2,3].flatMap(i=>f['native-'+i]),limited=f['native-limit'],fixed=f['native-fixed'];
  const all=[...full,...limited,...fixed],recorded=[...full,...limited];
  requireThat(full.length===194&&limited.length===26&&fixed.length===5&&sameSet(all,Object.values(f).flat()),'positive list');
  requireThat(sameSet(all,keys(b.clips))&&sameSet(all,n.rows.map(q=>q.file.slice(0,-5))),'subject join');
  requireThat(sameSet(full,keys(pc.rows))&&sameSet(full,m.whole)&&sameSet(fixed,m.fixed)&&sameSet(m.playable,full.filter(k=>pc.rows[k][0]===true)),'clock authority');
  requireThat(keys(pp.rows).length===14&&keys(pp.rows).every(k=>limited.includes(k)),'quantitative scope');
  requireThat(sameSet(recorded,keys(t.rows))&&sameSet(recorded,keys(e.clips)),'recording subjects');
  const counts={root:0,native:0,pages:0},chart={};let paths=0,presented=0,decoded=0;
  for(const q of n.rows){
    const key=q.model+'/'+q.preset,clip=b.clips[key];
    requireThat(q.file===key+'.html'&&f[q.shard].includes(key)&&equal(receipts.get(q.zip)?.slice(2),[n.run,n.source,previous]),'native receipt '+key);
    if(c.rechecked.includes(key))requireThat(q.sha256===c.exactBytes[q.file],'native rebuild '+key);
    for(const h of ['root','native']){
      requireThat(clip[h]?.length===b.columns.length,'missing host '+key);
      counts[h]++;
    }
    if(clip.pages){requireThat(key.startsWith('em-3d-magnetic-fields/')&&clip.pages.length===b.columns.length,'page route');counts.pages++}
    if(fixed.includes(key)){
      requireThat(clip.root[6]===0&&clip.native[6]===0&&q.shard==='native-fixed','passive-only '+key);
      continue;
    }
    const pair=t.rows[key];
    requireThat(pair.root[2]===pair.pages[2],'host mode mismatch '+key);
    for(const h of ['root','pages']){
      const v=pair[h];
      requireThat(v.length===6&&equal(e.clips[key][h].slice(0,6),v)&&equal(receipts.get(v[0])?.slice(2),[e.run,e.workflow,previous]),'recording receipt '+key+' '+h);
      requireThat(v[3]>0&&v[4]>0&&v[5]>0,'empty stream');
      presented+=v[3];decoded+=v[4];paths++;
    }
    const type=full.includes(key)?(pc.rows[key][0]?'canPlay':'classroomStatic'):(Object.hasOwn(pp.rows,key)?'restrictedQuantitative':'restrictedOther');
    const mode=pair.root[2],row=(chart[type]??={});
    requireThat(['LIVE_ARTIFACTS','HELD_ARTIFACTS'].includes(mode)&&!(type==='classroomStatic'&&mode==='LIVE_ARTIFACTS'),'classroom mode '+key);
    row[mode]=(row[mode]||0)+1;
  }
  requireThat(counts.root===225&&counts.native===225&&counts.pages===9&&paths===440,'receipt counts');
  requireThat(sameSet(c.rechecked.map(k=>k+'.html'),keys(c.exactBytes))&&c.rechecked.length===15&&c.rechecked.every(k=>all.includes(k)),'rebuild coverage');
  requireThat(presented===t.summary.presented&&presented===e.summary.browser&&decoded===t.summary.decoded&&decoded===e.summary.decoded,'decode counts');
  requireThat(paths*6===t.summary.objects&&paths*6===e.summary.objects&&paths*2===t.summary.sourceFrames&&paths*2===e.summary.sourceFrames,'output totals');
  for(const h of ['root','pages']){
    const x=g.web[h],y=o[h].mount,pin=pl.inputs['platform-'+h];
    requireThat(x.files===y.count&&x.entry===y.entry&&x.manifest===y.manifestSha256&&x.nodeGzip===y.gzip&&y.gzip<350000&&y.product===final&&y.source===g.pins.source,'final mount '+h);
    requireThat(pin.id===o[h].id&&pin.run===o[h].run&&pin.source===o[h].workflow&&receipts.get(pin.id)?.[0]===pin.digest,'platform '+h);
  }
  return {final,previous,subjects:all.length,preCssHosts:counts,recordedPaths:paths,perOriginCrossTab:chart,presented,decoded,standaloneRebuilds:c.rechecked.length,distinctZips:receipts.size,archiveBytes,finalWebArchive:webId,formal:false};
}

function audit(A,B) {
  const result=reconcile(A,B),rejected=[];
  const first=Object.keys(A['RC_TEACHER_INDEX.json'].rows)[0];
  const edits=[
    ['product',(_,b)=>{b['graph-dced19b9.json'].pins.product='changed'}],
    ['manifest',(_,b)=>{b['graph-dced19b9.json'].web.pages.manifest='changed'}],
    ['entry bytes',(a)=>{a['ORIGIN.json'].root.mount.gzip++}],
    ['missing permitted page',(a)=>{a['RC_NATIVE_INDEX.json'].rows.pop()}],
    ['duplicate key',(a)=>{const x=a['qa/shards.json']['native-0'];x[0]=x[1]}],
    ['passive input',(a,b)=>{b['browser-225.json'].clips[a['qa/shards.json']['native-fixed'][0]].native[6]++}],
    ['missing host',(_,b)=>{delete b['browser-225.json'].clips[first].root}],
    ['frame count',(a)=>{a['RC_TEACHER_INDEX.json'].rows[first].pages[4]++}],
    ['rebuild byte identity',(a)=>{const x=a['NATIVE_CLOSURE.json'];x.exactBytes[x.rechecked[0]+'.html']='changed'}],
    ['platform original',(_,b)=>{b['platform-dced19b9.json'].inputs['platform-root'].digest='changed'}],
    ['conflicting evidence',(a)=>{const x=a['FINAL_BINDINGS.json'].entries.find(q=>q.run===49100309722);x.artifacts[0].sha256='changed'}]
  ];
  for(const [label,mutate] of edits){
    const copy=JSON.parse(JSON.stringify([A,B]));
    mutate(...copy);
    try {reconcile(...copy)}
    catch(e){if(!(e instanceof Error)||e instanceof TypeError)throw e;rejected.push({label,reason:e.message});continue}
    throw Error('Control escaped: '+label);
  }
  return {result,rejected};
}

function readPinned(source,read,blobId) {
  const loadFileSet=(name)=>{
    const {ref,blobs}=source[name];
    const result={};
    for(const [file,identity] of Object.entries(blobs)){
      const body=read(ref,name,file);
      if(blobId(body)!==identity)throw Error('Git receipt hash mismatch: '+name+'/'+file);
      result[file]=JSON.parse(body);
    }
    return result;
  };
  return audit(loadFileSet('a01'),loadFileSet('a02'));
}

const read=(ref,line,file)=>execFileSync('git',[
  '--no-replace-objects','cat-file','blob',
  ref+':docs/final-parallel/astra-autonomous-evolution-20261213/delivery/'+line+'/'+file
],{encoding:'utf8',maxBuffer:2*1024*1024});
const blobId=body=>createHash('sha1').update('blob '+Buffer.byteLength(body)+'\0').update(body).digest('hex');
console.log(JSON.stringify(readPinned(inputs,read,blobId),null,2));
