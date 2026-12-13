import fs from 'node:fs';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import {createHash} from 'node:crypto';
const dir='artifacts/typed', src='packages/sim-sdk/src/scalarWitness.test.ts';
fs.mkdirSync(dir,{recursive:true});
const base=fs.readFileSync(src,'utf8').replace("from './index.js'","from '../../packages/sim-sdk/src/index.js'");
const sites=[...base.matchAll(/readControlNumber\(edit,'([^']+)'\)/g)];
assert.equal(sites.length,3);
fs.writeFileSync(dir+'/tsconfig.json', JSON.stringify({extends:'../../packages/sim-sdk/tsconfig.json',compilerOptions:{rootDir:'../..',noEmit:true,strict:true,noUncheckedIndexedAccess:true},include:['consumer.ts']}));
const cases=[];
for(const bits of [0,1,2,4,7]){
  let input=base;
  for(const [i,s] of sites.entries())if(bits&(1<<i))input=input.replace(s[0],"edit['"+s[1]+"']");
  fs.writeFileSync(dir+'/consumer.ts',input);
  const p=spawnSync('pnpm',['exec','tsc','--pretty','false','-p',dir+'/tsconfig.json'],{encoding:'utf8'});
  const expected=sites.flatMap((m,i)=>bits&(1<<i)?[base.slice(0,m.index).split('\n').length]:[]);
  const diagnostics=(p.stdout+p.stderr).trim();
  const found=[...diagnostics.matchAll(/consumer\.ts\((\d+),\d+\): error TS2322:/g)].map(m=>+m[1]);
  const c={bits,expected,found,exit:p.status,diagnostics,sha:createHash('sha256').update(input).digest('hex')};
  console.log(JSON.stringify(c));cases.push(c);
  assert.deepEqual(found,expected);
  assert.equal([...diagnostics.matchAll(/error TS/g)].length,expected.length);
  assert.equal(p.status===0,!bits);
  if(bits)assert.match(diagnostics,/ParamValue \| undefined/);
}
fs.writeFileSync(dir+'/consumer.ts',base);
fs.writeFileSync(dir+'/report.json',JSON.stringify({commit:process.env.GITHUB_SHA,product:process.env.PF_UI_PRODUCT,cases,
  method:'synthetic typed witness and three separate plus joint adverse mutants. Equivalence to the diagnostic contract only; never a claim about unexecuted protected inputs.'},null,2));
