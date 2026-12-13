// MIT. Verify exactly which approved standalone payloads can change.
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import fs from 'node:fs';
import {createHash} from 'node:crypto';
const d='apps/singlefile-exporter/',p=d+'licensed-pupil-projection.mjs';
const read=f=>fs.readFileSync(f,'utf8');
const sha=s=>createHash('sha256').update(s).digest('hex');
const git=(...args)=>execFileSync('git',args,{encoding:'utf8'}).trimEnd();
const prior='25cdf59d34d96a1b3c184cc2164509fab17027c6',product=process.env.PF_UI_PRODUCT;
const files=git('diff','--name-only',prior,product,'--','apps','scripts','packages','simulations','content','pnpm-lock.yaml','pnpm-workspace.yaml','package.json','tsconfig.base.json','vitest.config.ts').split('\n');
assert.deepEqual(files,["apps/singlefile-exporter/licensed-pupil-projection.mjs","apps/singlefile-exporter/src/licensedThermalCamera.ts","apps/singlefile-exporter/src/licensedThermalOwnerLane.css"]);
const old=git('show',prior+':'+p);
const load=async text=>(await import('data:text/javascript;base64,'+Buffer.from(text).toString('base64'))).licensedPupilProjectionPlugin;
const before=await load(old),after=await load(read(p)),app=read(d+'src/SingleFileApp.tsx');
const aliases={'builder-composite-em-field':'em-bounded-magnetic-field','builder-circuit-mna':'circuit-dc-capacitor-mna','builder-optics-ray':'optics-ray-studio','builder-mechanics-lab':'mech-free-sandbox'};
const apply=(fn,model,preset)=>fn(aliases[model]||model,preset,false).reduce((s,hook)=>hook.transform(s,'/'+d+'src/SingleFileApp.tsx').code,app);
const idx=JSON.parse(read(process.env.PF_KIT+'/recovery/INDEX.json'));
assert.equal(idx.product,prior);assert.equal(idx.native.length,225);
const rows=idx.native.map(r=>{
 const lhs=sha(apply(before,r.model,r.preset)),rhs=sha(apply(after,r.model,r.preset));
 assert.equal(lhs!==rhs,r.model==='thermo-cycles-kinetic-md',r.file);
 return [r.file,lhs,rhs];
});
const changed=rows.filter(r=>r[1]!==r[2]).map(r=>r[0]);
assert.deepEqual(changed.sort(),["thermo-cycles-kinetic-md/carnot-crossed-reservoirs.html","thermo-cycles-kinetic-md/carnot-ideal-cycle.html","thermo-cycles-kinetic-md/kinetic-md-300-maxwell.html","thermo-cycles-kinetic-md/md-400-pollen.html","thermo-cycles-kinetic-md/md-fast-sample.html","thermo-cycles-kinetic-md/rect-pv-thermo-cycle.html","thermo-cycles-kinetic-md/rect-pv-wide.html"]);
const manifest=JSON.parse(read('artifacts/products/native.json'));
assert.equal(manifest.product,product);assert.equal(manifest.source,process.env.GITHUB_SHA);
const tested=manifest.rows.map(r=>{
 const origin=idx.native.find(v=>v.file===r.file);assert.ok(origin);
 const body=fs.readFileSync('artifacts/products/'+r.file);assert.equal(body.length,r.bytes);
 assert.equal(sha(body),r.sha256);assert.equal(r.profile,origin.profile);assert.equal(r.authorization,origin.authorization);
 assert.equal(r.sha256!==origin.sha256,changed.includes(r.file),r.file+' unexpected byte change');
 assert.ok(r.bytes<2500000);
 return [r.file,origin.sha256,r.sha256,r.bytes];
});
assert.ok(changed.every(f=>tested.some(t=>t[0]===f)));
const model=await import('file://'+process.cwd()+'/'+d+'src/licensedThermalCamera.ts');
let cases=0;
for(const mode of ['cycle-rect-pv','cycle-carnot','kinetic-md-box','invalid']){
 const [x0,x1,y0,y1]=mode==='kinetic-md-box'?[-2.52,2.52,-1.63,1.5]:mode==='invalid'?[-2.30,2.30,-1.35,1.40]:[-2.76,2.52,-1.82,1.55];
 for(const w of [300,366,430,480,600,682,798,1024,1600,3300])for(const h of [140,220,276,342,480,650,800,1400]){
 const p={mode:mode==='invalid'?'cycle-carnot':mode,tHotK:mode==='invalid'?320:720,tColdK:400};
 const s=model.licensedThermalCamera(p,w,h),ppm=.24*Math.min(w,h)*s.scale;
 const l=.45*w+s.offsetX+x0*ppm,r=.45*w+s.offsetX+x1*ppm,t=.5*h+s.offsetY-y1*ppm,b=.5*h+s.offsetY-y0*ppm;
 assert.ok(l>=5.999&&t>=5.999&&r<=w-5.999&&b<=h-5.999&&ppm>0);
 assert.ok(l>=129.999||t>=55.999);
 assert.ok(Math.abs((l-.45*w-s.offsetX)/ppm-x0)<1e-10);cases++;
 }
}
const summary={prior,product,source:manifest.source,files,changed,unchanged:rows.length-changed.length,tested,cases};
console.log(JSON.stringify(summary));fs.writeFileSync('artifacts/closure.json',JSON.stringify({...summary,rows},null,2)+'\n');
