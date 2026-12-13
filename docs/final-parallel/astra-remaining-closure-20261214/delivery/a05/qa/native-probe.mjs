// MIT. Probe only the three displaced Web families through the separate
// standalone entry. No changes to signed pins and no re-export of old banks.
import fs from 'node:fs';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
const r18='465538eb9fafb229af0cedaf04566d06e9a52065',product=process.env.PF_UI_PRODUCT;
const read=p=>fs.readFileSync(p,'utf8');
const manifest=JSON.parse(read('artifacts/products/native.json'));
const tested=JSON.parse(read(process.env.PF_QA+'/reference.json')).native;
const git=(...args)=>execFileSync('git',args,{encoding:'utf8'}).trim();
const changed=git('diff','--name-only',r18,product,'--','apps','packages','scripts','simulations','content','pnpm-lock.yaml','pnpm-workspace.yaml','tsconfig.base.json','package.json').split('\n').sort();
const approved=['apps/web/src/stage/e10Footprint.ts','apps/web/src/stage/e10TubeScissor.ts','apps/web/src/stage/e10TubeScissor.test.ts','apps/web/src/stage/ThreeStage.tsx','apps/web/src/components/KatexFormulaCard.tsx','apps/web/src/components/compactFormulaLayout.ts','apps/web/src/components/compactFormulaLayout.test.ts','apps/web/src/index.css','simulations/em-3d-magnetic-fields/PHYSICS_SPEC.md'];
assert.deepEqual(changed,approved.sort());
const roots=['apps/singlefile-exporter','packages','content','pnpm-lock.yaml','pnpm-workspace.yaml','package.json','tsconfig.base.json','apps/web/src/components/IntervalLens.tsx','apps/web/src/presentation/usePresentationSurface.ts','apps/web/src/stage/ViewportController.ts','apps/web/src/stage/directObservation.ts','apps/web/src/components/DirectScalarControls.tsx'];
const proof=Object.fromEntries(roots.map(f=>{
 const old=git('rev-parse',r18+':'+f);assert.equal(old,git('rev-parse',product+':'+f));return [f,old];
}));
const entry=read('apps/singlefile-exporter/export.mjs'),app=read('apps/singlefile-exporter/src/SingleFileApp.tsx');
assert.ok(entry.includes('root: __dirname')&&entry.includes('physforge-no-three-module-leak'));
const web=[...app.matchAll(/(?:from |import\()['"]\.\.\/\.\.\/web\/src\/([^'"]+)['"]/g)].map(m=>m[1]);
assert.deepEqual(web.sort(),['components/DirectScalarControls.js','components/IntervalLens.js','presentation/usePresentationSurface.js','stage/ViewportController.js','stage/directObservation.js'].sort());
const keys=['em-3d-magnetic-fields/finite-solenoid-3d','em-transformer-grid/high-voltage-10x-vs-20x','thermo-cycles-kinetic-md/md-400-pollen'];
assert.equal(manifest.source,process.env.PF_ART_SOURCE || process.env.GITHUB_SHA);assert.equal(manifest.product,product);
assert.deepEqual(manifest.rows.map(a=>a.model+'/'+a.preset).sort(),keys);
for(const row of manifest.rows){
 const id=row.model+'/'+row.preset;
 assert.equal(row.file,id+'.html');const body=fs.readFileSync('artifacts/products/'+row.file);
 assert.equal(body.length,row.bytes);assert.equal(createHash('sha256').update(body).digest('hex'),row.sha256);
 assert.deepEqual(tested.rows[id].slice(0,2),[row.sha256,row.bytes]);
}
const result={validator:process.env.GITHUB_SHA,source:manifest.source,product,r18,changed,proof,keys,rechecked:manifest.rows,web,action:'REUSE_ONLY_BY_CLOSURE_AND_EXACT_REBUILT_COMPONENTS',untouchedNative:true};
fs.writeFileSync('artifacts/native-probe.json',JSON.stringify(result,null,2)+'\n');
console.log(JSON.stringify(result));
