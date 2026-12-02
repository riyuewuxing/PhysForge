import {describe,it,expect} from 'vitest';
import {parseIntentBenchmarkSuite,runIntentBenchmark} from './intentBenchmark.js';
import {exampleIntent} from './modelIntent.js';
const physics={modelId:'mech-block-conveyor',target:{kind:'time',seconds:.25,absTolerance:1e-10},
  references:[{observable:'vBlock',unit:'m/s',value:.6125,absTolerance:1e-8},{observable:'xBlock',unit:'m',value:.0765625,absTolerance:1e-8}]};
const intent=exampleIntent('horizontal-conveyor');
const candidate={schemaVersion:'1.0',status:'candidate',kind:intent.kind,quantities:intent.quantities,unresolved:[]};
const envelope=(cases:unknown[])=>JSON.stringify({schemaVersion:'1.0',suiteId:'synthetic-harness-smoke',source:'synthetic',cases});
const base={id:'a',reference:'synthetic harness check; not a Luna benchmark',mode:'captured-candidate',input:JSON.stringify(candidate),
  expected:{status:'candidate',kind:intent.kind,quantities:intent.quantities,unresolvedCount:0,physics}};
describe('offline independent benchmark harness',()=>{
  it('separates exact original quantities, independent engine references and refusal',async()=>{
    const suite=parseIntentBenchmarkSuite(envelope([base,
      {id:'b',reference:'fixture',mode:'offline-structured',input:'kind=horizontal-conveyor\ntime=250 ms',expected:{status:'candidate',kind:intent.kind,quantities:{time:{value:250,unit:'ms'}},unresolvedCount:4}},
      {id:'c',reference:'fixture',mode:'offline-structured',input:'unsupported task',expected:{status:'unsupported'}},
      {id:'d',reference:'fixture',mode:'confirmed-intent',input:{...intent,quantities:{...intent.quantities,time:{value:1,unit:'kg'}}},expected:{status:'compile-rejected',reasonIncludes:'单位不兼容'}}
    ]));
    const r=await runIntentBenchmark(suite);
    expect(r.cases).toEqual(expect.arrayContaining([expect.objectContaining({id:'a',actualStatus:'candidate/verified',pass:true})]));
    expect(r).toMatchObject({passed:4,total:4,allMatched:true,providerRequests:0,formalAdmission:false,declaredSizeInPlannedRange:false});
  });
  it('does not allow a wrong candidate, wrong independent result or expected rejection to pass',async()=>{
    const wrong={...base,id:'wrong-quantity',input:JSON.stringify({...candidate,quantities:{...candidate.quantities,time:{value:250,unit:'ms'}}})};
    const wrongRef={...base,id:'wrong-reference',expected:{...base.expected,physics:{...physics,references:physics.references.map(r=>({...r,value:999}))}}};
    const unsafe={...base,id:'unexpected-accept',expected:{status:'reject',reasonIncludes:'重复'}};
    const r=await runIntentBenchmark(parseIntentBenchmarkSuite(envelope([wrong,wrongRef,unsafe])));
    expect(r).toMatchObject({passed:0,total:3,allMatched:false,formalAdmission:false});
    expect(r.cases[0]?.actualStatus).toBe('candidate'); // no confirmation on semantic mismatch
    expect(r.cases[1]?.errors).toContain('Reference mismatch: vBlock');
  });
  it('rejects duplicate case IDs, missing references, unresolved verification, duplicate names',()=>{
    expect(()=>parseIntentBenchmarkSuite(envelope([base,base]))).toThrow('Duplicate benchmark case');
    expect(()=>parseIntentBenchmarkSuite(envelope([{...base,reference:''}]))).toThrow();
    expect(()=>parseIntentBenchmarkSuite(envelope([{...base,expected:{...base.expected,unresolvedCount:1}}]))).toThrow('unresolved');
    expect(()=>parseIntentBenchmarkSuite(envelope([{...base,expected:{...base.expected,physics:{...physics,references:[physics.references[0],physics.references[0]]}}}]))).toThrow('Duplicate reference');
    expect(()=>parseIntentBenchmarkSuite(envelope([base]).replace('"suiteId":','"suiteId":"forged","suiteId":'))).toThrow('重复');
  });
});
