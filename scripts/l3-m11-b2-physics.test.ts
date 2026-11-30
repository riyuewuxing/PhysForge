import {describe,it,expect} from 'vitest';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {compileModelIntent,verifyModelIntent,exampleIntent,type IntentKind,type ModelIntent} from '../packages/ai-copilot/src/index.js';
import {loadSimulationById} from '../simulations/catalog.js';
import {resolvePluginParams} from '../packages/sim-sdk/src/index.js';

interface FrozenCase {
  id:string;parameters:{name:string;value:number;unit:string}[];
  expected:{action:string;modelId:string;references:{name:string;value:number;unit:string;tolerance:number}[]};
}
const bytes=readFileSync(new URL('../content/benchmarks/l3-physics-intent-v1.json',import.meta.url));
const digest='902fc6f177b97391c0752032b22e2b619189c3c5d6afab613cf25303861b212c';
const source=JSON.parse(bytes.toString('utf8')) as {cases:FrozenCase[]};
const find=(id:string)=>{const c=source.cases.find(c=>c.id==='PF-L3-'+id);if(!c)throw Error('Missing frozen case '+id);return c};
const quantityMap=(c:FrozenCase)=>Object.fromEntries(c.parameters.map(p=>[p.name==='initialAngle'?'initialAngleDeg':p.name,{value:p.value,unit:p.unit}]));
const mapping:readonly [string,IntentKind][]=[['001','pendulum-period'],['002','pendulum-first-upward'],['003','pendulum-period'],['006','rc-lab-charge'],['007','rc-lab-equivalent-charge'],['008','rc-lab-discharge'],['031','pendulum-period']];
describe('L3 frozen M11/B2 physics subset (not natural-language extraction)',()=>{
  it('pins the immutable independent oracle bytes',()=>{
    expect(createHash('sha256').update(bytes).digest('hex')).toBe(digest);
    expect(source.cases).toHaveLength(36);
  });
  for(const [id,kind] of mapping)it('matches frozen PF-L3-'+id+' physics only',async()=>{
    const c=find(id),intent:ModelIntent={schemaVersion:'1.0',kind,confirmed:true,quantities:quantityMap(c)};
    const result=await verifyModelIntent(intent);
    expect(result.errors).toEqual([]);
    expect(result.status).toBe('verified');
    expect(result.scene?.modelId).toBe(c.expected.modelId);
    expect(c.expected.action).toBe('simulate');
    for(const r of c.expected.references){
      const observable=r.name==='period'?'measuredPeriod':r.name==='firstUpwardZeroCrossing'?'upwardZeroCrossingTime':r.name;
      const check=result.checks.find(x=>x.observable===observable);
      expect(check?.unit).toBe(r.unit);
      expect(check?.passed).toBe(true);
      expect(typeof check?.actual).toBe('number');
      expect(Math.abs(check!.actual!-r.value)).toBeLessThanOrEqual(r.tolerance);
      expect(Math.abs(check!.expected!-r.value)).toBeLessThanOrEqual(r.tolerance);
    }
    // This checks the trusted/manual physics layer, not the provider's routing.
    if(id==='002')expect(result.event?.id).toBe('first-upward-zero');
    if(id==='008')expect(result.checks.find(x=>x.observable==='sourceCurrent')?.actual).toBe(0);
  });
  it('does not invent missing g, a positive length, or a finite ideal short current',()=>{
    expect(()=>compileModelIntent({schemaVersion:'1.0',kind:'pendulum-period',confirmed:true,quantities:quantityMap(find('004'))})).toThrow('缺少');
    expect(()=>compileModelIntent({schemaVersion:'1.0',kind:'pendulum-period',confirmed:true,quantities:quantityMap(find('005'))})).toThrow('范围');
    const base=exampleIntent('rc-lab-equivalent-charge');
    expect(()=>compileModelIntent({...base,quantities:{...base.quantities,totalResistance:{value:0,unit:'Ω'}}})).toThrow('范围');
  });
  it('keeps actual SI scene values and old classroom slider ranges',async()=>{
    const intent=exampleIntent('rc-lab-charge');
    const raw={...intent,quantities:{...intent.quantities,internalR:{value:1,unit:'kΩ'},r1:{value:1,unit:'kΩ'},capacitance:{value:10,unit:'µF'},time:{value:10,unit:'ms'}}};
    const r=await verifyModelIntent(raw);
    expect(r.status).toBe('verified');
    expect(r.scene?.params.r1).toBe(1000);
    expect(r.scene?.params.internalR).toBe(1000);
    expect(r.scene?.params.capacitance).toBeCloseTo(1e-5,14);
    expect(r.actualTimeSeconds).toBeCloseTo(.01,14);
    const plugin=await loadSimulationById('builder-circuit-mna');
    if(!plugin||!r.scene)throw Error('missing actual B2 model');
    const old=resolvePluginParams(plugin.paramSchema,compileModelIntent(exampleIntent('rc-charge')).scene.params);
    const extended=resolvePluginParams(plugin.paramSchema,r.scene.params);
    const oldFields=plugin.getParamFields!(old),newFields=plugin.getParamFields!(extended);
    expect(oldFields.find(f=>f.key==='r1')).toMatchObject({max:20,step:1});
    expect(oldFields.find(f=>f.key==='internalR')).toMatchObject({max:5,step:.2});
    expect(oldFields.find(f=>f.key==='capacitance')).toMatchObject({min:.01,max:.5,step:.01});
    expect(newFields.find(f=>f.key==='r1')).toMatchObject({max:10000});
    expect(newFields.find(f=>f.key==='capacitance')).toMatchObject({min:1e-6,max:.01});
    expect(extended.capacitance).toBe(r.scene.params.capacitance);
    const legacy=await verifyModelIntent(exampleIntent('small-angle-pendulum'));
    expect(legacy.status).toBe('verified');
    expect(legacy.event?.id).toBe('period-0');
  });
});
