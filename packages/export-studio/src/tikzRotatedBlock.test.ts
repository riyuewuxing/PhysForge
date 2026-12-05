import { describe, expect, it } from 'vitest';
import type { DiagramIR } from '@physforge/sim-sdk';
import { renderDiagramToTikz } from './tikzRenderer.js';

const block=(angleDeg?:number)=>renderDiagramToTikz({
  width:400,height:300,viewBox:{minX:-4,maxX:4,minY:-3,maxY:3},title:'Stock worksheet',
  primitives:[{kind:'block',cx:1,cy:2,width:4,height:2,angleDeg,label:'m'}],
} satisfies DiagramIR);

describe('TikZ rotated physical block geometry',()=>{
 it('rotates both signs around the physical center in y-up coordinates',()=>{
   expect(block(30)).toContain('(-0.232, 0.134) -- (3.232, 2.134) -- (2.232, 3.866) -- (-1.232, 1.866) -- cycle');
   expect(block(-30)).toContain('(-1.232, 2.134) -- (2.232, 0.134) -- (3.232, 1.866) -- (-0.232, 3.866) -- cycle');
   expect(block(-30)).toContain('\\node at (1, 2) {$m$}');
 });
 it('does not change upright, equivalent full turn, or invalid orientations',()=>{
   expect(block()).toContain('(-1, 1) rectangle (3, 3)');
   for (const a of [0,360,-720,Number.NaN,Number.POSITIVE_INFINITY])expect(block(a)).toBe(block());
 });
});
