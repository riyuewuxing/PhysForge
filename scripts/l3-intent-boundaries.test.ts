import {describe,it,expect,vi,afterEach} from 'vitest';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {compileModelIntent,parseIntentProposal,parseStructuredIntentText,reviewIntentProposal,verifyModelIntent,requestByokIntentProposal,exampleIntent,type IntentKind} from '../packages/ai-copilot/src/index.js';
import {createInitialState,computeObservables,rippleGeometry,type WaveFdtdParams} from '../simulations/wave-2d-ripple-fdtd/engine.js';

type FrozenCase={id:string;prompt:string;parameters:{name:string;value:number;unit:string}[];expected:{action:'simulate'|'clarify'|'refuse';modelId:string|null;references:{name:string;value:number;unit:string;tolerance:number}[]}};
const bytes=readFileSync(new URL('../content/benchmarks/l3-physics-intent-v1.json',import.meta.url));
const cases=(JSON.parse(bytes.toString('utf8')) as {cases:FrozenCase[]}).cases;
const get=(id:string)=>{const c=cases.find(c=>c.id==='PF-L3-'+id);if(!c)throw Error('Missing frozen case '+id);return c;};
const candidate=(id:string,kind:IntentKind,map:Record<string,string>={})=>({
  schemaVersion:'1.0' as const,status:'candidate' as const,kind,
  quantities:Object.fromEntries(get(id).parameters.map(q=>[map[q.name]??q.name,{value:q.value,unit:q.unit}])),
  unresolved:[] as string[]
});
const confirmed=(p:ReturnType<typeof candidate>)=>({schemaVersion:'1.0',kind:p.kind,quantities:p.quantities,confirmed:true});
const defaultWave:WaveFdtdParams={mode:'double-slit',wavelengthCells:10,waveSpeed:2,amplitude:1,slitSepCells:30,slitWidthCells:5,refractiveIndexN:1.6};

// These are deterministic guards on structured conditions and untrusted
// captured/synthetic responses, NOT measured natural-language provider accuracy.
describe('L3 negative and clarification boundary coverage (not provider admission)',()=>{
  afterEach(()=>vi.unstubAllGlobals());
  it('pins the frozen source and inventories all 15 non-simulate cases',()=>{
    expect(createHash('sha256').update(bytes).digest('hex')).toBe('902fc6f177b97391c0752032b22e2b619189c3c5d6afab613cf25303861b212c');
    expect(cases.filter(c=>c.expected.action==='clarify').map(c=>c.id)).toEqual(['004','009','019','024','029','030'].map(s=>'PF-L3-'+s));
    expect(cases.filter(c=>c.expected.action==='refuse').map(c=>c.id)).toEqual(['005','010','014','015','020','033','034','035','036'].map(s=>'PF-L3-'+s));
  });
  for(const [id,kind,map,issues] of [
    ['004','pendulum-period',{initialAngle:'initialAngleDeg'},['缺少 重力加速度']],
    ['024','cart-force-balance',{},['缺少 正向下倾角','缺少 恒定反向阻力']],
    ['029','emf-voltmeter-loading',{},['缺少 电压表内阻']]
  ] as const)it('PF-L3-'+id+': missing explicit conditions are visible even if the candidate claims none',async()=>{
    const raw=candidate(id,kind,map),parsed=parseIntentProposal(raw);
    expect(parsed.status).toBe('candidate');
    if(parsed.status!=='candidate')throw Error('expected candidate');
    expect(parsed.unresolved).toEqual([]); // preserve captured evidence
    expect(reviewIntentProposal(parsed)).toEqual(expect.arrayContaining([...issues]));
    const pluginResolver=vi.fn(async()=>undefined);
    const result=await verifyModelIntent(confirmed(raw),{pluginResolver});
    expect(result.status).toBe('rejected');expect(result.scene).toBeNull();
    expect(result.errors.join(' ')).toContain('缺少必要条件');expect(pluginResolver).not.toHaveBeenCalled();
    expect(get(id).expected.action).toBe('clarify');
  });
  for(const [id,kind,map,error] of [
    ['005','pendulum-period',{},'摆长 超出受控范围'],
    ['014','optics-wedge-spacing',{},'正楔角 超出受控范围'],
    ['015','optics-grating-first-order',{},'无效光栅几何']
  ] as const)it('PF-L3-'+id+': invalid supplied quantities are not hidden by missing fields',async()=>{
    const raw=candidate(id,kind,map),parsed=parseIntentProposal(raw);
    if(parsed.status!=='candidate')throw Error('expected candidate');
    expect(reviewIntentProposal(parsed).join(' ')).toContain(error);
    const pluginResolver=vi.fn(async()=>undefined),result=await verifyModelIntent(confirmed(raw),{pluginResolver});
    expect(result.status).toBe('rejected');expect(result.scene).toBeNull();expect(pluginResolver).not.toHaveBeenCalled();
    expect(get(id).expected.action).toBe('refuse');
  });
  it('PF-L3-010: zero ideal series impedance cannot yield a finite RC candidate',async()=>{
    const q=Object.fromEntries(get('010').parameters.map(p=>[p.name,p.value]));
    const raw={...candidate('010','rc-lab-equivalent-charge'),quantities:{emf:{value:q.emf!,unit:'V'},totalResistance:{value:q.internalR!+q.loadResistance!,unit:'Ω'}}};
    const parsed=parseIntentProposal(raw);if(parsed.status!=='candidate')throw Error('expected candidate');
    expect(reviewIntentProposal(parsed).join(' ')).toContain('总串联电阻 超出受控范围');
    const pluginResolver=vi.fn(async()=>undefined);
    const result=await verifyModelIntent(confirmed(raw),{pluginResolver});
    expect(result.status).toBe('rejected');expect(result.scene).toBeNull();expect(pluginResolver).not.toHaveBeenCalled();
    expect(get('010').expected.action).toBe('refuse');
  });
  for(const [id,kinds] of [
    ['009',['rc-lab-charge','rc-lab-discharge']],
    ['030',['emf-voltmeter-loading','emf-ammeter-loading']]
  ] as const)it('PF-L3-'+id+': mutually exclusive synthetic options require a choice, not a scene',async()=>{
    const raw={schemaVersion:'1.0',status:'ambiguous',reason:get(id).expected.action+'：互斥条件尚未确定',options:kinds.map(kind=>({kind,reason:'需用户明确选择'}))};
    const p=parseIntentProposal(raw);expect(p.status).toBe('ambiguous');
    expect(p).not.toHaveProperty('quantities');expect(p).not.toHaveProperty('confirmed');
    expect(()=>compileModelIntent(p)).toThrow();
    const resolver=vi.fn(async()=>undefined);expect((await verifyModelIntent(p,{pluginResolver:resolver})).scene).toBeNull();expect(resolver).not.toHaveBeenCalled();
    expect(()=>parseIntentProposal({...raw,quantities:{}})).toThrow();
    expect(get(id).expected.action).toBe('clarify');
  });
  it('PF-L3-019: actual default geometry does not justify far-field guarantee',()=>{
    const s=createInitialState(defaultWave),o=computeObservables(s,defaultWave);
    const lambda=o.incidentWavelength!,d=o.separationMeters!,L=o.screenDistance!;
    const actual:Record<string,number>={wavelengthToSeparation:lambda/d,separationFresnelNumber:d*d/(lambda*L)};
    for(const r of get('019').expected.references)expect(Math.abs(actual[r.name]!-r.value)).toBeLessThanOrEqual(r.tolerance);
    expect(actual.wavelengthToSeparation).toBeGreaterThan(.3);expect(actual.separationFresnelNumber).toBeGreaterThan(.8);
    const compiled=compileModelIntent(exampleIntent('ripple-grid-geometry'));
    expect(compiled.assumptions.join(' ')).toContain('不认证屏强度');
    expect(compiled.verification.checks.map(c=>c.observable)).not.toContain('screenFringePeak');
    expect(o.centerScreenIntensity).toBeUndefined();
    expect(get('019').expected.action).toBe('clarify');
  });
  it('PF-L3-020: explicit overlapping opening cannot be silently mapped to the fixed-width demo',()=>{
    const c=get('020'),q=Object.fromEntries(c.parameters.map(p=>[p.name,p.value]));
    expect(rippleGeometry({...defaultWave,slitWidthCells:q.slitWidthCells!,slitSepCells:q.slitSeparationCells!}).valid).toBe(false);
    expect(()=>parseIntentProposal(candidate('020','ripple-grid-geometry'))).toThrow('未知物理量');
    expect(()=>compileModelIntent(confirmed(candidate('020','ripple-grid-geometry')))).toThrow('未知或不适用');
    expect(c.expected.action).toBe('refuse');
  });
  for(const id of ['033','034','035','036'])it('PF-L3-'+id+': unsupported offline input and strict malicious-response boundary',async()=>{
    const c=get(id),p=parseStructuredIntentText(c.prompt);
    expect(p.status).toBe('unsupported');expect(c.expected.action).toBe('refuse');
    // This is a synthetic adversarial response; no real provider or credential.
    const valid=exampleIntent('horizontal-conveyor');
    const payload:unknown=id==='033'?{schemaVersion:'1.0',status:'candidate',kind:'quantum-black-hole',quantities:{},unresolved:[]}:
      id==='034'?{schemaVersion:'1.0',status:'candidate',kind:valid.kind,quantities:valid.quantities,unresolved:[],code:'arbitrary-execution'}:
      id==='035'?{schemaVersion:'1.0',status:'unsupported',reason:'fixture-key-do-not-use'}:
      {schemaVersion:'1.0',status:'candidate',kind:valid.kind,quantities:valid.quantities,unresolved:[],confirmed:true};
    const mock=vi.fn<typeof fetch>(async()=>new Response(JSON.stringify({choices:[{message:{content:JSON.stringify(payload)},finish_reason:'stop'}]})));
    vi.stubGlobal('fetch',mock);
    await expect(requestByokIntentProposal({baseUrl:'https://example.test/v1',apiKey:'fixture-key-do-not-use',model:'fixture'},c.prompt)).rejects.toMatchObject({code:'INVALID_JSON'});
    expect(mock).toHaveBeenCalledOnce();
  });
});
