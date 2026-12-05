import {describe,it,expect} from 'vitest';
import {verticalVelocityGlyph} from './velocityGlyph.js';
describe('M06 short velocity display semantics',()=>{
  it('does not invent a direction at zero velocity',()=>{
    expect(verticalVelocityGlyph({x:3,y:4},{x:3,y:4},7,1)).toBeNull();
  });
  it('preserves exact proportional endpoints for a visible vector',()=>{
    const a={x:4,y:7},b={x:40,y:50};
    expect(verticalVelocityGlyph(a,b,7,1)).toEqual({start:a,end:b,directionOnly:false,label:'v'});
  });
  it('explicitly marks the non-proportional direction outside the point marker in every quadrant',()=>{
    for(const mark of [1,1.56])for(const angle of [0,.3,Math.PI/2,Math.PI,4,5.8]){
      const a={x:30,y:40},b={x:a.x+.001*Math.cos(angle),y:a.y+.001*Math.sin(angle)};
      const glyph=verticalVelocityGlyph(a,b,8,mark)!;
      expect(glyph.directionOnly).toBe(true);expect(glyph.label).toContain('非比例');
      expect(Math.hypot(glyph.start.x-a.x,glyph.start.y-a.y)).toBeCloseTo(8+3*mark,8);
      expect(Math.hypot(glyph.end.x-glyph.start.x,glyph.end.y-glyph.start.y)).toBeCloseTo(22*mark,8);
      expect((glyph.end.x-glyph.start.x)*Math.sin(angle)-(glyph.end.y-glyph.start.y)*Math.cos(angle)).toBeCloseTo(0,8);
      expect((glyph.end.x-glyph.start.x)*Math.cos(angle)+(glyph.end.y-glyph.start.y)*Math.sin(angle)).toBeGreaterThan(0);
    }
  });
});
