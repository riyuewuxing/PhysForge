import { describe, expect, it } from 'vitest';
import { createInitialState, type SpringSepParams } from './engine.js';
import { springCoordinates, BLOCK_HEIGHT, BLOCK_WIDTH, springDiagram } from './diagram.js';
import { mechSpringSeparationPlugin } from './plugin.js';

describe('M08 classroom compression handle', () => {
  it.each([0, 15, 30, 45])('clears the block label at incline %s° and preserves physical compression', inclineDeg => {
    const p: SpringSepParams = {mass1:1,mass2:2,springK:30,inclineDeg,initialComp:1.2,externalForce:0};
    const s=createInitialState(p);
    const {point,t}=springCoordinates(p);
    const h=mechSpringSeparationPlugin.getControlHandles!(s,p)[0]!;
    // V4 attaches the grip to the actual painted left block face so it
    // can use surface/segment hits; it no longer floats above the block.
    const d=springDiagram(s,p);
    const block=d.items.find(v=>v.role==='block1'&&v.primitive.kind==='polyline')?.primitive;
    const ink=d.items.find(v=>v.primitive.kind==='text'&&v.primitive.text==='m₁')?.primitive;
    if(block?.kind!=='polyline'||ink?.kind!=='text')throw new Error('missing authored block and mass caption');
    const bottom=block.points[0]!,top=block.points[3]!;
    expect(h.hitSegment).toEqual({from:bottom,to:top});
    expect(h.position.x).toBeCloseTo((bottom.x+top.x)/2,12);
    expect(h.position.y).toBeCloseTo((bottom.y+top.y)/2,12);
    expect(Math.hypot(top.x-bottom.x,top.y-bottom.y)).toBeCloseTo(BLOCK_HEIGHT,12);
    expect(Math.hypot(h.position.x-ink.x,h.position.y-ink.y)).toBeCloseTo(BLOCK_WIDTH/2,12);
    expect(h.onDrag(bottom)).toEqual({initialComp:1.2});
    expect(h.onDrag(top)).toEqual({initialComp:1.2});
    expect(h.onDrag(h.position)).toEqual({initialComp:1.2});
    expect(h.onDrag({x:h.position.x+.4*t.x,y:h.position.y+.4*t.y})).toEqual({initialComp:.8});
    expect(h.onDrag(point(-3,BLOCK_HEIGHT/2))).toEqual({initialComp:1.8});
    expect(h.onDrag(point(1,BLOCK_HEIGHT/2))).toEqual({initialComp:0});
    const b=d.bounds;
    expect(h.position.x).toBeGreaterThan(b.minX);
    expect(h.position.x).toBeLessThan(b.maxX);
    expect(h.position.y).toBeGreaterThan(b.minY);
    expect(h.position.y).toBeLessThan(b.maxY);
  });
});
