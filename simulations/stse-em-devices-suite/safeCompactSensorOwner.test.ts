import {describe,expect,it} from 'vitest';
import {resolvePluginParams,type Viewport} from '@physforge/sim-sdk';
import {stseEmDevicesSuitePlugin as model} from './plugin.js';
import type {EmDevicesParams} from './engine.js';
const hall=resolvePluginParams<EmDevicesParams>(model.paramSchema,{device:'hall-sensor'});
const flow=resolvePluginParams<EmDevicesParams>(model.paramSchema,{device:'em-flowmeter'});
const makeView=(ppm:number):Viewport=>({width:370,height:318,dpr:1,scale:ppm/(.24*318),offsetX:18.5,offsetY:24});
function slot(v:ReturnType<NonNullable<typeof model.getDirectScalarGroups>>[number]){
  return (v as typeof v & {ownerLane?:{x:number;y:number;top:number;bottom:number;editorWidth?:number}}).ownerLane;
}
describe('safe classroom Hall/flow compact local owner contract',()=>{
  it('keeps the measured Hall-only editor width, physical anchor and parameter identity',()=>{
    const normal=model.getDirectScalarGroups!(hall).find(x=>x.id==='hall-material-inputs')!;
    const compact=model.getDirectScalarGroups!(hall,makeView(110)).find(x=>x.id===normal.id)!;
    expect(compact.position).toEqual(normal.position);
    expect(compact.keys).toEqual(normal.keys);
    expect(compact.requiredLayer).toBe('main');
    expect(slot(normal)).toBeUndefined();
    expect(slot(compact)?.editorWidth).toBe(132);
  });
  it('uses the verified compact width only for the supported short Flow top lane',()=>{
    const normal=model.getDirectScalarGroups!(flow).find(x=>x.id==='flowmeter-inputs')!;
    const compact=model.getDirectScalarGroups!(flow,makeView(95)).find(x=>x.id===normal.id)!;
    expect(compact.position).toEqual(normal.position);
    expect(compact.keys).toEqual(normal.keys);
    expect(compact.requiredLayer).toBe('main');
    expect(slot(normal)).toBeUndefined();
    expect(slot(compact)?.editorWidth).toBe(132);
  });
});
