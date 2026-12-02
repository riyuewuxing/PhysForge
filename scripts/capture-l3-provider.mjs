import {readFile,mkdir,open} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {createRequire} from 'node:module';
import path from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const digest='902fc6f177b97391c0752032b22e2b619189c3c5d6afab613cf25303861b212c';
const bytes=await readFile(path.join(root,'content/benchmarks/l3-physics-intent-v1.json'));
if(createHash('sha256').update(bytes).digest('hex')!==digest)throw Error('Frozen L3 SHA-256 mismatch.');
const [mode,stem,...ids]=process.argv.slice(2);
if(mode!=='--execute'){
  console.log('Dry run only. To authorize 1–6 public prompts: node scripts/capture-l3-provider.mjs --execute <new-output-stem> PF-L3-001 [PF-L3-004 ...]');
  console.log('Supply PHYSFORGE_BYOK_BASE_URL, PHYSFORGE_BYOK_MODEL and PHYSFORGE_BYOK_KEY explicitly in the local process environment. Never put a key in arguments, files, chat or Git.');
  process.exit(0);
}
if(!stem||!/^[A-Za-z0-9_-]{1,80}$/.test(stem)||ids.length<1||ids.length>6||new Set(ids).size!==ids.length||ids.some(id=>!/^PF-L3-(00[1-9]|0[12][0-9]|03[0-6])$/.test(id))){
  console.error('Invalid output stem or case IDs. No request made.');process.exit(2);
}
const config={baseUrl:process.env.PHYSFORGE_BYOK_BASE_URL??'',model:process.env.PHYSFORGE_BYOK_MODEL??'',apiKey:process.env.PHYSFORGE_BYOK_KEY??''};
delete process.env.PHYSFORGE_BYOK_KEY;
if(!config.baseUrl.trim()||!config.model.trim()||!config.apiKey.trim()){
  console.error('Explicit local BYOK configuration is missing. No request made.');process.exit(2);
}
const require=createRequire(path.join(root,'apps/web/package.json'));
const {createServer}=await import(pathToFileURL(require.resolve('vite')).href);
const controller=new AbortController();
const stop=()=>controller.abort();
process.once('SIGINT',stop);process.once('SIGTERM',stop);
let server,handle;
try{
  server=await createServer({root,configFile:false,envFile:false,server:{middlewareMode:true,hmr:false},appType:'custom',logLevel:'silent'});
  const {selectFrozenL3Prompts,captureFrozenL3ProviderBatch}=await server.ssrLoadModule('/scripts/l3-provider-capture.ts');
  selectFrozenL3Prompts(bytes,ids);
  const out=path.join(root,'artifacts/local-delivery/provider-l3');
  await mkdir(out,{recursive:true});
  handle=await open(path.join(out,stem+'.jsonl'),'wx',0o600);
  const write=async record=>{await handle.writeFile(JSON.stringify(record)+'\n');await handle.sync();};
  await write({schemaVersion:'1.0',type:'header',suiteSha256:digest,selectedIds:ids,requestLimit:ids.length,
    startedAt:new Date().toISOString(),scope:'public-frozen-prompt-capture-only',formalAdmission:false});
  const summary=await captureFrozenL3ProviderBatch(config,bytes,ids,async record=>{
    await write({type:'case',...record});console.log(record.caseId+': '+record.status);
  },controller.signal);
  await write({type:'summary',completedAt:new Date().toISOString(),...summary});
  console.log('Captured '+summary.captured+'/'+summary.selected+'; formalAdmission=false. Review local receipt before sharing.');
  if(summary.captured!==summary.selected)process.exitCode=1;
}catch{
  console.error('Capture stopped; check explicit configuration, unique local output name and prerequisites. No raw provider error is printed.');
  process.exitCode=1;
}finally{
  await handle?.close();await server?.close();process.removeListener('SIGINT',stop);process.removeListener('SIGTERM',stop);
}
