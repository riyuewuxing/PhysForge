import type { ControlHandle } from '@physforge/sim-sdk';
import { prismVertices, type OpticsParams, type OpticsState } from './engine.js';

type Point={x:number;y:number};
const radToDeg=(r:number)=>r*180/Math.PI;
const quantize=(value:number,min:number,max:number,step:number)=>Number(Math.max(min,Math.min(max,min+Math.round((value-min)/step)*step)).toFixed(6));
const p=(x:number,y:number):Point=>({x,y});
const marker=(id:string,label:string,position:Point,requiredLayer:string,onDrag:ControlHandle['onDrag'],color='#67e8f9'):ControlHandle=>
  ({id,label,position,requiredLayer,onDrag,color,handleKind:'point',showLabelWhenIdle:false});
const interpolate=(a:Point,b:Point,t:number)=>p(a.x+(b.x-a.x)*t,a.y+(b.y-a.y)*t);

/** Every spatial handle is on the actual scene geometry, not an invented ruler.
 * Abstract material and schematic-only slit parameters remain numeric controls. */
export function opticalControlHandles(state:OpticsState,params:OpticsParams):ControlHandle[]{
  const mode=params.sceneMode;
  if(mode==='double-slit')return [];
  if(mode==='thin-lens-imaging'){
    const u=params.objectDistanceM??1.2,f=params.focalLengthM??.65;
    const obj=marker('object-distance','拖动物体 · u='+u.toFixed(2)+' m',p(-u,.55),'medium',
      wp=>({objectDistanceM:quantize(-wp.x,.25,2.5,.05)}),'#fbbf24');
    // Keep the painted object arrow as the idle affordance.
    obj.showWhenIdle=false;
    obj.hitSegment={from:p(-u,.55),to:p(-u,.10)};
    return [obj,...([-1,1] as const).map(sign=>marker(sign<0?'focal-length-left':'focal-length-right',
      '拖动焦点 · f='+f.toFixed(2)+' m',p(sign*f,0),'medium',
      wp=>({focalLengthM:quantize(sign*wp.x,.3,1.5,.05)})))];
  }
  const ray=state.rays[0];
  if(!ray)return [];
  const hit=ray.to;
  const angleHandle=marker('incident-angle','拖动入射光 · θ₁='+state.activeAngleDeg.toFixed(0)+'°',ray.from,'rays',wp=>{
    const dx=hit.x-wp.x,dy=hit.y-wp.y;
    if(Math.hypot(dx,dy)<1e-8)return {incidentAngleDeg:state.activeAngleDeg,animateSweep:false};
    const a=mode==='tir-interface'||mode==='parallel-slab'?Math.atan2(dx,-dy):
      mode==='optical-fiber'?Math.atan2(dy,dx):Math.atan2(dy,dx)+params.prismApexDeg*Math.PI/360;
    return {incidentAngleDeg:quantize(radToDeg(a),0,85,1),animateSweep:false};
  },'#fbbf24');
  // Keep the actual incoming ray as the idle affordance, without an extra source-tip control circle.
  angleHandle.showWhenIdle=false;
  // Do not capture the common incidence vertex, where the direction is undefined.
  angleHandle.hitSegment={from:ray.from,to:interpolate(ray.from,hit,.84)};
  const handles=[angleHandle];
  if(mode==='parallel-slab')handles.push(marker('slab-thickness','拖动玻璃下边界 · d='+params.slabThickness.toFixed(1)+' m',
    p(1.65,-params.slabThickness/2),'medium',wp=>({slabThickness:quantize(-2*wp.y,.3,1.8,.1)})));
  if(mode==='prism-dispersion'){
    const right=prismVertices(params.prismApexDeg)[2]!;
    handles.push(marker('prism-apex','拖动棱镜底角 · A='+params.prismApexDeg.toFixed(0)+'°',right,'medium',
      wp=>({prismApexDeg:quantize(2*radToDeg(Math.atan2(Math.max(0,wp.x),1.6)),30,75,5)})));
  }
  if(mode==='optical-fiber')handles.push(marker('fiber-width','拖动纤芯边界 · a='+params.fiberHalfWidth.toFixed(2)+' m',
    p(1.65,params.fiberHalfWidth),'medium',wp=>({fiberHalfWidth:quantize(wp.y,.15,.6,.05)})));
  return handles;
}
