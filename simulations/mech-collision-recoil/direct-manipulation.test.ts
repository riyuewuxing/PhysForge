import { describe, expect, it } from 'vitest';
import { visibleControlHandles } from '@physforge/sim-sdk';
import {
  computeObservables,
  createInitialState,
  sphereTimeOfImpact,
  stepCollisionRecoil,
  type CollisionRecoilParams
} from './engine.js';
import { collisionDiagram, collisionDirectControlGeometry } from './diagram.js';
import { mechCollisionRecoilPlugin } from './plugin.js';

const oblique:CollisionRecoilParams={
  mode:'collision-2d-oblique',mass1:2,mass2:2,v10:4,v20:0,restitutionE:1,
  impactParamB:.36,radius1:.3,radius2:.3,dragForceF:8,blockLength:2
};
const oneD:CollisionRecoilParams={
  mode:'collision-1d',mass1:4,mass2:1,v10:3,v20:0,restitutionE:1,
  impactParamB:0,radius1:.35,radius2:.25,dragForceF:8,blockLength:2
};

describe('M09 direct interaction handles for safe classroom sphere modes',()=>{
  it('maps the initial 2D velocity vector and the real signed impact offset without editing outcomes',()=>{
    const s=createInitialState(oblique),geometry=collisionDirectControlGeometry(s,oblique);
    expect(geometry).not.toBeNull();
    if(!geometry)throw new Error('missing 2D input geometry');
    const handles=mechCollisionRecoilPlugin.getControlHandles!(s,oblique);
    expect(handles.map(h=>h.id)).toEqual(['initial-v10','restitution-e','impact-b']);
    const v10=handles.find(h=>h.id==='initial-v10');
    const e=handles.find(h=>h.id==='restitution-e');
    const b=handles.find(h=>h.id==='impact-b');
    expect(v10&&e&&b).toBeDefined();
    if(!v10||!e||!b)throw new Error('missing 2D independent input handle');
    expect(v10.handleKind).toBe('vector');
    expect(v10.requiredLayer).toBe('construction');
    expect(visibleControlHandles([v10],new Set(['construction']))).toEqual([v10]);
    expect(visibleControlHandles([v10],new Set<string>())).toHaveLength(0);
    expect(v10.origin).toEqual(geometry.v10Start);
    expect(v10.position).toEqual(geometry.v10Tip);
    expect(v10.hitSegment).toEqual({from:geometry.v10Start,to:geometry.v10RangeEnd});

    const faster=v10.onDrag({x:geometry.v10Start.x+6.5*.08,y:geometry.v10Start.y});
    expect(faster).toEqual({v10:6.5});
    expect(v10.onDrag({x:geometry.v10Start.x-.25,y:geometry.v10Start.y})).toEqual({v10:0});
    expect(v10.onDrag({x:geometry.v10Start.x+.8,y:geometry.v10Start.y})).toEqual({v10:10});
    expect(v10.onDrag({x:Number.NaN,y:geometry.v10Start.y})).toEqual({});
    expect(v10.onDrag({x:Number.MAX_VALUE,y:geometry.v10Start.y})).toEqual({});
    const changedV={...oblique,...faster},initialV=createInitialState(changedV);
    expect(initialV.vx1).toBe(6.5);
    expect(initialV.vy1).toBe(0);
    expect(initialV.y1).toBe(oblique.impactParamB);
    expect(initialV.pInitX).toBe(13);
    expect(initialV.pInitY).toBe(0);

    expect(b.handleKind).toBe('point');
    expect(b.requiredLayer).toBe('bodies');
    expect(visibleControlHandles([b],new Set(['bodies']))).toEqual([b]);
    expect(visibleControlHandles([b],new Set<string>())).toHaveLength(0);
    expect(b.position).toEqual({x:s.x1,y:s.y1});
    const shifted=b.onDrag({x:s.x1,y:.52});
    expect(shifted).toEqual({impactParamB:.52});
    expect(b.onDrag({x:s.x1,y:-1.2})).toEqual({impactParamB:-1.2});
    expect(b.onDrag({x:s.x1,y:1.4})).toEqual({impactParamB:1.2});
    expect(b.onDrag({x:Number.NaN,y:.52})).toEqual({});
    expect(b.onDrag({x:s.x1,y:Number.POSITIVE_INFINITY})).toEqual({});
    expect(b.onDrag({x:s.x1,y:Number.MAX_VALUE})).toEqual({});
    const negativeB={...oblique,...b.onDrag({x:s.x1,y:-.52})};
    expect(createInitialState(negativeB).y1).toBe(-.52);
    const changedB={...oblique,...shifted},initialB=createInitialState(changedB);
    expect(initialB.y1).toBe(.52);
    const expectedTime=(2.6-Math.sqrt((.6-.52)*(.6+.52)))/4;
    expect(sphereTimeOfImpact(initialB,changedB)).toBeCloseTo(expectedTime,12);
    expect(sphereTimeOfImpact(createInitialState({...oblique,impactParamB:.60}),{...oblique,impactParamB:.60})).toBeNull();
    expect(sphereTimeOfImpact(createInitialState({...oblique,impactParamB:.66}),{...oblique,impactParamB:.66})).toBeNull();

    expect(e.requiredLayer).toBe('construction');
    expect(visibleControlHandles([e],new Set(['construction']))).toEqual([e]);
    expect(visibleControlHandles([e],new Set<string>())).toHaveLength(0);
    expect(e.position).toEqual(geometry.restitutionTip);
    expect(e.onDrag({x:geometry.restitutionStart.x+.4,y:geometry.restitutionStart.y})).toEqual({restitutionE:.5});
    expect(e.onDrag({x:geometry.restitutionStart.x,y:geometry.restitutionStart.y})).toEqual({restitutionE:0});
    expect(e.onDrag({x:geometry.restitutionEnd.x,y:geometry.restitutionEnd.y})).toEqual({restitutionE:1});
    expect(e.onDrag({x:Number.NaN,y:0})).toEqual({});
    expect(e.onDrag({x:Number.MAX_VALUE,y:0})).toEqual({});

    const inputOnly=collisionDiagram(s,oblique).items.filter(item=>item.role==='directInput');
    expect(inputOnly.length).toBeGreaterThan(0);
    expect(inputOnly.every(item=>item.layer==='construction')).toBe(true);
    expect(collisionDiagram(stepCollisionRecoil(s,oblique,.01).nextState,oblique).items.some(item=>item.role==='directInput')).toBe(false);
    expect(mechCollisionRecoilPlugin.getControlHandles!(stepCollisionRecoil(s,oblique,.01).nextState,oblique)).toHaveLength(0);
  });

  it('maps the 1D signed second-body vector and restitution coefficient, then checks independent collision outputs',()=>{
    const s=createInitialState(oneD),geometry=collisionDirectControlGeometry(s,oneD);
    expect(geometry).not.toBeNull();
    if(!geometry||!geometry.v20Start||!geometry.v20Min||!geometry.v20Max)throw new Error('missing 1D direct input geometry');
    const handles=mechCollisionRecoilPlugin.getControlHandles!(s,oneD);
    expect(handles.map(h=>h.id)).toEqual(['initial-v10','restitution-e','initial-v20']);
    const e=handles.find(h=>h.id==='restitution-e');
    const v20=handles.find(h=>h.id==='initial-v20');
    if(!e||!v20)throw new Error('missing 1D input handle');
    expect(v20.requiredLayer).toBe('construction');
    expect(visibleControlHandles([v20],new Set(['construction']))).toEqual([v20]);
    expect(visibleControlHandles([v20],new Set<string>())).toHaveLength(0);
    expect(v20.onDrag({x:geometry.v20Start.x-.2,y:geometry.v20Start.y})).toEqual({v20:-2.5});
    expect(v20.onDrag({x:geometry.v20Start.x+.4,y:geometry.v20Start.y})).toEqual({v20:5});
    expect(v20.onDrag({x:geometry.v20Start.x-.4,y:geometry.v20Start.y})).toEqual({v20:-5});
    expect(v20.onDrag({x:Number.NaN,y:geometry.v20Start.y})).toEqual({});
    expect(v20.onDrag({x:Number.MAX_VALUE,y:geometry.v20Start.y})).toEqual({});
    expect(createInitialState({...oneD,...v20.onDrag({x:geometry.v20Start.x-.2,y:geometry.v20Start.y})}).vx2).toBe(-2.5);

    const ePatch=e.onDrag({x:geometry.restitutionStart.x+.4,y:geometry.restitutionStart.y});
    expect(ePatch).toEqual({restitutionE:.5});
    const changed={...oneD,...ePatch},post=stepCollisionRecoil(createInitialState(changed),changed,1).nextState;
    expect(post.collided).toBe(true);
    if(!post.impact)throw new Error('expected the 1D sphere impact');
    expect(post.impact.t).toBeCloseTo(2/3,12);
    expect(post.impact.impulse).toBeCloseTo(3.6,12);
    expect(post.impact.after1.x).toBeCloseTo(2.1,12);
    expect(post.impact.after2.x).toBeCloseTo(3.6,12);
    const observed=computeObservables(post,changed);
    expect(observed.px).toBeCloseTo(12,12);
    expect(observed.momentumResidual).toBeCloseTo(0,12);
    expect(observed.energyResidual).toBeCloseTo(0,12);
    expect(observed.heatLostJ).toBeCloseTo(2.7,12);
    expect(mechCollisionRecoilPlugin.getControlHandles!(post,changed)).toHaveLength(0);
  });
});
