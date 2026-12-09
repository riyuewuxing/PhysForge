import { createWorldMapper, resolvePluginParams } from '@physforge/sim-sdk';
import { describe, expect, it } from 'vitest';
import { emInductionDoubleRodPlugin } from './plugin.js';
import { inductionDiagramGeometry, inductionFieldPoints } from './diagramGeometry.js';
import { createInitialState, stepInduction, type InductionParams } from './engine.js';

function params(overrides:Partial<InductionParams>={}):InductionParams{
  return resolvePluginParams(emInductionDoubleRodPlugin.paramSchema,overrides) as InductionParams;
}
const viewport={width:1024,height:640,dpr:1,scale:1,offsetX:0,offsetY:0};

describe('E04 direct apparatus controls',()=>{
  it('binds L1/L2 handles to the actual rod endpoints, schema steps, limits and visible rod layer',()=>{
    const p=params({railWidth:1,railWidth2:.6}),s=createInitialState(p);
    const g=inductionDiagramGeometry(s,p),handles=emInductionDoubleRodPlugin.getControlHandles!(s,p);
    const h1=handles.find(h=>h.id==='rail-width-rod1')!,h2=handles.find(h=>h.id==='rail-width-rod2')!;
    expect(h1.position).toEqual(g.rod1.end);
    expect(h2.position).toEqual(g.rod2.end);
    expect(h1.requiredLayer).toBe('rods');
    expect(h1.onDrag({x:g.x1,y:.63}).railWidth).toBe(1.3);
    expect(h1.onDrag({x:g.x1,y:9}).railWidth).toBe(2);
    expect(h1.onDrag({x:g.x1,y:.01}).railWidth).toBe(.5);
    expect(h2.onDrag({x:g.x2,y:.44}).railWidth2).toBe(.9);
    expect(h1.onDrag({x:NaN,y:Infinity})).toEqual({});
    const single=params({rodMode:'single',circuitLoad:'capacitor'});
    expect(emInductionDoubleRodPlugin.getControlHandles!(createInitialState(single),single)
      .map(h=>h.id)).not.toContain('rail-width-rod2');
  });

  it('maps only the uncapped visible force-arrow range to its real input at initial time',()=>{
    const p=params({externalForce:2.5}),s=createInitialState(p),m=createWorldMapper(viewport);
    const h=emInductionDoubleRodPlugin.getControlHandles!(s,p,viewport).find(x=>x.id==='external-force-rod1')!;
    expect(h.handleKind).toBe('vector');
    expect(h.requiredLayer).toBe('forceVectors');
    expect(h.origin).toBeDefined();
    const pxPerWorld=m.len(1);
    expect((h.position.x-h.origin!.x)*pxPerWorld).toBeCloseTo(60,8);
    expect((h.origin!.y)*pxPerWorld).toBeCloseTo(-37,8);
    expect(h.onDrag({x:h.origin!.x+5*24/pxPerWorld,y:h.origin!.y}).externalForce).toBe(5);
    expect(h.onDrag({x:h.origin!.x+2.25*24/pxPerWorld,y:h.origin!.y}).externalForce).toBe(2.5);
    const zero=params({externalForce:0});
    expect(emInductionDoubleRodPlugin.getControlHandles!(createInitialState(zero),zero,viewport)
      .some(x=>x.id==='external-force-rod1')).toBe(false); // a zero vector has no painted arrow
    expect(emInductionDoubleRodPlugin.getDirectScalarGroups!(zero).find(g=>g.id==='rod1-inputs')?.keys)
      .toEqual(['mass1','rodResistance1','externalForce']);
    expect(emInductionDoubleRodPlugin.getControlHandles!(createInitialState(params({externalForce:5.5})),params({externalForce:5.5}),viewport)
      .some(x=>x.id==='external-force-rod1')).toBe(false);
    const advanced=stepInduction(s,p,.01).nextState;
    expect(emInductionDoubleRodPlugin.getControlHandles!(advanced,p,viewport)).toEqual([]);
  });

  it('keeps the battery field owner on a genuine lower outer mark, away from the force annotation, without moving other stock field owners',()=>{
    for(const preset of emInductionDoubleRodPlugin.presets){
      const p=params(preset.params as Partial<InductionParams>),owner=emInductionDoubleRodPlugin.getDirectScalarGroups!(p).find(g=>g.id==='field-B');
      if(!inductionFieldPoints(p).length){expect(owner).toBeUndefined();continue;}
      expect(owner).toBeDefined();const pos=owner!.position;expect(inductionFieldPoints(p)).toContainEqual(pos);
      if(p.rodMode==='single'&&p.circuitLoad==='battery'){
        expect(pos.x).toBeCloseTo(1.2,12);expect(pos.y).toBeLessThan(0);
      }else expect(pos).toEqual({x:0,y:0});
    }
  });

  it('offers only active, visible apparatus-local numeric groups',()=>{
    const double=params({rodMode:'double',magneticB:1.5});
    const dg=emInductionDoubleRodPlugin.getDirectScalarGroups!(double);
    expect(dg.map(g=>g.id)).toEqual(['rod1-inputs','rod2-inputs','field-B']);
    expect(dg.find(g=>g.id==='rod1-inputs')?.keys).toEqual(['mass1','rodResistance1','externalForce']); // Zero-force arrow is not painted, so keep F editable on the rod.
    const visibleForce=params({rodMode:'double',externalForce:2.5});
    expect(emInductionDoubleRodPlugin.getDirectScalarGroups!(visibleForce).find(g=>g.id==='rod1-inputs')?.keys)
      .toEqual(['mass1','rodResistance1']); // A nonzero, uncapped arrow already edits F directly.
    const highForce=params({rodMode:'double',externalForce:6});
    expect(emInductionDoubleRodPlugin.getDirectScalarGroups!(highForce).find(g=>g.id==='rod1-inputs')?.keys)
      .toEqual(['mass1','rodResistance1','externalForce']);
    expect(dg.find(g=>g.id==='rod2-inputs')?.requiredLayer).toBe('rods');
    expect(dg.find(g=>g.id==='field-B')?.requiredLayer).toBe('railsAndField');

    for(const [load,key] of [['resistor','resistorR'],['capacitor','capacitance'],['battery','batteryEmf']] as const){
      const single=params({rodMode:'single',circuitLoad:load,magneticB:0});
      const groups=emInductionDoubleRodPlugin.getDirectScalarGroups!(single);
      expect(groups.map(g=>g.id)).toEqual(['rod1-inputs','single-load-input']);
      expect(groups.find(g=>g.id==='single-load-input')?.keys).toEqual([key]);
      expect(groups.some(g=>g.id==='field-B')).toBe(false); // zero field has no painted glyph to edit
    }
  });
});
