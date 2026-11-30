import {afterEach,describe,it,expect,vi} from 'vitest';
import {readFileSync} from 'node:fs';
import {captureFrozenL3ProviderBatch,selectFrozenL3Prompts,type L3CaptureRecord} from './l3-provider-capture.js';
const bytes=readFileSync(new URL('../content/benchmarks/l3-physics-intent-v1.json',import.meta.url));
const config={baseUrl:'https://example.test/private-endpoint',model:'fixture-private-model',apiKey:'fixture-private-key'};
const proposal={schemaVersion:'1.0',status:'candidate',kind:'pendulum-period',quantities:{lengthL:{value:1,unit:'m'},initialAngleDeg:{value:5,unit:'°'}},unresolved:[]};
const reply=(value:unknown)=>new Response(JSON.stringify({choices:[{message:{content:JSON.stringify(value)},finish_reason:'stop'}]}));
afterEach(()=>vi.unstubAllGlobals());
describe('bounded explicit L3 capture (mock transport only)',()=>{
  it('pins exact frozen bytes and distinct 1–6 IDs before any provider request',()=>{
    expect(()=>selectFrozenL3Prompts(new Uint8Array([1]),['PF-L3-001'])).toThrow('SHA-256');
    expect(()=>selectFrozenL3Prompts(bytes,['PF-L3-001','PF-L3-001'])).toThrow('distinct');
    expect(()=>selectFrozenL3Prompts(bytes,[])).toThrow();
    expect(()=>selectFrozenL3Prompts(bytes,['PF-L3-999'])).toThrow('Unknown');
    expect(selectFrozenL3Prompts(bytes,['PF-L3-004'])).toHaveLength(1);
  });
  it('sends exactly original public prompts, preserves partial numeric proposal, and redacts configured private strings',async()=>{
    const mock=vi.fn<typeof fetch>().mockImplementationOnce(async()=>reply(proposal))
      .mockImplementationOnce(async()=>reply({schemaVersion:'1.0',status:'unsupported',reason:config.baseUrl+' '+config.model}));
    vi.stubGlobal('fetch',mock);
    const ids=['PF-L3-004','PF-L3-033'],records:L3CaptureRecord[]=[];
    const summary=await captureFrozenL3ProviderBatch(config,bytes,ids,r=>{records.push(r)});
    const publicPrompts=selectFrozenL3Prompts(bytes,ids);
    expect(mock).toHaveBeenCalledTimes(2);
    for(let i=0;i<ids.length;i++){
      const body=JSON.parse(String(mock.mock.calls[i]![1]?.body));
      expect(body.messages.at(-1).content).toBe(publicPrompts[i]!.prompt);
    }
    expect(records[0]).toMatchObject({status:'captured',proposal,localReview:expect.arrayContaining(['缺少 重力加速度']),formalAdmission:false});
    expect(records[1]?.proposal).toMatchObject({status:'unsupported',reason:'[redacted] [redacted]'});
    expect(summary).toMatchObject({attempted:2,captured:2,formalAdmission:false,semanticReviewRequired:true});
    for(const secret of Object.values(config))expect(JSON.stringify(records)).not.toContain(secret);
  });
  it('stops on first HTTP failure and never prints or stores error body',async()=>{
    const mock=vi.fn<typeof fetch>(async()=>new Response(config.apiKey,{status:401}));vi.stubGlobal('fetch',mock);
    const records:L3CaptureRecord[]=[];
    const r=await captureFrozenL3ProviderBatch(config,bytes,['PF-L3-001','PF-L3-002'],x=>{records.push(x)});
    expect(mock).toHaveBeenCalledOnce();expect(r).toMatchObject({attempted:1,captured:0,selected:2});
    expect(records[0]).toMatchObject({status:'request-failed',failureCode:'HTTP_ERROR',proposal:null});
    expect(JSON.stringify(records)).not.toContain(config.apiKey);
  });
  it('honors cancellation between requests without spending the remaining budget',async()=>{
    const mock=vi.fn<typeof fetch>(async()=>reply(proposal));vi.stubGlobal('fetch',mock);
    const controller=new AbortController();
    const r=await captureFrozenL3ProviderBatch(config,bytes,['PF-L3-004','PF-L3-033'],()=>controller.abort(),controller.signal);
    expect(mock).toHaveBeenCalledOnce();expect(r).toMatchObject({attempted:1,captured:1,cancelled:true,formalAdmission:false});
  });
});
