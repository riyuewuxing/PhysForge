import { createWorldMapper, resolvePluginParams, type Viewport } from '@physforge/sim-sdk';
import { expect,it } from 'vitest';
import { modernPhotoelectricComptonPlugin as plugin } from './plugin.js';
import type { PhotoelectricComptonParams } from './engine.js';

it('keeps the visible 405/650 nm wavelength and shutter label out from under the real cathode control without moving either scientific axis',()=>{
 const examples=[{cathodeMetal:'Na',wavelengthNm:405,intensityRel:1.4,anodeVoltageV:0},{cathodeMetal:'Zn',wavelengthNm:650,intensityRel:2,anodeVoltageV:2},{cathodeMetal:'Na',wavelengthNm:405,intensityRel:0,anodeVoltageV:2},{cathodeMetal:'Na',wavelengthNm:405,intensityRel:3,anodeVoltageV:2}] as const;
 const states=[[684,438],[774,447],[972,509],[1017,464],[1080,499],[1360,535],[1600,456]] as const;
 for(const raw of examples){const p:PhotoelectricComptonParams=resolvePluginParams(plugin.paramSchema,{mode:'photoelectric',...raw});
   const normal=plugin.getDirectScalarGroups!(p);
   for(const [width,height] of states){const v:Viewport={width,height,scale:.80,offsetX:0,offsetY:0,dpr:1};const m=createWorldMapper(v),a=plugin.getDirectScalarGroups!(p,v);
     expect(a.map(g=>[g.id,g.keys])).toEqual(normal.map(g=>[g.id,g.keys]));
     a.forEach((g,i)=>{const n=normal[i]!;expect(g.position.y).toBe(n.position.y);expect(m.toX(n.position.x)-m.toX(g.position.x)).toBeCloseTo(g.id==='n01-photo-cathode'?106:0,8);});
   }
   const large:Viewport={width:1215,height:642,scale:.8,offsetX:0,offsetY:0,dpr:1};expect(plugin.getDirectScalarGroups!(p,large)).toEqual(normal);
 }
});
