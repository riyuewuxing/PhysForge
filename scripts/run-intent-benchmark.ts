import {readFile,writeFile,stat} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {parseIntentBenchmarkSuite,runIntentBenchmark,MAX_BENCHMARK_BYTES} from '../packages/ai-copilot/src/intentBenchmark.js';

export async function runFrozenIntentBenchmark(inputPath:string,expectedSha256:string,outputPath:string){
  if(!/^[a-f0-9]{64}$/.test(expectedSha256))throw Error('An explicit frozen SHA-256 is required.');
  if((await stat(inputPath)).size>MAX_BENCHMARK_BYTES)throw Error('Benchmark exceeds 512 KiB.');
  const bytes=await readFile(inputPath);
  const actualSha256=createHash('sha256').update(bytes).digest('hex');
  if(actualSha256!==expectedSha256)throw Error('Frozen suite SHA-256 mismatch.');
  const report=await runIntentBenchmark(parseIntentBenchmarkSuite(new TextDecoder('utf-8',{fatal:true}).decode(bytes)));
  // Never replace the original suite or a previous result.
  await writeFile(outputPath,JSON.stringify({...report,suiteSha256:actualSha256},null,2)+'\n',{flag:'wx'});
  return report;
}
