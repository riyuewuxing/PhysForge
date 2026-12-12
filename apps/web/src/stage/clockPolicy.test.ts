import { describe, it, expect } from 'vitest';
import { fixedClock } from './clockPolicy.js';

describe('classroom clock ownership',()=>{
  for(const [id,mode,expected] of [
    ['em-transformer-grid','',true],['optics-wave-interference','',true],
    ['thermo-piston-gas-laws','boyle',true],['thermo-piston-gas-laws','stop-pin-cylinder',false],
    ['thermo-cycles-kinetic-md','carnot',true],['thermo-cycles-kinetic-md','kinetic-md-box',false],
    ['builder-optics-ray','',false],['em-induction-double-rod','',false],
    ['mech-shm-resonance','pendulum',false],['em-3d-magnetic-fields','finite-solenoid',false]
  ] as const) it(id+'/'+mode,()=>expect(fixedClock(id,{mode})).toBe(expected));
  it('honors declared semantics independently of legacy schema and preserves fixed locks',()=>{
    expect(fixedClock('clock-test',{},'static-analytic')).toBe(true);
    expect(fixedClock('clock-test',{mode:'table'},p=>p.mode==='table'?'static-analytic':'evolving')).toBe(true);
    expect(fixedClock('clock-test',{mode:'flow'},p=>p.mode==='table'?'static-analytic':'evolving')).toBe(false);
    expect(fixedClock('em-transformer-grid',{},()=>'evolving')).toBe(true);
  });
  it('does not infer the synthetic tape from arbitrary data',()=>{
    expect(fixedClock('exp-mechanics-error-lab',{scenario:'synthetic-tape'})).toBe(true);
    expect(fixedClock('exp-mechanics-error-lab',{scenario:'pendulum'})).toBe(false);
  });
});
