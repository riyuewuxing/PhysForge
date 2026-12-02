import {describe,it,expect,vi,afterEach} from 'vitest';
import {BYOK_CHECK_PROMPT,evaluateProviderFixture,runByokProviderCheck} from './providerCheck.js';
import type {IntentProposal} from './modelIntent.js';
const config={baseUrl:'https://example.test/secret-path',apiKey:'fixture-secret',model:'private-model'};
const proposal:IntentProposal={schemaVersion:'1.0',status:'candidate',kind:'rc-charge',quantities:{
  emf:{value:12,unit:'V'},internalR:{value:1,unit:'Ω'},r1:{value:9,unit:'Ω'},capacitance:{value:50,unit:'mF'},time:{value:500,unit:'ms'}},unresolved:[]};
const reply=(value:unknown)=>new Response(JSON.stringify({choices:[{finish_reason:'stop',message:{content:JSON.stringify(value)}}]}));
afterEach(()=>vi.unstubAllGlobals());
describe('explicit fixed-provider fixture',()=>{
  it('makes one request for public synthetic text and emits no credentials, endpoint, raw answer or model name',async()=>{
    const mock=vi.fn<typeof fetch>(async()=>reply(proposal));vi.stubGlobal('fetch',mock);
    const receipt=await runByokProviderCheck(config);
    expect(receipt.status).toBe('matched');expect(mock).toHaveBeenCalledOnce();
    const body=JSON.parse(String(mock.mock.calls[0]![1]?.body));
    expect(body.messages.at(-1).content).toBe(BYOK_CHECK_PROMPT);
    expect(Object.values(receipt.checks!)).not.toContain(false);
    const serialized=JSON.stringify(receipt);
    for(const value of [config.apiKey,config.baseUrl,config.model,BYOK_CHECK_PROMPT,'quantities'])expect(serialized).not.toContain(value);
  });
  it('reports wrong physical numbers, converted rather than original units, partial and unsupported output as mismatches',async()=>{
    expect(evaluateProviderFixture({...proposal,quantities:{...proposal.quantities,capacitance:{value:.05,unit:'F'}}})).toMatchObject({originalValues:false,originalUnits:false});
    const bad={...proposal,quantities:{...proposal.quantities,time:{value:600,unit:'ms'}}};
    const mock=vi.fn<typeof fetch>(async()=>reply(bad));vi.stubGlobal('fetch',mock);
    expect(await runByokProviderCheck(config)).toMatchObject({status:'mismatch',checks:{originalValues:false,originalUnits:true}});
    expect(mock).toHaveBeenCalledOnce();
    expect(evaluateProviderFixture({schemaVersion:'1.0',status:'unsupported',reason:'不支持'}).candidate).toBe(false);
    expect(evaluateProviderFixture({...proposal,unresolved:['矛盾']}).noUnresolved).toBe(false);
  });
  it('reports safe failure codes and does not call provider after pre-cancellation',async()=>{
    const mock=vi.fn<typeof fetch>(async()=>new Response('fixture-secret',{status:401}));vi.stubGlobal('fetch',mock);
    const receipt=await runByokProviderCheck(config);
    expect(receipt).toMatchObject({status:'request-failed',failureCode:'HTTP_ERROR',checks:null});
    expect(JSON.stringify(receipt)).not.toContain(config.apiKey);
    const controller=new AbortController();controller.abort();
    await expect(runByokProviderCheck(config,controller.signal)).rejects.toMatchObject({code:'CANCELLED'});
    expect(mock).toHaveBeenCalledOnce();
  });
});
