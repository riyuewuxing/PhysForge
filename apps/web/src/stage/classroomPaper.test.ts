import { describe,it,expect } from 'vitest';
import { resolvePluginParams, type DiagramIR } from '@physforge/sim-sdk';
import { renderDiagramToSvg,renderDiagramToTikz } from '@physforge/export-studio';
import { emInductionDoubleRodPlugin as rods } from '../../../../simulations/em-induction-double-rod/plugin.js';
import { createInitialState as rodState,type InductionParams } from '../../../../simulations/em-induction-double-rod/engine.js';
import { inductionFieldPoints } from '../../../../simulations/em-induction-double-rod/diagramGeometry.js';
import { mechFreeSandboxPlugin as tray } from '../../../../simulations/mech-free-sandbox/plugin.js';
import { createInitialState as trayState,type SandboxParams } from '../../../../simulations/mech-free-sandbox/engine.js';

const names=(sheet:DiagramIR)=>sheet.primitives.flatMap(p=>p.kind==='text'||p.kind==='mathLabel'?[p.text]:[]);
describe('paper projection, not a different physical state',()=>{
  for(const preset of rods.presets)it(preset.id+' prints the actual field sign without touching stock inputs',()=>{
    const base=resolvePluginParams<InductionParams>(rods.paramSchema,preset.params);
    for(const B of [base.magneticB,-base.magneticB,0]){
      const p={...base,magneticB:B};
      const state=rodState(p),before=JSON.stringify(state);
      const paper=rods.exportDiagramIR!(state,p,{monochrome:true});
      const glyphs=paper.primitives.filter(d=>d.kind==='fieldMarker');
      expect(glyphs).toHaveLength(inductionFieldPoints(p).length);
      expect(glyphs.length>0).toBe(B!==0);
      const svg=renderDiagramToSvg(paper,{monochrome:true});
      expect(svg).not.toContain('r="0.035"');
      expect(names(paper).length).toBeGreaterThan(0);
      expect(renderDiagramToTikz(paper)).toContain('tikzpicture');
      for(const g of glyphs){
        expect(g.symbol).toBe(B>0?'cross':'dot');
        expect(g.radius).toBe(6.5);
      }
      expect(JSON.stringify(state)).toBe(before);
    }
  });
  it('does not overprint a moving post or move it out of the field',()=>{
    const p=resolvePluginParams<InductionParams>(rods.paramSchema,rods.presets[0]!.params);
    for(let i=0;i<41;i++){
      const state={...rodState(p),x1:1.2+i*.01,x2:.6-i*.01};
      const raw=rods.exportDiagramIR!(state,p),paper=rods.exportDiagramIR!(state,p,{monochrome:true});
      const lines=(d:DiagramIR)=>d.primitives.filter(x=>x.kind==='line'||x.kind==='arrow');
      expect(lines(paper)).toEqual(lines(raw));
      const b=paper.viewBox,k=Math.min(664/(b.maxX-b.minX),324/(b.maxY-b.minY));
      const points=paper.primitives.filter(x=>x.kind==='fieldMarker');
      expect(points).toHaveLength(21);
      for(const x of points){
        for(const rod of [state.x1-1.2,state.x2-1.2])expect(Math.abs(rod-x.x)*k).toBeGreaterThan(10.9);
      }
    }
  });
  it('links the four-ball paper key to the same right-edge and free-flight readings',()=>{
    const p=resolvePluginParams<SandboxParams>(tray.paramSchema,{scenario:'newtons-cradle'});
    const s=trayState(p);
    try{
      for(const [x,vy,stage] of [[1,0,'未过轨端'],[5.1,-.4,'中心已过轨端'],[8.4,-11.06,'已越过轨端']] as const){
        const snapshot={...s,t:3,bodies:s.bodies.map(b=>b.id==='c3'?{...b,x,vy,y:x>6?-7:b.y}:b)};
        const sheet=tray.exportDiagramIR!(snapshot,p,{monochrome:true});
        expect(sheet.primitives.filter(d=>d.kind==='circle')).toHaveLength(4);
        expect(names(sheet)).toHaveLength(2);
        expect(names(sheet)[0]).toContain(stage);
        expect(names(sheet)[1]).toContain('vy = '+vy.toFixed(2));
        expect(renderDiagramToSvg(sheet,{monochrome:true})).toContain('3.000 s');
        expect(renderDiagramToTikz(sheet)).toContain(stage);
      }
    }finally{tray.engine.disposeState?.(s);}
  });
});
