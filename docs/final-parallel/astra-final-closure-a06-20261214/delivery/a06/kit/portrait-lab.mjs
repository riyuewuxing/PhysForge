// MIT: one-use narrow-host laboratory. NEVER apply these styles to sign a real build.
import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
const s=readFileSync(new URL('./layout-lab.mjs',import.meta.url),'utf8');
assert.equal(createHash('sha1').update('blob '+Buffer.byteLength(s)+'\0'+s).digest('hex'),'596320588aa77d8f167069e3478b457827b8ea94');
const A=s.slice(0,s.indexOf('const variants='));
const B=s.slice(s.indexOf('const read=()=>'),s.indexOf('const perform=async'));
const C=s.slice(s.indexOf(' const mergeArea=arr=>'),s.indexOf(' const covered=mergeArea'));
assert.ok(A&&B&&C&&B.includes('return {groups,title,panels'));
const trim='#root [data-testid=app-shell] [data-testid=stage-canvas-box]{border:0;border-radius:0} #root [data-testid=app-shell] > main{padding:0;gap:0}';
const tight=trim+' #root [data-testid=app-shell] > main > [data-testid=right-control-panel]{align-self:flex-start;height:auto;max-height:100%;margin:0} #root [data-testid=app-shell] [data-testid=right-control-panel] .pf-parameter-scroll{gap:6px;padding:6px 8px}';
const run=String.raw`
const trial=async({p,row,shot})=>{
 row.measures=[];
 for(const [i,css] of variants.entries()){
  const style=css?await p.addStyleTag({content:css}):null;
  const data=await shot('preview-'+i),d=await p.evaluate(read);
  const clipped=r=>{const [x,y,w,h]=r;return [Math.max(0,x),Math.max(0,y),Math.min(x+w,row.width)-Math.max(0,x),Math.min(y+h,row.height)-Math.max(0,y)]};
  const objects=[d.title,...Object.entries(d.panels).filter(([k])=>!['left-catalog-rail','topbar','topbar-actions'].includes(k)).map(([k,v])=>v),
   ...d.direct.filter(q=>q[1]).map(q=>q[0]),...['left-catalog-rail','topbar-actions'].flatMap(k=>d.groups[k].filter(q=>q[2]).map(q=>q[1]))]
   .filter(Boolean).map(clipped).filter(q=>q[2]>0&&q[3]>0);
  const cap=1-mergeArea(objects.map((r,i)=>[i,r]))/(row.width*row.height);
  const hits=Object.values(d.groups).flat().filter(v=>v[2]).length;
  row.measures.push({net:data.net,cap,hits,edited:d.direct.map(q=>q[1]),panel:d.panels['right-control-panel'],scope:d.panels['floating-scope-dock'],view:data.raw,sha:row.images.at(-1).sha256});
  if(style)await style.evaluate(el=>el.remove());
 }
};
try {
 for(const [w,h] of [[390,844],[768,1024],[820,1180],[844,390]]){
  for(const key of [thermal+'/md-400-pollen',thermal+'/carnot-ideal-cycle',grid+'/multi-tap-dual-secondary'])await newtrial(key,w,h,true,trial);
 }
}finally{await finish()}
for(const r of report.rows)console.log('PF_PORTRAIT',JSON.stringify({key:r.key,width:r.width,height:r.height,status:r.status,measures:r.measures}));
assert.ok(report.rows.every(r=>r.status==='CHECKED'));
`;
const path=new URL('./portrait-trials.mjs',import.meta.url);
writeFileSync(path,A+B+C+'const variants='+JSON.stringify(['',trim,tight])+';'+run,{flag:'wx'});await import(path);
