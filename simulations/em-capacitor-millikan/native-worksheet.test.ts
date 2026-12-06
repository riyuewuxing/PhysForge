import {describe,it,expect} from 'vitest';
import {emCapacitorMillikanPlugin} from './plugin.js';
import {capacitorMillikanPresets} from './presets.js';
import {capacitorGeometry,computeCapacitorMetrics,createInitialState,stepCapacitorMillikan,type CapacitorMillikanParams} from './engine.js';
const base=capacitorMillikanPresets[0]!.params as CapacitorMillikanParams;
describe('six outstanding native teaching worksheets',()=>{
  for(const spec of capacitorMillikanPresets.slice(2)){
    it(spec.id+' retains exact electrode and marker geometry with signed state rails',()=>{
      const p={...base,...spec.params},g=capacitorGeometry(p),m=computeCapacitorMetrics(p),s0=createInitialState(p);
      const s=stepCapacitorMillikan(s0,p,.1).nextState;
      const ir=emCapacitorMillikanPlugin.exportDiagramIR!(s,p),items=ir.primitives;
      expect([ir.width,ir.height]).toEqual([960,680]);
      expect(items.filter(x=>x.kind==='line'&&x.strokeWidth===4)).toEqual([
        {kind:'line',x1:g.topLeft,y1:g.halfD,x2:g.topRight,y2:g.halfD,strokeWidth:4},
        {kind:'line',x1:-1.5,y1:-g.halfD,x2:1.5,y2:-g.halfD,strokeWidth:4}]);
      expect(items.find(x=>x.kind==='circle'&&!x.fill)).toMatchObject({cx:g.probeX,cy:-g.halfD+2*g.halfD*p.probeFracP});
      if(p.oilDropEnabled)expect(items.find(x=>x.kind==='circle'&&x.fill)).toMatchObject({cx:g.dropX,cy:-g.halfD+2*g.halfD*s.dropYFrac});
      const arrows=items.filter(x=>x.kind==='arrow');expect(arrows).toHaveLength(m.fieldEy===0?0:5);
      expect(arrows.every(a=>a.x1>g.left&&a.x1<g.right&&a.x1===a.x2&&Math.sign(a.y2-a.y1)===Math.sign(m.fieldEy))).toBe(true);
      const texts=items.filter(x=>x.kind==='text');expect(texts.every(x=>(x.svgFontSize??0)>=18)).toBe(true);
      expect(texts.some(x=>x.text.includes('Eᵧ='+m.fieldEy.toExponential(2)))).toBe(true);
      if(s.terminal)expect(texts.some(x=>x.text.includes(s.terminal==='top'?'首次触上板':'首次触下板'))).toBe(true);
    });
  }
  it('retains existing two signed stock comparison dimensions',()=>{
    for(const spec of capacitorMillikanPresets.slice(0,2)){
      const p={...base,...spec.params},ir=emCapacitorMillikanPlugin.exportDiagramIR!(createInitialState(p),p);
      expect([ir.width,ir.height]).toEqual([820,500]);
    }
  });
});
