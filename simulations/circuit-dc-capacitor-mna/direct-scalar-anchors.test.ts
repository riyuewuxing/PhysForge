import { describe, expect, it } from 'vitest';
import { circuitDcCapacitorMnaPlugin as model } from './plugin.js';
import { topologyEdges } from './topologyView.js';
import { createInitialState } from './engine.js';

function groups(id:string) {
  const preset=model.presets.find(p=>p.id===id);
  if(!preset)throw new Error('unknown B2 preset '+id);
  const p=preset.params as Parameters<typeof createInitialState>[0];
  return {leaves:model.getDirectScalarGroups?.(p)??[],edges:topologyEdges(createInitialState(p),p)};
}
function center(id:string,edgeId:string,field:string) {
  const {leaves,edges}=groups(id);
  const anchor=leaves.find(g=>g.keys.length===1&&g.keys[0]===field);
  const edge=edges.find(e=>e.id===edgeId);
  expect(anchor).toBeDefined();expect(edge).toBeDefined();
  expect(anchor!.requiredLayer).toBe('schematic');
  expect(anchor!.position.x).toBeCloseTo((edge!.a.x+edge!.b.x)/2,12);
  expect(anchor!.position.y).toBeCloseTo((edge!.a.y+edge!.b.y)/2,12);
  return anchor!;
}
describe('B2 visible scalar anchor role applicability',()=>{
  it('anchors series-parallel input to each physical resistor, without duplicating the rail',()=>{
    center('series-parallel-branches','R1','r1');
    center('series-parallel-branches','R2','r2');
    expect(groups('series-parallel-branches').leaves.flatMap(g=>g.keys)).not.toContain('sliderR');
  });
  it('labels the linked bridge pair and anchors all three local inputs to real symbols',()=>{
    center('bridge-capacitor-polarity','R1','r1');
    expect(center('bridge-capacitor-polarity','Rp-bottom','r2').label).toContain('两支路联动');
    center('bridge-capacitor-polarity','C','capacitance');
  });
  it('anchors charging inputs without reconnecting the discharge source',()=>{
    center('rc-charging-curve','R1','r1');
    center('rc-charging-curve','C','capacitance');
    expect(groups('rc-discharging-curve').leaves.flatMap(g=>g.keys)).toEqual(['r1','capacitance']);
  });
  it('uses a precise nonlinear series-limit number, without a fake switch',()=>{
    center('nonlinear-diode-iv','Rp','sliderR');
    expect(groups('nonlinear-diode-iv').leaves.flatMap(g=>g.keys)).not.toContain('switchClosed');
    expect(groups('divider-lamp-measurement').leaves.flatMap(g=>g.keys)).not.toContain('sliderR');
  });
});
