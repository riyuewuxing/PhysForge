import { describe, expect, it } from 'vitest';
import { CLASSROOM_GRAVITY } from '@physforge/physics-core';
import { visibleControlHandles } from '@physforge/sim-sdk';
import { createInitialState, computeObservables, stepSpringSeparation, type SpringSepParams } from './engine.js';
import { BLOCK_HEIGHT, BLOCK_WIDTH, springCoordinates, springDiagram } from './diagram.js';
import { mechSpringSeparationPlugin } from './plugin.js';

const base:SpringSepParams={mass1:1,mass2:2,springK:40,inclineDeg:30,initialComp:1.2,externalForce:0};

describe('M08 direct independent apparatus geometry controls',()=>{
  it('drags the actual spring-to-block face while preserving the one-sided contact-force solution',()=>{
    const p=base,s=createInitialState(p),{point,t}=springCoordinates(p);
    const handle=mechSpringSeparationPlugin.getControlHandles!(s,p).find(h=>h.id==='initial-compression');
    expect(handle).toBeDefined();
    if(!handle)throw new Error('missing compression handle');
    const faceS=s.s1-BLOCK_WIDTH/2;
    expect(handle.position).toEqual(point(faceS,BLOCK_HEIGHT/2));
    expect(handle.hitSegment).toEqual({from:point(faceS,0),to:point(faceS,BLOCK_HEIGHT)});
    expect(handle.requiredLayer).toBeUndefined();
    expect(visibleControlHandles([handle],new Set<string>())).toEqual([handle]);

    const nextComp=.8,target=point(-nextComp-BLOCK_WIDTH/2,BLOCK_HEIGHT/2);
    const patch=handle.onDrag(target);
    expect(patch).toEqual({initialComp:nextComp});
    expect(handle.onDrag({x:Number.NaN,y:0})).toEqual({});
    expect(handle.onDrag({x:Number.MAX_VALUE,y:Number.MAX_VALUE})).toEqual({});
    expect(handle.onDrag(point(-BLOCK_WIDTH/2,BLOCK_HEIGHT/2))).toEqual({initialComp:0});
    expect(handle.onDrag(point(-2-BLOCK_WIDTH/2,BLOCK_HEIGHT/2))).toEqual({initialComp:1.8});

    const changed={...p,...patch},state=createInitialState(changed),obs=computeObservables(state,changed);
    const expectedContact=(changed.mass2*changed.springK*changed.initialComp-changed.mass1*changed.externalForce)/(changed.mass1+changed.mass2);
    const expectedSharedAccel=changed.springK*changed.initialComp/(changed.mass1+changed.mass2)-CLASSROOM_GRAVITY*Math.sin(changed.inclineDeg*Math.PI/180);
    expect(state.normalForceN).toBeCloseTo(expectedContact,12);
    expect(obs.a1).toBeCloseTo(expectedSharedAccel,12);
    expect(obs.a2).toBeCloseTo(expectedSharedAccel,12);
    expect(mechSpringSeparationPlugin.getControlHandles!(stepSpringSeparation(s,p,.01).nextState,p)).toHaveLength(0);
    expect(t.x).toBeCloseTo(Math.cos(Math.PI/6),12);
  });

  it('maps the rendered incline surface direction without dragging a computed trajectory or outcome',()=>{
    const p=base,s=createInitialState(p),surface=springDiagram(s,p).items.find(item=>item.role==='surface'&&item.primitive.kind==='line')?.primitive;
    expect(surface?.kind).toBe('line');
    const handle=mechSpringSeparationPlugin.getControlHandles!(s,p).find(h=>h.id==='incline-angle');
    expect(handle).toBeDefined();
    if(!handle||surface?.kind!=='line')throw new Error('missing surface angle handle');
    expect(handle.requiredLayer).toBe('spring');
    expect(visibleControlHandles([handle],new Set(['spring']))).toEqual([handle]);
    expect(visibleControlHandles([handle],new Set<string>())).toHaveLength(0);
    expect(handle.position).toEqual({x:surface.x2,y:surface.y2});
    const r=Math.hypot(surface.x2,surface.y2),angle=20*Math.PI/180;
    expect(handle.onDrag({x:r*Math.cos(angle),y:r*Math.sin(angle)})).toEqual({inclineDeg:20});
    expect(handle.onDrag({x:0,y:0})).toEqual({});
    expect(handle.onDrag({x:r,y:0})).toEqual({inclineDeg:0});
    expect(handle.onDrag({x:Number.NaN,y:1})).toEqual({});
    expect(handle.onDrag({x:Number.MAX_VALUE,y:Number.MAX_VALUE})).toEqual({});
    expect(handle.onDrag({x:r*Math.cos(60*Math.PI/180),y:r*Math.sin(60*Math.PI/180)})).toEqual({inclineDeg:45});
  });
});
