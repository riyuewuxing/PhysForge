import {describe,it,expect} from 'vitest';
import {renderDiagramToSvg} from '../../packages/export-studio/src/svgRenderer.js';
import type {DiagramIR} from '@physforge/sim-sdk';
describe('native SVG optional attached label size',()=>{
 it('keeps default arrow/block SVG and geometry when not opted in',()=>{
 const ir:DiagramIR={width:720,height:460,viewBox:{minX:-3,minY:-2,maxX:3,maxY:2},title:'legacy',primitives:[
 {kind:'arrow',x1:0,y1:0,x2:1,y2:1,label:'v'},
 {kind:'block',cx:0,cy:0,width:1,height:1,label:'m'}]};
 const legacy=renderDiagramToSvg(ir);
 expect(legacy).toMatch(/font-size="13"[^>]*>v<\/text>/);
 expect(legacy).toMatch(/font-size="12"[^>]*>m<\/text>/);
 const enlarged=renderDiagramToSvg({...ir,primitives:ir.primitives.map(d=>d.kind==='arrow'||d.kind==='block'?{...d,svgLabelFontSize:16}:d)});
 expect(enlarged).toMatch(/font-size="16"[^>]*>v<\/text>/);
 expect(enlarged).toMatch(/font-size="16"[^>]*>m<\/text>/);
 expect(enlarged.replace(/<text[^>]*>[vm]<\/text>/g,'')).toBe(legacy.replace(/<text[^>]*>[vm]<\/text>/g,''));
 });
});
