import {describe,it,expect} from 'vitest';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {compileModelIntent,verifyModelIntent,exampleIntent,type IntentKind,type ModelIntent} from '../packages/ai-copilot/src/index.js';
import {loadSimulationById} from '../simulations/catalog.js';
import {expMechanicsErrorLabPlugin} from '../simulations/exp-mechanics-error-lab/plugin.js';
import type {MechanicsErrorParams} from '../simulations/exp-mechanics-error-lab/engine.js';
import {resolvePluginParams} from '../packages/sim-sdk/src/index.js';
import {makeOpticsProfile} from '../simulations/optics-wave-interference/sceneGeometry.js';
import type {WaveOpticsParams} from '../simulations/optics-wave-interference/engine.js';

type Case={id:string;parameters:{name:string;value:number;unit:string}[];expected:{action:string;modelId:string;references:{name:string;value:number;unit:string;tolerance:number}[]}};
const bytes=readFileSync(new URL('../content/benchmarks/l3-physics-intent-v1.json',import.meta.url));
const frozen=JSON.parse(bytes.toString('utf8')) as {cases:Case[]};
const get=(id:string)=>{const c=frozen.cases.find(c=>c.id==='PF-L3-'+id);if(!c)throw Error('Missing frozen case '+id);return c;};
const kinds:readonly [string,IntentKind][]=[['011','optics-grating-first-order'],['012','optics-wedge-spacing'],['013','optics-newton-first-dark'],['016','ripple-grid-geometry'],['017','ripple-si-frequency'],['018','ripple-field-clock'],['021','cart-force-balance'],['022','cart-force-balance'],['023','synthetic-ticker-tape'],['025','cart-force-balance'],['026','emf-voltmeter-loading'],['027','emf-ammeter-loading'],['028','half-bias-exact'],['032','optics-newton-first-dark']];
const make=(id:string,kind:IntentKind):ModelIntent=>({schemaVersion:'1.0',kind,confirmed:true,quantities:Object.fromEntries(get(id).parameters.map(p=>[p.name,{value:p.value,unit:p.unit}]))});
const obsMap:Record<string,string>={normalizedIntensity:'firstOrderIntensity',fringeSpacing:'fringeSpacingM',firstDarkRadius:'firstDarkRadiusM',acceleration:'aTrueMps2',differenceAcceleration:'aDiffMeasuredMps2',positionAt0p6s:'tapeEndpointM',measuredEmf:'eFittedV',measuredInternalResistance:'rFittedOhm',seriesResistanceR1:'rSeriesR1Ohm',halfBiasShuntR2:'rgMeasuredOhm'};
describe('L3 O01/W02/X01/X02 frozen physics subset only',()=>{
  it('preserves the original oracle bytes',()=>{
    expect(createHash('sha256').update(bytes).digest('hex')).toBe('902fc6f177b97391c0752032b22e2b619189c3c5d6afab613cf25303861b212c');
    expect(frozen.cases).toHaveLength(36);
  });
  for(const [id,kind] of kinds)it('matches frozen PF-L3-'+id+' physics',async()=>{
    const c=get(id),r=await verifyModelIntent(make(id,kind));
    expect(r.errors).toEqual([]);
    expect(r.status).toBe('verified');
    expect(r.scene?.modelId).toBe(c.expected.modelId);
    expect(c.expected.action).toBe('simulate');
    if(id==='018'){expect(r.actualTimeSeconds).toBeCloseTo(1,12);expect(r.steps).toBe(240);}
    else{expect(r.actualTimeSeconds).toBe(0);expect(r.steps).toBe(0);}
    for(const x of c.expected.references){
      const check=r.checks.find(y=>y.observable===(obsMap[x.name]??x.name));
      expect(check?.unit.replace('²','^2')).toBe(x.unit);
      expect(check?.passed).toBe(true);
      expect(typeof check?.actual).toBe('number');
      expect(Math.abs(check!.actual!-x.value)).toBeLessThanOrEqual(x.tolerance);
      expect(Math.abs(check!.expected!-x.value)).toBeLessThanOrEqual(x.tolerance);
    }
    if(id==='025')expect(r.scene?.params.hangerMassKg).toBe(0);
    if(id==='023'){
      expect(r.scene?.params.scenario).toBe('synthetic-tape');
      const p=expMechanicsErrorLabPlugin;if(!r.scene)throw Error('missing X01');
      const params=resolvePluginParams<MechanicsErrorParams>(p.paramSchema,r.scene.params as Partial<MechanicsErrorParams>),state=p.engine.createInitialState(params);
      const obs=p.engine.computeObservables(state,params);
      expect(obs).not.toHaveProperty('interceptFitA');expect(obs).not.toHaveProperty('rSquared');
      expect(p.engine.step(state,params,1)).toMatchObject({advancedTime:0,halt:true});
      expect(p.exportDiagramIR!(state,params).title).toContain('合成纸带');
    }
  });
  it('rejects zero wedge, overlapping grating, missing tilt/friction and missing voltmeter resistance',()=>{
    expect(()=>compileModelIntent(make('014','optics-wedge-spacing'))).toThrow('范围');
    const g=exampleIntent('optics-grating-first-order');
    expect(()=>compileModelIntent({...g,quantities:{...g.quantities,slitWidth:{value:8,unit:'µm'},gratingPitch:{value:4,unit:'µm'}}})).toThrow('无效光栅几何');
    expect(()=>compileModelIntent(make('024','cart-force-balance'))).toThrow('缺少');
    expect(()=>compileModelIntent(make('029','emf-voltmeter-loading'))).toThrow('缺少');
    const wave=exampleIntent('ripple-si-frequency');
    expect(()=>compileModelIntent({...wave,quantities:{...wave.quantities,wavelength:{value:.51,unit:'m'}}})).toThrow('整数网格');
    const clock=exampleIntent('ripple-field-clock');
    expect(()=>compileModelIntent({...clock,quantities:{...clock.quantities,requestedTime:{value:1.001,unit:'s'}}})).toThrow('整数倍');
  });
  it('loads real optical values and a resolved grating profile without altering legacy ranges',async()=>{
    const p=await loadSimulationById('optics-wave-interference');
    if(!p)throw Error('model missing');
    const r=await verifyModelIntent(exampleIntent('optics-grating-first-order'));
    expect(r.status).toBe('verified');
    expect(r.scene?.params).toMatchObject({slitWidthMicron:50,gratingPitchMicron:200,slitCountN:4});
    const params=resolvePluginParams(p.paramSchema,r.scene!.params);
    expect(p.getParamFields!(params).find(f=>f.key==='slitWidthMicron')).toMatchObject({max:50});
    const legacy=resolvePluginParams(p.paramSchema,{mode:'single-slit-grating',slitWidthMicron:4,gratingPitchMicron:12});
    expect(p.getParamFields!(legacy).find(f=>f.key==='gratingPitchMicron')).toMatchObject({max:30});
    const profile=makeOpticsProfile(params as WaveOpticsParams);
    expect(profile.max).toBeLessThan(.05);
    expect(profile.points.length).toBeGreaterThan(1000);
    expect(profile.points.every(x=>Number.isFinite(x.intensity))).toBe(true);
  });
});
