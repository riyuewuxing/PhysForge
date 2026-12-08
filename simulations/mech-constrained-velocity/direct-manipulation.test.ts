import { describe, expect, it } from 'vitest';
import { visibleControlHandles } from '@physforge/sim-sdk';
import { createInitialState, stepConstrainedVelocity, type ConstrainedMode, type ConstrainedVelocityParams } from './engine.js';
import { mechConstrainedVelocityPlugin } from './plugin.js';

const modes:readonly ConstrainedMode[]=['rope-pull-boat','ladder-wall','wedge-rod','dual-rope-pull'];

function dimensionPointer(mode:ConstrainedMode,size:number,angleDeg:number,state:ReturnType<typeof createInitialState>){
  const a=angleDeg*Math.PI/180;
  if(mode==='rope-pull-boat')return {x:0,y:size};
  if(mode==='ladder-wall')return {x:size*Math.cos(a),y:0};
  if(mode==='wedge-rod')return {x:state.posA.x+size,y:0};
  return {x:size,y:0};
}

function minimumPointer(mode:ConstrainedMode,state:ReturnType<typeof createInitialState>){
  if(mode==='rope-pull-boat')return {x:state.posB.x,y:-10};
  if(mode==='ladder-wall')return {x:state.posB.x-10,y:0};
  if(mode==='wedge-rod')return {x:state.posA.x-10,y:0};
  return {x:-10,y:0};
}

describe('M03 direct constraint geometry and prescribed-speed controls',()=>{
  it('maps each apparatus endpoint and the known input-speed direction exactly',()=>{
    const model=mechConstrainedVelocityPlugin;
    for(const mode of modes){
      const p:ConstrainedVelocityParams={mode,driveSpeed:1.5,heightOrLength:2.4,initialAngleDeg:40,secondarySpeedRatio:.6};
      const s=createInitialState(p),handles=model.getControlHandles!(s,p);
      expect(handles).toHaveLength(3);expect(handles.every(h=>h.requiredLayer==='geometry')).toBe(true);
      expect(visibleControlHandles(handles,new Set(['geometry']))).toEqual(handles);
      expect(visibleControlHandles(handles,new Set())).toHaveLength(0);
      for(const h of handles){expect(h.onDrag({x:Number.NaN,y:0})).toEqual({});expect(h.onDrag({x:0,y:Number.POSITIVE_INFINITY})).toEqual({});}
      const size=handles.find(h=>h.id==='geometry-size'),speed=handles.find(h=>h.id==='prescribed-speed');
      expect(size,mode).toBeDefined();expect(speed,mode).toBeDefined();
      if(!size||!speed)throw new Error('missing direct geometry/input control for '+mode);
      expect(size.position).toEqual(mode==='rope-pull-boat'?s.posB:mode==='ladder-wall'?s.posB:mode==='wedge-rod'?{x:s.posA.x+s.size,y:0}:s.anchorRight);
      const targetSize=mode==='rope-pull-boat'?3.3:3.4;
      expect(size.onDrag(dimensionPointer(mode,targetSize,p.initialAngleDeg,s)).heightOrLength).toBe(targetSize);
      expect(size.onDrag(minimumPointer(mode,s)).heightOrLength).toBe(mode==='rope-pull-boat' ? 0.5 : 1);
      expect(speed.onDrag(speed.position).driveSpeed).toBe(1.5);
      const axis=mode==='ladder-wall'?{x:0,y:-1}:mode==='wedge-rod'?{x:1,y:0}:s.constraints[0]!.unit;
      const normal={x:-axis.y,y:axis.x},targetRate=2.5;
      const target={x:speed.origin!.x+.3*targetRate*axis.x+.42*normal.x,y:speed.origin!.y+.3*targetRate*axis.y+.42*normal.y};
      expect(speed.onDrag(target)).toEqual({driveSpeed:targetRate});
      const high={x:speed.origin!.x+.3*7*axis.x,y:speed.origin!.y+.3*7*axis.y};
      const low={x:speed.origin!.x-.3*2*axis.x,y:speed.origin!.y-.3*2*axis.y};
      expect(speed.onDrag(high)).toEqual({driveSpeed:5});
      expect(speed.onDrag(low)).toEqual({driveSpeed:0});
      expect(model.getControlHandles!(stepConstrainedVelocity(s,p,.001).nextState,p)).toHaveLength(0);
    }
  });
});
