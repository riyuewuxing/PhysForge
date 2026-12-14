// MIT. Edge of full label band. Navigation only on every approved entry.
// No control touches, parameter changes, recording, or advancement on these frames.
import fs from 'node:fs';
const src=fs.readFileSync(new URL('./defaults.mjs',import.meta.url),'utf8').split('const selected=scope.allowed')[0];
if(!src.includes('const newtrial=')||!src.includes('const controlsLayout='))throw Error('missing geometry probes');
const file=new URL('./portrait-cases.mjs',import.meta.url);
const probe=String.raw`
const subset=scope.allowed.filter((q,i)=>i%3===Number(lane.split('-')[1]));
assert.equal(subset.length,75);
report.browser=browser.version();
try{
 for(const ref of subset){
  await newtrial(ref.id,768,1024,true,async({row,p,shot})=>{
    row.line=ref.line;
    const f=await shot('untouched',[47,224,225,226,227,228,229,230,6,30,96].includes(ref.line));
    assert.equal(f.preset,ref.preset);
    assert.ok(f.strict>0&&f.strict<=f.net+1e-7&&f.net<=f.clipped+1e-7);
    const {missed,headerCollisions}=f.controlsLayout;
    if(missed.length||headerCollisions.length)await shot('obstruction');
    assert.equal(headerCollisions.length,0,'title/toolbar occlusion');
  })
 }
}finally{await finish()}
for(const r of report.rows){
 const f=r.images[0],cl=f?.controlsLayout;
 console.log('PF_PLATE',JSON.stringify([r.line,r.status,r.approval,f?.net,f?.strict,cl?.wanted,cl?.missed,cl?.headerCollisions.length,f?.sha256,r.error?.slice(0,200)]))
}
assert.equal(report.rows.length,75);assert.ok(report.rows.every(r=>r.status==='CHECKED'));
`;
fs.writeFileSync(file,src+probe,{flag:'wx'});
await import(file);
