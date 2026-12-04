import { describe, expect, it } from 'vitest';
import { m07TensionEnergyScopeStyle } from './scopeStyle.js';
const model='mech-conical-turntable',disk='turntable-dual';
describe('M07 coincident normalized traces',()=>{
  it('retains channel identity in either assignment, with dashed B in both themes',()=>{
    for(const [theme,t,e] of [['chalkboard','#38bdf8','#c084fc'],['projector','#0369a1','#6b21a8']] as const){
      expect(m07TensionEnergyScopeStyle(model,disk,theme,'tensionN','kineticEnergy')).toEqual({a:t,b:e,dashB:[7,4]});
      expect(m07TensionEnergyScopeStyle(model,disk,theme,'kineticEnergy','tensionN')).toEqual({a:e,b:t,dashB:[7,4]});
    }
  });
  it('does not restyle cone, same-unit disk pairs, or other model channels',()=>{
    expect(m07TensionEnergyScopeStyle(model,'conical-pendulum','projector','tensionN','kineticEnergy')).toBeUndefined();
    expect(m07TensionEnergyScopeStyle(model,disk,'chalkboard','kineticEnergy','diskWork')).toBeUndefined();
    expect(m07TensionEnergyScopeStyle(model,disk,'projector','tensionN','frictionAN')).toBeUndefined();
    expect(m07TensionEnergyScopeStyle('mech-vertical-circular',disk,'chalkboard','tensionN','kineticEnergy')).toBeUndefined();
  });
});
