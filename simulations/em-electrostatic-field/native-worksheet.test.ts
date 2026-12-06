import {describe,it,expect} from 'vitest';
import {emElectrostaticFieldPlugin} from './plugin.js';
import {electrostaticPresets} from './presets.js';
import {createInitialState,stepElectrostatic,solveThreePointUniformField,extractElectrostaticIsolines,type ElectrostaticParams} from './engine.js';
const base=electrostaticPresets[0]!.params as ElectrostaticParams;
describe('eight outstanding native teaching worksheets',()=>{
  for(const spec of electrostaticPresets.slice(1)){
    it(spec.id+' preserves live world coordinates and signed state',()=>{
      const p={...base,...spec.params},initial=createInitialState(p);
      const s=stepElectrostatic(initial,p,.6).nextState;
      const ir=emElectrostaticFieldPlugin.exportDiagramIR!(s,p);
      expect([ir.width,ir.height]).toEqual([960,680]);
      expect(ir.primitives.find(x=>x.kind==='circle'&&x.fill===true&&x.r===.05)).toMatchObject({cx:s.px,cy:s.py});
      expect(ir.primitives.find(x=>x.kind==='trajectory')).toMatchObject({points:s.trail});
      const texts=ir.primitives.filter(x=>x.kind==='text');
      expect(texts.every(x=>(x.svgFontSize??0)>=18)).toBe(true);
      expect(texts.some(x=>x.text.includes('t='+s.t.toFixed(5)))).toBe(true);
      if(p.mode!=='deflection-tube'){
        const key=(a:{x:number;y:number})=>a.x.toFixed(8)+','+a.y.toFixed(8);
        const edge=(a:{x:number;y:number},b:{x:number;y:number})=>[key(a),key(b)].sort().join('|');
        const expected=extractElectrostaticIsolines(p).flatMap(c=>c.segments.map(s=>edge(s.a,s.b))).sort();
        const paths=ir.primitives.filter(x=>x.kind==='polyline'&&x.dashed);
        const actual=paths.flatMap(x=>x.kind==='polyline'?x.points.slice(1).map((b,i)=>edge(x.points[i]!,b)):[]).sort();
        expect(actual).toEqual(expected);
        if(expected.length)expect(paths.some(x=>x.kind==='polyline'&&x.points.length>10)).toBe(true);
      }
      if(p.mode==='deflection-tube'){
        expect(ir.primitives.filter(x=>x.kind==='line'&&x.strokeWidth===3)).toEqual([-1,1].map(y=>({kind:'line',x1:-1,y1:y,x2:1,y2:y,strokeWidth:3})));
        expect(texts.some(x=>x.text.includes('板内 Eᵧ='+(p.uDeflectV/2).toFixed(3)))).toBe(true);
        if(s.tubePhase==='hit')expect(texts.some(x=>x.text.includes('首次触板'))).toBe(true);
      }
      if(p.mode==='uniform-three-point'){
        const sol=solveThreePointUniformField(p);
        expect(texts.some(x=>x.text.includes('Eₓ='+sol.Ex.toFixed(3)))).toBe(true);
        if(!sol.construction)expect(ir.primitives.filter(x=>x.kind==='arrow')).toHaveLength(0);
      }
    });
  }
  it('preserves prior signed opposite-charge and nonstock output dimensions',()=>{
    for(const p of [base,{...base,q1MicroC:2}]){
      const ir=emElectrostaticFieldPlugin.exportDiagramIR!(createInitialState(p),p);
      expect([ir.width,ir.height]).toEqual([720,440]);
    }
  });
});
