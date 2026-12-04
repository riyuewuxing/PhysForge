import { describe, expect, it } from 'vitest';
import { createWorldMapper, resolveInitialCameraTransform, resolvePluginParams, type Viewport } from '@physforge/sim-sdk';
import { inductionDiagramGeometry } from './diagramGeometry.js';
import { createInitialState, stepInduction, type InductionParams } from './engine.js';
import { inductionSegmentBox, placeInductionLabels } from './labelLayout.js';
import { emInductionDoubleRodPlugin as plugin } from './plugin.js';
import { fitInductionViewport, inductionBoundsFit, inductionCapacitorWindowLabels } from './viewport.js';
import { inductionFieldLabel, inductionFixedLabelSizes } from './visualStyle.js';

const scoped=['single-rod-capacitor','single-rod-ideal-cap-constant-force'];
const resolved=(id:string)=>resolvePluginParams(plugin.paramSchema,plugin.presets.find(p=>p.id===id)!.params);
const stateAt=(p:InductionParams,steps:number)=>{
  let state=createInitialState(p);
  for(let i=0;i<steps;i++)state=stepInduction(state,p,1/240).nextState;
  return state;
};
const base=(p:InductionParams,width:number,height:number,dpr:number):Viewport=>
  ({width,height,dpr,...resolveInitialCameraTransform(plugin,p,width,height)});

describe('E04 capacitor schematic window and ground-position distinction',()=>{
  it('discloses only the two capacitor presets, still matching the topology after an edit',()=>{
    for(const preset of plugin.presets){
      const p=resolved(preset.id),s=createInitialState(p),v=base(p,1024,576,1);
      const annotation=inductionCapacitorWindowLabels(s,p,v);
      if(scoped.includes(preset.id)){
        const labels=annotation!.labels;
        expect(labels.map(n=>n.id)).toEqual(['capacitor-schematic-window','capacitor-ground-position']);
        expect(labels[0]!.text).toBe('移动示意窗 · 图上定点不等于停杆');
        expect(labels[1]!.text).toBe('地面系沿轨 x₁ = 1.00 m');
        const edited={...p,capacitance:p.capacitance+.05,externalForce:p.externalForce+.2};
        expect(inductionCapacitorWindowLabels(createInitialState(edited),edited,v)!.labels).toHaveLength(2);
      }else expect(annotation).toBeNull();
    }
  });

  it('puts the increasing physical position in the label after the rod becomes fixed in the drawing',()=>{
    for(const id of scoped){
      const p=resolved(id),v=base(p,1024,576,1),start=stateAt(p,24),a=stateAt(p,240),b=stateAt(p,480);
      expect(start.x1).toBeLessThan(1.6);
      expect(a.x1).toBeGreaterThan(1.6);
      expect(b.x1).toBeGreaterThan(a.x1);
      expect(inductionDiagramGeometry(a,p).rod1.start.x).toBeCloseTo(.4,10);
      expect(inductionDiagramGeometry(b,p).rod1.start.x).toBeCloseTo(.4,10);
      const independent=(t:number)=>p.resistorR===0?1+t*t:1+2*t+.25*(1-Math.exp(-8*t));
      for(const s of [start,a,b]){
        const expected=independent(s.t);
        expect(s.x1).toBeCloseTo(expected,7);
        expect(inductionCapacitorWindowLabels(s,p,v)!.labels[1]!.text).toBe(`地面系沿轨 x₁ = ${expected.toFixed(2)} m`);
      }
    }
    const p=resolved(scoped[0]!);
    expect(inductionCapacitorWindowLabels({x1:NaN},p,base(p,1024,576,1))!.labels[1]!.text).toBe('地面系沿轨 x₁ = —');
  });

  it('reserves compact, 1024/DPR2 and UHD label ink without hiding the apparatus',()=>{
    const fixtures=[
      {width:684,height:250,dpr:1,right:658,top:28,bottom:222,font:14},
      {width:976,height:528,dpr:2,right:675,top:28,bottom:350,font:14},
      {width:1024,height:576,dpr:2,right:665,top:90,bottom:490,font:14},
      {width:3744,height:2044,dpr:1,right:3050,top:28,bottom:1630,font:22},
      {width:3840,height:2160,dpr:1,right:2880,top:90,bottom:1980,font:22}
    ];
    // A conservative static text measure, not a font raster acceptance.
    const measure=(text:string,font:string)=>{
      const px=Number(font.match(/(\d+)px/)?.[1]);
      return [...text].reduce((w,ch)=>w+(ch.charCodeAt(0)>255?px:.75*px),0);
    };
    for(const id of scoped){
      const p=resolved(id);
      for(const n of [0,48,186,480]){
        const s=stateAt(p,n),g=inductionDiagramGeometry(s,p);
        for(const {width,height,dpr,right,top,bottom,font} of fixtures){
          const safe={left:30,right,top,bottom};
          const v=fitInductionViewport(s,p,base(p,width,height,dpr),safe);
          expect(v).not.toBeNull();
          expect(inductionBoundsFit(s,p,v!,safe)).toBe(true);
          const m=createWorldMapper(v!);
          const {fieldY,labels:notes}=inductionCapacitorWindowLabels(s,p,v!)!;
          expect(notes.map(note=>note.fontPx)).toEqual([font,font]);
          const field={id:'magnetic-field-label',x:m.toX(0),y:fieldY,
            text:inductionFieldLabel(p.magneticB),color:'#475569',font:`600 ${inductionFixedLabelSizes(width,height).field}px system-ui`};
          // Same conservative rails / rod-cap obstacles as the actual painter.
          const obstacles=g.rails.map(seg=>inductionSegmentBox(m.toX(seg.start.x),m.toY(seg.start.y),m.toX(seg.end.x),m.toY(seg.end.y),7));
          const rodX=m.toX(g.x1),railTop=m.toY(p.railWidth/2),railBottom=m.toY(-p.railWidth/2);
          obstacles.push(inductionSegmentBox(rodX-7,railTop-12,rodX+7,railBottom+12,3));
          const painted=placeInductionLabels(
            [field,...notes.map(({fontPx,...l})=>({...l,color:'#475569',font:`600 ${fontPx}px system-ui`}))],obstacles,safe,measure);
          expect(painted.slice(1).map(item=>[item.x,item.y])).toEqual(notes.map(note=>[note.x,note.y]));
          expect(painted[1]!.box.bottom).toBeLessThan(painted[0]!.box.top);
          expect(painted[0]!.box.bottom).toBeLessThan(painted[2]!.box.top);
          expect(painted[2]!.box.bottom).toBeLessThan(railTop-15);
          for(const {box} of painted){
            expect(box.left).toBeGreaterThanOrEqual(safe.left);
            expect(box.right).toBeLessThanOrEqual(safe.right);
            expect(box.top).toBeGreaterThanOrEqual(safe.top);
            expect(box.bottom).toBeLessThanOrEqual(safe.bottom);
          }
          for(const segment of [g.rod1,...g.rails])for(const point of [segment.start,segment.end]){
            const pixel=m.toScreen(point.x,point.y);
            expect(pixel.x).toBeGreaterThan(safe.left);
            expect(pixel.x).toBeLessThan(safe.right);
            expect(pixel.y).toBeGreaterThan(safe.top);
            expect(pixel.y).toBeLessThan(safe.bottom);
          }
        }
      }
    }
  });
});
