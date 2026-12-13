// Run the original verifiers unchanged on the isolated tree; inventory 43 stays red.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createRequire} from 'node:module';
import {spawnSync} from 'node:child_process';
import {pathToFileURL} from 'node:url';
import path from 'node:path';
import {createHash} from 'node:crypto';
const scope=JSON.parse(fs.readFileSync(new URL('./scope.json',import.meta.url)));
const root=process.cwd(),out='artifacts/education';
fs.mkdirSync(out,{recursive:true});
const hash=b=>createHash('sha256').update(b).digest('hex');
const report={source:process.env.GITHUB_SHA,product:process.env.PF_UI_PRODUCT,checks:[],formal:false};
const save=()=>fs.writeFileSync(out+'/report.json',JSON.stringify(report,null,2)+'\n');
for(const [folder,list] of [['presets',scope.scenes],['teaching-packs',scope.packs]]){
 const actual=fs.readdirSync('content/'+folder).sort();
 assert.deepEqual(actual,list);
}
const vis=JSON.parse(fs.readFileSync('content/presets/gaokao-n01-photoelectric-stopping-voltage.json'));
assert.equal(vis.params.mode,'photoelectric');
for(const w of [vis.params.wavelengthNm,vis.params.refWavelengthNm])assert.ok(w>=380&&w<=700);
function command(name){
 const r=spawnSync('pnpm',['verify:'+name],{encoding:'utf8'});
 const s=r.stdout+'\n'+r.stderr;
 report.checks.push({name,exit:r.status,sha256:hash(s)});save();
 fs.writeFileSync(out+'/'+name+'.log',s);
 console.log(name,r.status,s.slice(-1800));
 if(name==='vault'){
   assert.equal(r.status,1);
   assert.match(s,/Expected 43 simulation units, got catalog=42, registry=42\./);
 } else {
   assert.equal(r.status,0);
   assert.ok(s.includes(name==='packs'?'All 6 teaching packs (21 physics-verified questions) passed!':'All 10 SceneDSL / preset files passed Zod + headless physics audit!'));
 }
}
for(const name of ['packs','scenes','vault'])command(name);
const req=createRequire(path.join(root,'apps/web/package.json'));
const {createServer}=await import(pathToFileURL(req.resolve('vite')).href);
const server=await createServer({root,configFile:false,appType:'custom',server:{middlewareMode:true,hmr:false,watch:null},logLevel:'error',resolve:{alias:Object.fromEntries(['sim-sdk','physics-core','workspace-vault','ai-copilot'].map(k=>['@physforge/'+k,path.join(root,'packages',k,'src/index.ts')]))}});
try{
 const load=s=>server.ssrLoadModule('/'+s);
 const {WorkspaceVaultStore,searchGlobalEntries}=await load('packages/workspace-vault/src/index.ts');
 const {normalizeToSceneDsl}=await load('packages/ai-copilot/src/index.ts');
 const {simulationCatalog,resolveCanonicalModelId}=await load('simulations/catalog.ts');
 const {simulationPlugins}=await load('simulations/registry.ts');
 for(const rows of [simulationCatalog,simulationPlugins]){
   assert.deepEqual(rows.map(r=>r.meta.id).sort(),scope.models);
   assert.ok(rows.every(e=>e.meta.textbookRef.trim()));
 }
 const assets=scope.scenes.map(f=>{const d=normalizeToSceneDsl(JSON.parse(fs.readFileSync('content/presets/'+f)));return {id:d.presetId??f.replace(/\.json$/,''),modelId:d.modelId,title:d.title??d.modelId,tags:['V2-SceneDSL',d.modelId],params:d.params};});
 assert.equal(new Set(assets.map(x=>x.id)).size,10);
 const db=new WorkspaceVaultStore(),merged=await db.mergeBuiltinAssets(assets);assert.equal(merged,10);
 const zip=Buffer.from(await db.exportZipBytes());assert.equal(zip.readUInt16LE(0),0x4b50);
 const restored=await new WorkspaceVaultStore().importZipBytes(zip);assert.equal(restored.length,merged);
 const entries=assets.map(x=>({kind:'preset',id:x.id,modelId:x.modelId,title:x.title,subtitle:x.modelId,keywords:[x.modelId]}));
 const hits=entries.map(e=>searchGlobalEntries(entries,e.title).some(h=>h.entry.id===e.id));assert.ok(hits.every(Boolean));
 const models=simulationCatalog.map(c=>({kind:'model',id:'model:'+c.meta.id,modelId:c.meta.id,title:c.meta.title,subtitle:c.meta.textbookRef,keywords:[c.meta.id,...c.meta.curriculumTags]}));
 for(const e of models)assert.ok(searchGlobalEntries(models,e.modelId).some(h=>h.entry.id===e.id),'search model '+e.id);
 const ids=new Set(scope.allowed.map(r=>r.id));
 for(const file of scope.packs){
  const p=JSON.parse(fs.readFileSync('content/teaching-packs/'+file));
  for(const v of [...p.poeWorksheets,...p.variantQuestions])assert.ok(ids.has(resolveCanonicalModelId(v.modelId)+'/'+v.presetId));
  for(const v of p.misconceptions)assert.ok(ids.has(resolveCanonicalModelId(v.counterExampleModelId)+'/'+v.counterExamplePresetId));
 }
 report.vault={models:models.length,searchableModels:models.length,merged,restored:restored.length,searchablePresets:hits.length,sha256:hash(zip)};
 report.original={models:'42/43',packs:'5/6',scenes:'7/10',canonicalExit:1};
 report.additional={independentPack:1,independentScenes:3,authority:'NOT_HISTORICAL'};
 fs.writeFileSync(out+'/authorized-ten.zip',zip);save();console.log(JSON.stringify(report));
}finally{await server.close();}
