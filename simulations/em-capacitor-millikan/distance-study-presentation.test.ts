import type { Viewport } from '@physforge/sim-sdk';
import { describe, expect, it } from 'vitest';
import { capacitorGeometry, createInitialState, type CapacitorMillikanParams } from './engine.js';
import { capacitorBoundsFit, capacitorLayout, fitCapacitorViewport, isOpenDistanceStudy } from './layout.js';
import { emCapacitorMillikanPlugin } from './plugin.js';
import { capacitorMillikanPresets } from './presets.js';

const stock = capacitorMillikanPresets.find(x => x.id === 'open-switch-distance-invariant')!.params as CapacitorMillikanParams;
const doubleGap = capacitorMillikanPresets.find(x => x.id === 'capacitor-reference-double-gap')!.params as CapacitorMillikanParams;
const v = (width: number, height: number): Viewport => ({width,height,dpr:1,scale:1,offsetX:0,offsetY:0});
const layers = new Set(['plates','electrometer','oilDrop']);

describe('open-switch distance-study presentation',()=>{
  it('retains ordinary fonts, grows 4K labels in both native layouts and protects the nearby stock negative',()=>{
    expect(isOpenDistanceStudy({...stock,distanceMm:24})).toBe(true);
    expect(isOpenDistanceStudy({...stock,distanceMm:36})).toBe(true);
    expect(isOpenDistanceStudy(doubleGap)).toBe(false);
    const p={...stock,distanceMm:36}, s=createInitialState(p);
    for(const mode of [v(976,528),v(1024,576),v(2496,1376)]) {
      const layout=capacitorLayout(s,p,mode,layers);
      expect(layout.labels.every(l=>l.font.includes('13px'))).toBe(true);
      expect(layout.meterValueFont).toBe('bold 12px monospace');
    }
    for(const [mode,labelPx,digitPx] of [[v(3744,2044),21,20],[v(3840,2160),22,21]] as const) {
      const safe={left:30,right:mode.width-480,top:100,bottom:mode.height-120};
      const fit=fitCapacitorViewport(p,mode,safe)!;
      expect(fit).not.toBeNull();
      expect(capacitorBoundsFit(s,p,fit,safe)).toBe(true);
      const layout=capacitorLayout(s,p,fit,layers);
      expect(layout.labels.every(l=>l.font.includes(labelPx+'px'))).toBe(true);
      expect(layout.meterValueFont).toBe('bold '+digitPx+'px monospace');
      const b=(key:string)=>layout.boxes.find(x=>x.id===key)!;
      expect(b('probe').bottom).toBeLessThan(b('overlap').top);
      expect(b('overlap').bottom).toBeLessThan(b('top-potential').top);
      expect(b('top-potential').bottom).toBeLessThan(b('top-plate').top);
      expect(b('bottom-plate').bottom).toBeLessThan(b('bottom-potential').top);
      expect(b('bottom-potential').bottom).toBeLessThan(b('field-label').top);
      expect(b('meter-title').bottom).toBeLessThan(b('mode').top);
      const other=capacitorLayout(createInitialState(doubleGap),doubleGap,mode,layers);
      expect(other.labels.every(l=>l.font.includes('13px'))).toBe(true);
      expect(other.meterValueFont).toBe('bold 12px monospace');
    }
  });

  it('positions only the stock-family printed P between real field strokes without changing any geometry',()=>{
    const p={...stock,distanceMm:24};
    const g=capacitorGeometry(p);
    const print=(cp: CapacitorMillikanParams)=>emCapacitorMillikanPlugin.exportDiagramIR!(createInitialState(cp),cp).primitives;
    const items=print(p);
    const label=items.find(a=>a.kind==='text'&&a.text==='P 96.0 V');
    expect(label).toMatchObject({x:g.probeX,y:-g.halfD+2*g.halfD*p.probeFracP+.15,align:'middle'});
    expect(items.filter(a=>a.kind==='circle')).toEqual([{kind:'circle',cx:g.probeX,cy:-g.halfD+2*g.halfD*p.probeFracP,r:.035,fill:true}]);
    const fields=items.filter(a=>a.kind==='arrow');
    expect(fields).toHaveLength(5);
    expect(fields.every(a=>a.x1===a.x2&&a.y1>a.y2)).toBe(true);
    expect(g.probeX).toBeGreaterThan(fields[0]!.x1);
    expect(g.probeX).toBeLessThan(fields[1]!.x1);
    // The outstanding double-gap stock worksheet now has a distinct physical
    // probe and a reserved numeric rail; the signed open-family contract above is unchanged.
    const dg=capacitorGeometry(doubleGap),newPrint=print(doubleGap);
    expect(newPrint.find(a=>a.kind==='circle')).toMatchObject({cx:dg.probeX,cy:-dg.halfD+2*dg.halfD*doubleGap.probeFracP,r:.035,fill:false});
    expect(newPrint.find(a=>a.kind==='text'&&a.text.startsWith('P '))).toMatchObject({align:'start',svgFontSize:20});
  });
});
