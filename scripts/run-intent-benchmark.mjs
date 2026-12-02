import {createRequire} from 'node:module';
import path from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const require=createRequire(path.join(root,'apps/web/package.json'));
const {createServer}=await import(pathToFileURL(require.resolve('vite')).href);
const [input,sha,output,...extra]=process.argv.slice(2);
if(!input||!sha||!output||extra.length){console.error('Usage: node scripts/run-intent-benchmark.mjs <frozen-suite.json> <sha256> <new-report.json>');process.exit(2);}
const server=await createServer({root,server:{middlewareMode:true,hmr:false},appType:'custom',logLevel:'silent'});
try{
  const {runFrozenIntentBenchmark}=await server.ssrLoadModule('/scripts/run-intent-benchmark.ts');
  const result=await runFrozenIntentBenchmark(path.resolve(input),sha,path.resolve(output));
  console.log('Matched '+result.passed+'/'+result.total+' cases; formalAdmission=false');
  if(!result.allMatched)process.exitCode=1;
}finally{await server.close();}
