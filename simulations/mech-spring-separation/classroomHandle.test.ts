import { describe, expect, it } from 'vitest';
import { createInitialState, type SpringSepParams } from './engine.js';
import { springCoordinates, BLOCK_HEIGHT, springDiagram } from './diagram.js';
import { mechSpringSeparationPlugin } from './plugin.js';

describe('M08 classroom compression handle', () => {
  it.each([0, 15, 30, 45])('clears the block label at incline %s° and preserves physical compression', inclineDeg => {
    const p: SpringSepParams = {mass1:1,mass2:2,springK:30,inclineDeg,initialComp:1.2,externalForce:0};
    const s=createInitialState(p);
    const {point,t}=springCoordinates(p);
    const h=mechSpringSeparationPlugin.getControlHandles!(s,p)[0]!;
    const blockTop=point(s.s1,BLOCK_HEIGHT);
    expect(h.position).toEqual(point(s.s1,BLOCK_HEIGHT+.16));
    expect(Math.hypot(h.position.x-blockTop.x,h.position.y-blockTop.y)).toBeCloseTo(.16,12);
    expect(h.onDrag(h.position)).toEqual({initialComp:1.2});
    expect(h.onDrag({x:h.position.x+.4*t.x,y:h.position.y+.4*t.y})).toEqual({initialComp:.8});
    expect(h.onDrag(point(-3,BLOCK_HEIGHT+.16))).toEqual({initialComp:1.8});
    expect(h.onDrag(point(1,BLOCK_HEIGHT+.16))).toEqual({initialComp:0});
    const b=springDiagram(s,p).bounds;
    expect(h.position.x).toBeGreaterThan(b.minX);
    expect(h.position.x).toBeLessThan(b.maxX);
    expect(h.position.y).toBeGreaterThan(b.minY);
    expect(h.position.y).toBeLessThan(b.maxY);
  });
});
