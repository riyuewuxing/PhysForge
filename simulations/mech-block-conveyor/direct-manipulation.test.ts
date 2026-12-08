import { describe, expect, it } from 'vitest';
import { visibleControlHandles } from '@physforge/sim-sdk';
import { degToRad } from '@physforge/physics-core';
import { createInitialState, stepBlockConveyor, type BlockConveyorParams } from './engine.js';
import { contactDiagram, world } from './diagram.js';
import { mechBlockConveyorPlugin } from './plugin.js';

const paramsFor=(systemMode:BlockConveyorParams['systemMode'],inclineDeg:number,blockInitialV:number,carrierV:number):BlockConveyorParams=>({
  systemMode,massBlock:2,massPlank:4,muBlockCarrier:.25,muGround:0,
  inclineDeg:systemMode==='conveyor'?inclineDeg:0,
  beltVelocity:systemMode==='conveyor'?carrierV:1,
  blockInitialV,plankInitialV:systemMode==='plank'?carrierV:0,
  externalForcePlank:0,carrierLengthM:0
});

describe('M05 direct initial velocity controls',()=>{
  it('separates block and material-surface inputs and uses the exact rendered arrow geometry',()=>{
    const model=mechBlockConveyorPlugin;
    for(const mode of ['conveyor','plank'] as const)for(const angle of [0,37]){
      const p=paramsFor(mode,angle,-1.5,2.5),s=createInitialState(p),handles=model.getControlHandles!(s,p);
      const carrier=handles.find(h=>h.id==='carrier-initial-velocity'),block=handles.find(h=>h.id==='block-initial-velocity');
      expect(handles).toHaveLength(2);expect(handles.every(h=>h.requiredLayer==='forceAndVelocity')).toBe(true);
      expect(visibleControlHandles(handles,new Set(['forceAndVelocity']))).toEqual(handles);
      expect(visibleControlHandles(handles,new Set())).toHaveLength(0);
      for(const h of handles){expect(h.onDrag({x:Number.NaN,y:0})).toEqual({});expect(h.onDrag({x:Number.POSITIVE_INFINITY,y:0})).toEqual({});}
      expect(carrier).toBeDefined();expect(block).toBeDefined();
      if(!carrier||!block)throw new Error('missing independent initial-velocity control');
      const depth=mode==='conveyor' ? 0.52 : 0.3,carrierN=-depth-0.62;
      const c0=world(p,s.xCarrier,carrierN),c1=world(p,s.xCarrier+.3*s.vCarrier,carrierN);
      const b0=world(p,s.xBlock,.63),b1=world(p,s.xBlock+.3*s.vBlock,.63);
      expect(carrier.origin).toEqual(c0);expect(carrier.position).toEqual(c1);
      expect(carrier.hitSegment).toEqual({from:c0,to:c1});
      expect(block.origin).toEqual(b0);expect(block.position).toEqual(b1);
      expect(block.hitSegment).toEqual({from:b0,to:b1});
      const arrows=contactDiagram(s,p).items.filter(x=>x.primitive.kind==='arrow').map(x=>x.primitive);
      const carrierArrow=arrows.find(x=>x.kind==='arrow'&&x.label?.startsWith('v₂='));
      const blockArrow=arrows.find(x=>x.kind==='arrow'&&x.label?.startsWith('v₁='));
      expect(blockArrow).toMatchObject({kind:'arrow',x1:b0.x,y1:b0.y,x2:b1.x,y2:b1.y});
      expect(carrierArrow).toMatchObject({kind:'arrow',x1:c0.x,y1:c0.y,x2:c1.x,y2:c1.y});
      const nextBlock=world(p,s.xBlock+.3*2.5,.63);
      expect(block.onDrag(nextBlock)).toEqual({blockInitialV:2.5});
      const nextCarrier=world(p,s.xCarrier+.3*3.5,carrierN);
      expect(carrier.onDrag(nextCarrier)).toEqual(mode==='conveyor'?{beltVelocity:3.5}:{plankInitialV:3.5});
      expect(block.onDrag(world(p,s.xBlock+.3*20,.63))).toEqual({blockInitialV:8});
      expect(carrier.onDrag(world(p,s.xCarrier-.3*20,carrierN))).toEqual(mode==='conveyor'?{beltVelocity:-6}:{plankInitialV:-4});
    }
  });

  it('keeps zero-speed inputs directly editable and removes both initial controls after motion starts',()=>{
    for(const mode of ['conveyor','plank'] as const){
      const p=paramsFor(mode,37,0,0),s=createInitialState(p),handles=mechBlockConveyorPlugin.getControlHandles!(s,p);
      expect(handles).toHaveLength(2);
      for(const h of handles){expect(h.showWhenIdle).toBe(true);expect(h.position).toEqual(h.origin);}
      expect(stepBlockConveyor(s,p,.01).nextState.t).toBeGreaterThan(0);
      expect(mechBlockConveyorPlugin.getControlHandles!(stepBlockConveyor(s,p,.01).nextState,p)).toHaveLength(0);
    }
  });

  it('projects a direct vector drag onto the belt tangent without contaminating its normal component',()=>{
    const p=paramsFor('conveyor',37,0,0),s=createInitialState(p),h=mechBlockConveyorPlugin.getControlHandles!(s,p).find(x=>x.id==='block-initial-velocity')!;
    const a=degToRad(p.inclineDeg),origin=h.origin!;
    const speed=2.5,normalOffset=.42;
    const point={x:origin.x+.3*speed*Math.cos(a)-normalOffset*Math.sin(a),y:origin.y+.3*speed*Math.sin(a)+normalOffset*Math.cos(a)};
    expect(h.onDrag(point)).toEqual({blockInitialV:speed});
  });
});
