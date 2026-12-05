import {describe,expect,it} from 'vitest';
import {resolvePluginParams} from '@physforge/sim-sdk';
import {emElectrostaticFieldPlugin as plugin} from './plugin.js';
import {evalPointChargePotentialAndField} from './engine.js';
import {pointChargePotentialProfile} from './potentialProfile.js';

const params=(id:string)=>resolvePluginParams(plugin.paramSchema,plugin.presets.find(p=>p.id===id)!.params);
describe('E01 truthful equal positive source profile',()=>{
  it('samples the perpendicular bisector and peaks at the zero-field midpoint',()=>{
    const p=params('equal-same-sign-charges'),r=pointChargePotentialProfile(p);
    expect(r.axis).toBe('y');expect(r.title).toBe('φ* 中垂线 · x=0.00 m');
    expect(r.samples).toHaveLength(101);
    for(let i=0;i<101;i++){
      const y=(i-50)*.056,expected=6/Math.sqrt(1.2**2+y*y+.01**2);
      expect(r.samples[i]).toBeCloseTo(expected,12);
      expect(r.samples[i]).toBeCloseTo(r.samples[100-i]!,12);
    }
    expect(r.samples[50]).toBe(Math.max(...r.samples));
    expect(evalPointChargePotentialAndField(0,0,p)).toMatchObject({Ex:0,Ey:0});
    expect(r.samples[50]).toBeGreaterThan(0);
  });
  it('tracks the true midpoint and separation after source dragging',()=>{
    const p={...params('equal-same-sign-charges'),x1:-1.8,x2:.6},r=pointChargePotentialProfile(p);
    expect(r.title).toBe('φ* 中垂线 · x=-0.60 m');
    expect(r.samples[50]).toBeCloseTo(6/Math.sqrt(1.2**2+.01**2),12);
    expect(r.samples[0]).toBeCloseTo(6/Math.sqrt(1.2**2+2.8**2+.01**2),12);
  });
  it('leaves the signed dipole and unequal sources on the original horizontal cut',()=>{
    for(const p of [params('dipole-opposite-charges'),{...params('equal-same-sign-charges'),q2MicroC:2}]){
      const r=pointChargePotentialProfile(p);
      expect(r.axis).toBe('x');expect(r.title).toBe('φ* 剖面 · y=0.25 m');
      expect(r.samples).toEqual(Array.from({length:101},(_,i)=>evalPointChargePotentialAndField(-2.8+i*5.6/100,.25,p).phi));
    }
  });
});
