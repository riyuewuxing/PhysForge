import fs from 'node:fs';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';

const raw=fs.readFileSync(process.argv[2]??'');
assert.equal(createHash('sha256').update(raw).digest('hex'),'3aab997b54afb333e204a67c9481ab30804d5537b5882d0d498e941b0d4fab38',
 'Provide the untouched requalification-fdtd-late/report.json from Actions artifact 15689869466.');
const archive=JSON.parse(raw);
assert.equal(archive.build.source,'60a74d5a08bdb2f0c4da1428985cd9b5c15abbda');
const row=archive.data['fdtd-single-slit-diffraction'];
const starts=26,ends=123,dr=.05, a=row.snaps[0], center=a.geometry.apertures[0].centerJ,
 L=(a.screenI-a.wallI)*dr, w=a.geometry.widthCells*dr, lambda=a.incidentWavelength;
const deg=j=>180/Math.PI*Math.atan2((center-j)*dr,L);
function profileAt(v,d){const j=center-L*Math.tan(d/180*Math.PI)/dr,k=Math.floor(j);return v[k]+(v[k+1]-v[k])*(j-k);}
function halfCross(v,peakJ,sign,limit,half){
 for(let j=peakJ;j!==limit;j+=sign){
  const nxt=j+sign;if(v[j]>=half&&v[nxt]<half)return deg(j+sign*(half-v[j])/(v[nxt]-v[j]));
 }return null;
}
const recomputed=row.snaps.slice(1).map((b,k)=>{
 const a=row.snaps[k],n=a.screenAverageSamples,m=b.screenAverageSamples;
 return b.screenIntensity.map((v,j)=>(m*v-n*a.screenIntensity[j])/(m-n));
});
const result={archiveBuild:archive.build,oldBrowser:archive.browser,opening:{widthM:w,wavelengthM:lambda,L,centerJ:center,innerRows:[starts,ends],screenAxisDegrees:[deg(starts),deg(ends)]},
 idealReferenceOnly:{firstNullSin:lambda/w,hasFiniteFirstNull:lambda/w<1,
  note:'For a uniform scalar Fraunhofer slit only; sampled FDTD squared displacement is not a flux measurement or a verified full far-field.'},windows:[]};
for(const [i,v] of recomputed.entries()){
 assert.deepEqual(v,row.windows[i],'archived raw disjoint profile independent reconstruction');
 const vals=v.slice(starts,ends+1),peak=Math.max(...vals),peakJ=starts+vals.indexOf(peak);
 const half=[halfCross(v,peakJ,-1,starts,peak/2),halfCross(v,peakJ,1,ends,peak/2)];
 result.windows.push({threshold:'local screen average of displacement squared',boundsS:row.snaps.slice(i,i+2).map(s=>s.fieldTime),peakJ,thetaDegrees:deg(peakJ),peak,
  minOverPeak:Math.min(...vals)/peak,anglesRelativeToPeak:Object.fromEntries([-20,-10,0,10,20].map(d=>[String(d),profileAt(v,d)/peak])),
  measuredHalfMeanSquareAngleSides:half,measuredWidthDegrees:half.every(Number.isFinite)?half[0]-half[1]:null,
 });
}
assert.deepEqual(result.windows.map(r=>r.peakJ),[81,81,81]);
assert.ok(result.windows.every(r=>r.minOverPeak>.60&&r.measuredWidthDegrees===null));
console.log(JSON.stringify(result,null,2));
