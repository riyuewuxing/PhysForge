import {describe,it,expect} from 'vitest';
import {resolvePluginParams,createWorldMapper,type Viewport} from '@physforge/sim-sdk';
import {projectileCouplingPresets} from './presets.js';
import {projectileDiagram} from './diagram.js';
import {createInitialState,stepProjectileCoupling,type ProjectileCouplingParams} from './engine.js';
import {mechProjectileCouplingPlugin} from './plugin.js';

describe('M04 real projected physical diagram (not screen-space label plates)',()=>{
 for(const preset of projectileCouplingPresets)it(preset.id,()=>{
  const p=resolvePluginParams<ProjectileCouplingParams>(mechProjectileCouplingPlugin.paramSchema,preset.params);
  const initial=createInitialState(p);let late=initial;
  for(let k=0;k<300&&!late.termination;k++)late=stepProjectileCoupling(late,p,.01).nextState;
  for(const state of [initial,late]){
   const layers=new Set(mechProjectileCouplingPlugin.layers.map(l=>l.id));
   for(const v of [{width:1440,height:900,dpr:1,scale:1,offsetX:0,offsetY:0},{width:1440,height:900,dpr:1,scale:1,offsetX:140,offsetY:-85},{width:1440,height:900,dpr:1,scale:2,offsetX:0,offsetY:0}] satisfies Viewport[]){
    const points:number[][]=[],arcs:number[][]=[],noop=()=>undefined;
    const ctx={save:noop,restore:noop,beginPath:noop,closePath:noop,setLineDash:noop,stroke:noop,fill:noop,
      moveTo:(x:number,y:number)=>points.push([x,y]),lineTo:(x:number,y:number)=>points.push([x,y]),
      quadraticCurveTo:noop,arc:(x:number,y:number,r:number)=>arcs.push([x,y,r]),fillText:noop,measureText:(t:string)=>({width:t.length*8})} as unknown as CanvasRenderingContext2D;
    mechProjectileCouplingPlugin.renderCanvas(ctx,state,p,v,layers);
    const m=createWorldMapper(v),match=(arr:number[][],x:number,y:number,r?:number)=>arr.some(q=>Math.abs(q[0]!-x)<1e-7&&Math.abs(q[1]!-y)<1e-7&&(r===undefined||Math.abs(q[2]!-r)<1e-7));
    let geometry=0;
    for(const {primitive:q,layer} of projectileDiagram(state,p).items){
     if(layer!=='always'&&!layers.has(layer))continue;
     if(q.kind==='line'||q.kind==='arrow'){
      for(const [x,y] of [[q.x1,q.y1],[q.x2,q.y2]]){const z=m.toScreen(x!,y!);expect(match(points,z.x,z.y)).toBe(true);geometry++;}
     }else if(q.kind==='arc'||q.kind==='circle'){
      const z=m.toScreen(q.cx,q.cy),r=q.kind==='arc'?m.len(q.r):Math.max(3*Math.max(1,Math.min(3,v.width/1280,v.height/720)),m.len(q.r));
      expect(match(arcs,z.x,z.y,r)).toBe(true);geometry++;
     }else if(q.kind==='polyline'||q.kind==='trajectory'){
      for(const q0 of q.points){const z=m.toScreen(q0.x,q0.y);expect(match(points,z.x,z.y)).toBe(true);geometry++;}
     }
    }
    expect(geometry).toBeGreaterThan(5);
   }
  }
 });
});
