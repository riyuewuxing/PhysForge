import { resolvePluginParams, type SimulationPluginV2 } from '@physforge/sim-sdk';
import { describe, expect, it } from 'vitest';
import { expMechanicsErrorLabPlugin } from './plugin.js';
import { mechanicsErrorPresets } from './presets.js';
import { tapeGeometry, tapeY } from './geometry.js';
import { solveMechanicsErrorAnalysis, type MechanicsErrorParams, type MechanicsErrorState } from './engine.js';

const plugin=expMechanicsErrorLabPlugin as SimulationPluginV2<MechanicsErrorParams,MechanicsErrorState>;
const base=resolvePluginParams(plugin.paramSchema,mechanicsErrorPresets[0]!.params);

describe('X01 direct manipulation contract',()=>{
  it('maps the actual ruler-zero handle affinely, snaps to 0.1 cm, and respects limits',()=>{
    const p=resolvePluginParams(plugin.paramSchema,{...base,rulerOffsetCm:0.4});
    const s=solveMechanicsErrorAnalysis(p),g=tapeGeometry({t:0,...s},p);
    const handle=plugin.getControlHandles?.({t:0,...s},p).find(x=>x.id==='tape-ruler-origin');
    expect(handle).toBeDefined();
    expect(handle?.requiredLayer).toBe('tape');
    expect(handle?.position.x).toBeCloseTo(g.zeroX,12);
    expect(Number(handle?.onDrag({x:g.x(1.26),y:tapeY}).rulerOffsetCm)).toBe(1.3);
    expect(Number(handle?.onDrag({x:g.x(g.min-100),y:tapeY}).rulerOffsetCm)).toBe(-5);
    expect(Number(handle?.onDrag({x:g.x(g.max+100),y:tapeY}).rulerOffsetCm)).toBe(20);
    const moved=resolvePluginParams(plugin.paramSchema,{...p,rulerOffsetCm:20});
    const after=solveMechanicsErrorAnalysis(moved);
    expect(after.aTrueMps2).toBe(s.aTrueMps2);
    expect(after.aDiffMeasuredMps2).toBe(s.aDiffMeasuredMps2);
    expect(after.afCurve).toEqual(s.afCurve);
  });

  it('offers a local numeric group only for the visible synthetic-tape acceleration input',()=>{
    const p=resolvePluginParams(plugin.paramSchema,{...base,scenario:'synthetic-tape',syntheticAccelerationMps2:1.3});
    const groups=plugin.getDirectScalarGroups?.(p)??[];
    expect(groups).toHaveLength(1);
    expect(groups[0]).toMatchObject({id:'synthetic-tape-acceleration',keys:['syntheticAccelerationMps2'],requiredLayer:'tape',position:{x:-1.6,y:tapeY+.22}});
    const visibleKeys=(plugin.getParamFields?.(p)??plugin.paramSchema).map(f=>f.key);
    expect(visibleKeys).toContain('syntheticAccelerationMps2');
    const s=solveMechanicsErrorAnalysis(p);
    expect(s.aTrueMps2).toBe(1.3);
    const changed=solveMechanicsErrorAnalysis({...p,syntheticAccelerationMps2:2.1});
    expect(changed.aTrueMps2).toBe(2.1);
    expect(changed.tapeDots[6]!.posCm).not.toBe(s.tapeDots[6]!.posCm);
  });

  it('does not place numeric controls on abstract graph-only experiment parameters',()=>{
    const p=base;
    const groups=plugin.getDirectScalarGroups?.(p)??[];
    expect(groups).toEqual([]);
    const outputs=['aTrueMps2','aDiffMeasuredMps2','diffErrorMps2','slopeFit','interceptFitA','interceptFitF','rSquared'];
    expect(groups.flatMap(g=>g.keys).some(key=>outputs.includes(key))).toBe(false);
  });
});
