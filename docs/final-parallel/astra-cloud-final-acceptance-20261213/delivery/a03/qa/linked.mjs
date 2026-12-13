import fs from 'node:fs';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
const width=Number(process.env.PF_SIZE);assert.ok(width===1280||width===1920);
const sha=b=>createHash('sha256').update(b).digest('hex');
const proof={source:process.env.GITHUB_SHA,baseline:process.env.PF_PRODUCT,candidate:process.env.PF_TRIAL,width,sameFrames:[],cadence:[]};
function read(rel){const raw=fs.readFileSync('artifacts/'+rel+'/report.json');const j=JSON.parse(raw);
 assert.ok((j.src??j.source)===(rel.startsWith('p03-cadence-')?'364518496ddd430617dc4b9d199f39f2907925c7':proof.source)&&j.product===proof[rel.includes('baseline')?'baseline':'candidate']&&j.status==='MEASURED');
 return {j,hash:sha(raw),prefix:'artifacts/'+rel+'/'};}
const a=read('p03-e10-crop-pixel-parity-baseline-'+width),b=read('p03-e10-crop-pixel-parity-candidate-'+width);
for(const t of [a,b]){assert.equal(t.j.runs[0].shots.length,9);assert.equal(t.j.runs[1].shots.length,9);assert.ok(t.j.dual.every(r=>r.match));};
for(let i=0;i<9;i++){
 const x=a.j.runs[0].shots[i],y=b.j.runs[0].shots[i];assert.ok(x.preserve&&y.preserve&&x.lineCount===33&&x.conductorCount===10);
 for(const k of ['n','drawing','state','bounds','lineCount','conductorCount','meridianCount','contextCount','occlusion'])assert.deepEqual(x[k],y[k],k+' step '+x.n);
 const before=fs.readFileSync(a.prefix+x.color.file),after=fs.readFileSync(b.prefix+y.color.file);
 assert.ok(sha(before)===x.color.sha256&&sha(after)===y.color.sha256);
 proof.sameFrames.push({n:x.n,t:x.state.t,before:sha(before),after:sha(after),match:before.equals(after),baselineArea:x.area,candidateArea:y.area});
}
for(const [phase,arm] of [['baseline','A'],['candidate','B'],['candidate','C'],['baseline','D'],['candidate','E'],['baseline','F'],['baseline','G'],['candidate','H']]){
 const r=read('p03-cadence-'+phase+arm+'-'+width),row=r.j.rows[0],m=row.data;
 assert.ok(m.distinctSubmittedPhysicalFrames>=170&&m.samples===181&&m.drawCalls>0&&m.submittedTriangles>0);
 assert.equal(+row.browserTrace.fieldLineCount,33);assert.equal(+row.browserTrace.conductorCount,10);
 assert.ok(sha(fs.readFileSync(r.prefix+row.png.file))===row.png.sha256);
 proof.cadence.push({phase,arm,hash:r.hash,driver:m.gpuRenderer,physical:m.distinctSubmittedPhysicalFrames,p50:m.p50,p95:m.p95,hz:m.hz,trueHz:1000*m.distinctSubmittedPhysicalFrames/m.span,ratio:1000*(m.submitted.at(-1)[0]-m.submitted[0][0])/m.span,area:m.meanArea,drawCalls:m.drawCalls,submittedTriangles:m.submittedTriangles});
}
fs.writeFileSync('artifacts/paired.json',JSON.stringify(proof,null,2));
assert.ok(proof.sameFrames.every(x=>x.match),'some rendered RGBA differ, reject until explained');
console.log(proof);
