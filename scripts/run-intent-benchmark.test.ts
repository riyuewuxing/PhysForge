import {describe,it,expect} from 'vitest';
import {mkdtemp,readFile,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {runFrozenIntentBenchmark} from './run-intent-benchmark.js';

describe('frozen benchmark receipt',()=>{
  it('checks exact file bytes, rejects existing report paths and records the frozen digest',async()=>{
    const dir=await mkdtemp(path.join(tmpdir(),'physforge-benchmark-'));
    try{
      const input=path.join(dir,'suite.json'),output=path.join(dir,'report.json');
      const json=JSON.stringify({schemaVersion:'1.0',suiteId:'synthetic-cli',source:'synthetic',
        cases:[{id:'1',reference:'synthetic parser only',mode:'offline-structured',input:'unknown',expected:{status:'unsupported'}}]});
      const digest=createHash('sha256').update(json).digest('hex');
      await writeFile(input,json);
      await expect(runFrozenIntentBenchmark(input,'0'.repeat(64),output)).rejects.toThrow('SHA-256 mismatch');
      const result=await runFrozenIntentBenchmark(input,digest,output);
      expect(result).toMatchObject({passed:1,total:1,formalAdmission:false});
      const saved=await readFile(output,'utf8');
      expect(JSON.parse(saved)).toMatchObject({suiteSha256:digest,allMatched:true,providerRequests:0});
      await expect(runFrozenIntentBenchmark(input,digest,output)).rejects.toMatchObject({code:'EEXIST'});
      expect(await readFile(output,'utf8')).toBe(saved);
      await expect(runFrozenIntentBenchmark(input,digest,input)).rejects.toMatchObject({code:'EEXIST'});
      expect(await readFile(input,'utf8')).toBe(json);
    }finally{await rm(dir,{recursive:true,force:true});}
  });
});
