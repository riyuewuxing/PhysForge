import type { Viewport } from '@physforge/sim-sdk';
import { describe, expect, it } from 'vitest';
import { capacitorGeometry, computeCapacitorMetrics, createInitialState, type CapacitorMillikanParams } from './engine.js';
import { capacitorBoundsFit, capacitorLayout, fitCapacitorViewport, isClosedVoltageStudy } from './layout.js';
import { emCapacitorMillikanPlugin } from './plugin.js';
import { capacitorMillikanPresets } from './presets.js';

const preset=(id:string)=>capacitorMillikanPresets.find(x=>x.id===id)!.params;
const stock=preset('closed-switch-const-u') as CapacitorMillikanParams;
const unrelated={...stock,...preset('capacitor-reversed-polarity')};
const viewport=(width:number,height:number):Viewport=>({width,height,dpr:1,scale:1,offsetX:0,offsetY:0});
const layers=new Set(['plates','electrometer','oilDrop']);
describe('closed constant-voltage distance-study presentation',()=>{
  it('keeps compact ink, raises 4K minimums and reserves clear rows within actual layout bounds',()=>{
    expect(isClosedVoltageStudy({...stock,distanceMm:12})).toBe(true);
    expect(isClosedVoltageStudy({...stock,distanceMm:24})).toBe(true);
    expect(isClosedVoltageStudy({...stock,areaRatioS:.6})).toBe(false);
    expect(isClosedVoltageStudy(unrelated)).toBe(false);
    expect(isClosedVoltageStudy({...stock,...preset('open-switch-distance-invariant')})).toBe(false);
    const p={...stock,distanceMm:24}, s=createInitialState(p);
    for(const v of [viewport(976,528),viewport(1024,576),viewport(2496,1376)]) {
      const l=capacitorLayout(s,p,v,layers);
      expect(l.labels.every(x=>x.font.includes('13px'))).toBe(true);
      expect(l.meterValueFont).toBe('bold 12px monospace');
    }
    for(const [v,pixels] of [[viewport(3744,2044),21],[viewport(3840,2160),22]] as const) {
      const safe={left:30,right:v.width-480,top:100,bottom:v.height-120};
      const fit=fitCapacitorViewport(p,v,safe)!;
      expect(fit).not.toBeNull();
      expect(capacitorBoundsFit(s,p,fit,safe)).toBe(true);
      const l=capacitorLayout(s,p,fit,layers), b=(n:string)=>l.boxes.find(q=>q.id===n)!;
      expect(l.labels.every(x=>x.font.includes(pixels+'px'))).toBe(true);
      expect(l.meterValueFont).toBe('bold '+(pixels-1)+'px monospace');
      expect(l.glyphFont).toBe('bold '+(pixels-1)+'px sans-serif');
      expect(b('overlap').top-b('probe').bottom).toBeGreaterThan(1.9);
      expect(b('top-potential').top-b('overlap').bottom).toBeGreaterThan(1.9);
      expect(b('top-plate').top-b('top-potential').bottom).toBeGreaterThan(2.9);
      expect(b('bottom-potential').top-b('bottom-plate').bottom).toBeGreaterThan(2.9);
      expect(b('field-label').top-b('bottom-potential').bottom).toBeGreaterThan(1.9);
      expect(b('mode').top-b('meter-title').bottom).toBeGreaterThan(1.9);
      const other=capacitorLayout(createInitialState(unrelated),unrelated,v,layers);
      expect(other.labels.every(x=>x.font.includes('13px'))).toBe(true);
      expect(other.meterValueFont).toBe('bold 12px monospace');
    }
  });
  it('centers the actual P caption in this fixed-area closed worksheet without moving P, field or dielectric',()=>{
    const p={...stock,distanceMm:12},g=capacitorGeometry(p);
    const print=(q:CapacitorMillikanParams)=>emCapacitorMillikanPlugin.exportDiagramIR!(createInitialState(q),q).primitives;
    const nodes=print(p), pt=nodes.find(t=>t.kind==='text'&&t.text==='P 100.0 V');
    expect(pt).toMatchObject({x:g.probeX,y:.15,align:'middle'});
    expect(nodes.filter(t=>t.kind==='circle')).toEqual([{kind:'circle',cx:g.probeX,cy:0,r:.035,fill:true}]);
    expect(nodes.filter(t=>t.kind==='rect')).toEqual([{kind:'rect',x:g.left,y:-g.halfD,width:g.right-g.left,height:2*g.halfD,hatch:true}]);
    const field=nodes.filter(t=>t.kind==='arrow');
    expect(field).toHaveLength(5);
    expect(field.every(t=>t.y1>t.y2&&t.x1===t.x2)).toBe(true);
    expect(g.probeX).toBeGreaterThan(field[0]!.x1);
    expect(g.probeX).toBeLessThan(field[1]!.x1);
    const notStock={...p,areaRatioS:.6};
    expect(print(notStock).find(t=>t.kind==='text'&&t.text.startsWith('P '))).toMatchObject({x:capacitorGeometry(notStock).probeX-.1,align:'end'});
  });
  it('reflows the double-gap caption stack into the offline 684×220 stage without shrinking text',()=>{
    const p=preset('capacitor-reference-double-gap') as CapacitorMillikanParams;
    const safe={left:30,right:654,top:28,bottom:192},v=viewport(684,220),s=createInitialState(p);
    const fit=fitCapacitorViewport(p,v,safe);
    expect(fit).not.toBeNull();
    const l=capacitorLayout(s,p,fit!,layers);
    expect(capacitorBoundsFit(s,p,fit!,safe)).toBe(true);
    expect(l.labels.every(x=>x.font.includes('13px'))).toBe(true);
    const labelBoxes=l.boxes.filter(b=>l.labels.some(x=>x.id===b.id));
    expect(labelBoxes.every(b=>b.left>=safe.left&&b.right<=safe.right&&b.top>=safe.top&&b.bottom<=safe.bottom)).toBe(true);
    for(const [i,a] of labelBoxes.entries())for(const b of labelBoxes.slice(i+1)){
      const overlapX=Math.min(a.right,b.right)-Math.max(a.left,b.left);
      const overlapY=Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top);
      expect(overlapX>0&&overlapY>0, a.id+' overlaps '+b.id).toBe(false);
    }
  });
  it('places capacitor polarity glyphs outside each plate on narrow portrait, without changing electrical state',()=>{
    const p=stock,s=createInitialState(p),phone=capacitorLayout(s,p,viewport(390,844),layers),desktop=capacitorLayout(s,p,viewport(1280,720),layers);
    expect(phone.plateGlyphDirection).toBe(-1);
    expect(desktop.plateGlyphDirection).toBe(1);
    expect(phone.glyphOffset).toBeGreaterThan(0);
    expect([p.sourceVoltageU0,p.groundMode,p.switchMode]).toEqual([200,'bottom','closed-const-u']);
    expect(computeCapacitorMetrics(p).fieldEy).toBeLessThan(0);
  });
});
