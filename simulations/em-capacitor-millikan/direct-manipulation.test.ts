import { describe, expect, it } from 'vitest';
import { resolvePluginParams } from '@physforge/sim-sdk';
import { capacitorGeometry, computeCapacitorMetrics, createInitialState, stepCapacitorMillikan, type CapacitorMillikanParams } from './engine.js';
import { capacitorMillikanPresets } from './presets.js';
import { emCapacitorMillikanPlugin } from './plugin.js';

function preset(id:string):CapacitorMillikanParams{
  const row=capacitorMillikanPresets.find(item=>item.id===id);
  if(!row)throw new Error('Missing E02 preset '+id);
  return resolvePluginParams(emCapacitorMillikanPlugin.paramSchema,row.params);
}
function handles(p:CapacitorMillikanParams,state=createInitialState(p)){
  return emCapacitorMillikanPlugin.getControlHandles!(state,p);
}
function handle(p:CapacitorMillikanParams,id:string,state=createInitialState(p)){
  const found=handles(p,state).find(item=>item.id===id);
  if(!found)throw new Error('Missing E02 control '+id);
  return found;
}

describe('E02 direct manipulation geometry contracts',()=>{
  it('hits the rendered plate-gap dimension and plate edge with exact 1 mm / 0.05 inverses',()=>{
    const p=preset('closed-switch-const-u'),g=capacitorGeometry(p),h=handles(p);
    const gap=handle(p,'top-plate-dist'),area=handle(p,'top-plate-area');
    expect(gap.requiredLayer).toBe('plates');
    expect(gap.hitSegment).toEqual({from:{x:-1.74,y:-g.halfD},to:{x:-1.74,y:g.halfD}});
    expect(gap.onDrag({x:-1.74,y:g.halfD})).toEqual({distanceMm:p.distanceMm});
    expect(gap.onDrag({x:-1.74,y:99})).toEqual({distanceMm:40});
    expect(gap.onDrag({x:-1.74,y:0})).toEqual({distanceMm:8});
    expect(area.position).toEqual({x:g.topLeft,y:g.halfD});
    expect(area.requiredLayer).toBe('plates');
    expect(area.onDrag({x:1.5-3*.3,y:g.halfD})).toEqual({areaRatioS:.3});
    expect(area.onDrag({x:1.5-3*.33,y:g.halfD})).toEqual({areaRatioS:.35});
    expect(area.onDrag({x:-99,y:g.halfD})).toEqual({areaRatioS:1});
  });

  it('moves the visible ground connector as a discrete gauge choice, without changing the field',()=>{
    const top=preset('top-plate-grounded-potential'),gt=handle(top,'ground-terminal');
    const g=capacitorGeometry(top);
    expect(gt.requiredLayer).toBe('plates');
    expect(gt.position).toEqual({x:g.topRight+.2,y:g.halfD+.17});
    expect(gt.onDrag({x:1.7,y:-g.halfD-.17})).toEqual({groundMode:'bottom'});
    const bottom={...top,groundMode:'bottom' as const},gb=handle(bottom,'ground-terminal');
    expect(gb.position).toEqual({x:1.7,y:-g.halfD-.17});
    expect(gb.onDrag({x:g.topRight+.2,y:g.halfD+.17})).toEqual({groundMode:'top'});
    const before=computeCapacitorMetrics(top),after=computeCapacitorMetrics(bottom);
    expect(after.fieldEy).toBe(before.fieldEy);
    expect(after.phiPV).not.toBe(before.phiPV);
    expect(handles({...top,groundMode:'none'}).some(item=>item.id==='ground-terminal')).toBe(false);
  });

  it('keeps P as a live observation point on its visible layer and quantizes exactly to 0.05',()=>{
    const p=preset('closed-switch-const-u'),probe=handle(p,'probe-p');
    expect(probe.requiredLayer).toBe('oilDrop');
    const g=capacitorGeometry(p);
    expect(probe.position).toEqual({x:g.probeX,y:-g.halfD+p.probeFracP*2*g.halfD});
    expect(probe.onDrag({x:g.probeX,y:-g.halfD+2*g.halfD*.333})).toEqual({probeFracP:.35});
    expect(probe.onDrag({x:g.probeX,y:-99})).toEqual({probeFracP:.1});
    expect(probe.onDrag({x:g.probeX,y:99})).toEqual({probeFracP:.9});
    const before=computeCapacitorMetrics(p),after=computeCapacitorMetrics({...p,...probe.onDrag({x:0,y:-g.halfD+2*g.halfD*.8})});
    expect(after.fieldEy).toBe(before.fieldEy);
    expect(after.phiPV).not.toBe(before.phiPV);
  });

  it('adds a real, layer-bound initial droplet-height handle without changing the default legacy start',()=>{
    const base=preset('millikan-oil-drop-balance');
    expect(base.dropStartFrac).toBe(.5);
    expect(createInitialState(base).dropYFrac).toBe(.5);
    const p={...base,dropStartFrac:.7},state=createInitialState(p),g=capacitorGeometry(p);
    expect(state.dropYFrac).toBe(.7);
    const drop=handle(p,'drop-initial-height',state);
    expect(drop.requiredLayer).toBe('oilDrop');
    expect(drop.position).toEqual({x:g.dropX,y:-g.halfD+2*g.halfD*.7});
    expect(drop.onDrag({x:g.dropX,y:-g.halfD+2*g.halfD*.9})).toEqual({dropStartFrac:.9});
    expect(drop.onDrag({x:g.dropX,y:-g.halfD+2*g.halfD*.67})).toEqual({dropStartFrac:.65});
    expect(drop.onDrag({x:g.dropX,y:-g.halfD-99})).toEqual({dropStartFrac:.1});
    const startField=emCapacitorMillikanPlugin.getParamFields!(p).find(field=>field.key==='dropStartFrac');
    expect(startField).toMatchObject({min:.1,max:.9,step:.05,defaultValue:.5});
    const noDrop=preset('open-switch-distance-invariant');
    expect(emCapacitorMillikanPlugin.getParamFields!(noDrop).some(field=>field.key==='dropStartFrac')).toBe(false);
  });

  it('exposes only initial scalar values attached to the actual capacitor/drop layers',()=>{
    const closed=preset('closed-switch-const-u'),g=capacitorGeometry(closed);
    const closedGroups=emCapacitorMillikanPlugin.getDirectScalarGroups!(closed);
    expect(closedGroups).toEqual([
      {id:'capacitor-dielectric',label:'εr',keys:['dielectricEr'],
        position:{x:(g.left+g.right)/2,y:0},requiredLayer:'plates'},
      {id:'capacitor-source-u0',label:'U₀',keys:['sourceVoltageU0'],
        position:{x:0,y:g.halfD+.35},requiredLayer:'plates'}
    ]);
    const open=preset('open-switch-distance-invariant');
    const openGroups=emCapacitorMillikanPlugin.getDirectScalarGroups!(open);
    expect(openGroups.some(group=>group.keys.includes('sourceVoltageU0'))).toBe(false);
    expect(openGroups.flatMap(group=>group.keys)).not.toContain('refDistanceMm');
    expect(openGroups.flatMap(group=>group.keys)).not.toContain('refAreaRatioS');
    expect(openGroups.flatMap(group=>group.keys)).not.toContain('refDielectricEr');

    const drop=preset('millikan-oil-drop-balance'),dg=capacitorGeometry(drop);
    expect(emCapacitorMillikanPlugin.getDirectScalarGroups!(drop)).toContainEqual({
      id:'millikan-drop-properties',label:'油滴参数',
      keys:['dropChargeSteps','dropMassScale','stokesDrag'],
      position:{x:dg.dropX,y:-dg.halfD+2*dg.halfD*(drop.dropStartFrac??.5)},requiredLayer:'oilDrop'
    });
    expect(emCapacitorMillikanPlugin.getDirectScalarGroups!(closed)
      .flatMap(group=>group.keys).every(key=>emCapacitorMillikanPlugin.getParamFields!(closed).some(field=>field.key===key))).toBe(true);
    expect(emCapacitorMillikanPlugin.getDirectScalarGroups!(drop)
      .flatMap(group=>group.keys).every(key=>emCapacitorMillikanPlugin.getParamFields!(drop).some(field=>field.key===key))).toBe(true);
  });

  it('retains static capacitor sweeps while suppressing plate/drop geometry edits during motion',()=>{
    const staticP=preset('open-switch-distance-invariant'),staticStart=createInitialState(staticP);
    const staticLater=stepCapacitorMillikan(staticStart,staticP,.1).nextState;
    expect(handles(staticP,staticLater).map(item=>item.id)).toEqual(['top-plate-dist','top-plate-area','ground-terminal','probe-p']);

    const movingP=preset('millikan-free-fall'),movingStart=createInitialState(movingP);
    const moving=stepCapacitorMillikan(movingStart,movingP,.01).nextState;
    expect(moving.t).toBeGreaterThan(0);
    expect(moving.dropYFrac).toBeLessThan(movingStart.dropYFrac);
    expect(handles(movingP,moving).map(item=>item.id)).toEqual(['ground-terminal','probe-p']);
  });
});
