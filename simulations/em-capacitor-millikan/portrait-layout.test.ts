import {resolvePluginParams,type Viewport} from '@physforge/sim-sdk';
import {emCapacitorMillikanPlugin} from './plugin.js';
import {describe,it,expect} from 'vitest';
import {capacitorGeometry,createInitialState,type CapacitorMillikanParams} from './engine.js';
import {capacitorMillikanPresets} from './presets.js';
import {capacitorLayout,capacitorBoundsFit,fitCapacitorViewport} from './layout.js';
const layers=new Set(['plates','oilDrop','electrometer']);
describe('E02 portrait measured geometry',()=>{
 it.each(capacitorMillikanPresets.map(p=>[p.id,p.params] as const))('fits %s without moving physical plate/probe/drop',(_,params)=>{
  const p:CapacitorMillikanParams=resolvePluginParams(emCapacitorMillikanPlugin.paramSchema,params),st=createInitialState(p);
  for(const [width,height] of [[342,690],[390,510]] as const){
   const v:Viewport={width,height,dpr:2,scale:1,offsetX:0,offsetY:0},safe={left:14,right:width-14,top:14,bottom:height-14};
   const fit=fitCapacitorViewport(p,v,safe)!;expect(fit).not.toBeNull();
   expect(capacitorBoundsFit(st,p,fit,safe)).toBe(true);
   const l=capacitorLayout(st,p,fit,layers),b=(id:string)=>l.boxes.find(x=>x.id===id)!;
   expect(b('meter').top).toBeGreaterThan(b(p.oilDropEnabled?'drop':'field-label').bottom+8);
   expect(b('meter-title').left).toBeGreaterThan(b('meter').right+5);
   expect(b('top-plate').right-b('top-plate').left).toBeGreaterThan(95);
   const ppm=.24*Math.min(width,height)*fit.scale,g=capacitorGeometry(p);
   expect(l.probe.x).toBeCloseTo(.45*width+fit.offsetX+g.probeX*ppm,9);
   expect(l.drop.y).toBeCloseTo(.5*height+fit.offsetY-(-g.halfD+2*g.halfD*st.dropYFrac)*ppm,9);
   expect(l.plateGlyphDirection).toBe(-1);expect(l.glyphOffset).toBeGreaterThan(l.plateHeight);
   expect(l.labels.every(x=>x.font.includes('13px'))).toBe(true);
  }
 });
});
