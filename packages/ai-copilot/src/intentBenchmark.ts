import {z} from 'zod';
import {parseUniqueJson} from './uniqueJson.js';
import {compileModelIntent,parseIntentProposal,parseStructuredIntentText,intentKinds} from './modelIntent.js';
import {verifyModelIntent,type IntentVerificationResult} from './intentVerifier.js';

const name=z.string().regex(/^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/);
const text=z.string().trim().min(1).max(6000);
const kind=z.enum(intentKinds);
const quantities=z.record(name,z.strictObject({value:z.number().finite(),unit:z.string().min(1).max(32)}));
const reference=z.strictObject({observable:name,unit:z.string().min(1).max(32),value:z.number().finite().nullable(),absTolerance:z.number().finite().nonnegative()});
const target=z.discriminatedUnion('kind',[
  z.strictObject({kind:z.literal('static')}),
  z.strictObject({kind:z.literal('initial')}),
  z.strictObject({kind:z.literal('time'),seconds:z.number().finite().positive(),absTolerance:z.number().finite().nonnegative()}),
  z.strictObject({kind:z.literal('event'),idPrefix:name,seconds:z.number().finite().positive(),absTolerance:z.number().finite().nonnegative()})
]);
const expectedPhysics=z.strictObject({modelId:name,target,references:z.array(reference).min(1).max(32)});
const expectedExtraction=z.discriminatedUnion('status',[
  z.strictObject({status:z.literal('reject'),reasonIncludes:z.string().min(1).max(120)}),
  z.strictObject({status:z.literal('unsupported')}),
  z.strictObject({status:z.literal('ambiguous'),kinds:z.array(kind).min(2).max(5)}),
  z.strictObject({status:z.literal('candidate'),kind,quantities,unresolvedCount:z.number().int().min(0).max(12),
    // Optional physics run only after matching the independently specified candidate.
    physics:expectedPhysics.optional()})
]);
const entry=z.discriminatedUnion('mode',[
  z.strictObject({id:name,reference:text,mode:z.literal('offline-structured'),input:text,expected:expectedExtraction}),
  z.strictObject({id:name,reference:text,mode:z.literal('captured-candidate'),input:text,expected:expectedExtraction}),
  z.strictObject({id:name,reference:text,mode:z.literal('confirmed-intent'),input:z.unknown(),expected:z.discriminatedUnion('status',[
    z.strictObject({status:z.literal('verified'),physics:expectedPhysics}),
    z.strictObject({status:z.literal('compile-rejected'),reasonIncludes:z.string().min(1).max(120)}),
    z.strictObject({status:z.literal('verification-rejected'),reasonIncludes:z.string().min(1).max(120)})
  ])})
]);
const schema=z.strictObject({schemaVersion:z.literal('1.0'),suiteId:name,source:z.enum(['synthetic','independent-declared']),
  cases:z.array(entry).min(1).max(50)});
export type IntentBenchmarkSuite=z.infer<typeof schema>;
type Case=IntentBenchmarkSuite['cases'][number];
type Physics=z.infer<typeof expectedPhysics>;
export const MAX_BENCHMARK_BYTES=512*1024;
export function parseIntentBenchmarkSuite(raw:string):IntentBenchmarkSuite{
  if(new TextEncoder().encode(raw).length>MAX_BENCHMARK_BYTES)throw Error('Benchmark exceeds 512 KiB.');
  const suite=schema.parse(parseUniqueJson(raw));
  if(new Set(suite.cases.map(c=>c.id)).size!==suite.cases.length)throw Error('Duplicate benchmark case ID.');
  for(const c of suite.cases){
    const p=c.expected;
    if(p.status==='ambiguous'&&new Set(p.kinds).size!==p.kinds.length)throw Error('Duplicate expected ambiguity option: '+c.id);
    if(p.status==='candidate'&&p.physics&&p.unresolvedCount!==0)throw Error('Cannot auto-verify an unresolved benchmark candidate: '+c.id);
    const physics=(p.status==='verified'||p.status==='candidate')?p.physics:undefined;
    if(physics&&new Set(physics.references.map(r=>r.observable)).size!==physics.references.length)throw Error('Duplicate reference observable: '+c.id);
  }
  return suite;
}
type Outcome={id:string;mode:Case['mode'];pass:boolean;actualStatus:string;errors:string[]};
const errorText=(e:unknown)=>e instanceof Error?e.message:String(e);
const sameSet=(a:readonly string[],b:readonly string[])=>a.length===b.length&&a.every(x=>b.includes(x));
const close=(value:number|null,ref:number|null,tol:number)=>ref===null?value===null:value!==null&&Number.isFinite(value)&&Math.abs(value-ref)<=tol;
function checkPhysics(actual:IntentVerificationResult,expected:Physics):string[]{
  const errors:string[]=[];
  if(actual.status!=='verified'||!actual.scene||!actual.compiled||actual.errors.length||!actual.checks.every(c=>c.passed)){
    return ['Engine/independent verifier did not pass.'];
  }
  if(actual.scene.modelId!==expected.modelId)errors.push('Model differs from frozen reference.');
  const t=expected.target;
  if(actual.compiled.verification.target.kind!==t.kind)errors.push('Target kind differs from frozen reference.');
  if((t.kind==='static'||t.kind==='initial')&&actual.actualTimeSeconds!==0)errors.push('Zero-time target advanced time.');
  if(t.kind==='initial'&&actual.steps!==0)errors.push('Initial target unexpectedly stepped.');
  if(t.kind==='time'&&!close(actual.actualTimeSeconds,t.seconds,t.absTolerance))errors.push('Actual time differs from frozen reference.');
  if(t.kind==='event'&&(!actual.event||!actual.event.id.startsWith(t.idPrefix)||!close(actual.event.time,t.seconds,t.absTolerance)))errors.push('Event differs from frozen reference.');
  if(!sameSet(actual.checks.map(c=>c.observable),expected.references.map(r=>r.observable)))errors.push('Independent reference coverage differs from actual checks.');
  for(const r of expected.references){
    const c=actual.checks.find(c=>c.observable===r.observable);
    if(!c||c.unit!==r.unit||!close(c.actual,r.value,r.absTolerance)||!close(c.expected,r.value,r.absTolerance))
      errors.push('Reference mismatch: '+r.observable);
  }
  return errors;
}
async function runCase(c:Case):Promise<Outcome>{
  const errors:string[]=[];let actualStatus='not-run';
  const out=()=>({id:c.id,mode:c.mode,pass:errors.length===0,actualStatus,errors});
  if(c.mode==='confirmed-intent'){
    try{compileModelIntent(c.input);}catch(e){
      actualStatus='compile-rejected';
      if(c.expected.status!=='compile-rejected'||!errorText(e).includes(c.expected.reasonIncludes))errors.push('Unexpected compilation rejection.');
      return out();
    }
    if(c.expected.status==='compile-rejected'){actualStatus='compiled';errors.push('Unexpectedly accepted invalid conditions.');return out();}
    const result=await verifyModelIntent(c.input);actualStatus=result.status==='verified'?'verified':'verification-rejected';
    if(c.expected.status==='verification-rejected'){
      const reason=c.expected.reasonIncludes;
      if(result.status!=='rejected'||!result.errors.some(e=>e.includes(reason)))errors.push('Expected specific verification rejection.');
    }else errors.push(...checkPhysics(result,c.expected.physics));
    return out();
  }
  let proposal:ReturnType<typeof parseIntentProposal>;
  try{
    proposal=c.mode==='offline-structured'?parseStructuredIntentText(c.input):parseIntentProposal(parseUniqueJson(c.input));
  }catch(e){
    actualStatus='reject';
    if(c.expected.status!=='reject'||!errorText(e).includes(c.expected.reasonIncludes))errors.push('Unexpected extraction rejection.');
    return out();
  }
  actualStatus=proposal.status;
  if(proposal.status!==c.expected.status){errors.push('Extraction status differs from frozen expectation.');return out();}
  if(proposal.status==='ambiguous'&&c.expected.status==='ambiguous'){
    if(!sameSet(proposal.options.map(o=>o.kind),c.expected.kinds))errors.push('Ambiguity options differ.');
  }else if(proposal.status==='candidate'&&c.expected.status==='candidate'){
    const e=c.expected;
    if(proposal.kind!==e.kind)errors.push('Candidate kind differs.');
    if(!sameSet(Object.keys(proposal.quantities),Object.keys(e.quantities)))errors.push('Quantity fields differ.');
    for(const [key,q] of Object.entries(e.quantities)){
      const actual=proposal.quantities[key];
      if(!actual||actual.value!==q.value||actual.unit!==q.unit)errors.push('Original quantity or unit differs: '+key);
    }
    if(proposal.unresolved.length!==e.unresolvedCount)errors.push('Unresolved condition count differs.');
    // In a benchmark only, the independent expected conditions serve as a
    // simulated explicit confirmation. Never verify a mismatched candidate.
    if(e.physics&&!errors.length){
      const result=await verifyModelIntent({schemaVersion:'1.0',kind:proposal.kind,quantities:proposal.quantities,confirmed:true});
      actualStatus='candidate/'+result.status;
      errors.push(...checkPhysics(result,e.physics));
    }
  }
  return out();
}
/** No provider calls, no user settings, no generation of missing references.
 * A report is a suite comparison, not an authenticated source or release gate. */
export async function runIntentBenchmark(suite:IntentBenchmarkSuite){
  const cases:Outcome[]=[];
  for(const c of suite.cases)cases.push(await runCase(c));
  const failures=cases.filter(c=>!c.pass);
  return {schemaVersion:'1.0' as const,suiteId:suite.suiteId,source:suite.source,
    scope:'offline-structured-or-captured-candidate-only' as const,
    passed:cases.length-failures.length,total:cases.length,allMatched:failures.length===0,
    declaredSizeInPlannedRange:suite.cases.length>=30&&suite.cases.length<=50,
    providerRequests:0,formalAdmission:false,cases};
}

