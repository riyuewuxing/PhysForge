import {describe,it,expect,vi,afterEach} from 'vitest';
import {loadSimulationById} from '@physforge/simulations/catalog';
import {compileModelIntent,exampleIntent,intentKinds,parseIntentProposal,parseStructuredIntentText,verifyModelIntent,
  requestByokIntentProposal,auditSceneHeadless,runGenerateThenRefine,routePhysicsProblemPrompt,requestByokSceneCandidate} from './index.js';

describe('application-owned intent verification',()=>{
  it('does not route orbital Lagrange points to an arbitrary ODE or confuse pendulum with a generic preset',()=>{
    expect(routePhysicsProblemPrompt('拉格朗日点').modelId).toBe('astro-orbital-mechanics');
    expect(routePhysicsProblemPrompt('单摆周期').modelId).toBe('mech-shm-resonance');
  });
  for(const kind of intentKinds){
    it('verifies '+kind+' with actual engine and independent reference',async()=>{
      const result=await verifyModelIntent(exampleIntent(kind));
      expect(result.errors).toEqual([]);
      expect(result.status).toBe('verified');
      expect(result.checks.length).toBeGreaterThan(0);
      expect(result.checks.every(c=>c.passed)).toBe(true);
      expect(result.invariants.length).toBeGreaterThan(0);
      expect(result.modelVersion).toBeTruthy();
      if(kind==='small-angle-pendulum'||kind==='pendulum-period'){
        expect(result.event?.id).toMatch(/^period-/);
        expect(result.checks[0]?.actual).toBeCloseTo(kind==='small-angle-pendulum'?2.007:2.15397279,2);
      }else if(kind==='pendulum-first-upward'){
        expect(result.event?.id).toBe('first-upward-zero');
        expect(result.event?.time).toBeCloseTo(1.506,2);
      }else if(kind==='photoelectric'){
        expect(result.actualTimeSeconds).toBe(0);
        expect(result.checks.find(c=>c.observable==='stoppingVoltageV')?.actual).toBeCloseTo(.7013,3);
      }else if(kind==='compton-free-electron'){
        expect(result.actualTimeSeconds).toBe(0);expect(result.checks.find(c=>c.observable==='deltaLambdaPm')?.actual).toBeCloseTo(2.4263,4);
      }else if(kind==='lc-undamped')expect(result.actualTimeSeconds).toBeCloseTo(.2,12);
      else if(kind==='incline-projectile-impact'){
        expect(result.event?.id).toBe('m04-impact');
        expect(result.event?.time).toBeCloseTo(12/9.8,7);
      }else if(kind==='two-car-kinematics')expect(result.actualTimeSeconds).toBeCloseTo(5,12);
      else if(kind==='ac-sine-resistive'||kind==='ac-half-wave-resistive')expect(result.actualTimeSeconds).toBeCloseTo(.375,12);
      else if(kind.startsWith('rc-lab-'))expect(result.actualTimeSeconds).toBeCloseTo(kind==='rc-lab-equivalent-charge'?.02:.01,12);
      else if(kind==='ripple-field-clock')expect(result.actualTimeSeconds).toBeCloseTo(1,12);
      else if(result.compiled?.verification.target.kind==='initial'){expect(result.actualTimeSeconds).toBe(0);expect(result.steps).toBe(0);}
      else expect(result.actualTimeSeconds).toBeCloseTo(kind==='horizontal-conveyor'?.25:.5,12);
    });
  }
  it('does not guess missing conditions, dimensions or contradictory duplicate inputs',()=>{
    const base=exampleIntent('horizontal-conveyor');
    const {time,...rest}=base.quantities;
    expect(()=>compileModelIntent({...base,quantities:rest})).toThrow('缺少');
    expect(()=>compileModelIntent({...base,quantities:{...base.quantities,time:{value:250,unit:'ms'}}})).not.toThrow();
    expect(compileModelIntent({...base,quantities:{...base.quantities,time:{value:250,unit:'ms'}}}).verification.target).toEqual({kind:'time',seconds:.25});
    expect(()=>compileModelIntent({...base,quantities:{...base.quantities,time:{value:1,unit:'kg'}}})).toThrow('单位');
    expect(()=>compileModelIntent({...base,confirmed:false})).toThrow();
    expect(()=>compileModelIntent({...base,quantities:{...base.quantities,time:{value:999,unit:'s'}}})).toThrow('范围');
    expect(()=>parseStructuredIntentText('kind=horizontal-conveyor\ntime=1 s\ntime=2 s')).toThrow('冲突');
    expect(parseStructuredIntentText('解释相对论')).toMatchObject({status:'unsupported'});
    expect(parseStructuredIntentText('kind=horizontal-conveyor\ntime=250 ms')).toMatchObject({status:'candidate',unresolved:expect.any(Array)});
  });
  it('requires distinct known options and forbids quantities in ambiguous responses',()=>{
    const proposal={schemaVersion:'1.0',status:'ambiguous',reason:'充放电未说明',options:[{kind:'rc-charge',reason:'充电'},{kind:'rc-discharge',reason:'放电'}]};
    expect(parseIntentProposal(proposal)).toEqual(proposal);
    expect(()=>parseIntentProposal({...proposal,confirmed:true})).toThrow();
    expect(()=>parseIntentProposal({...proposal,options:[proposal.options[0],proposal.options[0]]})).toThrow('重复');
    expect(()=>parseIntentProposal({...proposal,options:[proposal.options[0]]})).toThrow();
    expect(()=>parseIntentProposal({...proposal,options:[proposal.options[0],{kind:'unknown',reason:'未知'}]})).toThrow();
    expect(()=>parseIntentProposal({...proposal,options:[proposal.options[0],{...proposal.options[1],quantities:{}}]})).toThrow();
  });
  it('rejects AI self-confirmation and cannot accept its own answer as reference',()=>{
    const intent=exampleIntent('rc-charge');
    const candidate={schemaVersion:'1.0',status:'candidate',kind:intent.kind,quantities:intent.quantities,unresolved:[]};
    expect(parseIntentProposal(candidate)).toEqual(candidate);
    expect(()=>parseIntentProposal({...candidate,confirmed:true})).toThrow();
    expect(()=>parseIntentProposal({...candidate,verification:{expected:0,tolerance:1e99}})).toThrow();
  });
  it('rejects wrong model, silent defaults and changed explicit conditions',async()=>{
    const intent=exampleIntent('horizontal-conveyor'),scene=compileModelIntent(intent).scene;
    expect((await verifyModelIntent(intent,{candidate:{...scene,modelId:'builder-mechanics-lab'}})).status).toBe('rejected');
    expect((await verifyModelIntent(intent,{candidate:{...scene,params:{}}})).errors.join(' ')).toContain('遗漏');
    expect((await verifyModelIntent(intent,{candidate:{...scene,params:{...scene.params,massBlock:3}}})).status).toBe('rejected');
    expect((await verifyModelIntent(intent,{candidate:scene})).status).toBe('verified');
  });
  it('rejects incorrect independent values even when engine invariants claim success',async()=>{
    const base=(await loadSimulationById('mech-block-conveyor'))!;
    const plugin={...base,engine:{...base.engine,
      computeObservables:(s:unknown,p:Parameters<typeof base.engine.computeObservables>[1])=>({...base.engine.computeObservables(s,p),vBlock:999}),
      checkInvariants:()=>[{name:'fake',passed:true,measuredError:0,tolerance:0}]}};
    const result=await verifyModelIntent(exampleIntent('horizontal-conveyor'),{pluginResolver:async()=>plugin});
    expect(result.status).toBe('rejected');
    expect(result.checks.find(c=>c.observable==='vBlock')?.passed).toBe(false);
  });
  it('rejects a premature halt or missing target event and releases engine state',async()=>{
    const base=(await loadSimulationById('mech-block-conveyor'))!,dispose=vi.fn();
    const halted={...base,engine:{...base.engine,disposeState:dispose,step:(s:unknown)=>({nextState:s,events:[],advancedTime:.001,halt:true})}};
    const result=await verifyModelIntent(exampleIntent('horizontal-conveyor'),{pluginResolver:async()=>halted});
    expect(result.status).toBe('rejected');expect(result.errors.join(' ')).toContain('未到达');expect(dispose).toHaveBeenCalledOnce();
    const pendulum=(await loadSimulationById('mech-shm-resonance'))!;
    const noEvents={...pendulum,engine:{...pendulum.engine,step:(...args:Parameters<typeof pendulum.engine.step>)=>({...pendulum.engine.step(...args),events:[]})}};
    const period=await verifyModelIntent(exampleIntent('small-angle-pendulum'),{pluginResolver:async()=>noEvents});
    expect(period.status).toBe('rejected');expect(period.errors.join(' ')).toContain('目标事件');
  });
  it('rejects a period event whose time is forged inside a valid step',async()=>{
    const base=(await loadSimulationById('mech-shm-resonance'))!;
    const forged={...base,engine:{...base.engine,step:(...args:Parameters<typeof base.engine.step>)=>{
      const r=base.engine.step(...args);
      const t=(args[0] as {t:number}).t;
      return {...r,events:r.events.map(e=>e.id.startsWith('period-')?{...e,time:t}:e)};
    }}};
    const intent=exampleIntent('small-angle-pendulum');
    const r=await verifyModelIntent(intent);
    expect(r.status).toBe('verified');expect(r.event?.time).toBeCloseTo(1.75*r.checks[0]!.expected!,5);
    const bad=await verifyModelIntent(intent,{pluginResolver:async()=>forged});
    expect(bad.status).toBe('rejected');expect(bad.errors.join(' ')).toContain('独立目标事件时刻');
    for(const angle of [.1,10]){
      const edge=await verifyModelIntent({...intent,quantities:{...intent.quantities,initialAngleDeg:{value:angle,unit:'°'},lengthL:{value:3,unit:'m'},gravityG:{value:1.6,unit:'m/s²'}}});
      expect(edge.status).toBe('verified');
    }
  });
  it('keeps threshold undefined rather than assigning a zero stopping voltage',async()=>{
    const intent=exampleIntent('photoelectric');
    const result=await verifyModelIntent({...intent,quantities:{...intent.quantities,wavelengthNm:{value:750,unit:'nm'}}});
    expect(result.status).toBe('verified');
    expect(result.checks.find(c=>c.observable==='stoppingVoltageV')).toMatchObject({actual:null,expected:null,passed:true});
  });
  it('rejects illegal audit budgets and does not invoke next refinement after cancellation',async()=>{
    const scene=compileModelIntent(exampleIntent('photoelectric')).scene;
    expect((await auditSceneHeadless(scene,{steps:Infinity})).passed).toBe(false);
    expect((await auditSceneHeadless(scene,{dt:-1})).passed).toBe(false);
    const controller=new AbortController(),generate=vi.fn(async()=>{controller.abort();return scene;});
    await expect(runGenerateThenRefine(generate,{signal:controller.signal})).rejects.toThrow('cancelled');
    expect(generate).toHaveBeenCalledOnce();
  });
});
describe('untrusted online extraction',()=>{
  it('rejects credential text hidden behind JSON unicode escapes in old scene mode',async()=>{
    const config={baseUrl:'https://example.test/v1',apiKey:'fixture-hidden-key',model:'fixture'};
    const content='{"schemaVersion":"2.0","modelId":"mech-block-conveyor","params":{},"title":"\\u0066ixture-hidden-key"}';
    vi.stubGlobal('fetch',vi.fn(async()=>new Response(JSON.stringify({choices:[{message:{content}}]}))));
    await expect(requestByokSceneCandidate(config,'传送带')).rejects.toMatchObject({code:'INVALID_JSON'});
  });
  afterEach(()=>vi.unstubAllGlobals());
  const config={baseUrl:'https://example.test/v1',apiKey:'fixture-intent-key-not-real',model:'fixture'};
  it('rejects duplicate candidate fields, duplicate response keys, competing choices and unfinished responses',async()=>{
    const proposal={schemaVersion:'1.0',status:'candidate',kind:'rc-charge',quantities:{time:{value:250,unit:'ms'}},unresolved:[]};
    const content=JSON.stringify(proposal);
    const choice={message:{content},finish_reason:'stop'};
    const mock=vi.fn<typeof fetch>();vi.stubGlobal('fetch',mock);
    const duplicate=content.replace('"time":','"ti\\u006de":{"value":999,"unit":"s"},"time":');
    mock.mockImplementation(async()=>new Response(JSON.stringify({choices:[{...choice,message:{content:duplicate}}]})));
    await expect(requestByokIntentProposal(config,'题干')).rejects.toMatchObject({code:'INVALID_JSON'});
    mock.mockImplementation(async()=>new Response('{"choices":[],"cho\\u0069ces":'+JSON.stringify([choice])+'}'));
    await expect(requestByokIntentProposal(config,'题干')).rejects.toMatchObject({code:'INVALID_JSON'});
    mock.mockImplementation(async()=>new Response(JSON.stringify({choices:[choice,choice]})));
    await expect(requestByokIntentProposal(config,'题干')).rejects.toMatchObject({code:'INVALID_JSON'});
    for(const finish_reason of ['length','tool_calls','content_filter',null]){
      mock.mockImplementation(async()=>new Response(JSON.stringify({choices:[{...choice,finish_reason}]})));
      await expect(requestByokIntentProposal(config,'题干')).rejects.toMatchObject({code:'INVALID_JSON'});
    }
    mock.mockImplementation(async()=>new Response(JSON.stringify({choices:[choice]})));
    expect(await requestByokIntentProposal(config,'题干')).toEqual(proposal);
  });
  it('makes one request for a partial draft, rejects self-confirmation and oversized response',async()=>{
    const proposal={schemaVersion:'1.0',status:'candidate',kind:'horizontal-conveyor',quantities:{time:{value:250,unit:'ms'}},unresolved:['缺少质量']};
    const response=(raw:unknown)=>new Response(JSON.stringify({choices:[{message:{content:JSON.stringify(raw)}}]}));
    const mock=vi.fn<typeof fetch>(async()=>response(proposal));vi.stubGlobal('fetch',mock);
    expect(await requestByokIntentProposal(config,'水平传送带，250 ms')).toEqual(proposal);
    expect(mock).toHaveBeenCalledOnce();
    mock.mockImplementation(async()=>response({...proposal,confirmed:true}));
    await expect(requestByokIntentProposal(config,'题干')).rejects.toMatchObject({code:'INVALID_JSON'});
    mock.mockImplementation(async()=>new Response(JSON.stringify({choices:[{message:{content:JSON.stringify(proposal)+' '+JSON.stringify(proposal)}}]})));
    await expect(requestByokIntentProposal(config,'题干')).rejects.toMatchObject({code:'INVALID_JSON'});
    mock.mockImplementation(async()=>new Response('x'.repeat(600_000)));
    await expect(requestByokIntentProposal(config,'题干')).rejects.toMatchObject({code:'INVALID_JSON'});
  });
});
