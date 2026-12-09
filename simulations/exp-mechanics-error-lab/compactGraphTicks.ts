import type { GraphItem } from './geometry.js';

/** Numeric endpoints only; retains the original world-space labels, and never
 * changes ticks, six measured points, fit or physics. Canvas tiny-plot only. */
export function compactEndpointTickIndices(items:readonly GraphItem[]):ReadonlySet<number>{
  const axes:{x:number[];y:number[]}={x:[],y:[]};
  items.forEach(({role,primitive},i)=>{
    if(role!=='tick'||primitive.kind!=='text')return;
    (primitive.align==='end'?axes.y:axes.x).push(i);
  });
  const selected=new Set<number>();
  for(const axis of [axes.x,axes.y]){
    if(axis.length){selected.add(axis[0]!);selected.add(axis[axis.length-1]!);}
  }
  return selected;
}
